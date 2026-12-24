//! The node on this computer. `dukat-laptop` (deploy/dukat-laptop.sh) does the work, so the app and the terminal do
//! exactly the same. Looking needs no script: it reads the chain's folder and asks the node itself.

use std::{
    io::Read,
    path::{Path, PathBuf},
    process::Stdio,
    time::Duration,
};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio::sync::Mutex;

use crate::parts;

const UNIT: &str = "dukat-laptop.service";
const RPC: &str = "http://127.0.0.1:26657";
/// More than any invitation: the first block with its contracts.
const MAX_INVITATION: usize = 32 << 20;

/// Everything the window can have done. Nothing in here deletes a key or a chain.
#[derive(Debug, Deserialize)]
#[serde(tag = "do", rename_all = "snake_case")]
pub enum Task {
    /// Puts the node program in its place, after its checksum was compared.
    Prepare,
    Install { name: String, address: String },
    Start,
    Stop,
    Backup,
    Restore { file: String },
    /// Ends the chain for a new one. The person has typed its name.
    Renew { chain: String },
    Aside,
    Remove,
    Open { address: String },
    Close,
    Card { name: String, wallet: String, address: String },
    /// Takes the text of a card and writes the invitation to the folder for downloads.
    LetIn { card: String },
    Accept { invitation: String },
    NextKey,
    SwapKey,
}

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    /// The node program is here.
    program: bool,
    /// The app brings another version than the one that began this chain.
    newer: bool,
    chain: bool,
    chain_id: Option<String>,
    card: Option<Value>,
    next_card: Option<Value>,
    /// Other computers have this chain too.
    shared: bool,
    /// Where they reach this one.
    open_at: Option<String>,
    let_in: usize,
    running: bool,
    /// The node answers.
    answers: bool,
    height: i64,
    block_time: Option<String>,
    catching_up: bool,
    power: i64,
    connected: i64,
    memory_mb: Option<u64>,
    free_gb: Option<u64>,
}

#[derive(Debug, Serialize)]
pub struct Backup {
    file: String,
    mb: u64,
    /// Seconds since 1970.
    made: u64,
}

/// One finished block, as the window shows it.
#[derive(Debug, PartialEq, Serialize)]
pub struct Block {
    height: i64,
    time: String,
    /// Transactions in it.
    txs: i64,
    /// How many validators signed it.
    signers: usize,
    /// This computer's key signed it.
    signed: bool,
    /// This computer's key proposed it.
    ours: bool,
}
/// The blocks this computer's key made, by their fingerprints.
#[derive(Debug, Default, PartialEq, Serialize)]
pub struct Made {
    /// The newest block that was looked at.
    to: i64,
    /// There were more blocks than one look goes through, so the oldest were left out.
    more: bool,
    blocks: Vec<Print>,
}
#[derive(Debug, PartialEq, Serialize)]
pub struct Print {
    height: i64,
    hash: String,
}
/// How far back one look for one's own blocks goes.
const LOOK_BACK: i64 = 1000;
/// How many blocks the window asks for at once. The node gives no more than 20 in one answer.
const BLOCKS: i64 = 20;

pub struct Node {
    script: PathBuf,
    base: PathBuf,
    downloads: PathBuf,
    /// One change at a time.
    busy: Mutex<()>,
}

impl Node {
    pub fn new(script: PathBuf, home: PathBuf, downloads: PathBuf) -> Self {
        Self { script, base: home.join(".local/share/dukat-laptop"), downloads, busy: Mutex::new(()) }
    }

    /// Something is half done, such as a backup for which the node stands still.
    pub fn is_busy(&self) -> bool {
        self.busy.try_lock().is_err()
    }

    fn chain(&self) -> PathBuf {
        self.base.join("chain")
    }

