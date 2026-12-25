//! `dukat-wallet desktop`: one long-lived process that answers one JSON object a line, in any order.

use std::{collections::HashMap, path::PathBuf, process::Stdio, sync::Arc, time::Duration};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tokio::{
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader},
    process::{Child, ChildStdin},
    sync::{oneshot, Mutex},
    time::timeout,
};

use crate::parts;

/// Longer than the minute `dukat-wallet` waits for a block.
const PATIENCE: Duration = Duration::from_secs(90);

/// What the window may ask for (tools/dukat-chain/cmd/dukat-wallet/desktop.go).
#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Ask {
    Wallets,
    Unlock,
    Lock,
    Words,
    Keep,
    Restore,
    Forget,
    Drop,
    Look,
    Network,
    History,
    Game,
    World,
    Film,
    Search,
    SearchEnd,
    Try,
    Prepare,
    Send,
}

type Answer = Result<Value, String>;
type Waiting = Arc<Mutex<HashMap<u64, oneshot::Sender<Answer>>>>;

struct Live {
    _child: Child, // ends with this
    input: ChildStdin,
    waiting: Waiting,
    last: u64,
}

pub struct Wallet {
    program: PathBuf,
    live: Mutex<Option<Live>>,
}

#[derive(Deserialize)]
struct Line {
    id: u64,
    out: Option<Value>,
    error: Option<String>,
}

fn gone() -> String {
    "the wallet program stopped. Try again".into()
}

impl Wallet {
    pub fn new(program: PathBuf) -> Self {
        Self { program, live: Mutex::new(None) }
    }

    pub async fn ask(&self, ask: Ask, with: Value) -> Answer {
        let answer = {
            let mut live = self.live.lock().await;
            if live.is_none() {
                *live = Some(self.start()?);
            }
            let now = live.as_mut().ok_or_else(gone)?;
            now.last += 1;
            let (tell, answer) = oneshot::channel();
            now.waiting.lock().await.insert(now.last, tell);
            let mut line = json!({ "id": now.last, "do": ask, "with": with }).to_string();
            line.push('\n');
            // A process that died is started anew by the next question. Its wallets are locked then.
            if now.input.write_all(line.as_bytes()).await.is_err() {
                *live = None;
                return Err(gone());
            }
            answer
        };
        match timeout(PATIENCE, answer).await {
            Ok(Ok(answer)) => answer,
            Ok(Err(_)) => {
                *self.live.lock().await = None;
                Err(gone())
            }
            Err(_) => Err("this takes too long. Look at your balance before you try again".into()),
        }
    }

    fn start(&self) -> Result<Live, String> {
        let mut child = parts::command(&self.program)
            .arg("desktop")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .spawn()
            .map_err(|e| format!("the wallet program does not start: {e}"))?;
        let (input, output) = child.stdin.take().zip(child.stdout.take()).ok_or_else(gone)?;
        let waiting = Waiting::default();
        let who = waiting.clone();
        tokio::spawn(async move {
            let mut lines = BufReader::new(output).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                let Ok(line) = serde_json::from_str::<Line>(&line) else { continue };
                if let Some(tell) = who.lock().await.remove(&line.id) {
                    let _ = tell.send(line.error.map_or(Ok(line.out.unwrap_or_default()), Err));
                }
            }
            who.lock().await.clear(); // whoever still waits hears that it is gone
        });
        Ok(Live { _child: child, input, waiting, last: 0 })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;

    fn pretend(script: &str) -> (tempfile::TempDir, Wallet) {
        let dir = tempfile::tempdir().unwrap();
        let at = dir.path().join("dukat-wallet");
        std::fs::write(&at, format!("#!/usr/bin/env python3\nimport json, sys\n{script}")).unwrap();
        std::fs::set_permissions(&at, std::fs::Permissions::from_mode(0o755)).unwrap();
        (dir, Wallet::new(at))
    }

    #[tokio::test]
    async fn answers_find_their_question_in_any_order() {
        let (_dir, w) = pretend(
            "a = [json.loads(sys.stdin.readline()) for _ in range(2)]\nfor q in reversed(a): print(json.dumps({'id': q['id'], 'out': q['do']}), flush=True)\nsys.stdin.read()",
        );
        let (one, two) = tokio::join!(w.ask(Ask::Look, json!({})), w.ask(Ask::SearchEnd, json!({})));
        assert_eq!(one.unwrap(), "look");
        assert_eq!(two.unwrap(), "search_end");
    }

    #[tokio::test]
    async fn an_error_is_an_error_and_a_dead_program_starts_again() {
        let (_dir, w) = pretend("q = json.loads(sys.stdin.readline())\nif q['do'] == 'look': print(json.dumps({'id': q['id'], 'error': 'no node'}), flush=True)");
        assert_eq!(w.ask(Ask::Look, json!({})).await.unwrap_err(), "no node");
        assert!(w.ask(Ask::Game, json!({})).await.is_err(), "it ended after one answer");
        tokio::time::sleep(Duration::from_millis(200)).await;
        for _ in 0..3 {
            if w.ask(Ask::Look, json!({})).await == Err("no node".into()) {
                return;
            }
        }
        panic!("it did not start again");
    }

    #[test]
    fn the_window_cannot_ask_for_anything_else() {
        assert!(serde_json::from_str::<Ask>("\"export\"").is_err());
    }
}
