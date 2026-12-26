//! Dukát in the background. Closing the window only hides it if the person likes, a small symbol on the desktop's bar
//! brings it back, and it can start by itself, hidden, after the login. Only one Dukát runs: a second start shows the
//! window of the first. All of this is for Linux, where a validator can run.

use std::{
    fs,
    io::{Read, Write},
    os::unix::{
        fs::{DirBuilderExt, PermissionsExt},
        net::{UnixListener, UnixStream},
    },
    path::{Path, PathBuf},
    sync::Mutex,
    time::Duration,
};

use serde::{Deserialize, Serialize};
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    AppHandle, Manager,
};

use crate::{node::Node, program};

/// Starts without showing the window. The entry for the login has it.
pub const HIDDEN: &str = "--hidden";
/// Asks a Dukát that is hidden to end, for the installer. One whose window is open stays.
pub const LEAVE: &str = "--leave";
const TRAY: &str = "dukat";
const PATIENCE: Duration = Duration::from_secs(3);

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(default)]
struct Kept {
    /// Closing the window hides it.
    stay: bool,
    /// The person was told once where the window went.
    told: bool,
    tongue: String,
}

impl Default for Kept {
    fn default() -> Self {
        Self { stay: true, told: false, tongue: "en".into() }
    }
}

/// How it is set, for the window.
#[derive(Serialize)]
pub struct How {
    stay: bool,
    login: bool,
    /// The symbol on the desktop's bar is there.
    symbol: bool,
}

pub struct Stay {
    file: PathBuf,
    login: PathBuf,
    kept: Mutex<Kept>,
    symbol: Mutex<bool>,
}

impl Stay {
    pub fn new(config: &Path, home: &Path) -> Self {
        let file = config.join("background.json");
        let kept = fs::read(&file).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
        let config = std::env::var_os("XDG_CONFIG_HOME").map(PathBuf::from).filter(|p| p.is_absolute()).unwrap_or_else(|| home.join(".config"));
        Self { file, login: config.join("autostart/dukat-desktop.desktop"), kept: Mutex::new(kept), symbol: Mutex::new(false) }
    }

    fn kept(&self) -> Kept {
        self.kept.lock().unwrap_or_else(|e| e.into_inner()).clone()
    }

    fn keep(&self, change: impl FnOnce(&mut Kept)) -> Result<(), String> {
        let mut kept = self.kept.lock().unwrap_or_else(|e| e.into_inner());
        let mut next = kept.clone();
        change(&mut next);
        if next == *kept && self.file.is_file() {
            return Ok(());
        }
        let text = serde_json::to_vec(&next).map_err(|e| e.to_string())?;
        put(&self.file, &text)?;
        *kept = next;
        Ok(())
    }

    fn how(&self) -> How {
        How { stay: self.kept().stay, login: self.login.is_file(), symbol: *self.symbol.lock().unwrap_or_else(|e| e.into_inner()) && has_bar() }
    }

    /// Writes the entry that the desktop reads after the login, or takes it away.
    fn at_login(&self, on: bool, program: &Path) -> Result<(), String> {
        if on {
            return put(&self.login, entry(program)?.as_bytes());
        }
        match fs::remove_file(&self.login) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(format!("the entry for the login cannot be taken away: {e}")),
            _ => Ok(()),
        }
    }
}