    pub async fn run(&self, task: Task) -> Result<String, String> {
        let _one = self.busy.try_lock().map_err(|_| "something else is still being done with the node")?;
        match task {
            Task::Prepare => self.script(&["build"], &[]).await,
            Task::Install { name, address } => {
                self.script(&["install", plain_name(&name)?, account(&address)?], &[("CHAIN_ID", &new_chain_id()?)]).await
            }
            Task::Start => self.script(&["start"], &[]).await,
            Task::Stop => self.script(&["stop"], &[]).await,
            Task::Backup => self.script(&["backup"], &[]).await,
            Task::Restore { file } => {
                // Only a name from the list of backups, never a path.
                if file.contains('/') || !file.ends_with(".tar.gz") {
                    return Err("this is not one of the backups".into());
                }
                let at = self.base.join("backups").join(file);
                self.script(&["restore", text(&at)?], &[]).await
            }
            Task::Renew { chain } => {
                if chain_id(&self.chain().join("config/genesis.json")).as_deref() != Some(chain.as_str()) {
                    return Err("this is not the name of your chain. Nothing was changed".into());
                }
                self.script(&["renew"], &[]).await
            }
            Task::Aside => self.script(&["aside"], &[]).await,
            Task::Remove => self.script(&["remove"], &[]).await,
            Task::Open { address } => self.script(&["open", ip(&address)?], &[]).await,
            Task::Close => self.script(&["close"], &[]).await,
            Task::Card { name, wallet, address } => self.script(&["card", plain_name(&name)?, account(&wallet)?, ip(&address)?], &[]).await,
            Task::LetIn { card } => {
                let given: Value = serde_json::from_str(&card).map_err(|_| "this is not a validator's card")?;
                let name = given["name"].as_str().map(file_name).unwrap_or_default();
                let at = free_file(&self.downloads, &format!("dukat-invitation-{name}"));
                let from = self.keep("card", &card).await?;
                let done = self.script(&["let-in", text(&from)?, text(&at)?], &[]).await;
                let _ = tokio::fs::remove_file(&from).await;
                done.map(|_| at.display().to_string())
            }
            Task::Accept { invitation } => {
                if invitation.len() > MAX_INVITATION {
                    return Err("this file is too big for an invitation".into());
                }
                let from = self.keep("invitation", &invitation).await?;
                let done = self.script(&["accept", text(&from)?], &[]).await;
                let _ = tokio::fs::remove_file(&from).await;
                done
            }
            Task::NextKey => self.script(&["next-key"], &[]).await,
            Task::SwapKey => self.script(&["swap-key"], &[]).await,
        }
    }

    /// Writes what the window handed over to a file of this app, for the script to read. It is public data.
    async fn keep(&self, what: &str, content: &str) -> Result<PathBuf, String> {
        let at = self.base.join(format!("given-{what}.json"));
        tokio::fs::write(&at, content).await.map_err(|e| format!("{} cannot be written: {e}", at.display()))?;
        Ok(at)
    }

    async fn script(&self, args: &[&str], settings: &[(&str, &str)]) -> Result<String, String> {
        let out = parts::command("bash")
            .arg(&self.script)
            .args(args)
            .envs(settings.iter().copied())
            .stdin(Stdio::null())
            .output()
            .await
            .map_err(|e| format!("bash does not start: {e}"))?;
        let said = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if out.status.success() {
            return Ok(said);
        }
        Err(why(&said, &String::from_utf8_lossy(&out.stderr)))
    }

    pub async fn logs(&self) -> Result<String, String> {
        self.script(&["logs"], &[]).await
    }

    pub async fn backups(&self) -> Vec<Backup> {
        let Ok(dir) = std::fs::read_dir(self.base.join("backups")) else { return vec![] };
        let mut all: Vec<Backup> = dir
            .flatten()
            .filter_map(|e| {
                let file = e.file_name().into_string().ok().filter(|n| n.ends_with(".tar.gz"))?;
                let about = e.metadata().ok()?;
                let made = about.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?.as_secs();
                Some(Backup { file, mb: about.len().div_ceil(1 << 20), made })
            })
            .collect();
        all.sort_by_key(|b| std::cmp::Reverse(b.made));
        all
    }

