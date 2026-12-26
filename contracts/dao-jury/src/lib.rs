//! Juries drawn by lot (the Charter, Parts II, IV and VIII; public/governance.js drawJury, verdictOf, reviewOutcome).
//!
//! - **What a jury decides.** Whether a fact about a world is true, whether a proposal would break a promise of the
//!   Charter, and whether one person holds several memberships. Any member whose vote counts may bring a case, one
//!   open case at a time.
//! - **The lot** uses public randomness that nobody knew when the case was opened: a later round of the League of
//!   Entropy's beacon (drand). The contract checks the beacon's signature itself, so it does not matter who brings
//!   it. The jury is drawn from everyone whose vote counted when the case was opened, without the member who brought
//!   it and the people it is about. The order is `Lot` in dao-common, and anyone can redo it.
//! - **Sealed answers.** 25 members have 7 days from the draw. In the first 4 each hands in the fingerprint of an answer
//!   and a secret, and in the last 3 they open them, so nobody follows the others. If everyone has sealed, the opening
//!   begins at once.
//! - **The verdict.** True and false each need 60% of the whole jury. Anything else is contested, if the jury was heard:
//!   more than half of its members answered. Silence is no verdict. The first time a second jury is drawn, by a new
//!   round of the beacon. If that one stays silent too, or nobody brings the beacon's round in time, the case lapses,
//!   and everything goes on as if it had not been brought.
//! - **Urgent repairs.** A jury may say that new code for the DAO cannot wait for the Charter's two votes.
//! - **The citizens' panel.** Between the two votes on a change to the Charter, 99 members drawn the same way study it
//!   and publish what they recommend. It advises: most answers win, and the vote goes on whatever it says.
//! - **The common life** (dao-civic): a jury says whether a grant's work was done, whether what an honour was given for
//!   happened, and whether a mosaic keeps the rules.
//! - **The lantern.** For each proposal one member drawn by lot writes the best case against it, which stands beside the
//!   Senate's opinion. The proposer and those who give the opinion are not drawn. It stops nothing and holds nothing up:
//!   if nobody draws the member, or the member stays silent, the vote goes on.
//! - **Facts are never erased.** The Assembly may put its own verdict on top after a members' initiative.
//! - A panel's answers and every opened answer are public.
//! - **Pay for jury duty** (Part IX). When a case closes with a verdict, every juror who answered is owed the amount
//!   the Assembly voted, as it stood when the case was opened. A juror who said nothing is owed nothing, and what the
//!   answer was never matters. The pay comes out of this contract's own purse, which only a spend voted by the
//!   Assembly fills, so it stays inside the treasury's limits. A juror takes it with `claim_pay`. While the purse is
//!   short, the rest stays owed. Until a vote names an amount, it is nothing.

use cosmwasm_std::{
    to_json_binary, Addr, BankMsg, Binary, Coin, Deps, DepsMut, Empty, Env, HexBinary, MessageInfo, Order, Response, StdError, StdResult,
    Storage, Uint128, WasmMsg,
};
use cw_storage_plus::{Bound, Item, Map};
use dao_common::msg::jury::*;
use dao_common::life::{salt_ok, seal};
use dao_common::msg::{assembly, civic, members, senate};
use dao_common::{checksum_ok, day_secs, is_home, jury_heard, jury_opening_days, jury_threshold, kinds_problem, JuryRules, Verdict, FIRST_KINDS, MIN_JURY, REHEARSAL_DAY, SUBDENOM};
use drand_verify::{derive_randomness, G2PubkeyRfc, Pubkey};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

const CONTRACT: &str = "crates.io:dao-jury";

/// The League of Entropy's "quicknet": a round every three seconds since 23 August 2023.
const QUICKNET_KEY: &str = "83cf0f2896adee7eb8b5f01fcad3912212c437e0073e911fb90022d3e760183c8c4b450b6a0a6c3ac6a5776a2d1064510d1fec758c921cc22b0e17e63aaf4bcb5ed66304de9cf809bd274ca73bab4af5a6e9c76a4bc09e76eae8991ef5ece45a";
const QUICKNET_GENESIS: u64 = 1_692_803_367;
const QUICKNET_PERIOD: u64 = 3;

/// A block's clock can run a little behind the real one, where a round is already known. So the round comes this many
/// seconds after the case. In rehearsal a Charter day is a minute, and half of one is enough.
const AHEAD: u64 = 600;
const REHEARSAL_AHEAD: u64 = 30;

#[derive(Serialize, Deserialize, Clone)]
struct Config {
    members: Addr,
    assembly: Addr,
    timelock: Addr,
    civic: Option<Addr>,
    rules: JuryRules,
    kinds: Vec<String>,
    beacon: Beacon,
    day_secs: u64,
}

#[derive(Serialize, Deserialize, Clone)]
struct Case {
    matter: Matter,
    by: Addr,
    opened: u64,
    round: u64,
    among: u64,
    /// The rules when the case was opened: a vote cannot change a jury that already sits.
    rules: JuryRules,
    closes: Option<u64>,
    seats: u32,
    yes: u32,
    no: u32,
    between: u32,
    end: Option<End>,
    /// Until when answers are sealed. None before the lot, for a panel, and for a jury drawn before answers were sealed.
    #[serde(default)]
    seal_until: Option<u64>,
    #[serde(default)]
    sealed: u32,
    /// The first jury stayed silent.
    #[serde(default)]
    redrawn: bool,
}
impl Case {
    fn answered(&self) -> u32 {
        self.yes + self.no + self.between
    }
    /// The first jury or the second: a part of the seal, so an answer for one cannot be used in the other.
    fn draw(&self) -> u8 {
        1 + u8::from(self.redrawn)
    }
}

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq)]
enum End {
    Lapsed,
    Decided(Verdict),
}