/// Some desktops, plain GNOME among them, show no such symbols. The others have somebody on the bus who collects them.
fn has_bar() -> bool {
    std::process::Command::new("busctl")
        .args(["--user", "--timeout=2", "call", "org.freedesktop.DBus", "/org/freedesktop/DBus", "org.freedesktop.DBus"])
        .args(["NameHasOwner", "s", "org.kde.StatusNotifierWatcher"])
        .stdin(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .output()
        .is_ok_and(|o| o.stdout.starts_with(b"b true"))
}

fn put(file: &Path, text: &[u8]) -> Result<(), String> {
    let failed = |e: std::io::Error| format!("the setting cannot be written: {e}");
    fs::create_dir_all(file.parent().ok_or("the setting has no folder")?).map_err(failed)?;
    let new = file.with_extension("new");
    fs::write(&new, text).and_then(|()| fs::rename(&new, file)).map_err(failed)
}

fn entry(program: &Path) -> Result<String, String> {
    let at = program.to_str().filter(|p| !p.contains(['\n', '\r'])).ok_or("the app lies in a folder with a strange name")?;
    // The desktop reads this line twice: first as a value, then as a command.
    let quoted: String = at.chars().flat_map(|c| match c {
        '\\' => "\\\\\\\\".chars().collect::<Vec<_>>(),
        '"' | '`' | '$' => vec!['\\', '\\', c],
        '%' => vec!['%', '%'],
        _ => vec![c],
    }).collect();
    Ok(format!(
        "[Desktop Entry]\nType=Application\nName=Dukát\nComment=Starts Dukát in the background after the login\nExec=\"{quoted}\" {HIDDEN}\nTerminal=false\nNoDisplay=true\nX-GNOME-Autostart-enabled=true\n"
    ))
}

// ---------- one Dukát at a time ----------
/// Where the running one listens. Only this user can reach it.
fn door() -> Option<PathBuf> {
    let is = |name: &str| std::env::var_os(name).map(PathBuf::from).filter(|p| p.is_absolute());
    let folder = match is("XDG_RUNTIME_DIR").filter(|p| p.is_dir()) {
        Some(at) => at,
        None => is("HOME")?.join(".local/share/digital.gameoflife.dukat"),
    };
    Some(folder.join("dukat-desktop.sock"))
}

fn say(at: &Path, word: &str) -> Option<String> {
    let mut to = UnixStream::connect(at).ok()?;
    to.set_read_timeout(Some(PATIENCE)).ok()?;
    to.set_write_timeout(Some(PATIENCE)).ok()?;
    to.write_all(word.as_bytes()).ok()?;
    to.shutdown(std::net::Shutdown::Write).ok()?;
    let mut answer = String::new();
    to.take(20).read_to_string(&mut answer).ok()?;
    Some(answer)
}

/// Another Dukát of this user runs, and shows its window now.
pub fn is_shown_elsewhere(hidden: bool) -> bool {
    door().and_then(|at| say(&at, if hidden { "there" } else { "show" })).is_some_and(|a| a == "ok")
}

/// The Dukát that runs says that nobody can see its window. One that says nothing counts as seen.
pub fn is_hidden() -> bool {
    door().and_then(|at| say(&at, "seen")).is_some_and(|a| a == "no")
}

/// The installer's wish. True when no Dukát runs any more, or none did.
pub fn leave() -> bool {
    match door().and_then(|at| say(&at, "leave").map(|a| (a, at))) {
        None => true,
        Some((answer, at)) => answer == "ok" && (0..50).any(|_| {
            std::thread::sleep(Duration::from_millis(100));
            UnixStream::connect(&at).is_err()
        }),
    }
}

/// Forgets the door, so that the next Dukát can open its own before this one has ended.
pub fn make_room() {
    if let Some(at) = door() {
        let _ = fs::remove_file(at);
    }
}

fn listen(app: AppHandle) -> std::io::Result<()> {
    let Some(at) = door() else { return Ok(()) };
    if let Some(folder) = at.parent() {
        fs::DirBuilder::new().recursive(true).mode(0o700).create(folder)?;
    }
    let _ = fs::remove_file(&at); // nobody answered there
    let door = UnixListener::bind(&at)?;
    fs::set_permissions(&at, fs::Permissions::from_mode(0o600))?;
    std::thread::spawn(move || {
        for mut from in door.incoming().flatten() {
            let _ = from.set_read_timeout(Some(PATIENCE));
            let mut word = String::new();
            if (&mut from).take(20).read_to_string(&mut word).is_err() {
                continue;
            }
            let leaves = word == "leave" && may_leave(&app);
            if word == "show" {
                show(&app);
            }
            let answer: &[u8] = match word.as_str() {
                "leave" if !leaves => b"open",
                "seen" if !is_seen(&app) => b"no",
                _ => b"ok",
            };
            let _ = from.write_all(answer);
            drop(from);
            if leaves {
                app.exit(0);
                return;
            }
        }
    });
    Ok(())
}

fn is_seen(app: &AppHandle) -> bool {
    app.get_webview_window("main").is_some_and(|w| w.is_visible().unwrap_or(true) && !w.is_minimized().unwrap_or(false))
}

fn may_leave(app: &AppHandle) -> bool {
    let is_shown = app.get_webview_window("main").is_some_and(|w| w.is_visible().unwrap_or(true));
    !is_shown && !app.state::<Node>().is_busy()
}

// ---------- the window and the symbol ----------
pub fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

/// Called once, when the app starts.
pub fn begin(app: &AppHandle, hidden: bool) {
    if let Err(e) = listen(app.clone()) {
        eprintln!("A second start of this app will open a second window: {e}.");
    }
    let stay = app.state::<Stay>();
    // Without the library for such symbols, the call ends in a panic. The app does without the symbol then.
    let made = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| symbol(app, &stay.kept().tongue).is_ok())).unwrap_or(false);
    *stay.symbol.lock().unwrap_or_else(|e| e.into_inner()) = made;
    if !hidden {
        show(app);
    }
}

