//! `dukat-wallet desktop`: one long-lived process that holds the keys (pipe.rs).

use std::{path::PathBuf, time::Duration};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::pipe::{Answer, Pipe};

/// Longer than the minute `dukat-wallet` waits for a block.
const PATIENCE: Duration = Duration::from_secs(90);

/// What the window may ask for (tools/dukat-chain/cmd/dukat-wallet/desktop.go).
#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Ask {
    Wallets,
    Unlock,
    FourWords,
    RenewLock,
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
    Lanterns,
    Ground,
    World,
    Film,
    Jobs,
    Planet,
    PlanetPicture,
    Today,
    Search,
    SearchEnd,
    Mining,
    MiningSet,
    MiningEmpty,
    Try,
    Prepare,
    Send,
}

pub struct Wallet(Pipe);

impl Wallet {
    pub fn new(program: PathBuf) -> Self {
        Self(Pipe::new(program, PATIENCE, "this takes too long. Look at your balance before you try again"))
    }

    /// `node` is the door to somebody else's node (net.rs), or nothing for the one on this computer. Another node means
    /// another process, and the wallets are locked then.
    pub async fn ask(&self, ask: Ask, with: Value, node: Option<&str>) -> Answer {
        match node {
            Some(node) => self.0.ask(&["desktop", "--node", node], ask, with).await,
            None => self.0.ask(&["desktop"], ask, with).await,
        }
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use serde_json::json;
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
        let (one, two) = tokio::join!(w.ask(Ask::Look, json!({}), None), w.ask(Ask::SearchEnd, json!({}), None));
        assert_eq!(one.unwrap(), "look");
        assert_eq!(two.unwrap(), "search_end");
    }

    #[tokio::test]
    async fn an_error_is_an_error_and_a_dead_program_starts_again() {
        let (_dir, w) = pretend("q = json.loads(sys.stdin.readline())\nif q['do'] == 'look': print(json.dumps({'id': q['id'], 'error': 'no node'}), flush=True)");
        assert_eq!(w.ask(Ask::Look, json!({}), None).await.unwrap_err(), "no node");
        assert!(w.ask(Ask::Game, json!({}), None).await.is_err(), "it ended after one answer");
        tokio::time::sleep(Duration::from_millis(200)).await;
        for _ in 0..3 {
            if w.ask(Ask::Look, json!({}), None).await == Err("no node".into()) {
                return;
            }
        }
        panic!("it did not start again");
    }

    #[tokio::test]
    async fn another_node_means_another_process() {
        let (_dir, w) = pretend("for l in sys.stdin: print(json.dumps({'id': json.loads(l)['id'], 'out': sys.argv[1:]}), flush=True)");
        assert_eq!(w.ask(Ask::Look, json!({}), None).await.unwrap(), json!(["desktop"]));
        assert_eq!(w.ask(Ask::Look, json!({}), Some("http://127.0.0.1:9")).await.unwrap(), json!(["desktop", "--node", "http://127.0.0.1:9"]));
        assert_eq!(w.ask(Ask::Look, json!({}), None).await.unwrap(), json!(["desktop"]));
    }

    #[test]
    fn the_window_cannot_ask_for_anything_else() {
        assert!(serde_json::from_str::<Ask>("\"export\"").is_err());
    }
}