    /// The blocks after this one, oldest first, and no more than the newest few. The very last block is left out: its
    /// signatures are complete only once the next one is made.
    pub async fn blocks(&self, after: i64) -> Result<Vec<Block>, String> {
        let silent = "the node does not answer";
        let about = rpc("status").await.ok_or(silent)?;
        let me = about["validator_info"]["address"].as_str().unwrap_or_default().to_string();
        let sync = &about["sync_info"];
        let last = number(&sync["latest_block_height"]) - 1;
        let first = after.max(last - BLOCKS).max(number(&sync["earliest_block_height"]) - 1).max(0) + 1;
        if first > last {
            return Ok(vec![]);
        }
        let heads = rpc(format!("blockchain?minHeight={first}&maxHeight={last}")).await.ok_or(silent)?;
        let commits: Vec<_> = (first..=last).map(|h| tokio::spawn(rpc(format!("commit?height={h}")))).collect();
        let mut all = vec![];
        for (height, commit) in (first..).zip(commits) {
            let commit = commit.await.ok().flatten().ok_or(silent)?;
            all.extend(block(height, &heads, &commit, &me));
        }
        Ok(all)
    }

    pub async fn made(&self, after: i64) -> Result<Made, String> {
        let silent = "the node does not answer";
        let about = rpc("status").await.ok_or(silent)?;
        let me = about["validator_info"]["address"].as_str().unwrap_or_default().to_string();
        let sync = &about["sync_info"];
        let to = number(&sync["latest_block_height"]);
        let first = after.max(number(&sync["earliest_block_height"]) - 1).max(0) + 1;
        let from = first.max(to - LOOK_BACK + 1);
        let mut made = Made { to, more: from > first, blocks: vec![] };
        let mut at = from;
        while at <= to {
            let end = (at + BLOCKS - 1).min(to);
            let heads = rpc(format!("blockchain?minHeight={at}&maxHeight={end}")).await.ok_or(silent)?;
            made.blocks.extend(prints(&heads, &me));
            at = end + 1;
        }
        Ok(made)
    }

    pub async fn addresses(&self) -> Result<Vec<String>, String> {
        let out = run("ip", &["-4", "-o", "addr", "show"]).await.ok_or("this computer does not say which addresses it has")?;
        Ok(private_addresses(&out))
    }

    pub async fn status(&self) -> Status {
        let chain = self.chain();
        let genesis = chain.join("config/genesis.json");
        let mut s = Status {
            program: self.base.join("bin/dukatd").is_file(),
            chain: genesis.is_file() && chain.join("program.sha256").is_file(),
            card: read_json(&chain.join("card.json")),
            next_card: read_json(&self.base.join("next/card.json")),
            shared: chain.join("shared").exists(),
            ..Default::default()
        };
        if s.chain {
            s.chain_id = chain_id(&genesis);
            let config = std::fs::read_to_string(chain.join("config/config.toml")).unwrap_or_default();
            s.open_at = p2p(&config, "external_address").filter(|a| !a.is_empty());
            s.let_in = p2p(&config, "persistent_peers").map_or(0, |p| p.split(',').filter(|x| !x.is_empty()).count());
            let brought = self.script.parent().and_then(|d| std::fs::read_to_string(d.join("../tools/dukat-chain/dukatd.sha256")).ok());
            let began = std::fs::read_to_string(chain.join("program.sha256")).ok();
            s.newer = brought.zip(began).is_some_and(|(a, b)| a.split_whitespace().next() != b.split_whitespace().next());
        }
        let folder = self.base.parent().unwrap_or(Path::new("/"));
        if let Some(free) = run("df", &["--output=avail", "-k", &folder.to_string_lossy()]).await {
            s.free_gb = free.lines().last().and_then(|l| l.trim().parse::<u64>().ok()).map(|kb| kb >> 20);
        }
        s.running = run("systemctl", &["--user", "is-active", "--quiet", UNIT]).await.is_some();
        if !s.running {
            return s;
        }
        s.memory_mb = run("systemctl", &["--user", "show", "-p", "MemoryCurrent", "--value", UNIT]).await.and_then(|m| m.trim().parse::<u64>().ok()).map(|b| b >> 20);
        let (about, net) = tokio::join!(rpc("status"), rpc("net_info"));
        if let Some(about) = about {
            let sync = &about["sync_info"];
            s.answers = true;
            s.height = number(&sync["latest_block_height"]);
            s.block_time = sync["latest_block_time"].as_str().map(Into::into);
            s.catching_up = sync["catching_up"].as_bool().unwrap_or_default();
            s.power = number(&about["validator_info"]["voting_power"]);
        }
        s.connected = net.map_or(0, |n| number(&n["n_peers"]));
        s
    }
}

// ---------- checks ----------

