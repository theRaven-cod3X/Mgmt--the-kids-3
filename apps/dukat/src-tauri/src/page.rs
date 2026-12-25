//! `dukat-wallet page`: the pages of the game, for the app's own window and for the browser that has Keplr. The app starts
//! it when somebody wants to play and ends it with the window. It answers on this computer only and holds no key: Keplr
//! signs, or in the window the app's wallet (src/lib/ui/Game.svelte).

use std::{ffi::OsStr, path::PathBuf, process::Stdio, time::Duration};

use tokio::{
    process::Child,
    sync::Mutex,
    time::{sleep, Instant},
};

use crate::parts;

const AT: &str = "http://127.0.0.1:8119";
/// Where the pages for the owner's own phone wait for dukat-net.
const AWAY: &str = "127.0.0.1:8122";
/// The background unit in which a wallet's page of December 2026 may still run. It has no big world and no city.
const OLD_UNIT: &str = "dukat-wallet-page.service";
/// It may look for the node first.
const PATIENCE: Duration = Duration::from_secs(15);

/// What can be opened: every room on one page, the world drawn with Godot, the harbour with its ships, or the city that belongs to no chain.
#[derive(Clone, Copy, PartialEq, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Room {
    All,
    Drawn,
    Harbour,
    City,
}

impl Room {
    /// The file that every page with this room has.
    fn file(self) -> &'static str {
        self.address().split('#').next().unwrap_or_default()
    }

    /// The planet's number comes after it.
    fn address(self) -> &'static str {
        match self {
            Room::All => "realm.html#planet=",
            Room::Drawn => "shell/#planet=",
            Room::Harbour => "sail.html#to=",
            Room::City => "city.html#",
        }
    }
}

pub struct Page {
    program: PathBuf,
    /// The world drawn with Godot, if this package brings it.
    drawn: Option<PathBuf>,
    child: Mutex<Option<(Child, Option<String>)>>,
    /// The same pages for the owner's phone.
    away: Mutex<Option<Child>>,
}

const OLDER: &str = "another program, or an older wallet page, answers at 127.0.0.1:8119. If you began it in a terminal, end it there with Ctrl+C. Or restart the computer. Then try again";

/// Ends the page that an older version left in the background. Says whether there was one.
async fn end_old_page() -> bool {
    if cfg!(not(target_os = "linux")) {
        return false;
    }
    let ask = |what: &'static str| async move {
        let mut systemctl = parts::command("systemctl");
        systemctl.args(["--user", what, "--quiet", OLD_UNIT]).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
        systemctl.status().await.is_ok_and(|is| is.success())
    };
    ask("is-active").await && ask("stop").await
}

/// What answers at an address.
#[derive(Debug, PartialEq)]
enum Heard {
    Nothing,
    World,
    /// The page is there, and says why the world is not.
    Not(String),
    /// An older page, or another program.
    Other,
}

impl Page {
    pub fn new(program: PathBuf, drawn: PathBuf) -> Self {
        Self { program, drawn: drawn.join("index.html").is_file().then_some(drawn), child: Mutex::new(None), away: Mutex::new(None) }
    }

    pub fn is_drawn(&self) -> bool {
        self.drawn.is_some()
    }

    /// Opens a room of the big world in the person's own browser.
    pub async fn world(&self, room: Room, planet: u32, node: Option<String>) -> Result<(), String> {
        browse(&self.ready(room, planet, node, false).await?)
    }

    /// The address of a room for the app's own window. Only a page that this app has begun lets itself be shown there.
    pub async fn within(&self, room: Room, planet: u32, node: Option<String>) -> Result<String, String> {
        self.ready(room, planet, node, true).await
    }

    /// Sees to it that the page answers, and gives the address of a room.
    /// `node` is the door to somebody else's node (net.rs), or nothing for the one on this computer.
    async fn ready(&self, room: Room, planet: u32, node: Option<String>, own: bool) -> Result<String, String> {
        let mut child = self.child.lock().await;
        // A page that reads another chain has to go first.
        if let Some((mut old, _)) = child.take_if(|(_, reads)| *reads != node) {
            let _ = old.kill().await;
        }
        let mut heard = ask(AT).await;
        // An older page holds the address and has no such room.
        if heard != Heard::Nothing && child.is_none() && !there(&format!("{AT}/{}", room.file())).await && end_old_page().await {
            let end = Instant::now() + PATIENCE;
            while heard != Heard::Nothing && Instant::now() < end {
                sleep(Duration::from_millis(200)).await;
                heard = ask(AT).await;
            }
        }
        if heard == Heard::Nothing {
            *child = Some((
                parts::command(&self.program)
                    .args(["page", "--with-app"])
                    .args(node.iter().flat_map(|at| ["--node", at]))
                    .args(self.drawn.iter().flat_map(|folder| [OsStr::new("--game"), folder.as_os_str()]))
                    .stdin(Stdio::piped()) // it ends when this closes, however the app stops
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .kill_on_drop(true)
                    .spawn()
                    .map_err(|e| format!("the game’s page does not start: {e}"))?,
                node,
            ));
            let end = Instant::now() + PATIENCE;
            while heard == Heard::Nothing && Instant::now() < end {
                sleep(Duration::from_millis(200)).await;
                heard = ask(AT).await;
            }
        }
        match heard {
            Heard::World | Heard::Not(_) if own && child.is_none() => Err(OLDER.into()),
            Heard::World if room == Room::Drawn && !there(&format!("{AT}/shell/")).await => {
                Err("the wallet’s page was already open without this game. End it and try again".into())
            }
            Heard::World | Heard::Not(_) if room == Room::City && !there(&format!("{AT}/{}", room.file())).await => Err(OLDER.into()),
            Heard::World => Ok(format!("{AT}/{}{planet}", room.address())),
            // The city needs no world on the chain.
            Heard::Not(_) if room == Room::City => Ok(format!("{AT}/{}", room.address())),
            Heard::Not(why) => Err(why),
            Heard::Nothing => Err("the game’s page does not answer".into()),
            Heard::Other => Err(OLDER.into()),
        }
    }
}

