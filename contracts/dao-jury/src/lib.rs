//! Juries drawn by lot (the Charter, Parts V and VIII; public/governance.js). They decide two things:
//!
//! - **A review.** Would a proposal break a promise of Part I? Any member may ask. dao-assembly holds the proposal
//!   until the verdict, and says what the verdict does.
//! - **A fact about a world.** Any member may propose one, of a kind the Assembly chose, about a world the chain has
//!   replayed. Facts are never erased. The Assembly may put its own verdict on top of a jury's.
//!
//! **The lot.** A case fixes who can be drawn, the members whose vote counts at that moment, before anybody can know the
//! lot. The lot is one bit from the hash of each of the next 64 blocks (tools/dukat-chain/dukat/lot.go). Every member
//! gets the ticket SHA-256(`<chain>:<case>:<seed>:<address>`), and the lowest tickets have the seats. So anyone can redo
//! the draw. A member who left before the draw is not in it.
//!
//! **The verdict.** True or false needs 60% of all seats, also of those that never answered. Anything else is contested.
//! It comes as soon as no answer can change it, or when the jury's seven days are over.
//!
//! Only our own chain has the lot and the worlds, so this contract runs nowhere else.

use cosmwasm_std::{
    to_json_binary, Addr, Binary, Deps, DepsMut, Env, HexBinary, MessageInfo, Order, QueryRequest, Response, StdError, StdResult,
    WasmMsg,
};
use cw_storage_plus::{Bound, Item, Map};
use dao_common::msg::jury::*;
use dao_common::msg::{assembly, members};
use dao_common::{day_secs, is_home, HomeQuery, JuryRules, LotResponse, Verdict, STARTING_KINDS};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

const CONTRACT: &str = "crates.io:dao-jury";

#[derive(Serialize, Deserialize, Clone)]
struct Config {
    members: Addr,
    assembly: Addr,
    timelock: Addr,
    rules: JuryRules,
    kinds: Vec<String>,
    day_secs: u64,
    rehearsal: bool,
}

#[derive(Serialize, Deserialize, Clone)]
struct Case {
    subject: Subject,
    by: Addr,
    reasons: String,
    opened: u64,
    height: u64,
    lot_first: u64,
    lot_last: u64,
    seats: u32,
    needed: u32,
    days: u64,
    seed: Option<String>,
    jury: Vec<String>,
    closes: Option<u64>,
    yes: u32,
    no: u32,
    between: u32,
    verdict: Option<Verdict>,
}

/// A draw that goes through the member list page by page: how far it is, and the lowest tickets so far.
#[derive(Serialize, Deserialize, Default)]
struct Drawing {
    after: Option<String>,
    best: Vec<(String, String)>,
}

#[derive(Serialize, Deserialize, Clone)]
struct Fact {
    world: String,
    kind: String,
    value: String,
    verdicts: Vec<FactVerdict>,
}

const CONFIG: Item<Config> = Item::new("config");
const CASES: Map<u64, Case> = Map::new("cases");
const NEXT_CASE: Item<u64> = Item::new("next_case");
const DRAWINGS: Map<u64, Drawing> = Map::new("drawings");
const ANSWERS: Map<(u64, &str), Answer> = Map::new("answers");
const FACTS: Map<u64, Fact> = Map::new("facts");
const NEXT_FACT: Item<u64> = Item::new("next_fact");
const OF_WORLD: Map<(&str, u64), ()> = Map::new("of_world");
/// (world, kind, value in lowercase): the same fact is proposed only once.
const KNOWN: Map<(&str, &str, &str), u64> = Map::new("known");
/// Who has a fact before a jury now.
const PROPOSING: Map<&Addr, u64> = Map::new("proposing");

fn refused(why: impl Into<String>) -> StdError {
    StdError::generic_err(why)
}

fn lot(deps: Deps<HomeQuery>, after: u64) -> StdResult<LotResponse> {
    deps.querier.query(&QueryRequest::Custom(HomeQuery::Lot { after }))
}

