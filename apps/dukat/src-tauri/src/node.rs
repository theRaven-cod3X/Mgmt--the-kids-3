//! The node on this computer. `dukat-laptop` (deploy/dukat-laptop.sh) does the work, so the app and the terminal do
//! exactly the same. Looking needs no script: it reads the chain's folder and asks the node itself.

use std::{
    io::Read,
    path::{Path, PathBuf},
    process::Stdio,
    time::Duration,
};

use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio::{
    io::AsyncWriteExt,
    sync::{Mutex, OnceCell},
};

use crate::{parts, program::Alarm};

const UNIT: &str = "dukat-laptop.service";
const RPC: &str = "http://127.0.0.1:26657";
/// More than any invitation of a practice chain, also one that holds a copy of its blocks.
const MAX_INVITATION: u64 = 20 << 30;

/// Everything the window can have done. Nothing in here deletes a key or a chain.
#[derive(Debug, Deserialize)]
#[serde(tag = "do", rename_all = "snake_case")]
pub enum Task {
    /// Puts the node program in its place, after its checksum was compared.
    Prepare,
    /// "members" are more wallets that vote from the first block, by their public addresses.
    Install { name: String, address: String, #[serde(default)] members: Vec<String> },
    Start,
    Stop,
    Backup,
    Restore { file: String },
    /// Ends the chain for a new one. The person has typed its name.
    Renew { chain: String },
    /// Goes on with the version the members decided on, which the app brings. The chain has stopped for it.
    Upgrade,
    /// Goes on without it.
    KeepVersion,
    Aside,
    Remove,
    Open { address: String },
    Close,
    Card { name: String, wallet: String, address: String },
    /// Takes the text of a card and writes the invitation to the folder for downloads.
    LetIn { card: String },
    /// Joins with the invitation that the window handed over before, piece by piece (`Node::invitation`).
    Accept,
    NextKey,
    SwapKey,
    /// Lets one of the validators in a container of this computer go on, or stand still.
    MachineStart { name: String },
    MachineStop { name: String },
    /// The same for a machine that only mines. Back sends all of its coins to the owner.
    MinerStart { name: String },
    MinerStop { name: String },
    MinerBack { name: String },
}

/// The version that the members of this chain decided on.
#[derive(Debug, PartialEq, Serialize)]
pub struct Next {
    name: String,
    height: i64,
    /// The chain has reached that block, and stands still until the new program runs.
    waits: bool,
    /// The app brings exactly this program.
    here: bool,
}
/// A newer version that the app brings, for the members to decide about.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Offer {
    name: String,
    /// Its SHA-256, which is what the members vote on.
    program: String,
}

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    /// The node program is here.
    program: bool,
    /// The app brings another version than the one this chain runs with.
    newer: bool,
    next: Option<Next>,
    offer: Option<Offer>,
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
    /// Seconds since 1970, when the service last started.
    since: Option<u64>,
    /// The node answers.
    answers: bool,
    height: i64,
    block_time: Option<String>,
    catching_up: bool,
    power: i64,
    connected: i64,
    memory_mb: Option<u64>,
    free_gb: Option<u64>,
    /// The validators in containers beside this one, which deploy/dukat-machines.sh made.
    machines: Vec<Machine>,
    /// Those that only mine, which deploy/dukat-miners.sh made.
    miners: Vec<Miner>,
}

#[derive(Debug, Default, PartialEq, Serialize)]
pub struct Miner {
    /// miner-1 to miner-9, as the script calls it.
    name: String,
    running: bool,
    /// Its service starts it again and again.
    failing: bool,
    /// It has written nothing down for a minute.
    silent: bool,
    /// What it wrote down last (tools/dukat-chain/cmd/dukat-wallet/miner_machine.go).
    stand: Option<Value>,
}

#[derive(Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Machine {
    /// machine-1 to machine-9, as the script calls it.
    name: String,
    /// What the chain calls its validator.
    title: String,
    operator: String,
    running: bool,
    /// Its service starts it again and again.
    failing: bool,
    answers: bool,
    height: i64,
    catching_up: bool,
    power: i64,
    memory_mb: Option<u64>,
}

#[derive(Debug, Serialize)]
pub struct Backup {
    file: String,
    mb: u64,
    /// Seconds since 1970.
    made: u64,
}

/// The block that is being made now.
#[derive(Debug, PartialEq, Serialize)]
pub struct Making {
    height: i64,
    /// 0 while it collects transactions, 1 while a validator proposes it, 2 while the validators sign it.
    step: u8,
    /// This computer proposes it.
    ours: bool,
    /// Transactions that wait to go in.
    waiting: i64,
    /// Its fingerprint. It has one from the moment a validator proposes it.
    seed: Option<String>,
    /// When its validators begin, or began, to propose it.
    start: String,
    /// The newest finished block, just before this one.
    sealed: Option<Sealed>,
}
#[derive(Debug, PartialEq, Serialize)]
pub struct Sealed {
    height: i64,
    hash: String,
    /// This computer's key proposed it.
    ours: bool,
}

