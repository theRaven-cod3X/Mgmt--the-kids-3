//! `dukat-wallet phone`: a page on this computer's Tailscale address that shows a phone how the validator is doing. It
//! signs and changes nothing. The page is open while its program runs, and that ends with this window.

use std::{path::PathBuf, process::Stdio, sync::Arc, time::Duration};

use serde::{Deserialize, Serialize};
use tokio::{
    io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader},
    process::{Child, ChildStdin},
    sync::{watch, Mutex},
    time::timeout,
};

use crate::parts;

/// The page listens within a moment, or says why it cannot.
const SOON: Duration = Duration::from_secs(10);

#[derive(Debug, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Turn {
    Open,
    /// The code before this one works no more.
    NewCode,
    Close,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Look {
    open: bool,
    url: String,
    /// Eight digits that let one phone in, or nothing once one has used them.
    code: Option<String>,
    until: i64,
    /// How many phones came in since the page opened.
    came: u32,
}

/// One line of the program.
#[derive(Deserialize)]
#[serde(untagged)]
enum Line {
    Code { url: String, code: String, until: i64 },
    Joined { joined: bool },
}

struct Live {
    input: ChildStdin,
    child: Child,
    look: watch::Receiver<Look>,
    wrong: Arc<Mutex<String>>,
}

pub struct Phone {
    program: PathBuf,
    live: Mutex<Option<Live>>,
}

impl Phone {
    pub fn new(program: PathBuf) -> Self {
        Self { program, live: Mutex::new(None) }
    }

    /// How the page stands. `turn` changes it first.
    pub async fn look(&self, turn: Option<Turn>) -> Result<Look, String> {
        let mut live = self.live.lock().await;
        if live.as_ref().is_some_and(|l| !l.look.borrow().open) {
            *live = None;
        }
        match turn {
            Some(Turn::Open) if live.is_none() => *live = Some(self.open().await?),
            Some(Turn::NewCode) => {
                if let Some(l) = live.as_mut() {
                    l.look.mark_unchanged();
                    l.input.write_all(b"\n").await.map_err(|e| format!("the page for the phone does not answer: {e}"))?;
                    let _ = timeout(SOON, l.look.changed()).await;
                }
            }
            Some(Turn::Close) => {
                if let Some(Live { input, mut child, .. }) = live.take() {
                    drop(input);
                    if timeout(SOON, child.wait()).await.is_err() {
                        let _ = child.kill().await;
                    }
                }
            }
            _ => {}
        }
        Ok(live.as_ref().map(|l| l.look.borrow().clone()).unwrap_or_default())
    }

    async fn open(&self) -> Result<Live, String> {
        let failed = "the page for the phone does not open";
        let mut child = parts::command(&self.program)
            .args(["phone", "--with-app"])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true)
            .spawn()
            .map_err(|e| format!("{failed}: {e}"))?;
        let input = child.stdin.take().ok_or(failed)?;
        let (output, errors) = child.stdout.take().zip(child.stderr.take()).ok_or(failed)?;
        let (tell, look) = watch::channel(Look { open: true, ..Default::default() });
        let wrong = Arc::new(Mutex::new(String::new()));
        let into = wrong.clone();
        tokio::spawn(async move {
            let mut lines = BufReader::new(output).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                match serde_json::from_str(&line) {
                    Ok(Line::Code { url, code, until }) => tell.send_modify(|l| (l.url, l.code, l.until) = (url, Some(code), until)),
                    Ok(Line::Joined { joined: true }) => tell.send_modify(|l| (l.code, l.came) = (None, l.came + 1)),
                    _ => {}
                }
            }
            let mut why = String::new();
            let _ = BufReader::new(errors).read_to_string(&mut why).await;
            *into.lock().await = why;
            tell.send_modify(|l| l.open = false);
        });
        let mut live = Live { input, child, look, wrong };
        let _ = timeout(SOON, live.look.changed()).await;
        if live.look.borrow().open && live.look.borrow().code.is_some() {
            return Ok(live);
        }
        let why = live.wrong.lock().await;
        Err(why.trim().lines().last().unwrap_or(failed).trim_start_matches("dukat-wallet: ").to_string())
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;
    use tokio::time::sleep;

    fn pretend(run: &str) -> (tempfile::TempDir, Phone) {
        let dir = tempfile::tempdir().unwrap();
        let at = dir.path().join("dukat-wallet");
        std::fs::write(&at, format!("#!/bin/bash\n[ \"$*\" = 'phone --with-app' ] || exit 2\necho $$ > {}/pid\n{run}\n", dir.path().display())).unwrap();
        std::fs::set_permissions(&at, std::fs::Permissions::from_mode(0o755)).unwrap();
        (dir, Phone::new(at))
    }
    fn runs(dir: &tempfile::TempDir) -> bool {
        let pid = std::fs::read_to_string(dir.path().join("pid")).unwrap();
        std::fs::read_to_string(format!("/proc/{}/stat", pid.trim())).is_ok_and(|s| !s.contains(") Z "))
    }
    const PAGE: &str = r#"n=0; say() { n=$((n+1)); echo "{\"url\":\"http://100.64.0.1:8120\",\"code\":\"0000000$n\",\"until\":9}"; }
say; while read -r _; do say; [ $n = 2 ] && { sleep 0.2; echo '{"joined":true}'; }; done"#;

    #[tokio::test]
    async fn it_shows_the_code_gives_a_new_one_and_closes() {
        let (dir, p) = pretend(PAGE);
        assert_eq!(p.look(None).await.unwrap(), Look::default(), "looking opens nothing");
        let l = p.look(Some(Turn::Open)).await.unwrap();
        assert_eq!((l.open, l.url.as_str(), l.code.as_deref(), l.came), (true, "http://100.64.0.1:8120", Some("00000001"), 0));
        assert_eq!(p.look(Some(Turn::Open)).await.unwrap(), l, "a second press changes nothing");
        assert_eq!(p.look(Some(Turn::NewCode)).await.unwrap().code.as_deref(), Some("00000002"));
        sleep(Duration::from_millis(500)).await;
        let l = p.look(None).await.unwrap();
        assert_eq!((l.code, l.came), (None, 1), "a used code is gone");
        assert!(runs(&dir));
        assert_eq!(p.look(Some(Turn::Close)).await.unwrap(), Look::default());
        assert!(!runs(&dir));
    }

    #[tokio::test]
    async fn it_says_why_it_cannot_open_and_ends_with_the_app() {
        let (_dir, p) = pretend("echo 'dukat-wallet: this computer is not in a Tailscale network now' >&2; exit 1");
        assert_eq!(p.look(Some(Turn::Open)).await.unwrap_err(), "this computer is not in a Tailscale network now");
        assert!(!p.look(None).await.unwrap().open);

        let (dir, p) = pretend(PAGE);
        p.look(Some(Turn::Open)).await.unwrap();
        drop(p);
        sleep(Duration::from_millis(300)).await;
        assert!(!runs(&dir));
    }
}
