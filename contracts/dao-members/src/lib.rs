//! The DAO's member list (the Charter, Part I and II; audit findings D1 and D9).
//!
//! - **One member, one vote.** Every member weighs 1; there is no way to set another weight. It answers the cw4
//!   queries (`member`, `list_members`, `total_weight`) so ordinary tools can read it.
//! - **The admin is the timelock**, never a person's key: adding anyone by decision waits for the vote. No vote ends a
//!   membership.
//! - **The registrar** (the game server's key) may only add members, at most `daily_cap` a day, and give notice only to
//!   those it added itself, for example when a player erases their account: at most 1% of the members a day. The
//!   membership goes on for seven days, and a member who says "I stay" is out of the registrar's reach for good.
//!   A stolen server key can neither buy the vote nor empty the Assembly.
//! - **Proof of time.** A new member's vote counts once they have been a member for `maturity_days` (30). The
//!   Assembly asks `electorate` and `may_vote` for the moment a vote opened, so joining late cannot swing it, and a
//!   vote goes by the maturity that was in force then. The count is exact and cheap: joins are an append-only log in time order, and departures a Fenwick tree over it.
//! - **Sleeping members** (Part II). Whoever has neither voted nor played for a year can be marked as asleep, by anyone.
//!   They keep every right and still sit in the lot, and no quorum counts them. Voting or playing wakes them.
//! - **Juries** (dao-jury) are drawn here, by a lot over the join log. Leaving moves nobody else's place in it. A jury
//!   may end a membership that a person holds beside their own, and nothing else.
//! - **A new chain** takes the members along with the moment each joined, so nobody waits twice or skips the wait.
//! - **The right to leave** works at any time, paused or not. **The pause** is the Senate's, and it stops the registrar.
//!   Where there is no Senate, the Founder may stop the registrar in the founding term, for 7 days at most and not
//!   again for 30 days.

use cosmwasm_std::{
    to_json_binary, Addr, Binary, Deps, DepsMut, Empty, Env, MessageInfo, Order, Response, StdError, StdResult,
    Storage,
};
use cw_storage_plus::{Bound, Item, Map};
use dao_common::msg::members::*;
use dao_common::msg::{chain, senate};
use dao_common::{day_secs, maturity_ok, notices_a_day, Lot, HANDOVER, MATURITY_DAYS, NOTICE_DAYS, PAUSE_DAYS, PAUSE_REST_DAYS, SLEEP_DAYS};
use serde::{Deserialize, Serialize};

const CONTRACT: &str = "crates.io:dao-members";

#[derive(Serialize, Deserialize, Clone)]
struct Config {
    timelock: Addr,
    founder: Addr,
    registrar: Option<Addr>,
    jury: Option<Addr>,
    daily_cap: u32,
    maturity_days: u64,
    day_secs: u64,
    founding_until: u64,
    started: u64,
    senate: Option<Addr>,
    chambers: Vec<Addr>,
}

#[derive(Serialize, Deserialize, Clone)]
struct Entry {
    joined_at: u64,
    by_registrar: bool,
    seq: u64,
}

const CONFIG: Item<Config> = Item::new("config");
const MEMBERS: Map<&Addr, Entry> = Map::new("members");
const COUNT: Item<u64> = Item::new("count");
/// The join log: seq (from 1) → joined_at, in time order.
const LOG: Map<u64, u64> = Map::new("log");
/// Who stands at each place of the log. Empty once they left.
const PLACES: Map<u64, Addr> = Map::new("places");
const LOG_LEN: Item<u64> = Item::new("log_len");
/// A Fenwick tree over the log: how many of the first n joins have left since.
const GONE: Map<u64, u64> = Map::new("gone");
/// The same for the members who sleep, and who they are.
const SLEEPING: Map<u64, u64> = Map::new("sleeping");
const ASLEEP: Map<&Addr, ()> = Map::new("asleep");
const ASLEEP_COUNT: Item<u64> = Item::new("asleep_count");
/// When a member last took part, as the DAO's contracts told.
const ACTIVE: Map<&Addr, u64> = Map::new("active");
const FENWICK_SIZE: u64 = 1 << 32;
/// (day number, members the registrar added that day)
const REGISTERED_TODAY: Item<(u64, u32)> = Item::new("registered_today");
const PAUSED_UNTIL: Item<u64> = Item::new("paused_until");
/// Until then the registrar cannot be paused again.
const PAUSE_NEXT: Item<u64> = Item::new("pause_next");
/// Members the registrar gave notice to, and from when their membership can be ended.
const NOTICES: Map<&Addr, u64> = Map::new("notices");
/// (day number, notices given that day)
const NOTICED_TODAY: Item<(u64, u32)> = Item::new("noticed_today");
/// The maturity in days, from each moment it changed. A list from before this was kept has only the one in `Config`.
const MATURITY: Map<u64, u64> = Map::new("maturity");