/// One finished block, as the window shows it.
#[derive(Debug, PartialEq, Serialize)]
pub struct Block {
    height: i64,
    time: String,
    /// Transactions in it.
    txs: i64,
    /// Its fingerprint.
    hash: String,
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
/// It belongs beside dukat-laptop.sh.
const MACHINES: &str = "dukat-machines.sh";
const MINERS: &str = "dukat-miners.sh";
/// Asks the chain which version comes next.
const PLAN: &str = "abci_query?path=%22/cosmos.upgrade.v1beta1.Query/CurrentPlan%22";
/// Asks it for the validators, in the order of their addresses and no more than a hundred.
const VALIDATORS: &str = "abci_query?path=%22/cosmos.staking.v1beta1.Query/Validators%22";
/// No block for so many seconds is too long. The window says the same (src/lib/app.svelte.ts).
const LATE: u64 = 60;

pub struct Node {
    script: PathBuf,
    base: PathBuf,
    downloads: PathBuf,
    /// One change at a time.
    busy: Mutex<()>,
    /// The versions that the program in the app knows. It is asked once.
    brings: OnceCell<Vec<String>>,
    /// The same of the program this chain runs with, beside its checksum: it can change while the window is open.
    runs: Mutex<(String, Vec<String>)>,
}

impl Node {
    pub fn new(script: PathBuf, home: PathBuf, downloads: PathBuf) -> Self {
        Self { script, base: home.join(".local/share/dukat-laptop"), downloads, busy: Mutex::new(()), brings: OnceCell::new(), runs: Mutex::default() }
    }

    /// Something is half done, such as a backup for which the node stands still.
    pub fn is_busy(&self) -> bool {
        self.busy.try_lock().is_err()
    }

    fn chain(&self) -> PathBuf {
        self.base.join("chain")
    }

    pub async fn run(&self, task: Task) -> Result<String, String> {
        if cfg!(not(target_os = "linux")) {
            return Err("a node needs a computer with Linux for now. This one can use the chain of somebody who invited it".into());
        }
        let _one = self.busy.try_lock().map_err(|_| "something else is still being done with the node")?;
        match task {
            Task::Prepare => self.script(&["build"], &[]).await,
            Task::Install { name, address, members } => {
                let members = members.iter().map(|m| account(m)).collect::<Result<Vec<_>, _>>()?.join(" ");
                self.script(&["install", plain_name(&name)?, account(&address)?], &[("CHAIN_ID", &new_chain_id()?), ("MEMBERS", &members)]).await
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
                if self.machines().is_empty() && self.miners().is_empty() {
                    return self.script(&["renew"], &[]).await;
                }
                // "renew" knows nothing of the machines.
                self.told("dukat-fresh.sh", &[], &[], "new chain\n").await
            }
            Task::Upgrade => self.script(&["upgrade"], &[]).await,
            Task::KeepVersion => self.script(&["keep-version"], &[]).await,
            Task::Aside => self.script(&["aside"], &[]).await,
            Task::MachineStart { name } => self.told(MACHINES, &["start", self.machine(&name)?], &[], "").await,
            Task::MachineStop { name } => self.told(MACHINES, &["stop", self.machine(&name)?], &[], "").await,
            Task::MinerStart { name } => self.told(MINERS, &["start", self.miner(&name)?], &[], "").await,
            Task::MinerStop { name } => self.told(MINERS, &["stop", self.miner(&name)?], &[], "").await,
            Task::MinerBack { name } => self.told(MINERS, &["back", self.miner(&name)?], &[], "").await,
            Task::Remove => self.script(&["remove"], &[]).await,
            Task::Open { address } => self.script(&["open", ip(&address)?], &[]).await,
            Task::Close => self.script(&["close"], &[]).await,
            Task::Card { name, wallet, address } => self.script(&["card", plain_name(&name)?, account(&wallet)?, ip(&address)?], &[]).await,
            Task::LetIn { card } => {
                let given: Value = serde_json::from_str(&card).map_err(|_| "this is not a validator's card")?;
                let name = given["name"].as_str().map(file_name).unwrap_or_default();
                // After an upgrade it is an archive, because it brings a copy of the blocks.
                let ending = if self.chain().join("versions").exists() { "tar.gz" } else { "json" };
                let at = free_file(&self.downloads, &format!("dukat-invitation-{name}"), ending);
                let from = self.keep("card", &card).await?;
                let done = self.script(&["let-in", text(&from)?, text(&at)?], &[]).await;
                let _ = tokio::fs::remove_file(&from).await;
                done.map(|_| at.display().to_string())
            }
            Task::Accept => {
                let from = self.given();
                let done = self.script(&["accept", text(&from)?], &[]).await;
                let _ = tokio::fs::remove_file(&from).await;
                done
            }
            Task::NextKey => self.script(&["next-key"], &[]).await,
            Task::SwapKey => self.script(&["swap-key"], &[]).await,
        }
    }

    fn given(&self) -> PathBuf {
        self.base.join("given-invitation")
    }

