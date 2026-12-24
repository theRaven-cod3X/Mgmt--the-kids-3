//! The DAO's common life (the Charter, Part XI; public/civic.js): honours, field grants and the Games of Life.
//!
//! - **Honours** are badges for service. There is no message that passes one on, and none adds weight to a vote. A
//!   member takes an honour themselves, once the record shows what it is for, so nobody has to accept one. Only a
//!   jury that finds it never happened takes one back. The Assembly gives one kind by vote: a translation, which no
//!   record here can show.
//! - **Field grants.** Each year every seat has the same budget: together 5% of what the treasury held when the year
//!   began. One grant takes at most a quarter of its field's budget. Half is paid when the vote is carried out, half
//!   once the work is published and a week has passed without a jury saying no. The rest goes back to the treasury.
//! - **The Games of Life** are in the middle of every term and last 30 days. Members enter worlds that the chain itself
//!   replayed, or a mosaic that the members approve of. The prize is an honour, never a coin. While they are on, the
//!   Senate opens no new proposal (dao-assembly asks `truce`).
//! - The only coins here are the second halves of grants.

use cosmwasm_std::{
    to_json_binary, Addr, BankMsg, Binary, Coin, CosmosMsg, Deps, DepsMut, Empty, Env, MessageInfo, Order, Response, StdError, StdResult,
    Storage, Uint128, WasmMsg,
};
use cw_storage_plus::{Bound, Item, Map};
use dao_common::life::*;
use dao_common::msg::civic::*;
use dao_common::msg::jury::Matter;
use dao_common::msg::{chain, jury, members, senate};
use dao_common::{day_secs, Lot, Verdict, REHEARSAL_DAY};
use serde::{Deserialize, Serialize};

const CONTRACT: &str = "crates.io:dao-civic";
/// A mosaic is 16 by 16.
const SQUARES: usize = 256;
/// The beacon's round for a tie comes this long after the Games (as in dao-jury).
const AHEAD: u64 = 600;
const REHEARSAL_AHEAD: u64 = 30;
/// A validator begins the watch this early in a term.
const WATCH_DAYS: u64 = 30;
/// Grants in one programme.
const MOST_GRANTS: usize = 50;

#[derive(Serialize, Deserialize, Clone)]
struct Config {
    members: Addr,
    timelock: Addr,
    jury: Addr,
    senate: Addr,
    founder: Addr,
    denom: String,
    rules: CivicRules,
    day_secs: u64,
}

#[derive(Serialize, Deserialize, Clone)]
struct Work {
    seat: u8,
    year: u64,
    to: Addr,
    amount: Uint128,
    purpose: String,
    granted: u64,
    link: Option<String>,
    delivered: Option<u64>,
    /// A jury looks at it, or has looked.
    judged: bool,
    cleared: bool,
    end: Option<bool>,
}
impl Work {
    fn halves(&self) -> (Uint128, Uint128) {
        let first = self.amount / Uint128::new(2);
        (first, self.amount - first)
    }
}

#[derive(Serialize, Deserialize, Clone)]
struct Badge {
    at: u64,
    ended: Option<Ended>,
}

#[derive(Serialize, Deserialize, Clone)]
struct Life {
    world: String,
    generations: u64,
    cells: u32,
    at: u64,
}
impl Life {
    /// Most generations first, then fewest cells, then the earliest.
    fn rank(&self) -> (std::cmp::Reverse<u64>, u32, u64) {
        (std::cmp::Reverse(self.generations), self.cells, self.at)
    }
}

const CONFIG: Item<Config> = Item::new("config");
const GRANTS: Map<u64, Work> = Map::new("grants");
const NEXT_GRANT: Item<u64> = Item::new("next_grant");
/// (year, seat) → granted in it
const GRANTED: Map<(u64, u8), Uint128> = Map::new("granted");
/// (member, honour, fact)
const HONOURS: Map<(&Addr, &str, &str), Badge> = Map::new("honours");
/// The honours in the order they were taken, for a new chain.
const ORDER: Map<u64, (Addr, Honour, String)> = Map::new("order");
const TAKEN: Item<u64> = Item::new("taken");
const WATCHING: Map<(u32, &Addr), ()> = Map::new("watching");

const LONG_LIFE: Map<(u32, &Addr), Life> = Map::new("long_life");
/// (term, world) → who entered it does not matter: everyone who grew it wins.
const SHARED: Map<(u32, &str), ()> = Map::new("shared");
const MOSAICS: Map<(u32, u32), MosaicEntry> = Map::new("mosaics");
const MOSAIC_OF: Map<(u32, &Addr), u32> = Map::new("mosaic_of");
const HOW_MANY: Map<u32, u32> = Map::new("how_many");
const APPROVALS: Map<(u32, &Addr), Vec<u32>> = Map::new("approvals");
const SEEDS: Map<u32, Binary> = Map::new("seeds");
/// The window as it was when the first entry came, so a vote on the rules moves no Games that have begun.
const WINDOWS: Map<u32, (u64, u64)> = Map::new("windows");

