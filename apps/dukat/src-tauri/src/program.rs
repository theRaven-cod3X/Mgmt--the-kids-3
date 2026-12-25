//! This program's own file. After an update the open window still runs the old one, so it notices and can open the new
//! one. It also says on the desktop when the validator needs somebody.

use std::{
    os::unix::fs::MetadataExt,
    path::{Path, PathBuf},
    process::Stdio,
};

use serde::Deserialize;

use crate::parts;

/// Which file it is: a new one in the same place has another number, or another time.
type Mark = (u64, u64, i64, u64);

pub struct Program {
    path: PathBuf,
    mark: Option<Mark>,
}

/// What is worth a message on the desktop. The words are here, so the window can send no others.
#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Alarm {
    Asleep,
    Jailed,
    Waits,
    Late,
}

/// The language of the window.
#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Tongue {
    En,
    Sk,
    Cs,
}

impl Tongue {
    fn title(self) -> &'static str {
        match self {
            Self::En => "Dukát · test coins",
            Self::Sk => "Dukát · testovacie mince",
            Self::Cs => "Dukát · testovací mince",
        }
    }
}

impl Alarm {
    fn words(self, tongue: Tongue) -> &'static str {
        match (self, tongue) {
            (Self::Asleep, Tongue::En) => "Your node stands still. Open the app to start it again.",
            (Self::Asleep, Tongue::Sk) => "Tvoj uzol stojí. Otvor aplikáciu a znova ho spusti.",
            (Self::Asleep, Tongue::Cs) => "Tvůj uzel stojí. Otevři aplikaci a znovu ho spusť.",
            (Self::Jailed, Tongue::En) => "The chain counts without your validator now. Open the app to bring it back.",
            (Self::Jailed, Tongue::Sk) => "Reťazec teraz ráta bez tvojho validátora. Otvor aplikáciu a vráť ho.",
            (Self::Jailed, Tongue::Cs) => "Řetězec teď počítá bez tvého validátoru. Otevři aplikaci a vrať ho.",
            (Self::Waits, Tongue::En) => "Your chain waits for its new version. Open the app to go on.",
            (Self::Waits, Tongue::Sk) => "Tvoj reťazec čaká na novú verziu. Otvor aplikáciu a pokračuj.",
            (Self::Waits, Tongue::Cs) => "Tvůj řetězec čeká na novou verzi. Otevři aplikaci a pokračuj.",
            (Self::Late, Tongue::En) => "No new block for more than a minute. Perhaps another validator is away.",
            (Self::Late, Tongue::Sk) => "Už viac ako minútu neprišiel nový blok. Možno je preč iný validátor.",
            (Self::Late, Tongue::Cs) => "Už víc než minutu nepřišel nový blok. Možná je pryč jiný validátor.",
        }
    }
}

fn mark(path: &Path) -> Option<Mark> {
    let is = path.metadata().ok().filter(|m| m.is_file())?;
    Some((is.dev(), is.ino(), is.mtime(), is.len()))
}

impl Program {
    pub fn new(path: PathBuf) -> Self {
        Self { mark: mark(&path), path }
    }

    /// The file this window was started from. An AppImage is one file, and what runs is inside it.
    pub fn here() -> Self {
        Self::new(std::env::var_os("APPIMAGE").map(PathBuf::from).or_else(|| std::env::current_exe().ok()).unwrap_or_default())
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

/// Shows a message on the desktop. A desktop without `notify-send` shows none, and nothing else changes.
pub async fn tell(alarm: Alarm, tongue: Tongue) {
    let _ = parts::command("notify-send")
        .args(["--app-name=Dukát", "--icon=dialog-warning", tongue.title(), alarm.words(tongue)])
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
    }
}