    /// Takes one piece of the invitation, which can be too big to pass through the window at once. `at` is where the
    /// piece begins. A piece at 0 begins a new file, and every other one has to follow the last.
    pub async fn invitation(&self, at: u64, piece: &[u8]) -> Result<(), String> {
        let _one = self.busy.try_lock().map_err(|_| "something else is still being done with the node")?;
        if at + piece.len() as u64 > MAX_INVITATION {
            return Err("this file is too big for an invitation".into());
        }
        let path = self.given();
        let no = |e: std::io::Error| format!("{} cannot be written: {e}", path.display());
        tokio::fs::create_dir_all(&self.base).await.map_err(no)?;
        let mut file = tokio::fs::OpenOptions::new().create(true).append(true).open(&path).await.map_err(no)?;
        if at == 0 {
            file.set_len(0).await.map_err(no)?;
        }
        if file.metadata().await.map_err(no)?.len() != at {
            return Err("a piece of the invitation is missing. Pick the file again".into());
        }
        file.write_all(piece).await.map_err(no)?;
        file.flush().await.map_err(no)
    }

    /// Writes what the window handed over to a file of this app, for the script to read. It is public data.
    async fn keep(&self, what: &str, content: &str) -> Result<PathBuf, String> {
        let at = self.base.join(format!("given-{what}.json"));
        tokio::fs::write(&at, content).await.map_err(|e| format!("{} cannot be written: {e}", at.display()))?;
        Ok(at)
    }

    async fn script(&self, args: &[&str], settings: &[(&str, &str)]) -> Result<String, String> {
        self.told(&self.script, args, settings, "").await
    }

    /// Runs a script from the folder of dukat-laptop.sh, and answers what it asks.
    async fn told(&self, script: impl AsRef<Path>, args: &[&str], settings: &[(&str, &str)], answer: &str) -> Result<String, String> {
        let failed = |e: std::io::Error| format!("bash does not start: {e}");
        let mut child = parts::command("bash")
            .arg(self.script.with_file_name("").join(script))
            .args(args)
            .envs(settings.iter().copied())
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(failed)?;
        if let Some(mut to) = child.stdin.take() {
            // One that ends without asking has closed its side already.
            let _ = to.write_all(answer.as_bytes()).await;
        }
        let out = child.wait_with_output().await.map_err(failed)?;
        let said = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if out.status.success() {
            return Ok(said);
        }
        Err(why(&said, &String::from_utf8_lossy(&out.stderr)))
    }

    /// The machines of this chain, by their names.
    fn machines(&self) -> Vec<String> {
        let at = self.base.with_file_name("dukat-machines");
        (1..=9).map(|n| format!("machine-{n}")).filter(|name| at.join(name).join("card.json").is_file()).collect()
    }