fn refused(why: impl Into<String>) -> StdError {
    StdError::generic_err(why)
}
fn check(problem: Option<String>) -> StdResult<()> {
    problem.map_or(Ok(()), |why| Err(refused(why)))
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn instantiate(deps: DepsMut, env: Env, _info: MessageInfo, msg: InstantiateMsg) -> StdResult<Response> {
    cw2::set_contract_version(deps.storage, CONTRACT, env!("CARGO_PKG_VERSION"))?;
    let rules = msg.rules.unwrap_or_else(CivicRules::charter);
    check(rules.problem())?;
    let addr = |a: &str| deps.api.addr_validate(a);
    let cfg = Config {
        members: addr(&msg.members)?,
        timelock: addr(&msg.timelock)?,
        jury: addr(&msg.jury)?,
        senate: addr(&msg.senate)?,
        founder: addr(&msg.founder)?,
        denom: msg.denom,
        rules,
        day_secs: day_secs(msg.rehearsal, &env.block.chain_id).map_err(refused)?,
    };
    CONFIG.save(deps.storage, &cfg)?;
    NEXT_GRANT.save(deps.storage, &1)?;
    TAKEN.save(deps.storage, &0)?;
    let now = env.block.time.seconds();
    for h in msg.honours {
        let who = deps.api.addr_validate(&h.to)?;
        give(deps.storage, &who, h.honour, &h.fact, h.at)?;
        HONOURS.save(deps.storage, (&who, h.honour.key(), &h.fact), &Badge { at: h.at, ended: h.ended })?;
    }
    // The first stone. There is one.
    if !HONOURS.has(deps.storage, (&cfg.founder, Honour::Founder.key(), "genesis")) {
        give(deps.storage, &cfg.founder, Honour::Founder, "genesis", now)?;
    }
    Ok(Response::new().add_attribute("action", "instantiate"))
}

fn give(store: &mut dyn Storage, to: &Addr, honour: Honour, fact: &str, at: u64) -> StdResult<()> {
    if HONOURS.has(store, (to, honour.key(), fact)) {
        return Err(refused("An honour is given once for each fact."));
    }
    HONOURS.save(store, (to, honour.key(), fact), &Badge { at, ended: None })?;
    let n = TAKEN.load(store)? + 1;
    TAKEN.save(store, &n)?;
    ORDER.save(store, n, &(to.clone(), honour, fact.to_string()))
}

fn is_member(deps: Deps, cfg: &Config, who: &Addr) -> StdResult<bool> {
    let m: Option<members::MemberInfo> = deps.querier.query_wasm_smart(&cfg.members, &members::QueryMsg::MemberInfo { addr: who.to_string() })?;
    Ok(m.is_some())
}
fn terms(deps: Deps, cfg: &Config) -> StdResult<senate::ConfigResponse> {
    deps.querier.query_wasm_smart(&cfg.senate, &senate::QueryMsg::Config {})
}

// ---------- The Games ----------

/// The Games open in the middle of a term (gamesWindow in civic.js).
fn window(deps: Deps, cfg: &Config, terms: &Terms, term: u32) -> StdResult<(u64, u64)> {
    if let Some(w) = WINDOWS.may_load(deps.storage, term)? {
        return Ok(w);
    }
    let (from, to) = terms.of(term);
    let opens = from + (to - from) / 2;
    // in a short rehearsal they still end before the term does
    Ok((opens, (opens + cfg.rules.games_days * cfg.day_secs).min(to)))
}

/// The term of the Games that are on, and their window.
fn on_now(deps: Deps, cfg: &Config, now: u64) -> StdResult<Option<(u32, (u64, u64))>> {
    let t = terms(deps, cfg)?;
    let w = window(deps, cfg, &t.terms, t.term)?;
    Ok((now >= w.0 && now < w.1).then_some((t.term, w)))
}

fn long_life(store: &dyn Storage, term: u32) -> StdResult<Vec<LongLife>> {
    let mut all: Vec<(Addr, Life)> = LONG_LIFE.prefix(term).range(store, None, None, Order::Ascending).collect::<StdResult<_>>()?;
    all.sort_by_key(|(_, l)| l.rank());
    Ok(all.into_iter().map(|(by, l)| LongLife { by: by.into(), world: l.world, generations: l.generations, cells: l.cells, at: l.at }).collect())
}

/// Every entered world, the one that the most members grew first; then the longest lived, then who got there first.
fn shared(deps: Deps, env: &Env, term: u32, (from, to): (u64, u64)) -> StdResult<Vec<SharedWorld>> {
    let mut all = vec![];
    for world in SHARED.prefix(term).keys(deps.storage, None, None, Order::Ascending) {
        let world = world?;
        if let Some(g) = chain::ask::<chain::Growers>(deps, env, &chain::Question::Growers { world: world.clone(), from, to })? {
            all.push(SharedWorld { world, members: g.members, generations: g.generations, last: g.last });
        }
    }
    all.sort_by_key(|w| (std::cmp::Reverse(w.members.len()), std::cmp::Reverse(w.generations), w.last));
    Ok(all)
}

fn mosaics(store: &dyn Storage, term: u32) -> StdResult<Vec<MosaicEntry>> {
    MOSAICS.prefix(term).range(store, None, None, Order::Ascending).map(|m| m.map(|(_, m)| m)).collect()
}

/// The mosaics that lead: one, or a tie.
fn leading(all: &[MosaicEntry]) -> Vec<u32> {
    let live = || all.iter().filter(|m| !m.struck);
    let most = live().map(|m| m.approvals).max().unwrap_or(0);
    live().filter(|m| m.approvals == most).map(|m| m.id).collect()
}

fn best_mosaic(store: &dyn Storage, term: u32, all: &[MosaicEntry]) -> StdResult<Option<u32>> {
    let lead = leading(all);
    if lead.len() < 2 {
        return Ok(lead.first().copied());
    }
    Ok(SEEDS.may_load(store, term)?.and_then(|seed| Lot::new(&seed, lead.len() as u64).next()).map(|n| lead[n as usize - 1]))
}

fn tie_round(deps: Deps, cfg: &Config, closes: u64) -> StdResult<jury::RoundResponse> {
    let ahead = if cfg.day_secs == REHEARSAL_DAY { REHEARSAL_AHEAD } else { AHEAD };
    deps.querier.query_wasm_smart(&cfg.jury, &jury::QueryMsg::RoundFrom { at: closes + ahead })
}

// ---------- Grants ----------

fn grants_problem(deps: Deps, cfg: &Config, seat: u8, year: u64, treasury: Uint128, grants: &[Grant]) -> StdResult<Option<String>> {
    let no = |why: &str| Ok(Some(why.to_string()));
    if !seat_ok(seat) {
        return no("The Senate has seats 1 to 27.");
    }
    if grants.is_empty() || grants.len() > MOST_GRANTS {
        return no("A programme has 1 to 50 grants.");
    }
    let founding = terms(deps, cfg)?.founding;
    let budget = cfg.rules.field_budget(treasury);
    let most = budget.mul_floor(cfg.rules.max_grant_share);
    let mut total = GRANTED.may_load(deps.storage, (year, seat))?.unwrap_or_default();
    let mut seen: Vec<&str> = vec![];
    for g in grants {
        let Ok(to) = deps.api.addr_validate(&g.to) else { return no("A grant goes to a member's address.") };
        if g.amount.is_zero() {
            return no("A grant is an amount of dukáty.");
        }
        if g.amount > most {
            return Ok(Some(format!("One grant takes at most {} {} of its field's yearly budget of {}.", most, cfg.denom, budget)));
        }
        if let Some(why) = text_problem("What a grant pays for", &g.purpose, 200) {
            return Ok(Some(why));
        }
        if seen.contains(&g.to.as_str()) {
            return no("One grant per person in a programme.");
        }
        seen.push(&g.to);
        if !is_member(deps, cfg, &to)? {
            return no("Grants go to members: adults with a wallet.");
        }
        if founding && to == cfg.founder {
            return no("The Founder receives no grant while he steers.");
        }
        let office: senate::OfficeResponse = deps.querier.query_wasm_smart(&cfg.senate, &senate::QueryMsg::Office { addr: g.to.clone() })?;
        if office.seat.is_some() {
            return no("A senator receives no grant while in office.");
        }
        total += g.amount;
    }
    if total > budget {
        return no("The programme is larger than what is left of the field's budget this year.");
    }
    Ok(None)
}

fn pay(cfg: &Config, to: &Addr, amount: Uint128) -> Vec<CosmosMsg> {
    if amount.is_zero() {
        return vec![];
    }
    vec![BankMsg::Send { to_address: to.to_string(), amount: vec![Coin { denom: cfg.denom.clone(), amount }] }.into()]
}

fn grant_view(cfg: &Config, id: u64, w: Work) -> GrantResponse {
    let until = w.delivered.map(|t| t + OBJECTION_DAYS * cfg.day_secs);
    let stage = match (w.end, w.judged && !w.cleared, w.delivered) {
        (Some(true), ..) => GrantStage::Paid,
        (Some(false), ..) => GrantStage::Returned,
        (None, true, _) => GrantStage::Judged,
        (None, _, Some(_)) => GrantStage::Published,
        _ => GrantStage::Working,
    };
    GrantResponse {
        id,
        seat: w.seat,
        year: w.year,
        to: w.to.into(),
        amount: w.amount,
        purpose: w.purpose,
        granted: w.granted,
        due: w.granted + GRANT_DAYS * cfg.day_secs,
        link: w.link,
        objections_until: until,
        stage,
    }
}

// ---------- Honours ----------

fn number(fact: &str, before: &str) -> Option<u64> {
    let n = fact.strip_prefix(before)?;
    // "7", not "07": a fact has one spelling
    n.parse().ok().filter(|v: &u64| v.to_string() == n)
}

/// Does the record show that this member earned this honour? The facts read "jury:7", "panel:7", "term:1", "grant:3",
/// "games:0" and "games:0:mosaic".
fn earned(deps: Deps, env: &Env, cfg: &Config, who: &Addr, honour: Honour, fact: &str) -> StdResult<bool> {
    let now = env.block.time.seconds();
    let games = |fact: &str| -> Option<(u32, String)> {
        let mut parts = fact.splitn(3, ':');
        let term = number(&format!("{}:{}", parts.next()?, parts.next()?), "games:")? as u32;
        Some((term, parts.next().unwrap_or("").to_string()))
    };
    Ok(match honour {
        Honour::Juror | Honour::Panelist => {
            let panel = honour == Honour::Panelist;
            let Some(id) = number(fact, if panel { "panel:" } else { "jury:" }) else { return Ok(false) };
            let c: jury::CaseResponse = deps.querier.query_wasm_smart(&cfg.jury, &jury::QueryMsg::Case { id })?;
            matches!(c.matter, Matter::Panel { .. }) == panel
                && matches!(c.stage, jury::Stage::Decided { .. })
                && c.jurors.iter().any(|j| j.addr == who.as_str() && j.answer.is_some())
        }
        Honour::Senator => match number(fact, "term:") {
            Some(term) => deps.querier.query_wasm_smart(&cfg.senate, &senate::QueryMsg::Served { addr: who.to_string(), term: term as u32 })?,
            None => false,
        },
        Honour::Validator => {
            let Some(term) = number(fact, "term:") else { return Ok(false) };
            let end = terms(deps, cfg)?.terms.of(term as u32).1;
            let l: Option<chain::Licence> = chain::ask(deps, env, &chain::Question::Licence(who.to_string()))?.flatten();
            WATCHING.has(deps.storage, (term as u32, who))
                && now >= end
                && l.is_some_and(|l: chain::Licence| l.until >= end && !l.revoked && !l.lied)
                && chain::ask(deps, env, &chain::Question::Keeps(who.to_string()))?.unwrap_or(false)
        }
        Honour::Grantee => match number(fact, "grant:") {
            Some(id) => GRANTS.may_load(deps.storage, id)?.is_some_and(|w| w.to == *who && w.end == Some(true)),
            None => false,
        },
        Honour::Player | Honour::Wreath => {
            let Some((term, event)) = games(fact) else { return Ok(false) };
            let w = window(deps, cfg, &terms(deps, cfg)?.terms, term)?;
            if now < w.1 {
                return Ok(false);
            }
            let mine = |by: &str| by == who.as_str();
            let all = mosaics(deps.storage, term)?;
            if honour == Honour::Player {
                event.is_empty()
                    && fact.matches(':').count() == 1
                    && (LONG_LIFE.has(deps.storage, (term, who))
                        || all.iter().any(|m| !m.struck && mine(&m.by))
                        || shared(deps, env, term, w)?.iter().any(|s| s.members.iter().any(|m| mine(m))))
            } else {
                match event.as_str() {
                    "long-life" => long_life(deps.storage, term)?.first().is_some_and(|l| mine(&l.by)),
                    "shared-world" => shared(deps, env, term, w)?.first().is_some_and(|s| s.members.iter().any(|m| mine(m))),
                    "mosaic" => {
                        let best = best_mosaic(deps.storage, term, &all)?;
                        all.iter().any(|m| Some(m.id) == best && mine(&m.by))
                    }
                    _ => false,
                }
            }
        }
        // by the Assembly's vote, and at the first block
        Honour::Translator | Honour::Founder => false,
    })
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn execute(deps: DepsMut, env: Env, info: MessageInfo, msg: ExecuteMsg) -> StdResult<Response> {
    let mut cfg = CONFIG.load(deps.storage)?;
    let now = env.block.time.seconds();
    let me = info.sender.clone();
    let only_timelock = || -> StdResult<()> {
        if info.sender != cfg.timelock {
            return Err(refused("Only the timelock, carrying out an adopted proposal, may do this."));
        }
        Ok(())
    };
    let only_juries = || -> StdResult<()> {
        if info.sender != cfg.jury {
            return Err(refused("Only the juries do this."));
        }
        Ok(())
    };
    let done = |what: &str| Response::new().add_attribute("action", what);
    if !matches!(msg, ExecuteMsg::Programme { .. }) && !info.funds.is_empty() {
        return Err(refused("Nothing here costs a coin."));
    }
    match msg {
        ExecuteMsg::SetRules { rules } => {
            only_timelock()?;
            check(rules.problem())?;
            cfg.rules = rules;
            CONFIG.save(deps.storage, &cfg)?;
            Ok(done("set_rules"))
        }
        ExecuteMsg::Programme { seat, year, treasury, grants } => {
            only_timelock()?;
            check(grants_problem(deps.as_ref(), &cfg, seat, year, treasury, &grants)?)?;
            let total = grants.iter().fold(Uint128::zero(), |sum, g| sum + g.amount);
            if info.funds != [Coin { denom: cfg.denom.clone(), amount: total }] {
                return Err(refused("A programme comes with its coins."));
            }
            let mut msgs = vec![];
            let mut id = NEXT_GRANT.load(deps.storage)?;
            for g in grants {
                let to = deps.api.addr_validate(&g.to)?;
                let w = Work { seat, year, to: to.clone(), amount: g.amount, purpose: g.purpose, granted: now, link: None, delivered: None, judged: false, cleared: false, end: None };
                msgs.extend(pay(&cfg, &to, w.halves().0));
                GRANTS.save(deps.storage, id, &w)?;
                id += 1;
            }
            NEXT_GRANT.save(deps.storage, &id)?;
            GRANTED.update(deps.storage, (year, seat), |n| -> StdResult<_> { Ok(n.unwrap_or_default() + total) })?;
            Ok(done("programme").add_messages(msgs))
        }
        ExecuteMsg::GiveHonour { to, fact } => {
            only_timelock()?;
            check(text_problem("The translation's name", &fact, 100))?;
            let who = deps.api.addr_validate(&to)?;
            if !is_member(deps.as_ref(), &cfg, &who)? {
                return Err(refused("Honours are for members."));
            }
            give(deps.storage, &who, Honour::Translator, &fact, now)?;
            Ok(done("give_honour"))
        }
        ExecuteMsg::Deliver { grant, link } => {
            check(link_problem(&Some(link.clone())))?;
            let mut w = GRANTS.may_load(deps.storage, grant)?.ok_or_else(|| refused("There is no such grant."))?;
            if w.to != me {
                return Err(refused("Whoever got the grant publishes the work."));
            }
            if w.end.is_some() || w.judged {
                return Err(refused("This grant is settled, or a jury looks at it."));
            }
            w.link = Some(link);
            w.delivered = Some(now);
            GRANTS.save(deps.storage, grant, &w)?;
            Ok(done("deliver").add_attribute("grant", grant.to_string()))
        }
        ExecuteMsg::Settle { grant } => {
            let mut w = GRANTS.may_load(deps.storage, grant)?.ok_or_else(|| refused("There is no such grant."))?;
            if w.end.is_some() {
                return Err(refused("This grant is settled."));
            }
            if w.judged && !w.cleared {
                return Err(refused("A jury looks at this work."));
            }
            let paid = match w.delivered {
                Some(t) if w.cleared || now >= t + OBJECTION_DAYS * cfg.day_secs => true,
                Some(_) => return Err(refused("Members may object for a week after the work is published.")),
                None if now >= w.granted + GRANT_DAYS * cfg.day_secs => false,
                None => return Err(refused("The work is not published yet.")),
            };
            w.end = Some(paid);
            GRANTS.save(deps.storage, grant, &w)?;
            let to = if paid { w.to.clone() } else { cfg.timelock.clone() };
            Ok(done("settle").add_messages(pay(&cfg, &to, w.halves().1)).add_attribute("paid", paid.to_string()))
        }
        ExecuteMsg::Claim { honour, fact } => {
            if fact.len() > 100 || !is_member(deps.as_ref(), &cfg, &me)? {
                return Err(refused("Honours are for members, for a recorded fact."));
            }
            if !earned(deps.as_ref(), &env, &cfg, &me, honour, &fact)? {
                return Err(refused("The record does not show this."));
            }
            give(deps.storage, &me, honour, &fact, now)?;
            Ok(done("claim"))
        }
        ExecuteMsg::Renounce { honour, fact } => {
            let mut b = HONOURS.may_load(deps.storage, (&me, honour.key(), &fact))?.filter(|b| b.ended.is_none()).ok_or_else(|| refused("You do not hold this honour."))?;
            b.ended = Some(Ended::Renounced);
            HONOURS.save(deps.storage, (&me, honour.key(), &fact), &b)?;
            Ok(done("renounce"))
        }
        ExecuteMsg::Watch {} => {
            let t = terms(deps.as_ref(), &cfg)?;
            if now >= t.term_starts + WATCH_DAYS * cfg.day_secs {
                return Err(refused("A watch begins in the first 30 days of a term."));
            }
            if !chain::ask::<bool>(deps.as_ref(), &env, &chain::Question::Keeps(me.to_string()))?.unwrap_or(false) {
                return Err(refused("You do not keep the chain."));
            }
            WATCHING.save(deps.storage, (t.term, &me), &())?;
            Ok(done("watch"))
        }

        ExecuteMsg::Enter { event, world } => {
            let (term, w) = entering(deps.as_ref(), &cfg, now, &me)?;
            match event {
                Event::LongLife => {
                    let game: Option<chain::Game> = chain::ask(deps.as_ref(), &env, &chain::Question::Game(world.clone()))?.flatten();
                    let g = game.ok_or_else(|| refused("The chain has no such world."))?;
                    if g.by != me.as_str() || g.at < w.0 {
                        return Err(refused("Enter a world that you brought to the chain while the Games are on."));
                    }
                    if g.level != 0 || !g.settled {
                        return Err(refused("The long life is for the classic board, and for worlds that settle."));
                    }
                    let mine = Life { world, generations: g.generations, cells: g.cells, at: g.at };
                    match LONG_LIFE.may_load(deps.storage, (term, &me))? {
                        Some(best) if best.rank() <= mine.rank() => return Err(refused("Your entry is already as good.")),
                        _ => LONG_LIFE.save(deps.storage, (term, &me), &mine)?,
                    }
                }
                Event::SharedWorld => {
                    let game: Option<chain::Game> = chain::ask(deps.as_ref(), &env, &chain::Question::Game(world))?.flatten();
                    let root = game.ok_or_else(|| refused("The chain has no such world."))?.root;
                    let q = chain::Question::Growers { world: root.clone(), from: w.0, to: w.1 };
                    let g: chain::Growers = chain::ask(deps.as_ref(), &env, &q)?.ok_or_else(|| refused("The chain has no such world."))?;
                    if !g.members.iter().any(|m| m == me.as_str()) {
                        return Err(refused("Enter a world that you helped to grow while the Games are on."));
                    }
                    if SHARED.has(deps.storage, (term, &root)) {
                        return Err(refused("This world is entered already, for everyone who grows it."));
                    }
                    SHARED.save(deps.storage, (term, &root), &())?;
                }
            }
            WINDOWS.save(deps.storage, term, &w)?;
            Ok(done("enter"))
        }
        ExecuteMsg::Mosaic { title, squares } => {
            let (term, w) = entering(deps.as_ref(), &cfg, now, &me)?;
            check(text_problem("A title", &title, 60))?;
            if squares.len() != SQUARES || !squares.bytes().all(|b| b.is_ascii_digit()) || squares.bytes().all(|b| b == b'0') {
                return Err(refused("A mosaic has 16 by 16 squares, in nine colours or empty."));
            }
            if MOSAIC_OF.has(deps.storage, (term, &me)) {
                return Err(refused("One mosaic for each member."));
            }
            let id = HOW_MANY.may_load(deps.storage, term)?.unwrap_or(0) + 1;
            HOW_MANY.save(deps.storage, term, &id)?;
            MOSAIC_OF.save(deps.storage, (term, &me), &id)?;
            MOSAICS.save(deps.storage, (term, id), &MosaicEntry { id, by: me.to_string(), title, squares, approvals: 0, struck: false })?;
            WINDOWS.save(deps.storage, term, &w)?;
            Ok(done("mosaic").add_attribute("id", id.to_string()))
        }
        ExecuteMsg::Approve { mut entries } => {
            let (term, _) = entering(deps.as_ref(), &cfg, now, &me)?;
            entries.sort();
            entries.dedup();
            if entries.len() > 1000 {
                return Err(refused("At most 1,000 at once."));
            }
            for id in APPROVALS.may_load(deps.storage, (term, &me))?.unwrap_or_default() {
                let mut m = MOSAICS.load(deps.storage, (term, id))?;
                m.approvals -= 1;
                MOSAICS.save(deps.storage, (term, id), &m)?;
            }
            for id in &entries {
                let mut m = MOSAICS.may_load(deps.storage, (term, *id))?.ok_or_else(|| refused("There is no such mosaic."))?;
                if m.by == me.as_str() {
                    return Err(refused("Approving your own counts for nothing."));
                }
                m.approvals += 1;
                MOSAICS.save(deps.storage, (term, *id), &m)?;
            }
            APPROVALS.save(deps.storage, (term, &me), &entries)?;
            Ok(done("approve"))
        }
        ExecuteMsg::Draw { term, signature } => {
            let w = window(deps.as_ref(), &cfg, &terms(deps.as_ref(), &cfg)?.terms, term)?;
            if now < w.1 || SEEDS.has(deps.storage, term) || leading(&mosaics(deps.storage, term)?).len() < 2 {
                return Err(refused("There is no tie to break."));
            }
            let round = tie_round(deps.as_ref(), &cfg, w.1)?.round;
            let random: Binary = deps.querier.query_wasm_smart(&cfg.jury, &jury::QueryMsg::Randomness { round, signature })?;
            let mut seed = b"mosaic".to_vec();
            seed.extend(term.to_be_bytes());
            seed.extend(random.as_slice());
            SEEDS.save(deps.storage, term, &seed.into())?;
            Ok(done("draw"))
        }

        ExecuteMsg::Ask { matter } => {
            only_juries()?;
            match &matter {
                Matter::Grant { grant } => {
                    let mut w = GRANTS.may_load(deps.storage, *grant)?.ok_or_else(|| refused("There is no such grant."))?;
                    if w.end.is_some() || w.judged || w.delivered.map_or(true, |t| now >= t + OBJECTION_DAYS * cfg.day_secs) {
                        return Err(refused("A member objects in the week after the work is published, and once."));
                    }
                    w.judged = true;
                    GRANTS.save(deps.storage, *grant, &w)?;
                }
                Matter::Honour { to, honour, fact } => {
                    held(deps.as_ref(), to, *honour, fact)?;
                }
                Matter::Mosaic { term, entry } => {
                    if MOSAICS.may_load(deps.storage, (*term, *entry))?.map_or(true, |m| m.struck) {
                        return Err(refused("There is no such mosaic."));
                    }
                }
                _ => return Err(refused("This is not for the common life.")),
            }
            Ok(done("ask"))
        }
        ExecuteMsg::Judged { matter, verdict } => {
            only_juries()?;
            let mut msgs = vec![];
            match matter {
                Matter::Grant { grant } => {
                    let mut w = GRANTS.load(deps.storage, grant)?;
                    if verdict == Some(Verdict::False) {
                        w.end = Some(false);
                        msgs = pay(&cfg, &cfg.timelock, w.halves().1);
                    } else {
                        w.cleared = true;
                    }
                    GRANTS.save(deps.storage, grant, &w)?;
                }
                Matter::Honour { to, honour, fact } if verdict == Some(Verdict::False) => {
                    // the member may have said no meanwhile
                    if let Ok((who, mut b)) = held(deps.as_ref(), &to, honour, &fact) {
                        b.ended = Some(Ended::Struck);
                        HONOURS.save(deps.storage, (&who, honour.key(), &fact), &b)?;
                    }
                }
                Matter::Mosaic { term, entry } if verdict == Some(Verdict::False) => {
                    let mut m = MOSAICS.load(deps.storage, (term, entry))?;
                    m.struck = true;
                    MOSAICS.save(deps.storage, (term, entry), &m)?;
                    SEEDS.remove(deps.storage, term); // another tie needs its own draw; the round stays the same
                }
                _ => {}
            }
            Ok(done("judged").add_messages(msgs))
        }
    }
    .map(|r| match active(&cfg, &me) {
        Some(m) => r.add_message(m),
        None => r,
    })
}

/// Playing and approving wake a member. The juries and the timelock are nobody's sign of life.
fn active(cfg: &Config, who: &Addr) -> Option<WasmMsg> {
    if *who == cfg.timelock || *who == cfg.jury {
        return None;
    }
    let msg = to_json_binary(&members::ExecuteMsg::Active { addr: who.to_string() }).ok()?;
    Some(WasmMsg::Execute { contract_addr: cfg.members.to_string(), msg, funds: vec![] })
}

fn entering(deps: Deps, cfg: &Config, now: u64, who: &Addr) -> StdResult<(u32, (u64, u64))> {
    let games = on_now(deps, cfg, now)?.ok_or_else(|| refused("The Games of Life are not on now."))?;
    if !is_member(deps, cfg, who)? {
        return Err(refused("The Games of Life are for members."));
    }
    Ok(games)
}

fn held(deps: Deps, to: &str, honour: Honour, fact: &str) -> StdResult<(Addr, Badge)> {
    let who = deps.api.addr_validate(to)?;
    let b = HONOURS.may_load(deps.storage, (&who, honour.key(), fact))?.filter(|b| b.ended.is_none()).ok_or_else(|| refused("Nobody holds this honour."))?;
    Ok((who, b))
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn migrate(deps: DepsMut, _env: Env, _msg: Empty) -> StdResult<Response> {
    dao_common::migrate(deps.storage, CONTRACT, env!("CARGO_PKG_VERSION"))
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn query(deps: Deps, env: Env, msg: QueryMsg) -> StdResult<Binary> {
    let cfg = CONFIG.load(deps.storage)?;
    let now = env.block.time.seconds();
    let honour = |to: Addr, honour: Honour, fact: String| -> StdResult<HonourResponse> {
        let b = HONOURS.load(deps.storage, (&to, honour.key(), &fact))?;
        Ok(HonourResponse { to: to.into(), honour, fact, at: b.at, ended: b.ended })
    };
    match msg {
        QueryMsg::Config {} => to_json_binary(&ConfigResponse { rules: cfg.rules, denom: cfg.denom, day_secs: cfg.day_secs }),
        QueryMsg::Truce {} => to_json_binary(&on_now(deps, &cfg, now)?.is_some()),
        QueryMsg::CheckProgramme { seat, year, treasury, grants } => to_json_binary(&grants_problem(deps, &cfg, seat, year, treasury, &grants)?),
        QueryMsg::Granted { seat, year } => to_json_binary(&GRANTED.may_load(deps.storage, (year, seat))?.unwrap_or_default()),
        QueryMsg::Grants { before, limit } => {
            let all: Vec<GrantResponse> = GRANTS
                .range(deps.storage, None, before.map(Bound::exclusive), Order::Descending)
                .take(limit.unwrap_or(20).min(50) as usize)
                .map(|g| g.map(|(id, w)| grant_view(&cfg, id, w)))
                .collect::<StdResult<_>>()?;
            to_json_binary(&all)
        }
        QueryMsg::HonoursOf { addr } => {
            let who = deps.api.addr_validate(&addr)?;
            let kinds = [
                Honour::Founder,
                Honour::Wreath,
                Honour::Senator,
                Honour::Validator,
                Honour::Grantee,
                Honour::Translator,
                Honour::Panelist,
                Honour::Juror,
                Honour::Player,
            ];
            let mut all = vec![];
            for kind in kinds {
                for fact in HONOURS.prefix((&who, kind.key())).keys(deps.storage, None, None, Order::Ascending) {
                    all.push(honour(who.clone(), kind, fact?)?);
                }
            }
            to_json_binary(&all)
        }
        QueryMsg::Honours { after, limit } => {
            let all: Vec<HonourResponse> = ORDER
                .range(deps.storage, Some(Bound::exclusive(after)), None, Order::Ascending)
                .take(limit.clamp(1, 500) as usize)
                .map(|r| r.and_then(|(_, (to, kind, fact))| honour(to, kind, fact)))
                .collect::<StdResult<_>>()?;
            to_json_binary(&all)
        }
        QueryMsg::Games { term } => {
            let t = terms(deps, &cfg)?;
            let term = term.unwrap_or(t.term);
            let w = window(deps, &cfg, &t.terms, term)?;
            let all = mosaics(deps.storage, term)?;
            let over = now >= w.1;
            let tied = over && leading(&all).len() > 1 && !SEEDS.has(deps.storage, term);
            let tie = if tied { Some(tie_round(deps, &cfg, w.1)?) } else { None };
            to_json_binary(&GamesResponse {
                term,
                opens: w.0,
                closes: w.1,
                on: now >= w.0 && !over,
                long_life: long_life(deps.storage, term)?,
                shared_world: shared(deps, &env, term, w)?,
                best_mosaic: if over { best_mosaic(deps.storage, term, &all)? } else { None },
                mosaics: all,
                tie: tie.map(|r| (r.round, r.at)),
            })
        }
        QueryMsg::Approvals { term, addr } => {
            to_json_binary(&APPROVALS.may_load(deps.storage, (term, &deps.api.addr_validate(&addr)?))?.unwrap_or_default())
        }
        QueryMsg::Watching { term, addr } => to_json_binary(&WATCHING.has(deps.storage, (term, &deps.api.addr_validate(&addr)?))),
        QueryMsg::Concerned { matter } => {
            let who = match matter {
                Matter::Grant { grant } => GRANTS.may_load(deps.storage, grant)?.map(|w| w.to.to_string()),
                Matter::Honour { to, .. } => Some(to),
                Matter::Mosaic { term, entry } => MOSAICS.may_load(deps.storage, (term, entry))?.map(|m| m.by),
                _ => None,
            };
            to_json_binary(&who.into_iter().collect::<Vec<_>>())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_fact_has_one_spelling() {
        assert_eq!(number("jury:7", "jury:"), Some(7));
        for bad in ["jury:07", "jury:+7", "jury:", "jury: 7", "panel:7"] {
            assert_eq!(number(bad, "jury:"), None, "{bad}");
        }
    }

    #[test]
    fn a_long_life_then_few_cells_then_first_come() {
        let l = |generations, cells, at| Life { world: String::new(), generations, cells, at };
        let mut all = [l(5, 3, 1), l(9, 8, 2), l(9, 4, 9), l(9, 4, 3)];
        all.sort_by_key(Life::rank);
        assert_eq!(all.map(|l| (l.generations, l.cells, l.at)), [(9, 4, 3), (9, 4, 9), (9, 8, 2), (5, 3, 1)]);
    }

    #[test]
    fn struck_mosaics_do_not_lead() {
        let m = |id, approvals, struck| MosaicEntry { id, by: String::new(), title: String::new(), squares: String::new(), approvals, struck };
        assert_eq!(leading(&[m(1, 3, true), m(2, 2, false), m(3, 2, false), m(4, 0, false)]), [2, 3]);
        assert!(leading(&[]).is_empty());
    }
}