impl Page {
    /// Serves the pages for the owner's phone under an address of the private network, or ends that.
    pub async fn away(&self, address: Option<&str>) -> Result<(), String> {
        let mut child = self.away.lock().await;
        if let Some(mut old) = child.take() {
            let _ = old.kill().await;
        }
        let Some(address) = address else { return Ok(()) };
        let failed = "the page for your phone does not open";
        let mut new = parts::command(&self.program)
            .args(["page", "--with-app", "--away", address])
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .kill_on_drop(true)
            .spawn()
            .map_err(|e| format!("{failed}: {e}"))?;
        let end = Instant::now() + PATIENCE;
        while Instant::now() < end {
            sleep(Duration::from_millis(200)).await;
            let there = std::net::TcpStream::connect(AWAY).is_ok();
            if new.try_wait().is_ok_and(|is| is.is_some()) {
                let said = new.wait_with_output().await.map(|o| String::from_utf8_lossy(&o.stderr).into_owned()).unwrap_or_default();
                return Err(said.trim().lines().last().unwrap_or(failed).trim_start_matches("dukat-wallet: ").into());
            }
            if there {
                *child = Some(new);
                return Ok(());
            }
        }
        Err(failed.into())
    }
}

/// Straight to this computer, whatever proxy the desktop has set. The first answer about the world can take ten seconds.
fn agent() -> ureq::Agent {
    ureq::Agent::config_builder().timeout_global(Some(Duration::from_secs(30))).http_status_as_error(false).proxy(None).build().into()
}

async fn there(url: &str) -> bool {
    let url = url.to_string();
    tokio::task::spawn_blocking(move || agent().get(url).call().is_ok_and(|res| res.status() == 200)).await.unwrap_or(false)
}

async fn ask(at: &str) -> Heard {
    let url = format!("{at}/api/realm");
    tokio::task::spawn_blocking(move || {
        let mut res = match agent().get(url).call() {
            Ok(res) => res,
            Err(ureq::Error::ConnectionFailed | ureq::Error::Io(_)) => return Heard::Nothing,
            Err(_) => return Heard::Other,
        };
        let body: serde_json::Value = res.body_mut().read_to_string().ok().and_then(|text| serde_json::from_str(&text).ok()).unwrap_or_default();
        match body["error"].as_str() {
            Some(why) => Heard::Not(why.into()),
            None if body["seed"].is_string() => Heard::World,
            None => Heard::Other,
        }
    })
    .await
    .unwrap_or(Heard::Other)
}

fn browse(url: &str) -> Result<(), String> {
    let mut child = parts::command(BROWSER[0])
        .args(&BROWSER[1..])
        .arg(url)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| format!("your browser does not open. Open {url} in it yourself"))?;
    // It can last as long as the browser does.
    tokio::spawn(async move { child.wait().await });
    Ok(())
}

/// The program that opens an address in the person's own browser.
const BROWSER: &[&str] = if cfg!(windows) {
    &["rundll32", "url.dll,FileProtocolHandler"]
} else if cfg!(target_os = "macos") {
    &["open"]
} else {
    &["xdg-open"]
};

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        io::{Read, Write},
        net::TcpListener,
    };

    /// Answers once.
    fn pretend(status: &'static str, body: &'static str) -> String {
        let door = TcpListener::bind("127.0.0.1:0").unwrap();
        let at = format!("http://{}", door.local_addr().unwrap());
        std::thread::spawn(move || {
            let (mut c, _) = door.accept().unwrap();
            let _ = c.read(&mut [0; 2048]);
            write!(c, "HTTP/1.1 {status}\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}", body.len()).unwrap();
        });
        at
    }

    #[tokio::test]
    async fn it_knows_who_answers() {
        assert_eq!(ask(&pretend("200 OK", r#"{"seed":"Pip"}"#)).await, Heard::World);
        assert_eq!(ask(&pretend("400 Bad Request", r#"{"error":"no big world"}"#)).await, Heard::Not("no big world".into()));
        assert_eq!(ask(&pretend("404 Not Found", "404 page not found")).await, Heard::Other);
        assert_eq!(ask("http://127.0.0.1:1").await, Heard::Nothing);
        assert!(there(&pretend("200 OK", "")).await);
        assert!(!there(&pretend("404 Not Found", "")).await);
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn the_phones_page_says_why_it_cannot_open() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempfile::tempdir().unwrap();
        let at = dir.path().join("dukat-wallet");
        let run = "#!/bin/bash\n[ \"$*\" = 'page --with-app --away https://x.ts.net' ] && echo 'dukat-wallet: 127.0.0.1:8122 is taken' >&2\nexit 1\n";
        std::fs::write(&at, run).unwrap();
        std::fs::set_permissions(&at, std::fs::Permissions::from_mode(0o755)).unwrap();
        let page = Page::new(at, dir.path().into());
        assert_eq!(page.away(Some("https://x.ts.net")).await.unwrap_err(), "127.0.0.1:8122 is taken");
        assert_eq!(page.away(None).await, Ok(()));
    }

    #[test]
    fn the_drawn_world_is_there_only_if_the_package_has_it() {
        let folder = tempfile::tempdir().unwrap();
        assert!(!Page::new("dukat-wallet".into(), folder.path().into()).is_drawn());
        std::fs::write(folder.path().join("index.html"), "").unwrap();
        assert!(Page::new("dukat-wallet".into(), folder.path().into()).is_drawn());
    }
}
