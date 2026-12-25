//! `dukat-net` (tools/dukat-net): the private way to a chain that another computer runs, or from invited devices to this
//! one's. It runs from the first question on, or from the start if this device already is somebody's guest or host, and
//! ends with this window. It never sees a wallet's key.

use std::{path::PathBuf, time::Duration};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tokio::sync::Mutex;

use crate::pipe::{Answer, Pipe};

/// The way through the network may take 90 seconds, and the first answer another 45.
const PATIENCE: Duration = Duration::from_secs(170);

/// What the window may ask for.
#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Do {
    Look,
    Join,
    Leave,
    Knock,
    Open,
    Close,
    Invite,
    Refuse,
    Allow,
    /// The page for the owner's own phone, where Keplr signs. The command `phone_page` opens it.
    Page,
    PageEnd,
}

pub struct Net {
    pipe: Pipe,
    home: PathBuf,
    /// The door to the host's node, once it is known.
    node: Mutex<Option<String>>,
}

impl Net {
    pub fn new(program: PathBuf, home: PathBuf) -> Self {
        Self { pipe: Pipe::new(program, PATIENCE, "the private network takes too long. Try again"), home: home.join(".dukat-net"), node: Mutex::new(None) }
    }

    fn has(&self, what: &str) -> bool {
        self.home.join(what).is_file()
    }

    /// There is something to come back to after a start.
    pub fn is_used(&self) -> bool {
        self.has("guest.json") || self.has("host.json")
    }

    /// Whose chain this device reads: somebody else's, or nothing for the one on this computer.
    pub async fn node(&self) -> Option<String> {
        if !self.has("guest.json") {
            return None;
        }
        if let Some(node) = self.node.lock().await.clone() {
            return Some(node);
        }
        // A guest never falls back to another chain, so a door that is not there is a door that does not answer.
        let _ = self.ask(Do::Look, json!({})).await;
        Some(self.node.lock().await.clone().unwrap_or_else(|| "http://127.0.0.1:1".into()))
    }

    pub async fn ask(&self, what: Do, with: Value) -> Answer {
        let home = self.home.to_string_lossy();
        let mut is = self.pipe.ask(&["--home", &home], what, with).await?;
        if let Some(about) = is.as_object_mut().filter(|o| o.contains_key("way")) {
            // The door is the app's own business.
            *self.node.lock().await = about.remove("node").and_then(|n| n.as_str().map(Into::into));
            about.insert("system".into(), std::env::consts::OS.into());
            about.insert("node".into(), cfg!(target_os = "linux").into());
        }
        Ok(is)
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;

    #[tokio::test]
    async fn a_guest_reads_the_hosts_chain_and_no_other() {
        let dir = tempfile::tempdir().unwrap();
        let (home, at) = (dir.path().join(".dukat-net"), dir.path().join("dukat-net"));
        std::fs::create_dir(&home).unwrap();
        let say = "#!/usr/bin/env python3\nimport json, sys\nfor l in sys.stdin:\n    q = json.loads(l)\n    print(json.dumps({'id': q['id'], 'out': {'way': 'guest', 'to': 'Lamp', 'node': 'http://127.0.0.1:9'} if q['do'] == 'look' else 'dukat-invite1:x'}), flush=True)";
        std::fs::write(&at, say).unwrap();
        std::fs::set_permissions(&at, std::fs::Permissions::from_mode(0o755)).unwrap();
        let net = Net::new(at, dir.path().into());
        assert!(!net.is_used());
        assert_eq!(net.node().await, None);
        std::fs::write(home.join("guest.json"), "{}").unwrap();
        assert!(net.is_used());
        assert_eq!(net.node().await.as_deref(), Some("http://127.0.0.1:9"));
        let is = net.ask(Do::Look, json!({})).await.unwrap();
        assert_eq!((&is["to"], &is["node"], &is["system"]), (&json!("Lamp"), &json!(true), &json!("linux")));
        assert_eq!(net.ask(Do::Invite, json!({})).await.unwrap(), "dukat-invite1:x");

        let broken = Net::new("/bin/false".into(), dir.path().into());
        assert_eq!(broken.node().await.as_deref(), Some("http://127.0.0.1:1"), "it does not fall back to a node here");
    }

    #[test]
    fn the_window_cannot_ask_for_anything_else() {
        assert!(serde_json::from_str::<Do>("\"key\"").is_err());
    }
}