fn add_fact(deps: DepsMut<HomeQuery>, f: &Fact) -> StdResult<u64> {
    let known: bool = deps.querier.query(&QueryRequest::Custom(HomeQuery::World { id: f.world.clone() }))?;
    if !known {
        return Err(refused("The chain has no such world."));
    }
    let value = f.value.to_lowercase();
    let key = (f.world.as_str(), f.kind.as_str(), value.as_str());
    if KNOWN.has(deps.storage, key) {
        return Err(refused("This fact has its case. The Assembly may decide it again, by a members' initiative."));
    }
    let id = NEXT_FACT.load(deps.storage)?;
    NEXT_FACT.save(deps.storage, &(id + 1))?;
    KNOWN.save(deps.storage, key, &id)?;
    OF_WORLD.save(deps.storage, (&f.world, id), &())?;
    FACTS.save(deps.storage, id, f)?;
    Ok(id)
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn instantiate(mut deps: DepsMut<HomeQuery>, env: Env, _info: MessageInfo, msg: InstantiateMsg) -> StdResult<Response> {
    cw2::set_contract_version(deps.storage, CONTRACT, env!("CARGO_PKG_VERSION"))?;
    if !is_home(&env.block.chain_id) {
        return Err(refused("Juries need the lot, and only our own chain draws it."));
    }
    let rules = msg.rules.unwrap_or_else(JuryRules::charter);
    if let Some(why) = rules.problem() {
        return Err(refused(why));
    }
    let cfg = Config {
        members: deps.api.addr_validate(&msg.members)?,
        assembly: deps.api.addr_validate(&msg.assembly)?,
        timelock: deps.api.addr_validate(&msg.timelock)?,
        rules,
        kinds: STARTING_KINDS.map(String::from).to_vec(),
        day_secs: day_secs(msg.rehearsal, &env.block.chain_id).map_err(refused)?,
        rehearsal: msg.rehearsal,
    };
    CONFIG.save(deps.storage, &cfg)?;
    NEXT_CASE.save(deps.storage, &1)?;
    NEXT_FACT.save(deps.storage, &1)?;
    for f in msg.carried {
        if f.verdicts.is_empty() {
            return Err(refused("Only decided facts move to a new chain."));
        }
        add_fact(deps.branch(), &Fact { world: f.world, kind: f.kind, value: f.value, verdicts: f.verdicts })?;
    }
    Ok(Response::new().add_attribute("action", "instantiate"))
}

fn is_member(deps: Deps<HomeQuery>, cfg: &Config, who: &Addr) -> StdResult<bool> {
    let info: Option<members::MemberInfo> =
        deps.querier.query_wasm_smart(&cfg.members, &members::QueryMsg::MemberInfo { addr: who.to_string() })?;
    Ok(info.is_some())
}

/// Opens a case. From here on nobody can add a name to the lot, and nobody knows it yet.
fn open(deps: DepsMut<HomeQuery>, env: &Env, cfg: &Config, by: Addr, subject: Subject, reasons: String) -> StdResult<u64> {
    if reasons.trim().is_empty() || reasons.chars().count() > 2000 {
        return Err(refused("Say why, in 1 to 2,000 characters."));
    }
    let now = env.block.time.seconds();
    let names: u64 = deps.querier.query_wasm_smart(&cfg.members, &members::QueryMsg::Electorate { at: now })?;
    let mut seats = cfg.rules.seats;
    if names < seats as u64 {
        if !cfg.rehearsal || names == 0 {
            return Err(refused(format!("A jury has {seats} members, and only {names} can be drawn.")));
        }
        seats = names as u32;
    }
    let lot = lot(deps.as_ref(), env.block.height)?;
    let id = NEXT_CASE.load(deps.storage)?;
    NEXT_CASE.save(deps.storage, &(id + 1))?;
    CASES.save(
        deps.storage,
        id,
        &Case {
            subject,
            by,
            reasons,
            opened: now,
            height: env.block.height,
            lot_first: lot.first,
            lot_last: lot.last,
            seats,
            needed: cfg.rules.needed(seats),
            days: cfg.rules.days,
            seed: None,
            jury: vec![],
            closes: None,
            yes: 0,
            no: 0,
            between: 0,
            verdict: None,
        },
    )?;
    Ok(id)
}

fn ticket(chain: &str, case: u64, seed: &str, who: &str) -> String {
    HexBinary::from(Sha256::digest(format!("{chain}:{case}:{seed}:{who}")).to_vec()).to_hex()
}

/// verdictOf() in governance.js. Missing answers never lower the bar.
fn verdict_of(c: &Case) -> Verdict {
    if c.yes >= c.needed {
        Verdict::True
    } else if c.no >= c.needed {
        Verdict::False
    } else {
        Verdict::Contested
    }
}

/// Can no further answer change the verdict?
fn is_certain(c: &Case) -> bool {
    let left = c.jury.len() as u32 - (c.yes + c.no + c.between);
    c.yes >= c.needed || c.no >= c.needed || (c.yes + left < c.needed && c.no + left < c.needed)
}

/// Writes the verdict down and tells whoever waits for it.
fn decide(deps: DepsMut<HomeQuery>, cfg: &Config, id: u64, mut c: Case, now: u64) -> StdResult<Response> {
    let verdict = verdict_of(&c);
    c.verdict = Some(verdict);
    CASES.save(deps.storage, id, &c)?;
    let done = Response::new().add_attribute("case", id.to_string()).add_attribute("verdict", format!("{verdict:?}").to_lowercase());
    match c.subject {
        Subject::Review { proposal, .. } => Ok(done.add_message(WasmMsg::Execute {
            contract_addr: cfg.assembly.to_string(),
            msg: to_json_binary(&assembly::ExecuteMsg::Settle { id: proposal, verdict })?,
            funds: vec![],
        })),
        Subject::Fact { fact } => {
            PROPOSING.remove(deps.storage, &c.by);
            add_verdict(deps, fact, FactVerdict { verdict, at: now, by_assembly: false })?;
            Ok(done)
        }
    }
}

fn add_verdict(deps: DepsMut<HomeQuery>, fact: u64, verdict: FactVerdict) -> StdResult<()> {
    let mut f = FACTS.load(deps.storage, fact)?;
    f.verdicts.push(verdict);
    FACTS.save(deps.storage, fact, &f)
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn execute(mut deps: DepsMut<HomeQuery>, env: Env, info: MessageInfo, msg: ExecuteMsg) -> StdResult<Response> {
    let mut cfg = CONFIG.load(deps.storage)?;
    let now = env.block.time.seconds();
    let only_timelock = || -> StdResult<()> {
        if info.sender != cfg.timelock {
            return Err(refused("Only the timelock, carrying out an adopted proposal, may do this."));
        }
        Ok(())
    };
    match msg {
        ExecuteMsg::Claim { proposal, promise, reasons } => {
            if !is_member(deps.as_ref(), &cfg, &info.sender)? {
                return Err(refused("Only a member may ask for a review."));
            }
            if !(1..=11).contains(&promise) {
                return Err(refused("Part I has 11 promises. Name the one this would break."));
            }
            let case = open(deps, &env, &cfg, info.sender, Subject::Review { proposal, promise }, reasons)?;
            // The Assembly refuses this where no review is possible, and then there is no case either.
            Ok(Response::new()
                .add_message(WasmMsg::Execute {
                    contract_addr: cfg.assembly.to_string(),
                    msg: to_json_binary(&assembly::ExecuteMsg::Hold { id: proposal, case })?,
                    funds: vec![],
                })
                .add_attribute("action", "claim")
                .add_attribute("case", case.to_string()))
        }
        ExecuteMsg::ProposeFact { world, kind, value, reasons } => {
            if !is_member(deps.as_ref(), &cfg, &info.sender)? {
                return Err(refused("Only a member may propose a fact."));
            }
            if PROPOSING.has(deps.storage, &info.sender) {
                return Err(refused("One fact at a time: a jury still has your last one."));
            }
            if !cfg.kinds.contains(&kind) {
                return Err(refused("The Assembly has not approved this kind of fact."));
            }
            let value = value.trim().to_string();
            if value.is_empty() || value.chars().count() > 80 || value.chars().any(char::is_control) {
                return Err(refused("A fact has a short value, at most 80 letters."));
            }
            let fact = add_fact(deps.branch(), &Fact { world, kind, value, verdicts: vec![] })?;
            PROPOSING.save(deps.storage, &info.sender, &fact)?;
            let case = open(deps, &env, &cfg, info.sender, Subject::Fact { fact }, reasons)?;
            Ok(Response::new()
                .add_attribute("action", "propose_fact")
                .add_attribute("case", case.to_string())
                .add_attribute("fact", fact.to_string()))
        }
        ExecuteMsg::Draw { case, limit } => {
            let mut c = CASES.load(deps.storage, case)?;
            if c.closes.is_some() {
                return Err(refused("This case has its jury."));
            }
            let seed = lot(deps.as_ref(), c.height)?
                .seed
                .ok_or_else(|| refused(format!("The lot is known after block {}.", c.lot_last)))?;
            let mut d = DRAWINGS.may_load(deps.storage, case)?.unwrap_or_default();
            let page: members::MaturedResponse = deps
                .querier
                .query_wasm_smart(&cfg.members, &members::QueryMsg::Matured { at: c.opened, start_after: d.after, limit })?;
            d.best.extend(page.members.into_iter().map(|m| (ticket(&env.block.chain_id, case, &seed, &m), m)));
            d.best.sort();
            d.best.truncate(c.seats as usize);
            let res = Response::new().add_attribute("action", "draw").add_attribute("case", case.to_string());
            if page.last.is_some() {
                d.after = page.last;
                DRAWINGS.save(deps.storage, case, &d)?;
                return Ok(res.add_attribute("done", "false"));
            }
            DRAWINGS.remove(deps.storage, case);
            c.jury = d.best.into_iter().map(|(_, who)| who).collect();
            c.seed = Some(seed);
            c.closes = Some(now + c.days * cfg.day_secs);
            CASES.save(deps.storage, case, &c)?;
            Ok(res.add_attribute("done", "true").add_attribute("jury", c.jury.join(",")))
        }
        ExecuteMsg::Answer { case, answer } => {
            let mut c = CASES.load(deps.storage, case)?;
            if c.verdict.is_some() || !c.closes.is_some_and(|t| now < t) {
                return Err(refused("This jury does not sit now."));
            }
            let who = info.sender.as_str();
            if !c.jury.iter().any(|j| j == who) || !is_member(deps.as_ref(), &cfg, &info.sender)? {
                return Err(refused("Only the members drawn for this case answer it."));
            }
            if ANSWERS.has(deps.storage, (case, who)) {
                return Err(refused("One answer for each juror, and it is final."));
            }
            ANSWERS.save(deps.storage, (case, who), &answer)?;
            match answer {
                Answer::True => c.yes += 1,
                Answer::False => c.no += 1,
                Answer::Between => c.between += 1,
            }
            if is_certain(&c) {
                return Ok(decide(deps, &cfg, case, c, now)?.add_attribute("action", "answer"));
            }
            CASES.save(deps.storage, case, &c)?;
            Ok(Response::new().add_attribute("action", "answer").add_attribute("case", case.to_string()))
        }
        ExecuteMsg::Count { case } => {
            let c = CASES.load(deps.storage, case)?;
            if c.verdict.is_some() || !c.closes.is_some_and(|t| now >= t) {
                return Err(refused("A case is counted once, when its jury's days are over."));
            }
            Ok(decide(deps, &cfg, case, c, now)?.add_attribute("action", "count"))
        }
        ExecuteMsg::Overrule { fact, verdict } => {
            only_timelock()?;
            if FACTS.load(deps.storage, fact)?.verdicts.is_empty() {
                return Err(refused("A jury decides first."));
            }
            add_verdict(deps, fact, FactVerdict { verdict, at: now, by_assembly: true })?;
            Ok(Response::new().add_attribute("action", "overrule").add_attribute("fact", fact.to_string()))
        }
        ExecuteMsg::SetKinds { kinds } => {
            only_timelock()?;
            let named = |k: &String| !k.is_empty() && k.trim() == k && k.chars().count() <= 40 && !k.chars().any(char::is_control);
            let twice = kinds.iter().enumerate().any(|(i, k)| kinds[..i].contains(k));
            if kinds.is_empty() || kinds.len() > 50 || !kinds.iter().all(named) || twice {
                return Err(refused("There are 1 to 50 kinds of facts, each with its own name of up to 40 letters."));
            }
            cfg.kinds = kinds;
            CONFIG.save(deps.storage, &cfg)?;
            Ok(Response::new().add_attribute("action", "set_kinds"))
        }
        ExecuteMsg::SetRules { rules } => {
            only_timelock()?;
            if let Some(why) = rules.problem() {
                return Err(refused(why));
            }
            cfg.rules = rules;
            CONFIG.save(deps.storage, &cfg)?;
            Ok(Response::new().add_attribute("action", "set_rules"))
        }
    }
}

fn view(deps: Deps<HomeQuery>, now: u64, id: u64, c: Case) -> StdResult<CaseResponse> {
    let seed = match c.seed {
        Some(s) => Some(s),
        None => lot(deps, c.height)?.seed,
    };
    let stage = match (c.verdict, c.closes) {
        (Some(_), _) => Stage::Decided,
        (_, Some(t)) if now < t => Stage::Sitting,
        (_, Some(_)) => Stage::Count,
        _ if seed.is_some() => Stage::Draw,
        _ => Stage::Lot,
    };
    Ok(CaseResponse {
        id,
        subject: c.subject,
        by: c.by.to_string(),
        reasons: c.reasons,
        opened: c.opened,
        stage,
        lot_first: c.lot_first,
        lot_last: c.lot_last,
        seed,
        seats: c.seats,
        needed: c.needed,
        jury: c.jury,
        closes: c.closes,
        yes: c.yes,
        no: c.no,
        between: c.between,
        verdict: c.verdict,
    })
}

fn view_fact(id: u64, f: Fact) -> FactResponse {
    FactResponse { id, world: f.world, kind: f.kind, value: f.value, verdicts: f.verdicts }
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn query(deps: Deps<HomeQuery>, env: Env, msg: QueryMsg) -> StdResult<Binary> {
    let now = env.block.time.seconds();
    let some = |limit: Option<u32>| limit.unwrap_or(20).min(50) as usize;
    match msg {
        QueryMsg::Config {} => {
            let cfg = CONFIG.load(deps.storage)?;
            to_json_binary(&ConfigResponse {
                members: cfg.members.to_string(),
                assembly: cfg.assembly.to_string(),
                timelock: cfg.timelock.to_string(),
                rules: cfg.rules,
                kinds: cfg.kinds,
                day_secs: cfg.day_secs,
                rehearsal: cfg.rehearsal,
            })
        }
        QueryMsg::Case { id } => to_json_binary(&view(deps, now, id, CASES.load(deps.storage, id)?)?),
        QueryMsg::Cases { before, limit } => {
            let list = CASES
                .range(deps.storage, None, before.map(Bound::exclusive), Order::Descending)
                .take(some(limit))
                .map(|r| r.and_then(|(id, c)| view(deps, now, id, c)))
                .collect::<StdResult<Vec<_>>>()?;
            to_json_binary(&list)
        }
        QueryMsg::AnswerOf { case, juror } => to_json_binary(&ANSWERS.may_load(deps.storage, (case, &juror))?),
        QueryMsg::Fact { id } => to_json_binary(&view_fact(id, FACTS.load(deps.storage, id)?)),
        QueryMsg::Facts { start_after, limit } => {
            let list = FACTS
                .range(deps.storage, start_after.map(Bound::exclusive), None, Order::Ascending)
                .take(some(limit))
                .map(|r| r.map(|(id, f)| view_fact(id, f)))
                .collect::<StdResult<Vec<_>>>()?;
            to_json_binary(&list)
        }
        QueryMsg::FactsOf { world, start_after, limit } => {
            let list = OF_WORLD
                .prefix(&world)
                .keys(deps.storage, start_after.map(Bound::exclusive), None, Order::Ascending)
                .take(some(limit))
                .map(|id| id.and_then(|id| Ok(view_fact(id, FACTS.load(deps.storage, id)?))))
                .collect::<StdResult<Vec<_>>>()?;
            to_json_binary(&list)
        }
    }
}
