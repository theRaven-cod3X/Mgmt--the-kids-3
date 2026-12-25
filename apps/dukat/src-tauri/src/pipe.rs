//! A program that stays open and answers one JSON object a line, in any order: `dukat-wallet desktop` and `dukat-net`.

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

pub type Answer = Result<Value, String>;
type Waiting = Arc<Mutex<HashMap<u64, oneshot::Sender<Answer>>>>;

struct Live {
    child: Child, // ends with this
    input: ChildStdin,
    waiting: Waiting,
    last: u64,
    args: Vec<String>,
}

pub struct Pipe {
    program: PathBuf,
    /// How long an answer may take, and what is said after that.
    patience: Duration,
    late: &'static str,
    live: Mutex<Option<Live>>,
}

#[derive(Deserialize)]
struct Line {
    id: u64,
    out: Option<Value>,
    error: Option<String>,
}

const GONE: &str = "a program of the app stopped. Try again";

impl Pipe {
    pub fn new(program: PathBuf, patience: Duration, late: &'static str) -> Self {
        Self { program, patience, late, live: Mutex::new(None) }
    }

    /// Asks the program, which runs with these arguments. It is started anew if it ran with others.
    pub async fn ask(&self, args: &[&str], ask: impl Serialize, with: Value) -> Answer {
        let answer = {
            let mut live = self.live.lock().await;
            if live.as_ref().is_none_or(|l| l.args != args) {
                *live = None;
                *live = Some(self.start(args)?);
            }
            let now = live.as_mut().ok_or(GONE)?;
            now.last += 1;
            let (tell, answer) = oneshot::channel();
            now.waiting.lock().await.insert(now.last, tell);
            let mut line = json!({ "id": now.last, "do": ask, "with": with }).to_string();
            line.push('\n');
            // A process that died is started anew by the next question. Its wallets are locked then.
            if now.input.write_all(line.as_bytes()).await.is_err() {
                *live = None;
                return Err(GONE.into());
            }
            answer
        };
        match timeout(self.patience, answer).await {
            Ok(Ok(answer)) => answer,
            Ok(Err(_)) => {
                // Unless the next one runs already.
                let mut live = self.live.lock().await;
                if live.as_mut().is_some_and(|l| !matches!(l.child.try_wait(), Ok(None))) {
                    *live = None;
                }
                Err(GONE.into())
            }
            Err(_) => Err(self.late.into()),
        }
    }

    fn start(&self, args: &[&str]) -> Result<Live, String> {
        let mut child = parts::command(&self.program)
            .args(args)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .spawn()
            .map_err(|e| format!("a program of the app does not start: {e}"))?;
        let (input, output) = child.stdin.take().zip(child.stdout.take()).ok_or(GONE)?;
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
        Ok(Live { child: child, input, waiting, last: 0, args: args.iter().map(|a| a.to_string()).collect() })
    }
}

