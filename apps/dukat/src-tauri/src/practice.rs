//! `dukat-wallet practice`: ten made-up members of a practice chain, who vote beside the person. They work while this
//! window is open and end with it. Their keys are test keys in a folder of their own, never a person's wallet.

use std::{collections::VecDeque, path::PathBuf, process::Stdio, sync::Arc};

use serde::Serialize;
use serde_json::Value;
use tokio::{
    io::{AsyncBufReadExt, BufReader},
    process::{Child, ChildStdin},
    sync::Mutex,
};

use crate::parts;

/// How many lines of what they did the window can show.
const SAID: usize = 40;
/// The members' program ends when the shell's input closes, however the app stops. Its output closes when it ends.
const HOLD: &str = r#""$0" practice run </dev/null 2>&1 & exec >/dev/null 2>&1; cat; kill $!"#;

#[derive(Default)]
struct Said {
    lines: VecDeque<String>,
    ended: bool,
}

struct Live {
    _input: ChildStdin,
    child: Child,
    said: Arc<Mutex<Said>>,
}

pub struct Practice {
    program: PathBuf,
    live: Mutex<Option<Live>>,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Crowd {
    /// Name, character and address of each, or nothing before they were made.
    members: Value,
    at_work: bool,
    /// What they did, the newest first.
    said: Vec<String>,
}

impl Practice {
    pub fn new(program: PathBuf) -> Self {
        Self { program, live: Mutex::new(None) }
    }

    /// Makes those that are not there yet, and gives all their addresses.
    pub async fn make(&self) -> Result<Vec<String>, String> {
        Ok(self.ask(&["make"]).await?.split_whitespace().map(str::to_string).collect())
    }

    /// Who they are and what they do. `work` starts or stops them first.
    pub async fn crowd(&self, work: Option<bool>) -> Result<Crowd, String> {
        let mut live = self.live.lock().await;
        let ended = match &*live {
            Some(l) => l.said.lock().await.ended,
            None => true,
        };
        match work {
            Some(true) if ended => *live = Some(self.start()?),
            Some(false) => {
                if let Some(Live { _input, mut child, .. }) = live.take() {
                    drop(_input);
                    let _ = child.wait().await;
                }
            }
            _ => {}
        }
        let members = self.ask(&["list", "--json"]).await.ok().and_then(|text| serde_json::from_str(&text).ok()).unwrap_or(Value::Array(vec![]));
        let (at_work, said) = match &*live {
            Some(l) => {
                let said = l.said.lock().await;
                (!said.ended, said.lines.iter().rev().cloned().collect())
            }
            None => (false, vec![]),
        };
        Ok(Crowd { members, at_work, said })
    }

    async fn ask(&self, what: &[&str]) -> Result<String, String> {
        let out = parts::command(&self.program).arg("practice").args(what).stdin(Stdio::null()).output().await.map_err(|e| format!("the wallet program does not start: {e}"))?;
        if out.status.success() {
            return Ok(String::from_utf8_lossy(&out.stdout).into_owned());
        }
        let why = String::from_utf8_lossy(&out.stderr);
        Err(why.trim().lines().last().unwrap_or("the practice members could not be made").trim_start_matches("dukat-wallet: ").to_string())
    }

    fn start(&self) -> Result<Live, String> {
        let failed = "the practice members do not start";
        let mut child = parts::command("sh")
            .args(["-c", HOLD])
            .arg(&self.program)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| format!("{failed}: {e}"))?;
        let (input, output) = child.stdin.take().zip(child.stdout.take()).ok_or(failed)?;
        let said = Arc::new(Mutex::new(Said::default()));
        let into = said.clone();
        tokio::spawn(async move {
            let mut lines = BufReader::new(output).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                let mut said = into.lock().await;
                said.lines.push_back(line);
                if said.lines.len() > SAID {
                    said.lines.pop_front();
                }
            }
            into.lock().await.ended = true;
        });
        Ok(Live { _input: input, child, said })
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::{os::unix::fs::PermissionsExt, time::Duration};
    use tokio::time::sleep;

    fn pretend(run: &str) -> (tempfile::TempDir, Practice) {
        let dir = tempfile::tempdir().unwrap();
        let at = dir.path().join("dukat-wallet");
        let text = format!(
            "#!/bin/bash\ncase $2 in\nmake) echo dukat1a dukat1b ;;\nlist) echo '[{{\"name\":\"alma\"}}]' ;;\nrun) echo $$ > {}/pid; {run} ;;\nesac\n",
            dir.path().display()
        );
        std::fs::write(&at, text).unwrap();
        std::fs::set_permissions(&at, std::fs::Permissions::from_mode(0o755)).unwrap();
        (dir, Practice::new(at))
    }

    #[tokio::test]
    async fn they_work_until_they_are_told_to_stop() {
        let (dir, p) = pretend("echo alma votes yes; exec sleep 60");
        assert_eq!(p.make().await.unwrap(), ["dukat1a", "dukat1b"]);
        assert!(!p.crowd(None).await.unwrap().at_work);
        p.crowd(Some(true)).await.unwrap();
        sleep(Duration::from_millis(400)).await;
        let crowd = p.crowd(Some(true)).await.unwrap();
        assert!(crowd.at_work);
        assert_eq!(crowd.said, ["alma votes yes"], "a second start changes nothing");
        assert_eq!(crowd.members[0]["name"], "alma");
        let pid = std::fs::read_to_string(dir.path().join("pid")).unwrap();
        let runs = || std::fs::read_to_string(format!("/proc/{}/stat", pid.trim())).is_ok_and(|s| !s.contains(") Z "));
        assert!(runs());
        assert!(!p.crowd(Some(false)).await.unwrap().at_work);
        sleep(Duration::from_millis(200)).await;
        assert!(!runs(), "the program ended too");
    }

    #[tokio::test]
    async fn they_end_with_the_app_and_say_so_when_they_stop_alone() {
        let (dir, p) = pretend("exec sleep 60");
        p.crowd(Some(true)).await.unwrap();
        sleep(Duration::from_millis(400)).await;
        let pid = std::fs::read_to_string(dir.path().join("pid")).unwrap();
        drop(p);
        sleep(Duration::from_millis(400)).await;
        assert!(!std::fs::read_to_string(format!("/proc/{}/stat", pid.trim())).is_ok_and(|s| !s.contains(") Z ")));

        let (_dir, p) = pretend("echo they are at work already; exit 1");
        p.crowd(Some(true)).await.unwrap();
        sleep(Duration::from_millis(400)).await;
        let crowd = p.crowd(None).await.unwrap();
        assert!(!crowd.at_work);
        assert_eq!(crowd.said, ["they are at work already"]);
    }
}
