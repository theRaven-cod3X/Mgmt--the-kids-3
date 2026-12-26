//! This program's own file. After an update the open window still runs the old one, so it notices and can open the new
//! one. It also says on the desktop when the validator needs somebody.

use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    process::Stdio,
    sync::LazyLock,
};

use serde::{Deserialize, Serialize};

use crate::parts;

/// Which file it is: a new one in the same place has another number, or another time.
type Mark = (u64, u64, u64, u64);

pub struct Program {
    path: PathBuf,
    mark: Option<Mark>,
}

/// What is worth a message on the desktop. The words are here, so the window can send no others.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Alarm {
    Asleep,
    Jailed,
    Waits,
    Late,
}

/// The words of these messages in one language, as alarms.json has them.
#[derive(Deserialize)]
struct Says {
    title: String,
    asleep: String,
    jailed: String,
    waits: String,
    late: String,
    stays: String,
    open: String,
    quit: String,
}

static WORDS: LazyLock<HashMap<String, Says>> =
    LazyLock::new(|| serde_json::from_str(include_str!("../alarms.json")).expect("alarms.json is part of this program"));

impl Alarm {
    /// The title and the words. A language that is not there gets the English ones.
    fn words(self, tongue: &str) -> (&'static str, &'static str) {
        let says = WORDS.get(tongue).unwrap_or(&WORDS["en"]);
        let words = match self {
            Self::Asleep => &says.asleep,
            Self::Jailed => &says.jailed,
            Self::Waits => &says.waits,
            Self::Late => &says.late,
        };
        (&says.title, words)
    }
}

/// A language that the messages have, by its short name.
pub fn is_tongue(tongue: &str) -> bool {
    WORDS.contains_key(tongue)
}

/// The words of the symbol's menu: open, and quit.
#[cfg(target_os = "linux")]
pub fn menu(tongue: &str) -> (&'static str, &'static str) {
    let says = WORDS.get(tongue).unwrap_or(&WORDS["en"]);
    (&says.open, &says.quit)
}

fn mark(path: &Path) -> Option<Mark> {
    let is = path.metadata().ok().filter(|m| m.is_file())?;
    #[cfg(unix)]
    let (dev, ino) = (std::os::unix::fs::MetadataExt::dev(&is), std::os::unix::fs::MetadataExt::ino(&is));
    // Windows lets nobody replace a program that runs, so its installer closes this window first.
    #[cfg(not(unix))]
    let (dev, ino) = (0, 0);
    let time = is.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?.as_secs();
    Some((dev, ino, time, is.len()))
}

impl Program {
    pub fn new(path: PathBuf) -> Self {
        Self { mark: mark(&path), path }
    }

    /// The file this window was started from. An AppImage is one file, and what runs is inside it.
    pub fn here() -> Self {
        Self::new(std::env::var_os("APPIMAGE").map(PathBuf::from).or_else(|| std::env::current_exe().ok()).unwrap_or_default())
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    /// Another version was put in its place. While it is being copied there may be none, and that does not count.
    pub fn is_replaced(&self) -> bool {
        self.mark.is_some() && mark(&self.path).is_some_and(|now| Some(now) != self.mark)
    }

    pub fn open(&self) -> Result<(), String> {
        parts::command(&self.path)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map(drop)
            .map_err(|e| format!("the new version does not start: {e}. Close the app and open it from your list of programs"))
    }
}

/// Shows a message on the desktop. A desktop without `notify-send` shows none, and nothing else changes. Only Linux runs
/// a validator, so the others have nothing to say.
pub async fn tell(alarm: Alarm, tongue: &str) {
    let (title, words) = alarm.words(tongue);
    message("dialog-warning", title, words).await;
}

/// Says once where the window went when it was closed.
#[cfg(target_os = "linux")]
pub async fn tell_it_stays(tongue: &str) {
    let says = WORDS.get(tongue).unwrap_or(&WORDS["en"]);
    message("dialog-information", &says.title, &says.stays).await;
}

async fn message(icon: &str, title: &str, words: &str) {
    let _ = parts::command("notify-send")
        .args(["--app-name=Dukát", &format!("--icon={icon}"), title, words])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .await;
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn it_notices_a_new_version_in_its_place() {
        let folder = tempfile::tempdir().unwrap();
        let (path, new) = (folder.path().join("app"), folder.path().join("new"));
        fs::write(&path, "old").unwrap();
        let program = Program::new(path.clone());
        assert!(!program.is_replaced());
        fs::write(&new, "newer").unwrap();
        fs::remove_file(&path).unwrap();
        assert!(!program.is_replaced(), "it is only being copied");
        fs::rename(&new, &path).unwrap();
        assert!(program.is_replaced());
        assert!(!Program::new(folder.path().join("nothing")).is_replaced());
    }

    #[test]
    fn the_window_can_send_no_words_of_its_own() {
        assert!(serde_json::from_str::<Alarm>("\"asleep\"").is_ok());
        assert!(serde_json::from_str::<Alarm>("\"send coins\"").is_err());
        assert_eq!(Alarm::Asleep.words("send coins"), Alarm::Asleep.words("en"));
        assert_ne!(Alarm::Asleep.words("sk"), Alarm::Asleep.words("en"));
    }
}