    fn machine<'a>(&self, name: &'a str) -> Result<&'a str, String> {
        self.machines().iter().any(|m| m == name).then_some(name).ok_or_else(|| "there is no such machine on this computer".into())
    }

    fn miners(&self) -> Vec<String> {
        let at = self.base.with_file_name("dukat-miners");
        (1..=9).map(|n| format!("miner-{n}")).filter(|name| at.join(name).join("owner").is_file()).collect()
    }

    fn miner<'a>(&self, name: &'a str) -> Result<&'a str, String> {
        self.miners().iter().any(|m| m == name).then_some(name).ok_or_else(|| "there is no such machine on this computer".into())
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

    pub async fn making(&self) -> Result<Making, String> {
        let silent = "the node does not answer";
        let (state, about, pool) = tokio::join!(rpc("consensus_state"), rpc("status"), rpc("num_unconfirmed_txs"));
        let (state, about) = (state.ok_or(silent)?, about.ok_or(silent)?);
        // Asked after the state, so it is never older than the block before the one in the making.
        let last = rpc("commit").await.unwrap_or_default();
        making(&state["round_state"], &about["validator_info"]["address"], &pool.unwrap_or_default(), &last).ok_or(silent.into())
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
        let (brought, runs) = (first_word(&self.source().join("dukatd.sha256")), first_word(&chain.join("program.sha256")));
        if s.chain {
            s.chain_id = chain_id(&genesis);
            let config = std::fs::read_to_string(chain.join("config/config.toml")).unwrap_or_default();
            s.open_at = p2p(&config, "external_address").filter(|a| !a.is_empty());
            s.let_in = p2p(&config, "persistent_peers").map_or(0, |p| p.split(',').filter(|x| !x.is_empty()).count());
            s.newer = !brought.is_empty() && brought != runs;
            let kept = first_word(&chain.join("kept-version")).parse().ok();
            s.next = read_json(&chain.join("data/upgrade-info.json")).and_then(|note| waits_for(&note, &runs, kept, &brought));
        }
        let folder = self.base.parent().unwrap_or(Path::new("/"));
        if let Some(free) = run("df", &["--output=avail", "-k", &folder.to_string_lossy()]).await {
            s.free_gb = free.lines().last().and_then(|l| l.trim().parse::<u64>().ok()).map(|kb| kb >> 20);
        }
        if s.chain {
            let folder = self.base.with_file_name("dukat-machines");
            // All at once, because one that hangs takes three seconds.
            let looks: Vec<_> = self.machines().into_iter().map(|name| tokio::spawn(look_at(folder.join(&name), name))).collect();
            for look in looks {
                s.machines.extend(look.await);
            }
        }
        let folder = self.base.with_file_name("dukat-miners");
        for name in self.miners() {
            s.miners.push(mines_at(&folder.join(&name), name).await);
        }
        s.running = run("systemctl", &["--user", "is-active", "--quiet", UNIT]).await.is_some();
        if !s.running {
            return s;
        }
        s.memory_mb = run("systemctl", &["--user", "show", "-p", "MemoryCurrent", "--value", UNIT]).await.and_then(|m| m.trim().parse::<u64>().ok()).map(|b| b >> 20);
        s.since = run("systemctl", &["--user", "show", "-p", "ActiveEnterTimestamp", "--value", "--timestamp=unix", UNIT]).await.and_then(|at| at.trim().strip_prefix('@')?.parse().ok());
        let (about, net, plan) = tokio::join!(rpc("status"), rpc("net_info"), rpc(PLAN));
        if let Some(about) = about {
            let sync = &about["sync_info"];
            s.answers = true;
            s.height = number(&sync["latest_block_height"]);
            s.block_time = sync["latest_block_time"].as_str().map(Into::into);
            s.catching_up = sync["catching_up"].as_bool().unwrap_or_default();
            s.power = number(&about["validator_info"]["voting_power"]);
        }
        s.connected = net.map_or(0, |n| number(&n["n_peers"]));
        // A chain from before upgrades existed does not know this question.
        if let (None, Some(plan)) = (&s.next, plan.as_ref().and_then(answer)) {
            s.next = planned(&plan, &brought);
            if s.next.is_none() && s.newer {
                s.offer = self.offer(&runs, &brought).await;
            }
        }
        s
    }

    /// What this computer's validator needs somebody for, while no window looks. Somebody who stopped the node knows it:
    /// then its service is off, and that is no alarm.
    pub async fn alarm(&self) -> Option<Alarm> {
        let chain = self.chain();
        let runs = first_word(&chain.join("program.sha256"));
        if runs.is_empty() || !chain.join("config/genesis.json").is_file() {
            return None;
        }
        let kept = first_word(&chain.join("kept-version")).parse().ok();
        if read_json(&chain.join("data/upgrade-info.json")).and_then(|note| waits_for(&note, &runs, kept, "")).is_some() {
            return Some(Alarm::Waits);
        }
        if run("systemctl", &["--user", "is-active", "--quiet", UNIT]).await.is_none() {
            return run("systemctl", &["--user", "is-enabled", "--quiet", UNIT]).await.map(|_| Alarm::Asleep);
        }
        // It runs and says nothing. Whoever hears of it has waited through a few looks, so this is no slow beginning.
        let Some(about) = rpc("status").await else { return Some(Alarm::Asleep) };
        let sync = &about["sync_info"];
        if sync["catching_up"].as_bool().unwrap_or_default() {
            return None;
        }
        if number(&about["validator_info"]["voting_power"]) == 0 {
            let card = read_json(&chain.join("card.json"));
            let signer = card.as_ref().and_then(|c| c["signer"].as_str()).unwrap_or_default();
            let said = rpc(VALIDATORS).await;
            if said.as_ref().and_then(answer).and_then(|all| is_jailed(&all, signer)).unwrap_or_default() {
                return Some(Alarm::Jailed);
            }
        }
        let last = seconds(sync["latest_block_time"].as_str()?)?;
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).ok()?.as_secs();
        (now.saturating_sub(last) > LATE).then_some(Alarm::Late)
    }

    fn source(&self) -> PathBuf {
        self.script.parent().unwrap_or(Path::new("/")).join("../tools/dukat-chain")
    }

    /// The version in the app, if it really is a later one than the chain runs with. After an upgrade that came without
    /// this app, the app's own program is the older one.
    async fn offer(&self, runs: &str, brought: &str) -> Option<Offer> {
        let ours = self.brings.get_or_init(|| self.versions(self.source().join("dukatd"))).await;
        let mut known = self.runs.lock().await;
        if known.0 != runs {
            *known = (runs.into(), self.versions(self.base.join("bin/dukatd")).await);
        }
        later(ours, &known.1).map(|name| Offer { name, program: brought.into() })
    }

    /// Every version a program knows, the oldest first. One from before there were any knows none.
    async fn versions(&self, program: PathBuf) -> Vec<String> {
        let home = self.base.join("asked");
        let said = match text(&home) {
            Ok(at) => run(&program.to_string_lossy(), &["workshop", "versions", "--home", at]).await,
            Err(_) => None,
        };
        let _ = tokio::fs::remove_dir_all(&home).await;
        said.unwrap_or_default().lines().map(|l| l.trim().to_string()).filter(|l| !l.is_empty()).collect()
    }
}