fn plain_name(name: &str) -> Result<&str, String> {
    let name = name.trim();
    let fine = |c: char| c.is_ascii_alphanumeric() || " _-".contains(c);
    if name.is_empty() || name.len() > 32 || !name.chars().all(fine) || !name.starts_with(|c: char| c.is_ascii_alphanumeric()) {
        return Err("a name has up to 32 plain letters, digits, spaces or dashes".into());
    }
    Ok(name)
}

fn account(address: &str) -> Result<&str, String> {
    let address = address.trim();
    if !(address.starts_with("dukat1") || address.starts_with("cosmos1")) || !address.chars().all(|c| c.is_ascii_alphanumeric()) {
        return Err("a wallet's address starts with dukat1 or cosmos1".into());
    }
    Ok(address)
}

fn ip(address: &str) -> Result<&str, String> {
    let address = address.trim();
    if address.is_empty() || !address.chars().all(|c| c.is_ascii_digit() || c == '.' || c == ':') {
        return Err("a private address looks like 192.168.1.20".into());
    }
    Ok(address)
}

/// Every new chain gets a name nobody else has, because a payment signed for one chain is good on any with its name.
fn new_chain_id() -> Result<String, String> {
    let mut chance = [0u8; 6];
    std::fs::File::open("/dev/urandom").and_then(|mut f| f.read_exact(&mut chance)).map_err(|e| format!("no random name: {e}"))?;
    let letters: String = chance.iter().map(|b| char::from(b'a' + b % 26)).collect();
    Ok(format!("dukat-workshop-{letters}-1"))
}

fn text(path: &Path) -> Result<&str, String> {
    path.to_str().ok_or_else(|| "this folder's name cannot be read".into())
}

fn file_name(name: &str) -> String {
    name.chars().take(32).map(|c| if c.is_ascii_alphanumeric() { c.to_ascii_lowercase() } else { '-' }).collect()
}

fn free_file(dir: &Path, name: &str) -> PathBuf {
    (1..)
        .map(|n| dir.join(if n == 1 { format!("{name}.json") } else { format!("{name}-{n}.json") }))
        .find(|p| !p.exists())
        .unwrap_or_else(|| dir.join(name))
}

/// The sentence that tells a person why the script stopped.
fn why(said: &str, complained: &str) -> String {
    let all = format!("{said}\n{complained}");
    if let Some(reason) = all.lines().find_map(|l| l.strip_prefix("STOPPED: ")) {
        // The checks before it say what is wrong.
        let no: Vec<&str> = all.lines().filter_map(|l| l.trim_start().strip_prefix("no   ")).collect();
        if reason == "Something above says no." && !no.is_empty() {
            return format!("This computer is not ready: {}", no.join("; "));
        }
        let before = complained.lines().find(|l| l.starts_with("dukatd: ") || l.starts_with("Error: "));
        return before.map_or(reason.to_string(), |b| format!("{reason} {b}"));
    }
    all.lines().rev().find(|l| !l.trim().is_empty()).unwrap_or("the node's program stopped without a word").to_string()
}

fn private_addresses(listed: &str) -> Vec<String> {
    listed
        .lines()
        .filter_map(|l| l.split_whitespace().skip_while(|w| *w != "inet").nth(1)?.split('/').next()?.parse::<std::net::Ipv4Addr>().ok())
        .filter(|a| a.is_private() || (a.octets()[0] == 100 && (64..128).contains(&a.octets()[1])))
        .map(|a| a.to_string())
        .collect()
}

/// Reads one setting of the part that says how a node meets others.
fn p2p(config: &str, name: &str) -> Option<String> {
    let part = config.split("\n[p2p]\n").nth(1)?.split("\n[").next()?;
    let line = part.lines().find_map(|l| l.strip_prefix(name)?.trim_start().strip_prefix('='))?;
    Some(line.trim().trim_matches('"').into())
}

fn read_json(path: &Path) -> Option<Value> {
    serde_json::from_slice(&std::fs::read(path).ok()?).ok()
}