fn menu(app: &AppHandle, tongue: &str) -> tauri::Result<Menu<tauri::Wry>> {
    let (open, quit) = program::menu(tongue);
    Menu::with_items(app, &[&MenuItem::with_id(app, "open", open, true, None::<&str>)?, &MenuItem::with_id(app, "quit", quit, true, None::<&str>)?])
}

fn symbol(app: &AppHandle, tongue: &str) -> tauri::Result<()> {
    let mut is = TrayIconBuilder::with_id(TRAY).title("Dukát").menu(&menu(app, tongue)?).on_menu_event(|app, event| match event.id().as_ref() {
        "open" => show(app),
        "quit" => drop(quit(app)),
        _ => {}
    });
    if let Some(icon) = app.default_window_icon() {
        is = is.icon(icon.clone());
    }
    is.build(app).map(drop)
}

/// Ends the app, wherever its window is. The node is a service of its own and goes on.
pub fn quit(app: &AppHandle) -> Result<(), String> {
    if app.state::<Node>().is_busy() {
        show(app);
        return Err("the node is being changed. Wait until that is done".into());
    }
    app.exit(0);
    Ok(())
}

/// The window's own button was pressed. Says whether the window is hidden now instead of closed.
pub fn hides(app: &AppHandle) -> bool {
    let stay = app.state::<Stay>();
    let kept = stay.kept();
    let Some(window) = app.get_webview_window("main").filter(|_| kept.stay) else { return false };
    if window.hide().is_err() {
        return false;
    }
    if !kept.told {
        let _ = stay.keep(|k| k.told = true);
        tauri::async_runtime::spawn(async move { program::tell_it_stays(&kept.tongue).await });
    }
    true
}

/// Sets what is given, and says how it is.
pub fn set(app: &AppHandle, stay: Option<bool>, login: Option<bool>, tongue: &str, program: &Path) -> Result<How, String> {
    let is = app.state::<Stay>();
    if let Some(on) = login {
        is.at_login(on, program)?;
    }
    if is.kept().tongue != tongue {
        if let (Some(tray), Ok(menu)) = (app.tray_by_id(TRAY), menu(app, tongue)) {
            let _ = tray.set_menu(Some(menu));
        }
    }
    is.keep(|k| {
        k.tongue = tongue.into();
        k.stay = stay.unwrap_or(k.stay);
    })?;
    Ok(is.how())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_was_set_is_there_after_a_restart() {
        let folder = tempfile::tempdir().unwrap();
        let stay = Stay::new(folder.path(), folder.path());
        assert!(stay.kept().stay && !stay.kept().told);
        stay.keep(|k| (k.stay, k.tongue) = (false, "sk".into())).unwrap();
        let again = Stay::new(folder.path(), folder.path()).kept();
        assert_eq!(again, Kept { stay: false, told: false, tongue: "sk".into() });
        fs::write(folder.path().join("background.json"), "broken").unwrap();
        assert_eq!(Stay::new(folder.path(), folder.path()).kept(), Kept::default());
    }

    #[test]
    fn the_entry_for_the_login_comes_and_goes() {
        let folder = tempfile::tempdir().unwrap();
        let mut stay = Stay::new(folder.path(), folder.path());
        stay.login = folder.path().join("autostart/dukat-desktop.desktop");
        stay.at_login(false, Path::new("/x")).unwrap();
        stay.at_login(true, Path::new("/home/a b/50%/dukat")).unwrap();
        let text = fs::read_to_string(&stay.login).unwrap();
        assert!(text.contains("\nExec=\"/home/a b/50%%/dukat\" --hidden\n"), "{text}");
        assert!(stay.how().login);
        stay.at_login(false, Path::new("/x")).unwrap();
        assert!(!stay.how().login);
        assert!(entry(Path::new("/a\nExec=evil")).is_err());
        assert!(entry(Path::new("/a$b")).unwrap().contains("\"/a\\\\$b\""));
    }

    #[test]
    fn a_door_without_anybody_behind_it_says_nothing() {
        let folder = tempfile::tempdir().unwrap();
        let at = folder.path().join("door");
        assert_eq!(say(&at, "show"), None);
        drop(UnixListener::bind(&at).unwrap());
        assert_eq!(say(&at, "show"), None);
    }
}