/// The newest version of a program that knows all those of another and more. Nothing is ever taken out of the list.
fn later(ours: &[String], theirs: &[String]) -> Option<String> {
    (ours.len() > theirs.len() && ours.starts_with(theirs)).then(|| ours[ours.len() - 1].clone())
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

fn free_file(dir: &Path, name: &str, ending: &str) -> PathBuf {
    (1..)
        .map(|n| dir.join(if n == 1 { format!("{name}.{ending}") } else { format!("{name}-{n}.{ending}") }))
        .find(|p| !p.exists())
        .unwrap_or_else(|| dir.join(name))
}

/// The sentence that tells a person why the script stopped.
fn why(said: &str, complained: &str) -> String {
    let all = format!("{said}\n{complained}");
    // An upgrade starts the node with this script again, so the last reason is the whole one.
    if let Some(reason) = all.lines().filter_map(|l| l.strip_prefix("STOPPED: ")).next_back() {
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

fn first_word(path: &Path) -> String {
    std::fs::read_to_string(path).unwrap_or_default().split_whitespace().next().unwrap_or_default().into()
}

/// The program writes a note when it stops for another version. It stays there afterwards, so what the chain runs with
/// now, and the block at which it refused one, say whether it still counts. The script decides it in the same way.
fn waits_for(note: &Value, runs: &str, kept: Option<i64>, brought: &str) -> Option<Next> {
    let (height, program) = (number(&note["height"]), note["info"].as_str()?);
    (program != runs && Some(height) != kept).then(|| Next { name: note["name"].as_str().unwrap_or_default().into(), height, waits: true, here: program == brought })
}

/// What the chain answers to a question about its state, or nothing if it does not know the question.
fn answer(said: &Value) -> Option<Vec<u8>> {
    let said = &said["response"];
    if number(&said["code"]) != 0 {
        return None;
    }
    base64::engine::general_purpose::STANDARD.decode(said["value"].as_str().unwrap_or_default()).ok()
}

/// Reads QueryCurrentPlanResponse { 1: Plan { 1: name, 3: height, 4: info } }. No plan is an empty answer.
fn planned(said: &[u8], brought: &str) -> Option<Next> {
    let plan = fields(said)?.into_iter().find(|f| f.0 == 1)?.2;
    let mut next = Next { name: String::new(), height: 0, waits: false, here: false };
    for (field, n, bytes) in fields(plan)? {
        match field {
            1 => next.name = String::from_utf8_lossy(bytes).into(),
            3 => next.height = i64::try_from(n).ok()?,
            4 => next.here = !brought.is_empty() && bytes == brought.as_bytes(),
            _ => {}
        }
    }
    Some(next)
}

/// Whether the validator with this key is out. Reads QueryValidatorsResponse { 1: Validator { 2: Any { 2: key { 1 } },
/// 3: jailed } }. None if there is no such validator.
fn is_jailed(said: &[u8], signer: &str) -> Option<bool> {
    let key = base64::engine::general_purpose::STANDARD.decode(signer).ok().filter(|k| !k.is_empty())?;
    let part = |of, n| fields(of).and_then(|all| all.into_iter().find(|f| f.0 == n)).map(|f| f.2);
    fields(said)?.into_iter().filter(|f| f.0 == 1).find_map(|(.., one)| {
        let is = part(part(part(one, 2)?, 2)?, 1)?;
        (is == key).then(|| fields(one).is_some_and(|all| all.iter().any(|f| f.0 == 3 && f.1 == 1)))
    })
}

/// Seconds since 1970 of a time such as 2026-12-25T13:49:07.123Z, as the node writes them.
fn seconds(time: &str) -> Option<u64> {
    let mut parts = time.split(['-', 'T', ':', '.', 'Z']).map(|p| p.parse::<u64>().ok());
    let mut next = || parts.next().flatten();
    let (year, month, day, hour, minute, second) = (next()?, next()?, next()?, next()?, next()?, next()?);
    // The year begins in March here, so the odd day comes last.
    let (y, m) = if month > 2 { (year, month - 3) } else { (year.checked_sub(1)?, month + 9) };
    let days = (y * 365 + y / 4 - y / 100 + y / 400 + (m * 153 + 2) / 5 + day).checked_sub(719_469)?;
    Some(((days * 24 + hour) * 60 + minute) * 60 + second)
}

/// The fields of a protobuf message: number, value if it is a varint, bytes if it has a length.
fn fields(mut from: &[u8]) -> Option<Vec<(u64, u64, &[u8])>> {
    fn varint(from: &mut &[u8]) -> Option<u64> {
        let mut n = 0;
        for shift in (0..64).step_by(7) {
            let (&b, rest) = from.split_first()?;
            *from = rest;
            n |= u64::from(b & 0x7f) << shift;
            if b < 0x80 {
                return Some(n);
            }
        }
        None
    }
    let mut all = vec![];
    while !from.is_empty() {
        let key = varint(&mut from)?;
        let n = varint(&mut from)?;
        let long = match key & 7 {
            0 => 0,
            2 => usize::try_from(n).ok()?,
            _ => return None,
        };
        let (bytes, rest) = from.split_at_checked(long)?;
        from = rest;
        all.push((key >> 3, n, bytes));
    }
    Some(all)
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
        hash: head["block_id"]["hash"].as_str()?.into(),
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

/// CometBFT counts eight steps: 1 and 2 wait for the block's time, 3 proposes, 4 to 7 vote, and 8 writes it down.
fn making(state: &Value, me: &Value, pool: &Value, last: &Value) -> Option<Making> {
    let mut at = state["height/round/step"].as_str()?.split('/').map(|n| n.parse::<i64>().ok());
    let (height, _, step) = (at.next()??, at.next()??, at.next()??);
    let ours = |maker: &Value| me.as_str().is_some_and(|me| !me.is_empty() && maker.as_str() == Some(me));
    let print = |v: &Value| v.as_str().filter(|h| !h.is_empty()).map(str::to_string);
    let last = &last["signed_header"];
    Some(Making {
        height,
        step: match step {
            ..=2 => 0,
            3 => 1,
            _ => 2,
        },
        ours: ours(&state["proposer"]["address"]),
        waiting: number(&pool["total"]),
        seed: print(&state["proposal_block_hash"]),
        start: state["start_time"].as_str().unwrap_or_default().into(),
        sealed: print(&last["commit"]["block_id"]["hash"]).map(|hash| Sealed { height: number(&last["header"]["height"]), hash, ours: ours(&last["header"]["proposer_address"]) }),
    })
}

async fn look_at(folder: PathBuf, name: String) -> Machine {
    let card = read_json(&folder.join("card.json")).unwrap_or_default();
    let says = |what: &str| card[what].as_str().unwrap_or_default().to_string();
    let mut m = Machine { title: says("name"), operator: says("operator"), ..Default::default() };
    let unit = format!("dukat-{name}.service");
    let show = run("systemctl", &["--user", "show", "-p", "ActiveState", "-p", "MemoryCurrent", &unit]).await.unwrap_or_default();
    let is = |what: &str| show.lines().find_map(|l| l.strip_prefix(what)?.strip_prefix('=')).unwrap_or_default();
    m.running = is("ActiveState") == "active";
    m.failing = ["activating", "failed"].contains(&is("ActiveState"));
    if m.running {
        m.memory_mb = is("MemoryCurrent").parse::<u64>().ok().map(|b| b >> 20);
        let nth: u8 = name.trim_start_matches("machine-").parse().unwrap_or_default();
        if let Some(about) = ask(format!("http://127.0.0.{}:26667/status", 10 + nth)).await {
            m.answers = true;
            m.height = number(&about["sync_info"]["latest_block_height"]);
            m.catching_up = about["sync_info"]["catching_up"].as_bool().unwrap_or_default();
            m.power = number(&about["validator_info"]["voting_power"]);
        }
    }
    m.name = name;
    m
}

async fn mines_at(folder: &Path, name: String) -> Miner {
    let state = run("systemctl", &["--user", "show", "-p", "ActiveState", "--value", &format!("dukat-{name}.service")]).await.unwrap_or_default();
    let stand = read_json(&folder.join("stand.json"));
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_secs());
    let at = stand.as_ref().and_then(|s| s["at"].as_u64()).unwrap_or_default();
    Miner { name, running: state.trim() == "active", failing: ["activating", "failed"].contains(&state.trim()), silent: at + 60 < now, stand }
}

async fn rpc(what: impl Into<String>) -> Option<Value> {
    ask(format!("{RPC}/{}", what.into())).await
}

async fn ask(at: String) -> Option<Value> {
    tokio::task::spawn_blocking(move || {
        // Straight to this computer, whatever proxy the desktop has set.
        let agent: ureq::Agent = ureq::Agent::config_builder().timeout_global(Some(Duration::from_secs(3))).proxy(None).build().into();
        let body = agent.get(at).call().ok()?.body_mut().read_to_string().ok()?;
        Some(serde_json::from_str::<Value>(&body).ok()?["result"].take())
    })
    .await
    .ok()?
}

#[cfg(all(test, unix))]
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
    async fn the_first_members_are_addresses() {
        let dir = tempfile::tempdir().unwrap();
        let script = dir.path().join("script");
        std::fs::write(&script, "echo \"$1 $3: $MEMBERS\"").unwrap();
        let node = Node::new(script, dir.path().into(), dir.path().into());
        let install = |members: &[&str]| node.run(Task::Install { name: "a".into(), address: "dukat1a".into(), members: members.iter().map(|m| m.to_string()).collect() });
        assert_eq!(install(&["dukat1b", "dukat1c"]).await.unwrap(), "install dukat1a: dukat1b dukat1c");
        assert_eq!(install(&[]).await.unwrap(), "install dukat1a:");
        assert!(install(&["dukat1b", "--quick-days"]).await.is_err());
    }

    #[tokio::test]
    async fn an_invitation_comes_in_pieces() {
        let dir = tempfile::tempdir().unwrap();
        let script = dir.path().join("script");
        std::fs::write(&script, "echo \"$1 $(cat \"$2\")\"").unwrap();
        let node = Node::new(script, dir.path().into(), dir.path().into());
        for (at, piece) in [(0, "one that was left half way"), (0, "one "), (4, "two")] {
            node.invitation(at, piece.as_bytes()).await.unwrap();
        }
        assert!(node.invitation(9, b"three").await.is_err(), "a piece is missing");
        assert!(node.invitation(MAX_INVITATION, b"x").await.is_err(), "too big");
        assert_eq!(node.run(Task::Accept).await.unwrap(), "accept one two");
        assert!(!node.given().exists(), "nothing stays behind");
    }

    #[test]
    fn a_new_file_never_replaces_another() {
        let dir = tempfile::tempdir().unwrap();
        let first = free_file(dir.path(), "dukat-invitation-a", "tar.gz");
        assert!(first.ends_with("dukat-invitation-a.tar.gz"));
        std::fs::write(first, "").unwrap();
        assert!(free_file(dir.path(), "dukat-invitation-a", "tar.gz").ends_with("dukat-invitation-a-2.tar.gz"));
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

    #[tokio::test]
    async fn the_machines_of_this_computer_are_found_and_come_along() {
        let dir = tempfile::tempdir().unwrap();
        for (script, does) in [("dukat-laptop.sh", "echo laptop $*"), ("dukat-machines.sh", "echo machines $*"), ("dukat-fresh.sh", "read -r a; echo fresh $a")] {
            std::fs::write(dir.path().join(script), does).unwrap();
        }
        let node = Node::new(dir.path().join("dukat-laptop.sh"), dir.path().into(), dir.path().into());
        std::fs::create_dir_all(node.chain().join("config")).unwrap();
        std::fs::write(node.chain().join("config/genesis.json"), r#"{"chain_id":"dukat-workshop-abc-1"}"#).unwrap();
        let renew = || node.run(Task::Renew { chain: "dukat-workshop-abc-1".into() });
        assert_eq!(renew().await.unwrap(), "laptop renew");
        let machine = dir.path().join(".local/share/dukat-machines/machine-2");
        std::fs::create_dir_all(&machine).unwrap();
        assert!(node.machines().is_empty(), "it has no card yet");
        std::fs::write(machine.join("card.json"), r#"{"name":"Second","operator":"cosmos1abc"}"#).unwrap();
        assert_eq!(node.machines(), ["machine-2"]);
        assert_eq!(renew().await.unwrap(), "fresh new chain");
        assert_eq!(node.run(Task::MachineStop { name: "machine-2".into() }).await.unwrap(), "machines stop machine-2");
        for bad in ["machine-1", "machine-2; x", "--help", "../machine-2", ""] {
            assert!(node.run(Task::MachineStart { name: bad.into() }).await.is_err(), "{bad}");
        }
        let seen = look_at(machine, "machine-2".into()).await;
        assert_eq!((seen.title.as_str(), seen.operator.as_str(), seen.running), ("Second", "cosmos1abc", false));

        // The machines that only mine have a script of their own.
        std::fs::write(dir.path().join("dukat-miners.sh"), "echo miners $*").unwrap();
        let miner = dir.path().join(".local/share/dukat-miners/miner-3");
        std::fs::create_dir_all(&miner).unwrap();
        assert!(node.run(Task::MinerBack { name: "miner-3".into() }).await.is_err(), "it is only half made");
        std::fs::write(miner.join("owner"), "dukat1abc").unwrap();
        std::fs::write(miner.join("stand.json"), r#"{"state":"coins","at":1}"#).unwrap();
        assert_eq!(node.run(Task::MinerBack { name: "miner-3".into() }).await.unwrap(), "miners back miner-3");
        assert!(node.run(Task::MinerStop { name: "machine-2".into() }).await.is_err());
        let seen = mines_at(&miner, "miner-3".into()).await;
        assert_eq!((seen.running, seen.silent, seen.stand.unwrap()["state"].as_str()), (false, true, Some("coins")));
    }

    #[test]
    fn a_chain_waits_only_for_a_version_it_has_not_taken_or_refused() {
        let note = serde_json::json!({ "name": "second", "height": 14, "info": "bb" });
        let next = |here| Some(Next { name: "second".into(), height: 14, waits: true, here });
        assert_eq!(waits_for(&note, "aa", None, "bb"), next(true));
        assert_eq!(waits_for(&note, "aa", Some(7), "cc"), next(false));
        assert_eq!(waits_for(&note, "bb", None, "bb"), None);
        assert_eq!(waits_for(&note, "aa", Some(14), "bb"), None);
        assert_eq!(waits_for(&Value::Null, "aa", None, "bb"), None);
    }

    #[test]
    fn only_a_later_version_is_offered() {
        let list = |names: &[&str]| names.iter().map(|n| n.to_string()).collect::<Vec<_>>();
        assert_eq!(later(&list(&["a", "b"]), &list(&["a"])), Some("b".into()));
        assert_eq!(later(&list(&["a"]), &[]), Some("a".into()), "the chain is from before there were versions");
        assert_eq!(later(&list(&["a"]), &list(&["a", "b"])), None, "the app is older than the chain");
        assert_eq!(later(&list(&["a"]), &list(&["a"])), None);
        assert_eq!(later(&list(&["a", "c", "d"]), &list(&["a", "b"])), None, "another program");
        assert_eq!(later(&[], &[]), None);
    }

    #[test]
    fn a_time_of_the_node_is_read() {
        assert_eq!(seconds("1970-01-01T00:00:00Z"), Some(0));
        assert_eq!(seconds("2026-12-25T13:49:07.123456789Z"), Some(1_798_206_547));
        assert_eq!(seconds("2028-02-29T23:59:59Z"), Some(1_835_481_599));
        assert_eq!(seconds("0001-01-01T00:00:00Z"), None);
        assert_eq!(seconds("soon"), None);
    }

    #[test]
    fn a_validator_that_is_out_is_found_by_its_key() {
        // Two validators with the keys "ab" and "cd". The second is out.
        let one = |key: &str, out: bool| {
            let mut v = b"\x0a\x01x\x12\x09\x0a\x01t\x12\x04\x0a\x02".to_vec();
            v.extend(key.as_bytes());
            v.extend(if out { &b"\x18\x01"[..] } else { b"" });
            [vec![0x0a, v.len() as u8], v].concat()
        };
        let all = [one("ab", false), one("cd", true)].concat();
        let key = |k: &str| base64::engine::general_purpose::STANDARD.encode(k);
        assert_eq!(is_jailed(&all, &key("ab")), Some(false));
        assert_eq!(is_jailed(&all, &key("cd")), Some(true));
        assert_eq!(is_jailed(&all, &key("ef")), None);
        assert_eq!(is_jailed(&all, ""), None);
    }

    #[test]
    fn the_plan_is_read_from_the_chains_answer() {
        // name "second", an empty time, height 300, info "bb"
        let plan = b"\x0a\x11\x0a\x06second\x12\x00\x18\xac\x02\x22\x02bb";
        let said = serde_json::json!({ "response": { "code": 0, "value": base64::engine::general_purpose::STANDARD.encode(plan) } });
        let next = |here| Some(Next { name: "second".into(), height: 300, waits: false, here });
        assert_eq!(planned(&answer(&said).unwrap(), "bb"), next(true));
        assert_eq!(planned(plan, "cc"), next(false));
        assert_eq!(answer(&serde_json::json!({ "response": { "code": 0, "value": null } })), Some(vec![]));
        assert_eq!(planned(&[], "bb"), None);
        assert_eq!(answer(&serde_json::json!({ "response": { "code": 6, "log": "unknown query path" } })), None);
        for cut in 1..plan.len() {
            assert_eq!(planned(&plan[..cut], "bb"), None, "{cut}");
        }
    }

    #[test]
    fn the_reason_reaches_the_person() {
        assert_eq!(why("  yes  50 GB", "\nSTOPPED: Stop the chain first: dukat-laptop stop\n"), "Stop the chain first: dukat-laptop stop");
        assert_eq!(why("  yes  a\n  no   port 26657 is taken", "\nSTOPPED: Something above says no."), "This computer is not ready: port 26657 is taken");
        assert_eq!(why("", "STOPPED: It made no blocks.\n\nSTOPPED: The old program is back."), "The old program is back.");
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
    fn the_block_in_the_making_has_three_steps() {
        let last = serde_json::json!({ "signed_header": { "header": { "height": "481", "proposer_address": "B" }, "commit": { "block_id": { "hash": "CD" } } } });
        let at = |step: &str| making(&serde_json::json!({ "height/round/step": step, "start_time": "t", "proposal_block_hash": if step.ends_with("/1") { "" } else { "EF" }, "proposer": { "address": "A", "index": 0 } }), &"A".into(), &serde_json::json!({ "total": "3" }), &last);
        let sealed = || Some(Sealed { height: 481, hash: "CD".into(), ours: false });
        assert_eq!(at("482/0/1"), Some(Making { height: 482, step: 0, ours: true, waiting: 3, seed: None, start: "t".into(), sealed: sealed() }));
        assert_eq!(at("482/0/4"), Some(Making { height: 482, step: 2, ours: true, waiting: 3, seed: Some("EF".into()), start: "t".into(), sealed: sealed() }));
        assert_eq!([at("482/0/3").unwrap().step, at("482/1/4").unwrap().step, at("482/0/8").unwrap().step], [1, 2, 2]);
        let other = making(&serde_json::json!({ "height/round/step": "7/0/1", "proposer": { "address": "B" } }), &"A".into(), &Value::Null, &Value::Null).unwrap();
        assert!(!other.ours && other.sealed.is_none());
        assert_eq!(at("482/0"), None);
        assert_eq!(at(""), None);
    }

    #[test]
    fn a_block_says_who_made_and_signed_it() {
        let heads = serde_json::json!({ "block_metas": [
            { "block_id": { "hash": "88" }, "header": { "height": "8", "time": "t8", "proposer_address": "B" }, "num_txs": "0" },
            { "block_id": { "hash": "77" }, "header": { "height": "7", "time": "t7", "proposer_address": "A" }, "num_txs": "2" }
        ] });
        let commit = serde_json::json!({ "signed_header": { "commit": { "signatures": [
            { "block_id_flag": 2, "validator_address": "A" },
            { "block_id_flag": 1, "validator_address": "" },
            { "block_id_flag": 3, "validator_address": "B" }
        ] } } });
        assert_eq!(block(7, &heads, &commit, "A"), Some(Block { height: 7, time: "t7".into(), txs: 2, hash: "77".into(), signers: 1, signed: true, ours: true }));
        assert_eq!(block(8, &heads, &commit, "B"), Some(Block { height: 8, time: "t8".into(), txs: 0, hash: "88".into(), signers: 1, signed: false, ours: true }));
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