fn refused(why: impl Into<String>) -> StdError {
    StdError::generic_err(why)
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn instantiate(deps: DepsMut, env: Env, _info: MessageInfo, msg: InstantiateMsg) -> StdResult<Response> {
    cw2::set_contract_version(deps.storage, CONTRACT, env!("CARGO_PKG_VERSION"))?;
    let day = day_secs(msg.rehearsal, &env.block.chain_id).map_err(refused)?;
    let maturity_days = msg.maturity_days.unwrap_or(MATURITY_DAYS);
    if !maturity_ok(maturity_days) {
        return Err(refused("A new member waits 0 to 90 days."));
    }
    let cfg = Config {
        timelock: deps.api.addr_validate(&msg.timelock)?,
        founder: deps.api.addr_validate(&msg.founder)?,
        registrar: msg.registrar.map(|r| deps.api.addr_validate(&r)).transpose()?,
        jury: msg.jury.map(|j| deps.api.addr_validate(&j)).transpose()?,
        daily_cap: msg.daily_cap,
        maturity_days,
        day_secs: day,
        founding_until: match msg.founding_until {
            Some(t) if msg.rehearsal => t,
            Some(t) if t != HANDOVER => return Err(refused("The founding term ends on 25 April 2030, as the Charter says.")),
            _ => HANDOVER,
        },
        started: env.block.time.seconds(),
        senate: msg.senate.map(|s| deps.api.addr_validate(&s)).transpose()?,
        chambers: msg.chambers.iter().map(|c| deps.api.addr_validate(c)).collect::<StdResult<_>>()?,
    };
    CONFIG.save(deps.storage, &cfg)?;
    COUNT.save(deps.storage, &0)?;
    LOG_LEN.save(deps.storage, &0)?;
    ASLEEP_COUNT.save(deps.storage, &0)?;
    PAUSED_UNTIL.save(deps.storage, &0)?;
    MATURITY.save(deps.storage, 0, &maturity_days)?;
    for a in &msg.initial {
        let a = deps.api.addr_validate(a)?;
        add(deps.storage, &a, 0, false)?;
    }
    let mut last = 0;
    for m in &msg.carried {
        let a = deps.api.addr_validate(&m.addr)?;
        if m.joined_at < last || m.joined_at > env.block.time.seconds() || !add(deps.storage, &a, m.joined_at, m.by_registrar)? {
            return Err(refused("Members move once each, in the order they joined."));
        }
        last = m.joined_at;
    }
    Ok(Response::new().add_attribute("action", "instantiate").add_attribute("members", msg.initial.len().to_string()))
}

fn add(store: &mut dyn Storage, a: &Addr, at: u64, by_registrar: bool) -> StdResult<bool> {
    if MEMBERS.has(store, a) {
        return Ok(false);
    }
    let seq = LOG_LEN.load(store)? + 1;
    LOG.save(store, seq, &at)?;
    LOG_LEN.save(store, &seq)?;
    PLACES.save(store, seq, a)?;
    MEMBERS.save(store, a, &Entry { joined_at: at, by_registrar, seq })?;
    COUNT.update(store, |n| -> StdResult<u64> { Ok(n + 1) })?;
    Ok(true)
}

/// Adds one place to a Fenwick tree over the log, or takes it out again.
fn mark(store: &mut dyn Storage, tree: &Map<u64, u64>, seq: u64, on: bool) -> StdResult<()> {
    let mut i = seq;
    while i <= FENWICK_SIZE {
        let v = tree.may_load(store, i)?.unwrap_or(0);
        tree.save(store, i, &(if on { v + 1 } else { v - 1 }))?;
        i += i & i.wrapping_neg();
    }
    Ok(())
}

fn wake(store: &mut dyn Storage, a: &Addr) -> StdResult<()> {
    if !ASLEEP.has(store, a) {
        return Ok(());
    }
    ASLEEP.remove(store, a);
    ASLEEP_COUNT.update(store, |n| -> StdResult<u64> { Ok(n - 1) })?;
    let seq = MEMBERS.load(store, a)?.seq;
    mark(store, &SLEEPING, seq, false)
}

/// When this member last voted or played. A game reaches the chain without this contract, so it asks the chain.
fn last_active(deps: Deps, env: &Env, cfg: &Config, a: &Addr, e: &Entry) -> StdResult<u64> {
    let played: u64 = chain::ask(deps, env, &chain::Question::Played(a.to_string()))?.unwrap_or(0);
    Ok(ACTIVE.may_load(deps.storage, a)?.unwrap_or(0).max(e.joined_at).max(cfg.started).max(played))
}

fn remove(store: &mut dyn Storage, a: &Addr) -> StdResult<bool> {
    let Some(e) = MEMBERS.may_load(store, a)? else { return Ok(false) };
    wake(store, a)?;
    ACTIVE.remove(store, a);
    NOTICES.remove(store, a);
    MEMBERS.remove(store, a);
    PLACES.remove(store, e.seq);
    COUNT.update(store, |n| -> StdResult<u64> { Ok(n - 1) })?;
    mark(store, &GONE, e.seq, true)?;
    Ok(true)
}

fn among_first(store: &dyn Storage, tree: &Map<u64, u64>, mut n: u64) -> StdResult<u64> {
    let mut sum = 0;
    while n > 0 {
        sum += tree.may_load(store, n)?.unwrap_or(0);
        n -= n & n.wrapping_neg();
    }
    Ok(sum)
}

/// Joins with joined_at <= cutoff: the log is in time order, so a binary search finds them.
fn joined_by(store: &dyn Storage, cutoff: u64) -> StdResult<u64> {
    let (mut lo, mut hi) = (0u64, LOG_LEN.load(store)?);
    while lo < hi {
        let mid = lo + (hi - lo + 1) / 2;
        if LOG.load(store, mid)? <= cutoff {
            lo = mid;
        } else {
            hi = mid - 1;
        }
    }
    Ok(lo)
}

/// Whoever had joined by then had a vote at `at`, by the maturity in force at that moment.
fn matured_cutoff(store: &dyn Storage, cfg: &Config, at: u64) -> StdResult<Option<u64>> {
    let then = MATURITY.range(store, None, Some(Bound::inclusive(at)), Order::Descending).next().transpose()?;
    let days = then.map_or(cfg.maturity_days, |(_, days)| days);
    Ok(at.checked_sub(days * cfg.day_secs))
}

/// Is the registrar stopped, by the pause here or by the Senate's?
fn paused(deps: Deps, cfg: &Config, now: u64) -> StdResult<bool> {
    if PAUSED_UNTIL.load(deps.storage)? > now {
        return Ok(true);
    }
    let Some(senate) = &cfg.senate else { return Ok(false) };
    let p: senate::PauseResponse = deps.querier.query_wasm_smart(senate, &senate::QueryMsg::Pause {})?;
    Ok(p.paused)
}

/// The places of the log whose members' votes counted at `at`. Before the maturity has passed since the epoch, only
/// founding members (joined_at 0) count.
fn joined_for(store: &dyn Storage, cfg: &Config, at: u64) -> StdResult<u64> {
    joined_by(store, matured_cutoff(store, cfg, at)?.unwrap_or(0))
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
        ExecuteMsg::UpdateMembers { add: adds, remove: removes } => {
            only_timelock()?;
            if !removes.is_empty() {
                return Err(refused("No vote ends a membership."));
            }
            for a in adds {
                add(deps.storage, &deps.api.addr_validate(&a)?, now, false)?;
            }
            Ok(Response::new().add_attribute("action", "update_members"))
        }
        ExecuteMsg::SetRegistrar { registrar, daily_cap } => {
            only_timelock()?;
            cfg.registrar = registrar.map(|r| deps.api.addr_validate(&r)).transpose()?;
            cfg.daily_cap = daily_cap;
            CONFIG.save(deps.storage, &cfg)?;
            Ok(Response::new().add_attribute("action", "set_registrar"))
        }
        ExecuteMsg::SetMaturity { days } => {
            only_timelock()?;
            if !maturity_ok(days) {
                return Err(refused("A new member waits 0 to 90 days."));
            }
            if MATURITY.is_empty(deps.storage) {
                MATURITY.save(deps.storage, 0, &cfg.maturity_days)?;
            }
            MATURITY.save(deps.storage, now, &days)?;
            cfg.maturity_days = days;
            CONFIG.save(deps.storage, &cfg)?;
            Ok(Response::new().add_attribute("action", "set_maturity"))
        }
        ExecuteMsg::Register { addrs } => {
            if Some(&info.sender) != cfg.registrar.as_ref() {
                return Err(refused("Only the registrar registers members."));
            }
            if paused(deps.as_ref(), &cfg, now)? {
                return Err(refused("The registrar is paused."));
            }
            let today = now / cfg.day_secs;
            let (day, mut done) = REGISTERED_TODAY.may_load(deps.storage)?.unwrap_or((today, 0));
            if day != today {
                done = 0;
            }
            let mut added = 0u32;
            for a in addrs {
                if add(deps.storage, &deps.api.addr_validate(&a)?, now, true)? {
                    added += 1;
                }
            }
            if done + added > cfg.daily_cap {
                return Err(refused(format!("The registrar adds at most {} members a day.", cfg.daily_cap)));
            }
            REGISTERED_TODAY.save(deps.storage, &(today, done + added))?;
            Ok(Response::new().add_attribute("action", "register").add_attribute("added", added.to_string()))
        }
        ExecuteMsg::Unregister { addrs } => {
            if Some(&info.sender) != cfg.registrar.as_ref() {
                return Err(refused("Only the registrar unregisters members."));
            }
            if paused(deps.as_ref(), &cfg, now)? {
                return Err(refused("The registrar is paused."));
            }
            let today = now / cfg.day_secs;
            let (_, done) = NOTICED_TODAY.may_load(deps.storage)?.filter(|(day, _)| *day == today).unwrap_or((today, 0));
            let most = notices_a_day(COUNT.load(deps.storage)?);
            let ends_from = now + NOTICE_DAYS * cfg.day_secs;
            let mut noticed = vec![];
            for a in addrs {
                let a = deps.api.addr_validate(&a)?;
                match MEMBERS.may_load(deps.storage, &a)? {
                    Some(e) if e.by_registrar => {}
                    Some(_) => return Err(refused("The registrar gives notice only to members it added itself, and not to those who said that they stay.")),
                    None => continue,
                }
                if !NOTICES.has(deps.storage, &a) && !noticed.contains(&a) {
                    noticed.push(a);
                }
            }
            let given = noticed.len() as u32;
            if done + given > most {
                return Err(refused(format!("The registrar gives notice to at most {most} members a day.")));
            }
            for a in &noticed {
                NOTICES.save(deps.storage, a, &ends_from)?;
            }
            NOTICED_TODAY.save(deps.storage, &(today, done + given))?;
            Ok(Response::new().add_attribute("action", "unregister").add_attribute("ends_from", ends_from.to_string()))
        }
        ExecuteMsg::CarryOut { addrs } => {
            if paused(deps.as_ref(), &cfg, now)? {
                return Err(refused("The registrar is paused, and its notices wait."));
            }
            for a in addrs {
                let a = deps.api.addr_validate(&a)?;
                let ends_from = NOTICES.may_load(deps.storage, &a)?.ok_or_else(|| refused("This member has no notice."))?;
                if now < ends_from {
                    return Err(refused(format!("Not before {ends_from}: the member may still say that they stay.")));
                }
                remove(deps.storage, &a)?;
            }
            Ok(Response::new().add_attribute("action", "carry_out"))
        }
        ExecuteMsg::Stay {} => {
            let mut e = MEMBERS.may_load(deps.storage, &info.sender)?.ok_or_else(|| refused("Not a member."))?;
            e.by_registrar = false;
            MEMBERS.save(deps.storage, &info.sender, &e)?;
            NOTICES.remove(deps.storage, &info.sender);
            Ok(Response::new().add_attribute("action", "stay"))
        }
        ExecuteMsg::End { addrs } => {
            if Some(&info.sender) != cfg.jury.as_ref() {
                return Err(refused("Only a jury ends a membership held twice."));
            }
            for a in addrs {
                remove(deps.storage, &deps.api.addr_validate(&a)?)?;
            }
            Ok(Response::new().add_attribute("action", "end"))
        }
        ExecuteMsg::Leave {} => {
            if !remove(deps.storage, &info.sender)? {
                return Err(refused("Not a member."));
            }
            Ok(Response::new().add_attribute("action", "leave"))
        }
        ExecuteMsg::Active { addr } => {
            if !cfg.chambers.contains(&info.sender) {
                return Err(refused("Only the DAO's contracts tell who took part."));
            }
            let a = deps.api.addr_validate(&addr)?;
            if MEMBERS.has(deps.storage, &a) {
                ACTIVE.save(deps.storage, &a, &now)?;
                wake(deps.storage, &a)?;
            }
            Ok(Response::new())
        }
        ExecuteMsg::Wake {} => {
            if !MEMBERS.has(deps.storage, &info.sender) {
                return Err(refused("Not a member."));
            }
            ACTIVE.save(deps.storage, &info.sender, &now)?;
            wake(deps.storage, &info.sender)?;
            Ok(Response::new().add_attribute("action", "wake"))
        }
        ExecuteMsg::Sleep { addrs } => {
            for a in addrs {
                let a = deps.api.addr_validate(&a)?;
                let e = MEMBERS.may_load(deps.storage, &a)?.ok_or_else(|| refused("Not a member."))?;
                if now < last_active(deps.as_ref(), &env, &cfg, &a, &e)? + SLEEP_DAYS * cfg.day_secs {
                    return Err(refused("This member voted or played less than a year ago."));
                }
                if !ASLEEP.has(deps.storage, &a) {
                    ASLEEP.save(deps.storage, &a, &())?;
                    ASLEEP_COUNT.update(deps.storage, |n| -> StdResult<u64> { Ok(n + 1) })?;
                    mark(deps.storage, &SLEEPING, e.seq, true)?;
                }
            }
            Ok(Response::new().add_attribute("action", "sleep"))
        }
        ExecuteMsg::Pause {} => {
            if info.sender != cfg.founder || now >= cfg.founding_until {
                return Err(refused("Only the Founder, in the founding term, may pause the registrar."));
            }
            if cfg.senate.is_some() {
                return Err(refused("There is one emergency pause, in the Senate's contract. It stops the registrar too."));
            }
            if now < PAUSED_UNTIL.load(deps.storage)?.max(PAUSE_NEXT.may_load(deps.storage)?.unwrap_or(0)) {
                return Err(refused("The registrar was paused not long ago. A longer pause is the Assembly's."));
            }
            let until = now + PAUSE_DAYS * cfg.day_secs;
            PAUSED_UNTIL.save(deps.storage, &until)?;
            PAUSE_NEXT.save(deps.storage, &(until + PAUSE_REST_DAYS * cfg.day_secs))?;
            Ok(Response::new().add_attribute("action", "pause"))
        }
        ExecuteMsg::Unpause {} => {
            if info.sender != cfg.founder && info.sender != cfg.timelock {
                return Err(refused("Only the Founder or the timelock may lift the pause."));
            }
            PAUSED_UNTIL.save(deps.storage, &0)?;
            Ok(Response::new().add_attribute("action", "unpause"))
        }
    }
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn migrate(deps: DepsMut, _env: Env, _msg: Empty) -> StdResult<Response> {
    dao_common::migrate(deps.storage, CONTRACT, env!("CARGO_PKG_VERSION"))
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn query(deps: Deps, env: Env, msg: QueryMsg) -> StdResult<Binary> {
    let cfg = CONFIG.load(deps.storage)?;
    match msg {
        QueryMsg::Config {} => {
            let until = PAUSED_UNTIL.load(deps.storage)?;
            to_json_binary(&ConfigResponse {
                timelock: cfg.timelock.to_string(),
                founder: cfg.founder.to_string(),
                registrar: cfg.registrar.map(|r| r.to_string()),
                daily_cap: cfg.daily_cap,
                maturity_days: cfg.maturity_days,
                day_secs: cfg.day_secs,
                paused_until: (until > env.block.time.seconds()).then_some(until),
                members: COUNT.load(deps.storage)?,
                asleep: ASLEEP_COUNT.load(deps.storage)?,
            })
        }
        QueryMsg::Member { addr, .. } => {
            let a = deps.api.addr_validate(&addr)?;
            to_json_binary(&MemberResponse { weight: MEMBERS.has(deps.storage, &a).then_some(1) })
        }
        QueryMsg::ListMembers { start_after, limit } => {
            let start = start_after.map(|s| deps.api.addr_validate(&s)).transpose()?;
            let members = MEMBERS
                .keys(deps.storage, start.as_ref().map(Bound::exclusive), None, Order::Ascending)
                .take(limit.unwrap_or(30).min(100) as usize)
                .map(|k| k.map(|addr| Member { addr: addr.to_string(), weight: 1 }))
                .collect::<StdResult<_>>()?;
            to_json_binary(&MemberListResponse { members })
        }
        QueryMsg::TotalWeight { .. } => to_json_binary(&TotalWeightResponse { weight: COUNT.load(deps.storage)? }),
        QueryMsg::MemberInfo { addr } => {
            let a = deps.api.addr_validate(&addr)?;
            let ends_from = NOTICES.may_load(deps.storage, &a)?;
            to_json_binary(&MEMBERS.may_load(deps.storage, &a)?.map(|e| MemberInfo { joined_at: e.joined_at, by_registrar: e.by_registrar, ends_from }))
        }
        QueryMsg::Notices { start_after, limit } => {
            let start = start_after.map(|s| deps.api.addr_validate(&s)).transpose()?;
            let list = NOTICES
                .range(deps.storage, start.as_ref().map(Bound::exclusive), None, Order::Ascending)
                .take(limit.unwrap_or(30).min(100) as usize)
                .map(|n| n.map(|(addr, ends_from)| Notice { addr: addr.into(), ends_from }))
                .collect::<StdResult<Vec<_>>>()?;
            to_json_binary(&list)
        }
        QueryMsg::Electorate { at } => {
            let joined = joined_for(deps.storage, &cfg, at)?;
            to_json_binary(&(joined - among_first(deps.storage, &GONE, joined)? - among_first(deps.storage, &SLEEPING, joined)?))
        }
        QueryMsg::Activity { addr } => {
            let a = deps.api.addr_validate(&addr)?;
            let e = MEMBERS.may_load(deps.storage, &a)?.ok_or_else(|| refused("Not a member."))?;
            let last = last_active(deps, &env, &cfg, &a, &e)?;
            to_json_binary(&ActivityResponse { asleep: ASLEEP.has(deps.storage, &a), last, sleeps_from: last + SLEEP_DAYS * cfg.day_secs })
        }
        QueryMsg::JoinedFor { at } => to_json_binary(&joined_for(deps.storage, &cfg, at)?),
        QueryMsg::Lot { seed, among, seats, except } => {
            let mut drawn: Vec<String> = vec![];
            for place in Lot::new(&seed, among.min(LOG_LEN.load(deps.storage)?)) {
                if drawn.len() >= seats as usize {
                    break;
                }
                if let Some(a) = PLACES.may_load(deps.storage, place)? {
                    if !except.contains(&a.to_string()) {
                        drawn.push(a.into());
                    }
                }
            }
            to_json_binary(&drawn)
        }
        QueryMsg::Carry { after, limit } => {
            let limit = limit.clamp(1, 500) as usize;
            let places: Vec<(u64, Addr)> = PLACES
                .range(deps.storage, Some(Bound::exclusive(after)), None, Order::Ascending)
                .take(limit)
                .collect::<StdResult<_>>()?;
            let next = if places.len() == limit { places.last().map(|(seq, _)| *seq) } else { None };
            let members = places
                .into_iter()
                .map(|(_, a)| {
                    let e = MEMBERS.load(deps.storage, &a)?;
                    Ok(CarriedMember { addr: a.into(), joined_at: e.joined_at, by_registrar: e.by_registrar })
                })
                .collect::<StdResult<_>>()?;
            to_json_binary(&CarryResponse { members, next })
        }
        QueryMsg::MayVote { addr, at } => {
            let a = deps.api.addr_validate(&addr)?;
            let ok = match MEMBERS.may_load(deps.storage, &a)? {
                Some(e) => e.joined_at == 0 || matured_cutoff(deps.storage, &cfg, at)?.is_some_and(|c| e.joined_at <= c),
                None => false,
            };
            to_json_binary(&ok)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use cosmwasm_std::from_json;
    use cosmwasm_std::testing::{mock_dependencies, mock_env, mock_info};

    const DAY: u64 = 86_400;

    fn setup() -> (cosmwasm_std::OwnedDeps<cosmwasm_std::MemoryStorage, cosmwasm_std::testing::MockApi, cosmwasm_std::testing::MockQuerier>, Env) {
        let mut deps = mock_dependencies();
        let env = mock_env();
        let msg = InstantiateMsg {
            timelock: "timelock".into(),
            founder: "founder".into(),
            initial: vec!["founder".into(), "alice".into()],
            registrar: Some("server".into()),
            daily_cap: 3,
            maturity_days: None,
            jury: Some("jury".into()),
            carried: vec![],
            founding_until: None,
            senate: None,
            chambers: vec!["assembly".into()],
            rehearsal: false,
        };
        instantiate(deps.as_mut(), env.clone(), mock_info("deployer", &[]), msg).unwrap();
        (deps, env)
    }
    fn at(env: &Env, secs: u64) -> Env {
        let mut e = env.clone();
        e.block.time = e.block.time.plus_seconds(secs);
        e
    }
    fn electorate(deps: Deps, env: &Env, at: u64) -> u64 {
        from_json(query(deps, env.clone(), QueryMsg::Electorate { at }).unwrap()).unwrap()
    }

    #[test]
    fn registrar_adds_weight_one_with_a_daily_cap() {
        let (mut deps, env) = setup();
        let reg = |deps: DepsMut, env: &Env, a: Vec<&str>| {
            execute(deps, env.clone(), mock_info("server", &[]), ExecuteMsg::Register { addrs: a.into_iter().map(String::from).collect() })
        };
        reg(deps.as_mut(), &env, vec!["bob1", "bob2", "bob3"]).unwrap();
        assert!(reg(deps.as_mut(), &env, vec!["bob4"]).is_err());
        reg(deps.as_mut(), &at(&env, DAY), vec!["bob4"]).unwrap();
        let w: MemberResponse = from_json(query(deps.as_ref(), env.clone(), QueryMsg::Member { addr: "bob4".into(), at_height: None }).unwrap()).unwrap();
        assert_eq!(w.weight, Some(1));
        // only what it added itself
        let e = execute(deps.as_mut(), env.clone(), mock_info("server", &[]), ExecuteMsg::Unregister { addrs: vec!["alice".into()] });
        assert!(e.is_err());
        // nobody else may update members
        let e = execute(deps.as_mut(), env.clone(), mock_info("founder", &[]), ExecuteMsg::UpdateMembers { add: vec!["xavier".into()], remove: vec![] });
        assert!(e.is_err());
        // and nobody at all ends a membership by a vote
        let vote = |add: &[&str], remove: &[&str]| ExecuteMsg::UpdateMembers { add: add.iter().map(|a| a.to_string()).collect(), remove: remove.iter().map(|a| a.to_string()).collect() };
        assert!(execute(deps.as_mut(), env.clone(), mock_info("timelock", &[]), vote(&["xavier"], &["alice"])).is_err());
        execute(deps.as_mut(), env.clone(), mock_info("timelock", &[]), vote(&["xavier"], &[])).unwrap();
    }

    #[test]
    fn the_registrar_gives_notice_and_the_member_decides() {
        let (mut deps, env) = setup();
        for day in 0..2 {
            let addrs = (0..3).map(|i| format!("bob{day}x{i}")).collect();
            execute(deps.as_mut(), at(&env, day * DAY), mock_info("server", &[]), ExecuteMsg::Register { addrs }).unwrap();
        }
        let list = |who: &[&str]| who.iter().map(|a| a.to_string()).collect::<Vec<_>>();
        let notice = |deps: DepsMut, day: u64, who: &[&str]| execute(deps, at(&env, day * DAY), mock_info("server", &[]), ExecuteMsg::Unregister { addrs: list(who) });
        let end = |deps: DepsMut, day: u64, who: &str| execute(deps, at(&env, day * DAY), mock_info("anyone", &[]), ExecuteMsg::CarryOut { addrs: list(&[who]) });
        let count = |deps: Deps| COUNT.load(deps.storage).unwrap();
        // one a day while there are fewer than 200 members, and nobody is gone at once
        assert!(notice(deps.as_mut(), 1, &["bob0x0", "bob0x1"]).is_err());
        assert!(execute(deps.as_mut(), at(&env, DAY), mock_info("founder", &[]), ExecuteMsg::Unregister { addrs: list(&["bob0x0"]) }).is_err());
        notice(deps.as_mut(), 1, &["bob0x0"]).unwrap();
        assert!(notice(deps.as_mut(), 1, &["bob0x1"]).is_err());
        notice(deps.as_mut(), 2, &["bob0x1"]).unwrap();
        notice(deps.as_mut(), 3, &["bob0x0"]).unwrap(); // the same notice again moves nothing
        assert_eq!(count(deps.as_ref()), 8);
        let all: Vec<Notice> = from_json(query(deps.as_ref(), env.clone(), QueryMsg::Notices { start_after: None, limit: None }).unwrap()).unwrap();
        let t0 = env.block.time.seconds();
        assert_eq!(all, [("bob0x0", 8), ("bob0x1", 9)].map(|(a, d)| Notice { addr: a.into(), ends_from: t0 + d * DAY }));
        assert!(end(deps.as_mut(), 7, "bob0x0").is_err());
        assert!(end(deps.as_mut(), 8, "bob1x0").is_err(), "no notice");
        end(deps.as_mut(), 8, "bob0x0").unwrap();
        assert_eq!(count(deps.as_ref()), 7);
        // whoever says that they stay is out of the registrar's reach
        execute(deps.as_mut(), at(&env, 9 * DAY), mock_info("bob0x1", &[]), ExecuteMsg::Stay {}).unwrap();
        assert!(end(deps.as_mut(), 9, "bob0x1").is_err());
        assert!(notice(deps.as_mut(), 9, &["bob0x1"]).is_err());
        // a pause stops notices, and those already given
        notice(deps.as_mut(), 10, &["bob0x2"]).unwrap();
        execute(deps.as_mut(), at(&env, 16 * DAY), mock_info("founder", &[]), ExecuteMsg::Pause {}).unwrap();
        assert!(end(deps.as_mut(), 17, "bob0x2").is_err() && notice(deps.as_mut(), 17, &["bob1x0"]).is_err());
        end(deps.as_mut(), 23, "bob0x2").unwrap();
        assert_eq!([0, 99, 199, 200, 5_000].map(notices_a_day), [1, 1, 1, 2, 50]);
    }

    #[test]
    fn a_vote_goes_by_the_maturity_of_its_day() {
        let (mut deps, env) = setup();
        let t0 = env.block.time.seconds();
        execute(deps.as_mut(), env.clone(), mock_info("server", &[]), ExecuteMsg::Register { addrs: vec!["bob1".into(), "bob2".into()] }).unwrap();
        let old = t0 + 10 * DAY;
        assert_eq!(electorate(deps.as_ref(), &env, old), 2);
        execute(deps.as_mut(), at(&env, 12 * DAY), mock_info("timelock", &[]), ExecuteMsg::SetMaturity { days: 5 }).unwrap();
        assert_eq!([old, t0 + 12 * DAY - 1, t0 + 12 * DAY].map(|t| electorate(deps.as_ref(), &env, t)), [2, 2, 4]);
        let may = |at: u64| -> bool { from_json(query(deps.as_ref(), env.clone(), QueryMsg::MayVote { addr: "bob1".into(), at }).unwrap()).unwrap() };
        assert!(!may(old) && may(t0 + 12 * DAY));
    }

    #[test]
    fn electorate_counts_matured_members_exactly() {
        let (mut deps, env) = setup();
        let t0 = env.block.time.seconds();
        execute(deps.as_mut(), env.clone(), mock_info("server", &[]), ExecuteMsg::Register { addrs: vec!["bob1".into(), "bob2".into()] }).unwrap();
        execute(deps.as_mut(), at(&env, 10 * DAY), mock_info("server", &[]), ExecuteMsg::Register { addrs: vec!["bob3".into()] }).unwrap();
        // founding members count at once
        assert_eq!(electorate(deps.as_ref(), &env, t0), 2);
        assert_eq!(electorate(deps.as_ref(), &env, t0 + 30 * DAY), 4);
        assert_eq!(electorate(deps.as_ref(), &env, t0 + 40 * DAY), 5);
        // leaving takes them out of every count
        execute(deps.as_mut(), env.clone(), mock_info("bob2", &[]), ExecuteMsg::Leave {}).unwrap();
        execute(deps.as_mut(), env.clone(), mock_info("alice", &[]), ExecuteMsg::Leave {}).unwrap();
        assert_eq!(electorate(deps.as_ref(), &env, t0), 1);
        assert_eq!(electorate(deps.as_ref(), &env, t0 + 40 * DAY), 3);
        let may: bool = from_json(query(deps.as_ref(), env.clone(), QueryMsg::MayVote { addr: "bob3".into(), at: t0 + 39 * DAY }).unwrap()).unwrap();
        assert!(!may);
        let may: bool = from_json(query(deps.as_ref(), env.clone(), QueryMsg::MayVote { addr: "bob3".into(), at: t0 + 40 * DAY }).unwrap()).unwrap();
        assert!(may);
    }

    #[test]
    fn a_lot_draws_members_and_leaving_moves_nobody_else() {
        let (mut deps, env) = setup();
        let t0 = env.block.time.seconds();
        for n in 0..10 {
            let addrs = (0..3).map(|i| format!("member{n}x{i}")).collect();
            execute(deps.as_mut(), at(&env, n * DAY), mock_info("server", &[]), ExecuteMsg::Register { addrs }).unwrap();
        }
        let ask = |deps: Deps, msg: QueryMsg| query(deps, env.clone(), msg).unwrap();
        let joined = |deps: Deps, at: u64| -> u64 { from_json(ask(deps, QueryMsg::JoinedFor { at })).unwrap() };
        assert_eq!(joined(deps.as_ref(), t0), 2);
        let among = joined(deps.as_ref(), t0 + 34 * DAY);
        assert_eq!(among, 17, "the founders, and five days of three");
        let lot = |deps: Deps, seats: u32, except: Vec<String>| -> Vec<String> {
            from_json(ask(deps, QueryMsg::Lot { seed: b"public".into(), among, seats, except })).unwrap()
        };
        let five = lot(deps.as_ref(), 5, vec![]);
        assert_eq!(five.len(), 5);
        let more = lot(deps.as_ref(), 99, vec![]);
        assert_eq!((more.len(), &more[..5]), (17, &five[..]));
        assert!(more.iter().all(|a| !a.starts_with("member5")), "whoever joined too late sits on no jury");
        let without: Vec<String> = more.iter().filter(|a| **a != five[1]).cloned().collect();
        assert_eq!(lot(deps.as_ref(), 99, vec![five[1].clone()]), without);
        execute(deps.as_mut(), env.clone(), mock_info(&five[1], &[]), ExecuteMsg::Leave {}).unwrap();
        assert_eq!(joined(deps.as_ref(), t0 + 34 * DAY), 17);
        assert_eq!(lot(deps.as_ref(), 99, vec![]), without);
        // a jury ends a membership, and nobody else does
        let end = |deps: DepsMut, who: &str| execute(deps, env.clone(), mock_info(who, &[]), ExecuteMsg::End { addrs: vec![five[2].clone()] });
        assert!(end(deps.as_mut(), "founder").is_err());
        end(deps.as_mut(), "jury").unwrap();
        assert_eq!(lot(deps.as_ref(), 99, vec![]).len(), 15);
    }

    #[test]
    fn members_move_to_a_new_chain_with_the_time_they_waited() {
        let (mut deps, env) = setup();
        for (day, who) in [(0, "bob1"), (0, "bob2"), (12, "bob3")] {
            execute(deps.as_mut(), at(&env, day * DAY), mock_info("server", &[]), ExecuteMsg::Register { addrs: vec![who.into()] }).unwrap();
        }
        execute(deps.as_mut(), env.clone(), mock_info("bob1", &[]), ExecuteMsg::Leave {}).unwrap();
        let page = |deps: Deps, after: u64, limit: u32| -> CarryResponse { from_json(query(deps, env.clone(), QueryMsg::Carry { after, limit }).unwrap()).unwrap() };
        let all = page(deps.as_ref(), 0, 500);
        assert_eq!((all.members.len(), all.next), (4, None));
        let first = page(deps.as_ref(), 0, 3);
        assert_eq!([first.members, page(deps.as_ref(), first.next.unwrap(), 3).members].concat(), all.members);

        let start = |carried: Vec<CarriedMember>, day: u64| {
            let mut next = mock_dependencies();
            let msg = InstantiateMsg { timelock: "timelock".into(), founder: "founder".into(), initial: vec![], registrar: None, daily_cap: 0, maturity_days: None, jury: None, carried, founding_until: None, senate: None, chambers: vec![], rehearsal: false };
            instantiate(next.as_mut(), at(&env, day * DAY), mock_info("deployer", &[]), msg).map(|_| next)
        };
        let next = start(all.members.clone(), 20).unwrap();
        assert_eq!(page(next.as_ref(), 0, 500), all);
        let t0 = env.block.time.seconds();
        assert_eq!([20, 30, 41, 42].map(|d| electorate(next.as_ref(), &env, t0 + d * DAY)), [2, 3, 3, 4]);
        // nobody joins before their time, twice, or in the future
        let swapped: Vec<_> = all.members.iter().rev().cloned().collect();
        assert!(start(swapped, 20).is_err());
        assert!(start([all.members.clone(), all.members.clone()].concat(), 20).is_err());
        assert!(start(all.members, 11).is_err());
    }

    #[test]
    fn pause_stops_the_registrar_for_seven_days_but_never_leaving() {
        let (mut deps, env) = setup();
        assert!(execute(deps.as_mut(), env.clone(), mock_info("alice", &[]), ExecuteMsg::Pause {}).is_err());
        execute(deps.as_mut(), env.clone(), mock_info("founder", &[]), ExecuteMsg::Pause {}).unwrap();
        assert!(execute(deps.as_mut(), env.clone(), mock_info("server", &[]), ExecuteMsg::Register { addrs: vec!["bob".into()] }).is_err());
        execute(deps.as_mut(), env.clone(), mock_info("alice", &[]), ExecuteMsg::Leave {}).unwrap();
        // no pause on top of a pause, even if it was lifted early, and none for 30 days after it
        let pause = |deps: DepsMut, day: u64| execute(deps, at(&env, day * DAY), mock_info("founder", &[]), ExecuteMsg::Pause {});
        assert!(pause(deps.as_mut(), 6).is_err());
        execute(deps.as_mut(), at(&env, 6 * DAY), mock_info("founder", &[]), ExecuteMsg::Unpause {}).unwrap();
        execute(deps.as_mut(), at(&env, 6 * DAY), mock_info("server", &[]), ExecuteMsg::Register { addrs: vec!["bob".into()] }).unwrap();
        assert!(pause(deps.as_mut(), 7).is_err() && pause(deps.as_mut(), 36).is_err());
        pause(deps.as_mut(), 37).unwrap();
        execute(deps.as_mut(), at(&env, 44 * DAY), mock_info("server", &[]), ExecuteMsg::Register { addrs: vec!["bill".into()] }).unwrap();
    }

    #[test]
    fn maturity_stays_in_bounds() {
        let (mut deps, env) = setup();
        assert!(execute(deps.as_mut(), env.clone(), mock_info("timelock", &[]), ExecuteMsg::SetMaturity { days: 91 }).is_err());
        execute(deps.as_mut(), env.clone(), mock_info("timelock", &[]), ExecuteMsg::SetMaturity { days: 0 }).unwrap();
    }
}