const CONFIG: Item<Config> = Item::new("config");
const CASES: Map<u64, Case> = Map::new("cases");
const NEXT: Item<u64> = Item::new("next");
const SEATS: Map<(u64, &Addr), Option<Verdict>> = Map::new("seats");
/// Sealed answers that are not open yet.
const SEALS: Map<(u64, &Addr), String> = Map::new("seals");
/// The open case each member brought.
const BROUGHT: Map<&Addr, u64> = Map::new("brought");
/// Facts before a jury now, or decided. The key is `fact_key`.
const ASKED: Map<&[u8], ()> = Map::new("asked");
/// The panel of each change to the Charter, and what its members wrote.
const PANELS: Map<u64, u64> = Map::new("panels");
const NOTES: Map<(u64, &Addr), String> = Map::new("notes");
/// Members on a citizens' panel (panelSize), and the days they have. The second vote opens 30 days after the first.
const PANEL_SEATS: u32 = 99;
const PANEL_DAYS: u64 = 21;
const FACTS: Map<(&str, u64), Fact> = Map::new("facts");
/// Which world each verdict is about, in the order they were made.
const ORDER_OF_FACTS: Map<u64, String> = Map::new("order_of_facts");
const FACT_COUNT: Item<u64> = Item::new("fact_count");
/// The member drawn to write against each proposal, and what they wrote.
#[derive(Serialize, Deserialize, Clone)]
struct Lantern {
    bearer: Addr,
    text: Option<String>,
    written: Option<u64>,
}
const LANTERNS: Map<u64, Lantern> = Map::new("lanterns");
/// Pay that waits for each juror, and for all of them together.
const OWED: Map<&Addr, Uint128> = Map::new("owed");
const OWED_TO_ALL: Item<Uint128> = Item::new("owed_to_all");