/// The first block is megabytes long, and its name stands near the beginning. Reading all of it every few seconds
/// would be a waste.
fn chain_id(genesis: &Path) -> Option<String> {
    let mut start = vec![0; 4096];
    let n = std::fs::File::open(genesis).ok()?.read(&mut start).ok()?;
    let start = String::from_utf8_lossy(&start[..n]).into_owned();
    let after = start.split("\"chain_id\"").nth(1)?;
    after.split('"').nth(1).map(Into::into)
}

/// Puts one block together from the list of heads and from its own signatures.
/// The fingerprints of the blocks that this key made, oldest first.
fn prints(heads: &Value, me: &str) -> Vec<Print> {
    let mut all: Vec<Print> = heads["block_metas"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|b| !me.is_empty() && b["header"]["proposer_address"].as_str() == Some(me))
        .filter_map(|b| Some(Print { height: number(&b["header"]["height"]), hash: b["block_id"]["hash"].as_str()?.into() }))
        .collect();
    all.sort_by_key(|p| p.height);
    all
}

fn block(height: i64, heads: &Value, commit: &Value, me: &str) -> Option<Block> {
    let head = heads["block_metas"].as_array()?.iter().find(|b| number(&b["header"]["height"]) == height)?;
    // Flag 2 is a signature for this block. 1 is an absent validator, and 3 one that voted for no block.
    let signed: Vec<&str> = commit["signed_header"]["commit"]["signatures"]
        .as_array()?
        .iter()
        .filter(|s| number(&s["block_id_flag"]) == 2)
        .filter_map(|s| s["validator_address"].as_str())
        .collect();
    Some(Block {
        height,
        time: head["header"]["time"].as_str()?.into(),
        txs: number(&head["num_txs"]),
        signers: signed.len(),
        signed: signed.contains(&me),
        ours: head["header"]["proposer_address"].as_str() == Some(me),
    })
}

fn number(v: &Value) -> i64 {
    v.as_i64().or_else(|| v.as_str()?.parse().ok()).unwrap_or_default()
}

/// Runs a small program and gives what it printed, or nothing if it failed.
async fn run(program: &str, args: &[&str]) -> Option<String> {
    let out = parts::command(program).args(args).stdin(Stdio::null()).output().await.ok()?;
    out.status.success().then(|| String::from_utf8_lossy(&out.stdout).into_owned())
}

