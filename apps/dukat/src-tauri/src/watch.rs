//! Looks after the validator while the window is closed or hidden. A timer of this user starts this program once a minute with
//! `--watch`. It then opens no window: it looks at the node, says on the desktop when somebody is needed, and ends.

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::{
    node::Node,
    parts,
    program::{self, Alarm},
};

pub const FLAG: &str = "--watch";
const NAME: &str = "dukat-watch";
/// How many looks in a row must find the same before it is said. A backup or a new start of the node is over by then.
const LOOKS: u32 = 3;

/// What the last looks found.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
struct Seen {
    alarm: Alarm,
    times: u32,
}

/// Goes on from what was seen before, and tells whether it is time to say something. Each trouble is said once.
fn go_on(before: Option<Seen>, now: Option<Alarm>) -> (Option<Seen>, bool) {
    let Some(alarm) = now else { return (None, false) };
    let times = before.filter(|b| b.alarm == alarm).map_or(1, |b| b.times.saturating_add(1));
    (Some(Seen { alarm, times: times.min(LOOKS + 1) }), times == LOOKS)
}

/// One look, for the timer.
pub async fn look(home: PathBuf, tongue: &str) {
    if is_open() && !is_hidden() {
        return; // the window says it itself
    }
    let Ok(found) = parts::find(None) else { return };
    let node = Node::new(found.join(parts::SCRIPT), home.clone(), home.clone());
    let kept = home.join(".local/share/dukat-laptop/watch.json");
    let before = std::fs::read(&kept).ok().and_then(|b| serde_json::from_slice::<Seen>(&b).ok());
    let (now, say) = go_on(before, node.alarm().await);
    if now != before {
        let _ = match now {
            Some(seen) => serde_json::to_vec(&seen).map_err(Into::into).and_then(|b| std::fs::write(&kept, b)),
            None => std::fs::remove_file(&kept),
        };
    }
    if let (true, Some(seen)) = (say, now) {
        program::tell(seen.alarm, tongue).await;
    }
}

/// The app runs without a window that anybody sees. The page in it hardly works then, so this look does it.
fn is_hidden() -> bool {
    #[cfg(target_os = "linux")]
    return crate::stay::is_hidden();
    #[cfg(not(target_os = "linux"))]
    false
}

/// This app runs: another process of the same name, and of this user, that is no look like this one.
fn is_open() -> bool {
    let Ok(all) = std::fs::read_dir("/proc") else { return false };
    let own = std::fs::read_to_string("/proc/self/comm").unwrap_or_default();
    all.flatten().map(|e| e.path()).any(|at| {
        std::fs::read_to_string(at.join("comm")).is_ok_and(|name| name == own)
            && is_mine(&at)
            && std::fs::read(at.join("cmdline")).is_ok_and(|line| !line.is_empty() && !line.split(|b| *b == 0).any(|a| a == FLAG.as_bytes()))
    })
}

#[cfg(unix)]
fn is_mine(at: &Path) -> bool {
    use std::os::unix::fs::MetadataExt;
    matches!((at.metadata(), Path::new("/proc/self").metadata()), (Ok(a), Ok(b)) if a.uid() == b.uid())
}
#[cfg(not(unix))]
fn is_mine(_: &Path) -> bool {
    false
}

/// The two files that systemd reads. The language is that of the window. The timer looks at the clock, so it goes on
/// after the app was replaced, and does nothing when it was taken away.
fn units(program: &Path, tongue: &str) -> [(String, String); 2] {
    let at = program.display().to_string().replace('%', "%%");
    let quoted = at.replace('\\', "\\\\").replace('"', "\\\"").replace('$', "$$");
    [
        (
            format!("{NAME}.service"),
            format!("[Unit]\nDescription=Dukat: one look at the validator on this computer\nConditionPathExists={at}\n\n[Service]\nType=oneshot\nExecStart=\"{quoted}\" {FLAG} {tongue}\nTimeoutStartSec=60\nNice=10\nLogLevelMax=warning\n"),
        ),
        (
            format!("{NAME}.timer"),
            "[Unit]\nDescription=Dukat: a look at the validator every minute\n\n[Timer]\nOnCalendar=minutely\nAccuracySec=15s\n\n[Install]\nWantedBy=timers.target\n".into(),
        ),
    ]
}

/// Lets the timer look, or no longer. Only Linux runs a validator.
pub async fn set(on: bool, home: &Path, program: &Path, tongue: &str) -> Result<(), String> {
    if cfg!(not(target_os = "linux")) {
        return Ok(());
    }
    let dir = home.join(".config/systemd/user");
    let files = units(program, tongue).map(|(name, says)| (dir.join(name), says));
    let there = files.iter().filter(|(at, _)| at.is_file()).count();
    let same = files.iter().all(|(at, says)| std::fs::read_to_string(at).is_ok_and(|is| is == *says));
    let timer = format!("{NAME}.timer");
    let failed = |e: std::io::Error| format!("the timer cannot be written: {e}");
    if on {
        if !same {
            std::fs::create_dir_all(&dir).map_err(failed)?;
            for (at, says) in &files {
                std::fs::write(at, says).map_err(failed)?;
            }
            systemctl(&["daemon-reload"]).await?;
        }
        systemctl(&["enable", "--quiet", "--now", &timer]).await
    } else if there > 0 {
        systemctl(&["disable", "--quiet", "--now", &timer]).await?;
        for (at, _) in files.iter().filter(|(at, _)| at.is_file()) {
            std::fs::remove_file(at).map_err(failed)?;
        }
        systemctl(&["daemon-reload"]).await
    } else {
        Ok(())
    }
}

async fn systemctl(args: &[&str]) -> Result<(), String> {
    let out = parts::command("systemctl").arg("--user").args(args).stdin(std::process::Stdio::null()).output().await;
    match out {
        Ok(out) if out.status.success() => Ok(()),
        _ => Err("systemd starts no timer for this user".into()),
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    #[test]
    fn it_says_each_trouble_once_and_only_when_it_lasts() {
        let mut seen = None;
        let mut look = |now| {
            let (next, say) = go_on(seen, now);
            seen = next;
            say
        };
        let asleep = Some(Alarm::Asleep);
        assert_eq!([asleep, asleep, None, asleep, asleep].map(&mut look), [false; 5], "it came back each time");
        assert_eq!([asleep, asleep, asleep, asleep, asleep].map(&mut look), [true, false, false, false, false]);
        assert_eq!([Some(Alarm::Late); 4].map(&mut look), [false, false, true, false], "another trouble is news");
        assert_eq!([None, asleep, asleep, asleep].map(&mut look), [false, false, false, true]);
    }

    #[test]
    fn a_folder_with_odd_letters_is_one_program() {
        let [(_, service), (_, timer)] = units(Path::new("/home/a b/50%/$x/dukat-desktop"), "sk");
        assert!(service.contains("ExecStart=\"/home/a b/50%%/$$x/dukat-desktop\" --watch sk\n"), "{service}");
        assert!(service.contains("ConditionPathExists=/home/a b/50%%/$x/dukat-desktop\n"));
        assert!(timer.contains("OnCalendar=minutely"));
    }
}