fn refused(why: impl Into<String>) -> StdError {
    StdError::generic_err(why)
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn instantiate(deps: DepsMut, env: Env, _info: MessageInfo, msg: InstantiateMsg) -> StdResult<Response> {
    cw2::set_contract_version(deps.storage, CONTRACT, env!("CARGO_PKG_VERSION"))?;
    let rules = msg.rules.unwrap_or_else(JuryRules::charter);
    let kinds = msg.kinds.unwrap_or_else(|| FIRST_KINDS.map(String::from).to_vec());
    if let Some(why) = rules.problem().or_else(|| kinds_problem(&kinds)) {
        return Err(refused(why));
    }
    let beacon = match msg.beacon {
        Some(b) => b,
        None => Beacon { public_key: HexBinary::from_hex(QUICKNET_KEY)?.into(), genesis: QUICKNET_GENESIS, period: QUICKNET_PERIOD },
    };
    if beacon.period == 0 || G2PubkeyRfc::from_variable(&beacon.public_key).is_err() {
        return Err(refused("This is not the public key of a beacon."));
    }
    let cfg = Config {
        members: deps.api.addr_validate(&msg.members)?,
        assembly: deps.api.addr_validate(&msg.assembly)?,
        timelock: deps.api.addr_validate(&msg.timelock)?,
        civic: msg.civic.map(|c| deps.api.addr_validate(&c)).transpose()?,
        rules,
        kinds,
        beacon,
        day_secs: day_secs(msg.rehearsal, &env.block.chain_id).map_err(refused)?,
    };
    CONFIG.save(deps.storage, &cfg)?;
    NEXT.save(deps.storage, &1)?;
    FACT_COUNT.save(deps.storage, &0)?;
    for f in msg.facts {
        ASKED.save(deps.storage, &fact_key(&f.world, &f.kind, &f.value), &())?;
        record(deps.storage, f)?;
    }
    Ok(Response::new().add_attribute("action", "instantiate"))
}

/// "Icarus" and "icarus" are one fact.
fn fact_key(world: &str, kind: &str, value: &str) -> Vec<u8> {
    Sha256::digest(format!("{world}\n{}\n{}", kind.to_lowercase(), value.to_lowercase())).to_vec()
}

fn record(store: &mut dyn Storage, fact: Fact) -> StdResult<()> {
    let n = FACT_COUNT.load(store)? + 1;
    FACT_COUNT.save(store, &n)?;
    ORDER_OF_FACTS.save(store, n, &fact.world)?;
    FACTS.save(store, (&fact.world, n), &fact)
}

fn round_at(b: &Beacon, round: u64) -> u64 {
    b.genesis + (round - 1) * b.period
}
/// The first round that comes at this moment or later.
fn round_from(b: &Beacon, at: u64) -> u64 {
    at.saturating_sub(b.genesis).div_ceil(b.period) + 1
}

/// The round for a lot asked for now. Nobody knows it yet.
fn next_round(cfg: &Config, now: u64) -> u64 {
    round_from(&cfg.beacon, now + if cfg.day_secs == REHEARSAL_DAY { REHEARSAL_AHEAD } else { AHEAD })
}

fn fewest(cfg: &Config) -> u32 {
    if cfg.day_secs == REHEARSAL_DAY { 1 } else { MIN_JURY }
}

/// Who may not sit on this jury, beside the member who brought the case.
fn concerned(deps: Deps, cfg: &Config, matter: &Matter) -> StdResult<Vec<String>> {
    Ok(match matter {
        Matter::Fact { .. } => vec![],
        Matter::Review { proposal, .. } | Matter::Urgent { proposal, .. } | Matter::Panel { proposal } => {
            let p: assembly::ProposalResponse =
                deps.querier.query_wasm_smart(&cfg.assembly, &assembly::QueryMsg::Proposal { id: *proposal })?;
            vec![p.proposer]
        }
        Matter::Double { keep, extra } => extra.iter().chain([keep]).cloned().collect(),
        Matter::Grant { .. } | Matter::Honour { .. } | Matter::Mosaic { .. } => {
            deps.querier.query_wasm_smart(common_life(cfg)?, &civic::QueryMsg::Concerned { matter: matter.clone() })?
        }
    })
}

fn common_life(cfg: &Config) -> StdResult<&Addr> {
    cfg.civic.as_ref().ok_or_else(|| refused("There are no grants, honours and Games here."))
}

fn world_exists(deps: Deps, env: &Env, world: &str) -> StdResult<bool> {
    if !checksum_ok(world) {
        return Ok(false);
    }
    // Only our own chain records worlds, and it answers this one question about them.
    if !is_home(&env.block.chain_id) {
        return Ok(true);
    }
    let question = format!(r#"{{"custom":{{"world":"{world}"}}}}"#);
    let answer = deps
        .querier
        .raw_query(question.as_bytes())
        .into_result()
        .map_err(|e| refused(e.to_string()))?
        .into_result()
        .map_err(refused)?;
    cosmwasm_std::from_json(answer)
}

fn open(deps: DepsMut, env: Env, info: MessageInfo, cfg: Config, matter: Matter) -> StdResult<Response> {
    let now = env.block.time.seconds();
    let may: bool = deps
        .querier
        .query_wasm_smart(&cfg.members, &members::QueryMsg::MayVote { addr: info.sender.to_string(), at: now })?;
    if !may {
        return Err(refused("Only a member whose vote counts may bring a case."));
    }
    if BROUGHT.has(deps.storage, &info.sender) {
        return Err(refused("You have an open case. One at a time."));
    }
    let id = NEXT.load(deps.storage)?;
    let mut msgs = vec![];
    match &matter {
        Matter::Fact { world, kind, value } => {
            if !cfg.kinds.contains(kind) {
                return Err(refused("The Assembly has not approved this kind of fact."));
            }
            if value.is_empty() || value.trim() != value || value.chars().count() > 80 || value.chars().any(char::is_control) {
                return Err(refused("A fact has 1 to 80 letters."));
            }
            if !world_exists(deps.as_ref(), &env, world)? {
                return Err(refused("This chain has no such world."));
            }
            let key = fact_key(world, kind, value);
            if ASKED.has(deps.storage, &key) {
                return Err(refused("This fact is before a jury or already decided. An appeal goes to the Assembly, as a members' initiative."));
            }
            ASKED.save(deps.storage, &key, &())?;
        }
        Matter::Review { proposal, reason } => {
            if reason.trim().is_empty() || reason.chars().count() > 500 {
                return Err(refused("Name the promise it would break, in up to 500 letters."));
            }
            // the Assembly refuses if this is not the time for a review
            msgs.push(call(&cfg.assembly, &assembly::ExecuteMsg::Hold { id: *proposal })?);
        }
        Matter::Urgent { proposal, reason } => {
            if reason.trim().is_empty() || reason.chars().count() > 500 {
                return Err(refused("Say why it cannot wait, in up to 500 letters, and nothing that would help an attacker."));
            }
            // the Assembly refuses if it is no new code, or not the time to ask
            msgs.push(call(&cfg.assembly, &assembly::ExecuteMsg::AskUrgent { id: *proposal })?);
        }
        Matter::Double { keep, extra } => {
            let mut all: Vec<&String> = extra.iter().chain([keep]).collect();
            all.sort();
            all.dedup();
            if extra.is_empty() || extra.len() > 10 || all.len() != extra.len() + 1 {
                return Err(refused("Name the membership that stays and 1 to 10 others."));
            }
            for a in all {
                let m: Option<members::MemberInfo> =
                    deps.querier.query_wasm_smart(&cfg.members, &members::QueryMsg::MemberInfo { addr: a.clone() })?;
                if m.is_none() {
                    return Err(refused(format!("Not a member: {a}")));
                }
            }
        }
        Matter::Panel { proposal } => {
            let p: assembly::ProposalResponse =
                deps.querier.query_wasm_smart(&cfg.assembly, &assembly::QueryMsg::Proposal { id: *proposal })?;
            if p.status != assembly::Status::Gap {
                return Err(refused("A citizens' panel sits between the two votes on a change to the Charter."));
            }
            if PANELS.has(deps.storage, *proposal) {
                return Err(refused("This change already has its panel."));
            }
            PANELS.save(deps.storage, *proposal, &id)?;
        }
        // the common life refuses if there is nothing to judge
        Matter::Grant { .. } | Matter::Honour { .. } | Matter::Mosaic { .. } => {
            msgs.push(call(common_life(&cfg)?, &civic::ExecuteMsg::Ask { matter: matter.clone() })?)
        }
    }
    let can_sit: u64 = deps.querier.query_wasm_smart(&cfg.members, &members::QueryMsg::Electorate { at: now })?;
    let mut out = concerned(deps.as_ref(), &cfg, &matter)?;
    out.push(info.sender.to_string());
    out.sort();
    out.dedup();
    if can_sit < u64::from(fewest(&cfg)) + out.len() as u64 {
        return Err(refused(format!("Too few members can sit on this jury: it needs {}, without you and those it is about.", fewest(&cfg))));
    }
    let mut rules = cfg.rules.clone();
    if let Matter::Panel { .. } = matter {
        rules = JuryRules { seats: PANEL_SEATS, days: PANEL_DAYS, ..rules };
    }
    let case = Case {
        matter,
        by: info.sender.clone(),
        opened: now,
        round: next_round(&cfg, now),
        among: deps.querier.query_wasm_smart(&cfg.members, &members::QueryMsg::JoinedFor { at: now })?,
        rules,
        closes: None,
        seats: 0,
        yes: 0,
        no: 0,
        between: 0,
        end: None,
        seal_until: None,
        sealed: 0,
        redrawn: false,
    };
    NEXT.save(deps.storage, &(id + 1))?;
    CASES.save(deps.storage, id, &case)?;
    BROUGHT.save(deps.storage, &info.sender, &id)?;
    Ok(Response::new()
        .add_messages(msgs)
        .add_attribute("action", "open")
        .add_attribute("case", id.to_string())
        .add_attribute("round", case.round.to_string()))
}

/// Tells the member list that this juror took part, where there is a common life to keep.
fn took_part(cfg: &Config, who: &Addr) -> StdResult<Vec<WasmMsg>> {
    if cfg.civic.is_none() {
        return Ok(vec![]);
    }
    Ok(vec![call(&cfg.members, &members::ExecuteMsg::Active { addr: who.to_string() })?])
}

fn call<T: Serialize>(to: &Addr, msg: &T) -> StdResult<WasmMsg> {
    Ok(WasmMsg::Execute { contract_addr: to.to_string(), msg: to_json_binary(msg)?, funds: vec![] })
}

fn stage(cfg: &Config, c: &Case, now: u64) -> Stage {
    match c.end {
        Some(End::Lapsed) => return Stage::Lapsed,
        Some(End::Decided(verdict)) => return Stage::Decided { verdict },
        None => {}
    }
    let Some(closes) = c.closes else {
        let last = round_at(&cfg.beacon, c.round) + c.rules.days * cfg.day_secs;
        return if now >= last { Stage::Ready } else { Stage::Lot };
    };
    let Some(seal_until) = c.seal_until else {
        return if c.answered() == c.seats || now >= closes { Stage::Ready } else { Stage::Open };
    };
    if now < seal_until && c.sealed < c.seats {
        Stage::Open
    } else if c.answered() == c.sealed || !jury_heard(c.seats, c.sealed) || now >= closes {
        // every answer is open, or too few were handed in for a verdict
        Stage::Ready
    } else {
        Stage::Opening
    }
}

fn close(deps: DepsMut, cfg: &Config, id: u64, now: u64) -> StdResult<Response> {
    let mut c = CASES.load(deps.storage, id)?;
    match stage(cfg, &c, now) {
        Stage::Ready => {}
        Stage::Lapsed | Stage::Decided { .. } => return Err(refused("This case is closed.")),
        _ => return Err(refused("The jury still has time.")),
    }
    let panel = matches!(c.matter, Matter::Panel { .. });
    let heard = if panel { c.answered() > 0 } else { jury_heard(c.seats, c.answered()) };
    if c.closes.is_some() && !panel && !heard && !c.redrawn {
        return draw_again(deps, cfg, id, c, now);
    }
    let verdict = c.closes.filter(|_| heard).map(|_| {
        let need = if panel { c.answered() / 2 + 1 } else { jury_threshold(c.seats, c.rules.share) };
        if c.yes >= need {
            Verdict::True
        } else if c.no >= need {
            Verdict::False
        } else {
            Verdict::Contested
        }
    });
    c.end = Some(verdict.map_or(End::Lapsed, End::Decided));
    BROUGHT.remove(deps.storage, &c.by);
    let mut paid = 0u32;
    if verdict.is_some() && !c.rules.pay.is_zero() {
        let answered: Vec<Addr> = SEATS
            .prefix(id)
            .range(deps.storage, None, None, Order::Ascending)
            .filter_map(|s| s.map(|(juror, answer)| answer.map(|_| juror)).transpose())
            .collect::<StdResult<_>>()?;
        for juror in &answered {
            OWED.update(deps.storage, juror, |owed| owed.unwrap_or_default().checked_add(c.rules.pay).map_err(StdError::from))?;
        }
        paid = answered.len() as u32;
        let all = OWED_TO_ALL.may_load(deps.storage)?.unwrap_or_default();
        OWED_TO_ALL.save(deps.storage, &all.checked_add(c.rules.pay.checked_mul(Uint128::from(paid))?)?)?;
    }
    let mut msgs = vec![];
    match (&c.matter, verdict) {
        (Matter::Fact { world, kind, value }, Some(verdict)) => {
            let fact = Fact { world: world.clone(), kind: kind.clone(), value: value.clone(), verdict, at: now, by_assembly: false };
            record(deps.storage, fact)?
        }
        (Matter::Fact { world, kind, value }, None) => ASKED.remove(deps.storage, &fact_key(world, kind, value)),
        (Matter::Review { proposal, .. }, verdict) => {
            msgs.push(call(&cfg.assembly, &assembly::ExecuteMsg::Reviewed { id: *proposal, verdict })?)
        }
        (Matter::Double { extra, .. }, Some(Verdict::True)) => {
            msgs.push(call(&cfg.members, &members::ExecuteMsg::End { addrs: extra.clone() })?)
        }
        (Matter::Double { .. }, _) => {}
        (Matter::Urgent { proposal, .. }, verdict) => {
            msgs.push(call(&cfg.assembly, &assembly::ExecuteMsg::Urgent { id: *proposal, granted: verdict == Some(Verdict::True) })?)
        }
        (Matter::Panel { proposal }, None) => PANELS.remove(deps.storage, *proposal),
        (Matter::Panel { .. }, _) => {}
        (matter, verdict) => msgs.push(call(common_life(cfg)?, &civic::ExecuteMsg::Judged { matter: matter.clone(), verdict })?),
    }
    CASES.save(deps.storage, id, &c)?;
    let word = match verdict {
        None => "lapsed",
        Some(Verdict::True) => "true",
        Some(Verdict::False) => "false",
        Some(Verdict::Contested) => "contested",
    };
    Ok(Response::new()
        .add_messages(msgs)
        .add_attribute("action", "close")
        .add_attribute("case", id.to_string())
        .add_attribute("verdict", word)
        .add_attribute("jurors_owed", paid.to_string()))
}

/// Too few jurors answered: once, a second jury is drawn, from the same members and by a round nobody knows yet.
fn draw_again(deps: DepsMut, cfg: &Config, id: u64, mut c: Case, now: u64) -> StdResult<Response> {
    let before: Vec<Addr> = SEATS.prefix(id).keys(deps.storage, None, None, Order::Ascending).collect::<StdResult<_>>()?;
    for juror in &before {
        SEATS.remove(deps.storage, (id, juror));
        SEALS.remove(deps.storage, (id, juror));
    }
    c.round = next_round(cfg, now);
    (c.closes, c.seal_until, c.redrawn) = (None, None, true);
    (c.seats, c.sealed, c.yes, c.no, c.between) = (0, 0, 0, 0, 0);
    CASES.save(deps.storage, id, &c)?;
    Ok(Response::new()
        .add_attribute("action", "draw_again")
        .add_attribute("case", id.to_string())
        .add_attribute("round", c.round.to_string()))
}

/// Writes down a juror's answer. It is final.
fn answered(deps: DepsMut, cfg: &Config, id: u64, mut c: Case, who: &Addr, answer: Verdict) -> StdResult<Response> {
    SEATS.save(deps.storage, (id, who), &Some(answer))?;
    match answer {
        Verdict::True => c.yes += 1,
        Verdict::False => c.no += 1,
        Verdict::Contested => c.between += 1,
    }
    CASES.save(deps.storage, id, &c)?;
    Ok(Response::new().add_messages(took_part(cfg, who)?).add_attribute("action", "answer").add_attribute("case", id.to_string()))
}

/// A proposal with the round that draws its lantern's bearer, or None before its deliberation begins. The moment
/// deliberation began sets the round, so whoever brings it cannot try for a better one.
fn lantern_round(deps: Deps, cfg: &Config, id: u64) -> StdResult<Option<(assembly::ProposalResponse, u64, u64)>> {
    let p: assembly::ProposalResponse = deps.querier.query_wasm_smart(&cfg.assembly, &assembly::QueryMsg::Proposal { id })?;
    Ok(p.submitted.map(|began| (p, began, next_round(cfg, began))))
}

/// Is there still a vote to come, for which the case against could matter?
fn undecided(p: &assembly::ProposalResponse) -> bool {
    use assembly::Status::*;
    matches!(p.status, Deliberation | Voting { .. } | Gap | Review)
}

/// Who writes the official opinion: the Founder in the founding term, the seated senators after it.
fn advisers(deps: Deps, cfg: &Config) -> StdResult<Vec<String>> {
    let c: assembly::ConfigResponse = deps.querier.query_wasm_smart(&cfg.assembly, &assembly::QueryMsg::Config {})?;
    if c.founding {
        return Ok(vec![c.founder]);
    }
    let Some(senate) = c.senate else { return Ok(vec![]) };
    let seats: Vec<senate::SeatResponse> = deps.querier.query_wasm_smart(senate, &senate::QueryMsg::Seats { term: None })?;
    Ok(seats.into_iter().filter_map(|s| s.holder).filter(|h| h.left.is_none()).map(|h| h.addr).collect())
}

fn light(deps: DepsMut, cfg: &Config, id: u64, signature: &[u8]) -> StdResult<Response> {
    let Some((p, began, round)) = lantern_round(deps.as_ref(), cfg, id)? else {
        return Err(refused("A proposal gets its lantern when its deliberation begins."));
    };
    if LANTERNS.has(deps.storage, id) {
        return Err(refused("This proposal's lantern is already lit."));
    }
    if !undecided(&p) {
        return Err(refused("This proposal's vote is over."));
    }
    if !signed(cfg, round, signature)? {
        return Err(refused(format!("This is not round {round} of the beacon.")));
    }
    let mut seed = b"lantern".to_vec(); // never the seed of a jury
    seed.extend(id.to_be_bytes());
    seed.extend(derive_randomness(signature));
    let mut except = advisers(deps.as_ref(), cfg)?;
    except.push(p.proposer);
    let among: u64 = deps.querier.query_wasm_smart(&cfg.members, &members::QueryMsg::JoinedFor { at: began })?;
    let lot = members::QueryMsg::Lot { seed: seed.into(), among, seats: 1, except };
    let drawn: Vec<String> = deps.querier.query_wasm_smart(&cfg.members, &lot)?;
    let Some(bearer) = drawn.into_iter().next() else {
        return Err(refused("There is nobody to draw besides the proposer and those who give the opinion."));
    };
    LANTERNS.save(deps.storage, id, &Lantern { bearer: Addr::unchecked(&bearer), text: None, written: None })?;
    Ok(Response::new().add_attribute("action", "light").add_attribute("proposal", id.to_string()).add_attribute("bearer", bearer))
}

fn against(deps: DepsMut, cfg: &Config, who: &Addr, id: u64, text: String, now: u64) -> StdResult<Response> {
    let mut l = LANTERNS
        .may_load(deps.storage, id)?
        .filter(|l| l.bearer == who)
        .ok_or_else(|| refused("The lot did not give you this proposal's lantern."))?;
    if text.trim().is_empty() || text.chars().count() > 2000 {
        return Err(refused("The case against has 1 to 2,000 letters."));
    }
    let p: assembly::ProposalResponse = deps.querier.query_wasm_smart(&cfg.assembly, &assembly::QueryMsg::Proposal { id })?;
    if !undecided(&p) {
        return Err(refused("This proposal's vote is over."));
    }
    if l.text.is_some() && now >= vote_opens(&p) {
        return Err(refused("The vote has opened, so your text stays as it is."));
    }
    (l.text, l.written) = (Some(text), Some(now));
    LANTERNS.save(deps.storage, id, &l)?;
    Ok(Response::new().add_messages(took_part(cfg, who)?).add_attribute("action", "against").add_attribute("proposal", id.to_string()))
}

/// When the first vote opens, or opened. A review can set a vote aside, and then the earlier one counts.
fn vote_opens(p: &assembly::ProposalResponse) -> u64 {
    p.set_aside.iter().chain(&p.rounds).map(|r| r.opens).min().unwrap_or(0)
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn execute(deps: DepsMut, env: Env, info: MessageInfo, msg: ExecuteMsg) -> StdResult<Response> {
    let mut cfg = CONFIG.load(deps.storage)?;
    let now = env.block.time.seconds();
    let only_timelock = || -> StdResult<()> {
        if info.sender != cfg.timelock {
            return Err(refused("Only the timelock, carrying out an adopted proposal, may do this."));
        }
        Ok(())
    };
    match msg {
        ExecuteMsg::Open { matter } => open(deps, env, info, cfg, matter),
        ExecuteMsg::Draw { case, signature } => {
            let mut c = CASES.load(deps.storage, case)?;
            if c.closes.is_some() || c.end.is_some() {
                return Err(refused("This jury is already drawn."));
            }
            if !signed(&cfg, c.round, &signature)? {
                return Err(refused(format!("This is not round {} of the beacon.", c.round)));
            }
            let mut seed = case.to_be_bytes().to_vec(); // two cases may share a round, and must not share a jury
            seed.extend(derive_randomness(&signature));
            let mut except = concerned(deps.as_ref(), &cfg, &c.matter)?;
            except.push(c.by.to_string());
            let lot = members::QueryMsg::Lot { seed: seed.into(), among: c.among, seats: c.rules.seats, except };
            let jurors: Vec<String> = deps.querier.query_wasm_smart(&cfg.members, &lot)?;
            c.seats = jurors.len() as u32;
            if c.seats < fewest(&cfg) {
                return Err(refused("Too few members are left for this jury. The case lapses when its time is over."));
            }
            for j in jurors {
                SEATS.save(deps.storage, (case, &Addr::unchecked(j)), &None)?;
            }
            let closes = now + c.rules.days * cfg.day_secs;
            c.closes = Some(closes);
            if !matches!(c.matter, Matter::Panel { .. }) {
                c.seal_until = Some(closes - jury_opening_days(c.rules.days) * cfg.day_secs);
            }
            CASES.save(deps.storage, case, &c)?;
            Ok(Response::new().add_attribute("action", "draw").add_attribute("case", case.to_string()).add_attribute("seats", c.seats.to_string()))
        }
        ExecuteMsg::Seal { case, hash } => {
            let mut c = CASES.load(deps.storage, case)?;
            if !SEATS.has(deps.storage, (case, &info.sender)) {
                return Err(refused("The lot did not draw you for this jury."));
            }
            if c.seal_until.is_none() || stage(&cfg, &c, now) != Stage::Open {
                return Err(refused("This jury seals no answers now."));
            }
            if !checksum_ok(&hash) {
                return Err(refused("A seal is a SHA-256 fingerprint."));
            }
            c.sealed += u32::from(!SEALS.has(deps.storage, (case, &info.sender)));
            SEALS.save(deps.storage, (case, &info.sender), &hash)?;
            CASES.save(deps.storage, case, &c)?;
            let msgs = took_part(&cfg, &info.sender)?;
            Ok(Response::new().add_messages(msgs).add_attribute("action", "seal").add_attribute("case", case.to_string()))
        }
        ExecuteMsg::OpenAnswer { case, answer, salt } => {
            let c = CASES.load(deps.storage, case)?;
            if stage(&cfg, &c, now) != Stage::Opening {
                return Err(refused("Sealed answers are opened in the last days of a jury's time."));
            }
            let sealed = SEALS.may_load(deps.storage, (case, &info.sender))?.ok_or_else(|| refused("You have no sealed answer here."))?;
            let word = match answer {
                Verdict::True => "true",
                Verdict::False => "false",
                Verdict::Contested => "contested",
            };
            if !salt_ok(&salt) || seal("case", case, c.draw(), info.sender.as_str(), word, &salt) != sealed {
                return Err(refused("This does not open your sealed answer."));
            }
            SEALS.remove(deps.storage, (case, &info.sender));
            answered(deps, &cfg, case, c, &info.sender, answer)
        }
        ExecuteMsg::Answer { case, answer, note } => {
            let c = CASES.load(deps.storage, case)?;
            if c.seal_until.is_some() {
                return Err(refused("Jurors seal their answers and open them later. Only a panel answers openly."));
            }
            match SEATS.may_load(deps.storage, (case, &info.sender))? {
                None => return Err(refused("The lot did not draw you for this jury.")),
                Some(Some(_)) => return Err(refused("One answer per juror, and it is final.")),
                Some(None) => {}
            }
            if c.end.is_some() || c.closes.map_or(true, |t| now >= t) {
                return Err(refused("This jury's time is over."));
            }
            if let Some(note) = note {
                if !matches!(c.matter, Matter::Panel { .. }) || note.trim().is_empty() || note.chars().count() > 500 {
                    return Err(refused("A panel's member may add up to 500 letters of advice."));
                }
                NOTES.save(deps.storage, (case, &info.sender), &note)?;
            }
            answered(deps, &cfg, case, c, &info.sender, answer)
        }
        ExecuteMsg::Close { case } => close(deps, &cfg, case, now),
        ExecuteMsg::ClaimPay {} => {
            let owed = OWED.may_load(deps.storage, &info.sender)?.unwrap_or_default();
            if owed.is_zero() {
                return Err(refused("No pay for jury duty waits for you."));
            }
            let purse = deps.querier.query_balance(&env.contract.address, SUBDENOM)?.amount;
            let now_paid = owed.min(purse);
            if now_paid.is_zero() {
                return Err(refused("The juries' purse is empty. Your pay stays owed until the Assembly fills it by vote."));
            }
            if now_paid == owed {
                OWED.remove(deps.storage, &info.sender);
            } else {
                OWED.save(deps.storage, &info.sender, &(owed - now_paid))?;
            }
            let all = OWED_TO_ALL.may_load(deps.storage)?.unwrap_or_default();
            OWED_TO_ALL.save(deps.storage, &all.saturating_sub(now_paid))?;
            let pay = BankMsg::Send { to_address: info.sender.to_string(), amount: vec![Coin { denom: SUBDENOM.into(), amount: now_paid }] };
            Ok(Response::new()
                .add_message(pay)
                .add_attribute("action", "claim_pay")
                .add_attribute("paid", now_paid.to_string())
                .add_attribute("still_owed", (owed - now_paid).to_string()))
        }
        ExecuteMsg::Light { proposal, signature } => light(deps, &cfg, proposal, &signature),
        ExecuteMsg::Against { proposal, text } => against(deps, &cfg, &info.sender, proposal, text, now),
        ExecuteMsg::SetRules { rules } => {
            only_timelock()?;
            if let Some(why) = rules.problem() {
                return Err(refused(why));
            }
            cfg.rules = rules;
            CONFIG.save(deps.storage, &cfg)?;
            Ok(Response::new().add_attribute("action", "set_rules"))
        }
        ExecuteMsg::SetKinds { kinds } => {
            only_timelock()?;
            if let Some(why) = kinds_problem(&kinds) {
                return Err(refused(why));
            }
            cfg.kinds = kinds;
            CONFIG.save(deps.storage, &cfg)?;
            Ok(Response::new().add_attribute("action", "set_kinds"))
        }
        ExecuteMsg::SetVerdict { world, kind, value, verdict } => {
            only_timelock()?;
            let before = facts_of(deps.as_ref(), &world)?;
            if !before.iter().any(|f| f.kind == kind && f.value == value) {
                return Err(refused("No jury has decided this fact."));
            }
            record(deps.storage, Fact { world, kind, value, verdict, at: now, by_assembly: true })?;
            Ok(Response::new().add_attribute("action", "set_verdict"))
        }
    }
}

fn facts_of(deps: Deps, world: &str) -> StdResult<Vec<Fact>> {
    FACTS.prefix(world).range(deps.storage, None, None, Order::Ascending).map(|f| f.map(|(_, f)| f)).collect()
}

fn view(deps: Deps, cfg: &Config, id: u64, c: Case, now: u64) -> StdResult<CaseResponse> {
    let jurors = SEATS
        .prefix(id)
        .range(deps.storage, None, None, Order::Ascending)
        .map(|s| {
            let (addr, answer) = s?;
            let note = NOTES.may_load(deps.storage, (id, &addr))?;
            let sealed = SEALS.has(deps.storage, (id, &addr));
            Ok(Juror { addr: addr.into(), answer, sealed, note })
        })
        .collect::<StdResult<_>>()?;
    let answers = c.answered();
    let needed = if let Matter::Panel { .. } = c.matter { answers / 2 + 1 } else { jury_threshold(c.seats, c.rules.share) };
    Ok(CaseResponse {
        id,
        stage: stage(cfg, &c, now),
        matter: c.matter,
        by: c.by.into(),
        opened: c.opened,
        round: c.round,
        round_at: round_at(&cfg.beacon, c.round),
        among: c.among,
        closes: c.closes,
        seal_until: c.seal_until,
        sealed: c.sealed,
        redrawn: c.redrawn,
        seats: c.seats,
        needed,
        yes: c.yes,
        no: c.no,
        between: c.between,
        pay: c.rules.pay,
        jurors,
    })
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn migrate(deps: DepsMut, _env: Env, _msg: Empty) -> StdResult<Response> {
    dao_common::migrate(deps.storage, CONTRACT, env!("CARGO_PKG_VERSION"))
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn query(deps: Deps, env: Env, msg: QueryMsg) -> StdResult<Binary> {
    let cfg = CONFIG.load(deps.storage)?;
    let now = env.block.time.seconds();
    match msg {
        QueryMsg::Config {} => to_json_binary(&ConfigResponse {
            members: cfg.members.into(),
            assembly: cfg.assembly.into(),
            timelock: cfg.timelock.into(),
            rules: cfg.rules,
            kinds: cfg.kinds,
            beacon: cfg.beacon,
            day_secs: cfg.day_secs,
        }),
        QueryMsg::Case { id } => to_json_binary(&view(deps, &cfg, id, CASES.load(deps.storage, id)?, now)?),
        QueryMsg::Sealed { case, juror } => to_json_binary(&SEALS.may_load(deps.storage, (case, &deps.api.addr_validate(&juror)?))?),
        QueryMsg::Cases { before, limit } => {
            let cases: Vec<(u64, Case)> = CASES
                .range(deps.storage, None, before.map(Bound::exclusive), Order::Descending)
                .take(limit.unwrap_or(10).min(30) as usize)
                .collect::<StdResult<_>>()?;
            let list = cases.into_iter().map(|(id, c)| view(deps, &cfg, id, c, now)).collect::<StdResult<Vec<_>>>()?;
            to_json_binary(&list)
        }
        QueryMsg::World { world } => to_json_binary(&facts_of(deps, &world)?),
        QueryMsg::Facts { after, limit } => {
            let list = ORDER_OF_FACTS
                .range(deps.storage, Some(Bound::exclusive(after)), None, Order::Ascending)
                .take(limit.clamp(1, 500) as usize)
                .map(|r| r.and_then(|(n, world)| FACTS.load(deps.storage, (&world, n))))
                .collect::<StdResult<Vec<_>>>()?;
            to_json_binary(&list)
        }
        QueryMsg::Pay { addr } => to_json_binary(&PayResponse {
            owed: OWED.may_load(deps.storage, &deps.api.addr_validate(&addr)?)?.unwrap_or_default(),
            owed_to_all: OWED_TO_ALL.may_load(deps.storage)?.unwrap_or_default(),
            purse: deps.querier.query_balance(&env.contract.address, SUBDENOM)?.amount,
        }),
        QueryMsg::RoundFrom { at } => {
            let round = round_from(&cfg.beacon, at);
            to_json_binary(&RoundResponse { round, at: round_at(&cfg.beacon, round) })
        }
        QueryMsg::Lantern { proposal } => {
            let l = LANTERNS.may_load(deps.storage, proposal)?;
            to_json_binary(&lantern_round(deps, &cfg, proposal)?.map(|(p, _, round)| LanternResponse {
                round,
                round_at: round_at(&cfg.beacon, round),
                open: undecided(&p) && l.as_ref().map_or(true, |l| l.text.is_none()),
                final_from: vote_opens(&p),
                bearer: l.as_ref().map(|l| l.bearer.to_string()),
                written: l.as_ref().and_then(|l| l.written),
                text: l.and_then(|l| l.text),
            }))
        }
        QueryMsg::Randomness { round, signature } => {
            if !signed(&cfg, round, &signature)? {
                return Err(refused(format!("This is not round {round} of the beacon.")));
            }
            to_json_binary(&Binary::from(derive_randomness(&signature).to_vec()))
        }
    }
}

fn signed(cfg: &Config, round: u64, signature: &[u8]) -> StdResult<bool> {
    let key = G2PubkeyRfc::from_variable(&cfg.beacon.public_key).map_err(|e| refused(e.to_string()))?;
    Ok(key.verify(round, b"", signature).unwrap_or(false))
}

#[cfg(test)]
mod tests {
    use super::*;
    use hex_literal::hex;

    /// Round 123 of the real beacon, as https://api.drand.sh publishes it.
    #[test]
    fn the_real_beacon_is_checked() {
        let key = G2PubkeyRfc::from_variable(&HexBinary::from_hex(QUICKNET_KEY).unwrap()).unwrap();
        let signature = hex!("b75c69d0b72a5d906e854e808ba7e2accb1542ac355ae486d591aa9d43765482e26cd02df835d3546d23c4b13e0dfc92");
        assert!(key.verify(123, b"", &signature).unwrap());
        assert!(!key.verify(124, b"", &signature).unwrap());
    }

    #[test]
    fn rounds_and_their_times() {
        let b = Beacon { public_key: Binary::default(), genesis: 1000, period: 3 };
        assert_eq!([0, 1000, 1001, 1003, 1004].map(|t| round_from(&b, t)), [1, 1, 2, 2, 3]);
        assert_eq!([1, 2, 3].map(|r| round_at(&b, r)), [1000, 1003, 1006]);
    }
}