async fn rpc(what: impl Into<String>) -> Option<Value> {
    let what = what.into();
    tokio::task::spawn_blocking(move || {
        // Straight to this computer, whatever proxy the desktop has set.
        let agent: ureq::Agent = ureq::Agent::config_builder().timeout_global(Some(Duration::from_secs(3))).proxy(None).build().into();
        let body = agent.get(format!("{RPC}/{what}")).call().ok()?.body_mut().read_to_string().ok()?;
        Some(serde_json::from_str::<Value>(&body).ok()?["result"].take())
    })
    .await
    .ok()?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_goes_to_the_script_is_checked() {
        assert_eq!(plain_name(" Laptop validator "), Ok("Laptop validator"));
        for bad in ["", "--home", "a;b", "Dukát", "$(x)", &"a".repeat(33)] {
            assert!(plain_name(bad).is_err(), "{bad}");
        }
        assert!(account("cosmos1abc").is_ok());
        for bad in ["osmo1abc", "dukat1 abc", "--quick-days", ""] {
            assert!(account(bad).is_err(), "{bad}");
        }
        for bad in ["localhost", "-x", "", "1.2.3.4/24"] {
            assert!(ip(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn every_chain_gets_its_own_name() {
        let (a, b) = (new_chain_id().unwrap(), new_chain_id().unwrap());
        assert_ne!(a, b);
        assert!(a.starts_with("dukat-workshop-") && a.ends_with("-1") && a.len() == 23, "{a}");
    }

    #[tokio::test]
    async fn a_backup_is_named_and_never_a_path() {
        let dir = tempfile::tempdir().unwrap();
        let node = Node::new("/bin/true".into(), dir.path().into(), dir.path().into());
        for bad in ["../../secret.tar.gz", "/etc/passwd", "x"] {
            assert!(node.run(Task::Restore { file: bad.into() }).await.is_err(), "{bad}");
        }
    }

    #[tokio::test]
    async fn only_who_names_the_chain_ends_it() {
        let dir = tempfile::tempdir().unwrap();
        let script = dir.path().join("script");
        std::fs::write(&script, "true").unwrap();
        let node = Node::new(script, dir.path().into(), dir.path().into());
        let renew = |chain: &str| node.run(Task::Renew { chain: chain.into() });
        assert!(renew("").await.is_err(), "there is no chain");
        std::fs::create_dir_all(node.chain().join("config")).unwrap();
        std::fs::write(node.chain().join("config/genesis.json"), r#"{"chain_id":"dukat-workshop-abc-1"}"#).unwrap();
        for bad in ["", "dukat-workshop-abc-2", "dukat-workshop-abc-1 "] {
            assert!(renew(bad).await.is_err(), "{bad}");
        }
        assert!(renew("dukat-workshop-abc-1").await.is_ok());
        assert!(serde_json::from_str::<Task>(r#"{"do":"renew"}"#).is_err());
    }

    #[test]
    fn the_reason_reaches_the_person() {
        assert_eq!(why("  yes  50 GB", "\nSTOPPED: Stop the chain first: dukat-laptop stop\n"), "Stop the chain first: dukat-laptop stop");
        assert_eq!(why("  yes  a\n  no   port 26657 is taken", "\nSTOPPED: Something above says no."), "This computer is not ready: port 26657 is taken");
        assert_eq!(why("", ""), "the node's program stopped without a word");
    }

    #[test]
    fn only_private_addresses_are_offered() {
        let listed = "1: lo    inet 127.0.0.1/8 scope host lo\n2: wlp1s0    inet 192.168.1.20/24 brd 192.168.1.255 scope global\n3: eth0    inet 203.0.113.7/24 scope global\n4: tailscale0    inet 100.101.2.3/32 scope global\n";
        assert_eq!(private_addresses(listed), ["192.168.1.20", "100.101.2.3"]);
    }

    #[test]
    fn only_own_blocks_leave_a_fingerprint() {
        let heads = serde_json::json!({ "block_metas": [
            { "block_id": { "hash": "BB" }, "header": { "height": "9", "proposer_address": "A" } },
            { "block_id": { "hash": "AA" }, "header": { "height": "8", "proposer_address": "B" } },
            { "block_id": { "hash": "CC" }, "header": { "height": "7", "proposer_address": "A" } }
        ] });
        assert_eq!(prints(&heads, "A").iter().map(|p| (p.height, p.hash.as_str())).collect::<Vec<_>>(), [(7, "CC"), (9, "BB")]);
        assert!(prints(&heads, "").is_empty());
        assert!(prints(&Value::Null, "A").is_empty());
    }

    #[test]
    fn a_block_says_who_made_and_signed_it() {
        let heads = serde_json::json!({ "block_metas": [
            { "header": { "height": "8", "time": "t8", "proposer_address": "B" }, "num_txs": "0" },
            { "header": { "height": "7", "time": "t7", "proposer_address": "A" }, "num_txs": "2" }
        ] });
        let commit = serde_json::json!({ "signed_header": { "commit": { "signatures": [
            { "block_id_flag": 2, "validator_address": "A" },
            { "block_id_flag": 1, "validator_address": "" },
            { "block_id_flag": 3, "validator_address": "B" }
        ] } } });
        assert_eq!(block(7, &heads, &commit, "A"), Some(Block { height: 7, time: "t7".into(), txs: 2, signers: 1, signed: true, ours: true }));
        assert_eq!(block(8, &heads, &commit, "B"), Some(Block { height: 8, time: "t8".into(), txs: 0, signers: 1, signed: false, ours: true }));
        assert_eq!(block(9, &heads, &commit, "A"), None);
    }

    #[test]
    fn settings_are_read_from_their_own_part() {
        let config = "[rpc]\nladdr = \"a\"\n\n[p2p]\n\nladdr = \"b\"\npersistent_peers = \"x@1.2.3.4:1,y@1.2.3.4:2\"\nexternal_address = \"\"\n\n[mempool]\nladdr = \"c\"\n";
        assert_eq!(p2p(config, "laddr").as_deref(), Some("b"));
        assert_eq!(p2p(config, "persistent_peers").unwrap().split(',').count(), 2);
        assert_eq!(p2p(config, "external_address").as_deref(), Some(""));
        assert_eq!(p2p(config, "nothing"), None);
    }
}
