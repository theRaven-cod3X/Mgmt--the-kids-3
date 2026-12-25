//! The timelock (public/timelock.js; audit findings D2, D3, D4, D9). It holds the treasury, 80% of the dukáty, and is
//! the wasm admin of every DAO contract and the admin of the member list and the coin. It does only what the
//! Assembly adopted, after the Charter's wait, and refuses anything outside the bounds no vote can move:
//!
//! - It takes proposals from the Assembly's contract and nobody else. Anyone may carry one out once its wait is over.
//! - The wait: 3 days for ordinary decisions, 14 for the Charter's; a spend at least 7. Counted from the later of the
//!   count and the queueing, so nobody queues late to run early.
//! - Spends: all spends of one coin in one year stay under a fifth of what the treasury held when the year began, and
//!   a spend over 5% of the treasury needs the Charter's majority, twice. All spends that ordinary votes decided within
//!   90 days count as one.
//! - Loosening a rule that protects the members, and new code for the contracts or the chain, need the Charter's majority,
//!   twice. Making a rule stricter is an ordinary decision (dao-common, guard). An urgent repair that a jury agreed to
//!   was voted once, and waits like an ordinary decision.
//! - No vote ends a membership, and ordinary votes add at most 50 members within 30 days. More needs the
//!   Charter's majority.
//! - Code: a contract is started from, or migrated to, only code whose checksum the Assembly approved by vote. There is no action that
//!   gives an admin key to a person, and none that sets a member's weight.
//! - A jury may review a decision while it waits. It is held until the verdict, and then goes on or is dropped.
//! - Recalls and censures remove a person; they change no contract. A recall takes back a validator's licence or a
//!   senator's seat, and a censure ends the whole Senate, by two thirds and without a wait. An ordinary vote cannot.
//! - A field's grants go to the common life's contract (dao-civic), which pays them in two halves. They count as a spend.
//! - Licences, the validators' reserve, training tasks and the treasury's stake are messages to our own chain, refused
//!   anywhere else. At most 3% of the treasury goes to the reserve in a year. Stake over 5% of the treasury needs the
//!   Charter's majority; it is not spent, so the yearly ceiling does not count it.
//! - A new version of the chain's own program is approved by its checksum like a contract's code, in one step. The chain
//!   stops a day later, and goes on once more than two thirds of the stake run the new version.

use cosmwasm_std::{
    to_json_binary, Addr, BankMsg, Binary, Coin, CosmosMsg, Deps, DepsMut, Empty, Env, MessageInfo, Order,
    Response, StdError, StdResult, Storage, Uint128, WasmMsg,
};
use cw_storage_plus::{Bound, Item, Map};
use dao_common::msg::timelock::*;
use dao_common::life::{seat_ok, text_problem};
use dao_common::msg::{assembly, civic, jury, members, senate, token};
use dao_common::proto::home;
use dao_common::{checksum_ok, day_secs, inflation_ok, is_home, kinds_problem, maturity_ok, reserve_share, version_ok, Action, Kind, Pool, TimelockRules, JOIN_TOGETHER, SUBDENOM};
use serde::{Deserialize, Serialize};

const CONTRACT: &str = "crates.io:dao-timelock";
/// About how long our own chain takes for a block. A version starts this many blocks into the next day.
const BLOCK_SECS: u64 = 5;
/// Members who join by ordinary votes within this many days count together, and so do spends within the next number.
const JOIN_DAYS: u64 = 30;
const SPEND_DAYS: u64 = 90;

#[derive(Serialize, Deserialize, Clone)]
struct Config {
    assembly: Addr,
    members: Addr,
    token: Option<Addr>,
    vesting: Option<Addr>,
    jury: Option<Addr>,
    senate: Option<Addr>,
    civic: Option<Addr>,
    rules: TimelockRules,
    day_secs: u64,
    started: u64,
}

#[derive(Serialize, Deserialize, Clone)]
struct Queued {
    proposal_id: u64,
    kind: Kind,
    actions: Vec<Action>,
    queued_at: u64,
    ready_at: u64,
    done: bool,
    held: bool,
    dropped: bool,
}

#[derive(Serialize, Deserialize, Clone, Default)]
struct Year {
    year: u64,
    start_balance: Uint128,
    spent: Uint128,
}

/// The members and coins of one ordinary decision.
#[derive(Serialize, Deserialize, Clone)]
struct Decided {
    id: u64,
    /// When it was carried out, or from when it can be.
    at: u64,
    done: bool,
    joining: usize,
    coins: Vec<Coin>,
}
impl Decided {
    fn within(&self, days: u64, cfg: &Config, now: u64) -> bool {
        self.at + days * cfg.day_secs > now
    }
}

const CONFIG: Item<Config> = Item::new("config");
const QUEUE: Map<u64, Queued> = Map::new("queue");
/// The newest entry of each proposal.
const OF_PROPOSAL: Map<u64, u64> = Map::new("of_proposal");
const NEXT: Item<u64> = Item::new("next");
const APPROVED: Map<&str, ()> = Map::new("approved_code");
const YEARS: Map<&str, Year> = Map::new("years");
/// What ordinary votes decided lately, waiting or carried out.
const LATELY: Item<Vec<Decided>> = Item::new("lately");
/// (year, dukáty moved to the validators' reserve in it)
const RESERVED: Item<(u64, Uint128)> = Item::new("reserved");

fn refused(why: impl Into<String>) -> StdError {
    StdError::generic_err(why)
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn instantiate(deps: DepsMut, env: Env, _info: MessageInfo, msg: InstantiateMsg) -> StdResult<Response> {
    cw2::set_contract_version(deps.storage, CONTRACT, env!("CARGO_PKG_VERSION"))?;
    let rules = msg.rules.unwrap_or_else(TimelockRules::charter);
    if let Some(why) = rules.problem() {
        return Err(refused(why));
    }
    let cfg = Config {
        assembly: deps.api.addr_validate(&msg.assembly)?,
        members: deps.api.addr_validate(&msg.members)?,
        token: msg.token.map(|a| deps.api.addr_validate(&a)).transpose()?,
        vesting: msg.vesting.map(|a| deps.api.addr_validate(&a)).transpose()?,
        jury: msg.jury.map(|a| deps.api.addr_validate(&a)).transpose()?,
        senate: msg.senate.map(|a| deps.api.addr_validate(&a)).transpose()?,
        civic: msg.civic.map(|a| deps.api.addr_validate(&a)).transpose()?,
        rules,
        day_secs: day_secs(msg.rehearsal, &env.block.chain_id).map_err(refused)?,
        started: env.block.time.seconds(),
    };
    CONFIG.save(deps.storage, &cfg)?;
    NEXT.save(deps.storage, &1)?;
    Ok(Response::new().add_attribute("action", "instantiate"))
}

fn year_of(cfg: &Config, now: u64) -> u64 {
    (now - cfg.started) / (365 * cfg.day_secs)
}

/// The year's record for a coin, opened at the first spend of a new year with the treasury's balance then.
fn this_year(deps: Deps, env: &Env, cfg: &Config, denom: &str) -> StdResult<Year> {
    let year = year_of(cfg, env.block.time.seconds());
    match YEARS.may_load(deps.storage, denom)? {
        Some(y) if y.year == year => Ok(y),
        _ => {
            let balance = deps.querier.query_balance(&env.contract.address, denom)?.amount;
            Ok(Year { year, start_balance: balance, spent: Uint128::zero() })
        }
    }
}

fn reserved(deps: Deps, year: u64) -> StdResult<Uint128> {
    Ok(RESERVED.may_load(deps.storage)?.filter(|(y, _)| *y == year).map_or(Uint128::zero(), |(_, n)| n))
}

fn ceiling(cfg: &Config, y: &Year) -> Uint128 {
    y.start_balance.mul_floor(cfg.rules.yearly_spend_share)
}

/// Coins an action takes out of the treasury.
fn outflow(a: &Action) -> Vec<Coin> {
    match a {
        Action::Spend { amount, .. } | Action::FundPool { amount, .. } => vec![amount.clone()],
        Action::Execute { funds, .. } => funds.clone(),
        Action::Programme { grants, .. } => {
            let sum = grants.iter().fold(Uint128::zero(), |sum, g| sum.saturating_add(g.amount));
            vec![Coin { denom: SUBDENOM.into(), amount: sum }]
        }
        _ => vec![],
    }
}

fn ask<T: serde::de::DeserializeOwned>(deps: Deps, whom: &Option<Addr>, question: &impl Serialize) -> StdResult<T> {
    let whom = whom.as_ref().ok_or_else(|| refused("There is no Senate here."))?;
    deps.querier.query_wasm_smart(whom, question)
}

fn is_operator(address: &str) -> bool {
    let sign = |b: u8| b.is_ascii_digit() || b.is_ascii_lowercase();
    address.strip_prefix("dukatvaloper1").map_or(false, |rest| rest.len() == 38 && rest.bytes().all(sign))
}

fn joins(a: &Action) -> usize {
    match a {
        Action::UpdateMembers { add, .. } => add.len(),
        _ => 0,
    }
}

/// Writes down that an ordinary decision waits, or that it is carried out, and forgets what is too old to count.
fn note(storage: &mut dyn Storage, cfg: &Config, id: u64, at: u64, done: bool, now: u64, actions: &[Action]) -> StdResult<()> {
    let mut lately = LATELY.may_load(storage)?.unwrap_or_default();
    lately.retain(|d| d.id != id && d.within(SPEND_DAYS, cfg, now));
    let mut coins = vec![];
    actions.iter().for_each(|a| sum_up(&mut coins, outflow(a)));
    let joining = actions.iter().map(joins).sum();
    if joining > 0 || !coins.is_empty() {
        lately.push(Decided { id, at, done, joining, coins });
    }
    LATELY.save(storage, &lately)
}

/// Why these actions are decided like a change to the Charter, in one sentence for people. None if an ordinary vote is
/// enough (charterReason() in timelock.js). Every rule is compared with the one in force now. With `carrying`, the
/// entry that is being carried out, only what was carried out before it counts beside it: what still waits comes later.
fn charter_reason(deps: Deps, env: &Env, cfg: &Config, actions: &[Action], carrying: Option<u64>) -> StdResult<Option<String>> {
    let now = env.block.time.seconds();
    let mut lately = LATELY.may_load(deps.storage)?.unwrap_or_default();
    lately.retain(|d| carrying.map_or(true, |id| d.done && d.id != id));
    let rule = |what: &str| Some(format!("This would mean {what}. Loosening a rule that protects the members is decided like a change to the Charter."));
    let mut joining: usize = lately.iter().filter(|d| d.within(JOIN_DAYS, cfg, now)).map(|d| d.joining).sum();
    let mut totals: Vec<Coin> = vec![];
    for a in actions {
        let why = match a {
            Action::SetVoteRules { rules } => {
                let now: assembly::ConfigResponse = deps.querier.query_wasm_smart(&cfg.assembly, &assembly::QueryMsg::Config {})?;
                rules.loosens(&now.rules).and_then(rule)
            }
            Action::SetTimelockRules { rules } => rules.loosens(&cfg.rules).and_then(rule),
            Action::SetJuryRules { rules } => {
                let now: jury::ConfigResponse = ask(deps, &cfg.jury, &jury::QueryMsg::Config {})?;
                rules.loosens(&now.rules).and_then(rule)
            }
            Action::SetSenateRules { rules } => {
                let now: senate::ConfigResponse = ask(deps, &cfg.senate, &senate::QueryMsg::Config {})?;
                rules.loosens(&now.rules).and_then(rule)
            }
            Action::SetCivicRules { rules } => {
                let now: civic::ConfigResponse = ask(deps, &cfg.civic, &civic::QueryMsg::Config {})?;
                rules.loosens(&now.rules).and_then(rule)
            }
            Action::SetMaturity { days } => (*days < members_now(deps, cfg)?.maturity_days).then(|| rule("a shorter wait before a new member votes")).flatten(),
            Action::SetRegistrar { registrar, daily_cap } => {
                let now = members_now(deps, cfg)?;
                let before = now.registrar.map_or(0, |_| now.daily_cap);
                (registrar.is_some() && *daily_cap > before).then(|| rule("more new members a day from the game's server")).flatten()
            }
            a if a.is_code() => Some("New code for the DAO's contracts or for the chain is decided like a change to the Charter.".into()),
            Action::UpdateMembers { add, .. } => {
                joining += add.len();
                let more = joining > JOIN_TOGETHER && {
                    let now = members_now(deps, cfg)?;
                    joining > now.registrar.map_or(0, |_| now.daily_cap) as usize
                };
                more.then(|| format!("Adding this many members at once is decided like a change to the Charter. What ordinary votes decided within {JOIN_DAYS} days counts together."))
            }
            // The chain shares it out and checks that the treasury holds it. Taking stake back is never a big spend.
            Action::StakeTreasury { amount } => {
                let balance = deps.querier.query_balance(&env.contract.address, SUBDENOM)?.amount;
                (*amount > balance.mul_floor(cfg.rules.big_spend_share)).then(|| "Stake this big is decided like a change to the Charter.".into())
            }
            _ => None,
        };
        if why.is_some() {
            return Ok(why);
        }
        sum_up(&mut totals, outflow(a));
    }
    lately.retain(|d| d.within(SPEND_DAYS, cfg, now));
    for c in totals {
        let of = |done: bool| -> Uint128 { lately.iter().filter(|d| d.done || !done).flat_map(|d| &d.coins).filter(|x| x.denom == c.denom).map(|x| x.amount).sum() };
        // compared with what the treasury held before them
        let held = deps.querier.query_balance(&env.contract.address, &c.denom)?.amount + of(true);
        if c.amount + of(false) > held.mul_floor(cfg.rules.big_spend_share) {
            return Ok(Some(format!("A spend this big is decided like a change to the Charter. What ordinary votes decided within {SPEND_DAYS} days counts together.")));
        }
    }
    Ok(None)
}

fn members_now(deps: Deps, cfg: &Config) -> StdResult<members::ConfigResponse> {
    deps.querier.query_wasm_smart(&cfg.members, &members::QueryMsg::Config {})
}

fn sum_up(totals: &mut Vec<Coin>, coins: Vec<Coin>) {
    for c in coins {
        match totals.iter_mut().find(|t| t.denom == c.denom) {
            Some(t) => t.amount += c.amount,
            None => totals.push(c),
        }
    }
}

/// What is wrong with these actions for a proposal of this kind, or None (actionProblem() in timelock.js).
fn problem(deps: Deps, env: &Env, cfg: &Config, kind: Kind, actions: &[Action], carrying: Option<u64>) -> StdResult<Option<String>> {
    if kind == Kind::Recall && (actions.is_empty() || !actions.iter().all(Action::is_recall)) {
        return Ok(Some("A recall or a censure removes a person; it changes no contract and no setting.".into()));
    }
    if kind != Kind::Recall && actions.iter().any(Action::is_recall) {
        return Ok(Some("A licence is taken back by a recall, with two thirds. So is a seat in the Senate.".into()));
    }
    if actions.is_empty() {
        return Ok(Some("A proposal with nothing to do needs no timelock.".into()));
    }
    let core: Vec<&Addr> = [&cfg.assembly, &cfg.members, &env.contract.address].into_iter().chain(&cfg.token).chain(&cfg.vesting).chain(&cfg.jury).chain(&cfg.senate).chain(&cfg.civic).collect();
    let mut totals: Vec<Coin> = vec![];
    let mut to_reserve = Uint128::zero();
    for a in actions {
        if a.is_home_only() && !is_home(&env.block.chain_id) {
            return Ok(Some("Licences, the validators' reserve, training tasks and stake live on our own chain.".into()));
        }
        if a.needs_juries() && cfg.jury.is_none() {
            return Ok(Some("There are no juries here.".into()));
        }
        if (a.needs_senate() && cfg.senate.is_none()) || (a.needs_civic() && cfg.civic.is_none()) {
            return Ok(Some("There is no Senate here.".into()));
        }
        let why = match a {
            Action::Spend { to, amount } => {
                if deps.api.addr_validate(to).is_err() {
                    Some("A spend goes to a valid address.".to_string())
                } else if amount.amount.is_zero() {
                    Some("A spend is more than nothing.".to_string())
                } else {
                    None
                }
            }
            Action::UpdateMembers { remove, .. } if !remove.is_empty() => {
                Some("No vote ends a membership. A member leaves, or a jury finds that one person holds several.".to_string())
            }
            Action::UpdateMembers { add, .. } => {
                add.iter().find(|a| deps.api.addr_validate(a).is_err()).map(|a| format!("Not an address: {a}"))
            }
            Action::SetRegistrar { registrar, .. } => registrar
                .as_ref()
                .filter(|r| deps.api.addr_validate(r).is_err())
                .map(|_| "The registrar must be an address.".to_string()),
            Action::SetMaturity { days } => (!maturity_ok(*days)).then(|| "A new member waits 0 to 90 days.".to_string()),
            Action::SetVoteRules { rules } => rules.problem(),
            Action::SetTimelockRules { rules } => rules.problem(),
            Action::SetInflation { .. } | Action::SetIssueRecipient { .. } if cfg.token.is_none() => {
                Some("The coin of this chain has no contract.".to_string())
            }
            Action::SetInflation { rate } => (!inflation_ok(*rate)).then(|| "Inflation must be between 0% and 5% a year.".to_string()),
            Action::SetIssueRecipient { recipient } => recipient
                .as_ref()
                .filter(|r| deps.api.addr_validate(r).is_err())
                .map(|_| "The recipient must be an address.".to_string()),
            Action::ApproveCode { checksum } => (!checksum_ok(checksum)).then(|| "New code is named by its SHA-256 checksum, 64 lowercase hex signs.".to_string()),
            Action::Migrate { contract, .. } => deps.api.addr_validate(contract).err().map(|_| "Not a contract address.".to_string()),
            Action::Instantiate { label, .. } => {
                (label.trim().is_empty() || label.len() > 128).then(|| "A new contract has a name of up to 128 signs.".to_string())
            }
            Action::Execute { contract, .. } => match deps.api.addr_validate(contract) {
                Err(_) => Some("Not a contract address.".to_string()),
                Ok(c) if core.contains(&&c) => Some("The DAO's own contracts change only through their own actions, inside their bounds.".to_string()),
                Ok(_) => None,
            },
            // The chain checks the rest itself: seats, members, a lie in the past, and whether the pool can pay.
            Action::GrantLicence { operator, until } => {
                if !is_operator(operator) {
                    Some("A licence names a validator's operator address.".to_string())
                } else if *until <= env.block.time.seconds() {
                    Some("A licence ends in the future.".to_string())
                } else {
                    None
                }
            }
            Action::RevokeLicence { operator } => {
                (!is_operator(operator)).then(|| "A licence names a validator's operator address.".to_string())
            }
            Action::FundPool { pool, amount } => {
                if *pool == Pool::Validators {
                    to_reserve += amount.amount;
                }
                if amount.denom != SUBDENOM {
                    Some("The pools hold dukáty.".to_string())
                } else {
                    amount.amount.is_zero().then(|| "A spend is more than nothing.".to_string())
                }
            }
            Action::PostTask { reward, spec_hash, auditor, trainers_needed, .. } => {
                if deps.api.addr_validate(auditor).is_err() {
                    Some("The auditor must be an address.".to_string())
                } else if reward.is_zero() || !checksum_ok(spec_hash) || !(2..=9).contains(trainers_needed) {
                    Some("A task has a reward, a SHA-256 of its description, and 2 to 9 trainers who must agree.".to_string())
                } else {
                    None
                }
            }
            Action::CancelTask { .. } => None,
            Action::SetJuryRules { rules } => rules.problem(),
            Action::SetFactKinds { kinds } => kinds_problem(kinds),
            // The contract of the juries checks that a jury decided this fact.
            Action::SetVerdict { .. } => None,
            Action::SetSenateRules { rules } => rules.problem(),
            Action::RatifyPause { days } => (*days > 60).then(|| "The Assembly ratifies a pause for a month at a time.".to_string()),
            Action::RecallSenator { seat, senator } => {
                let seats: Vec<senate::SeatResponse> = ask(deps, &cfg.senate, &senate::QueryMsg::Seats { term: None })?;
                let holds = |s: &senate::SeatResponse| s.seat == *seat && s.holder.as_ref().is_some_and(|h| h.left.is_none() && h.addr == *senator);
                (!seats.iter().any(holds)).then(|| "This member does not hold that seat.".to_string())
            }
            Action::Censure {} => {
                let c: senate::ConfigResponse = ask(deps, &cfg.senate, &senate::QueryMsg::Config {})?;
                (c.seated == 0).then(|| "Nobody sits in the Senate.".to_string())
            }
            Action::SetCivicRules { rules } => rules.problem(),
            Action::Programme { seat, grants } => {
                if seat_ok(*seat) {
                    let y = this_year(deps, env, cfg, SUBDENOM)?;
                    ask(deps, &cfg.civic, &civic::QueryMsg::CheckProgramme { seat: *seat, year: y.year, treasury: y.start_balance, grants: grants.clone() })?
                } else {
                    Some("The Senate has seats 1 to 27.".to_string())
                }
            }
            Action::GiveHonour { to, fact } => match deps.api.addr_validate(to) {
                Err(_) => Some("An honour goes to a member's address.".to_string()),
                Ok(_) => text_problem("The translation's name", fact, 100),
            },
            Action::StakeTreasury { .. } => None,
            Action::Upgrade { name, program } => (!version_ok(name) || !checksum_ok(program))
                .then(|| "A version has a name of up to 30 small letters, digits and dashes, and the SHA-256 of its program.".to_string()),
        };
        if why.is_some() {
            return Ok(why);
        }
        sum_up(&mut totals, outflow(a));
    }
    if !to_reserve.is_zero() {
        let y = this_year(deps, env, cfg, SUBDENOM)?;
        if reserved(deps, y.year)? + to_reserve > y.start_balance.mul_floor(reserve_share()) {
            return Ok(Some("At most 3% of the treasury goes to the validators' reserve in a year.".into()));
        }
    }
    for c in &totals {
        let balance = deps.querier.query_balance(&env.contract.address, &c.denom)?.amount;
        if c.amount > balance {
            return Ok(Some(format!("The treasury does not hold {} {}.", c.amount, c.denom)));
        }
    }
    if kind == Kind::Ordinary {
        if let Some(why) = charter_reason(deps, env, cfg, actions, carrying)? {
            return Ok(Some(why));
        }
    }
    for c in totals {
        let y = this_year(deps, env, cfg, &c.denom)?;
        if y.spent + c.amount > ceiling(cfg, &y) {
            return Ok(Some("Over the treasury's yearly ceiling.".into()));
        }
    }
    Ok(None)
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn execute(deps: DepsMut, env: Env, info: MessageInfo, msg: ExecuteMsg) -> StdResult<Response> {
    let mut cfg = CONFIG.load(deps.storage)?;
    let now = env.block.time.seconds();
    match msg {
        ExecuteMsg::Queue { proposal_id, kind, counted_at, actions, urgent } => {
            if info.sender != cfg.assembly {
                return Err(refused("Only the Assembly's contract queues, and only adopted proposals."));
            }
            if let Some(why) = problem(deps.as_ref(), &env, &cfg, kind, &actions, None)? {
                return Err(refused(why));
            }
            if urgent && !actions.iter().all(Action::is_code) {
                return Err(refused("Only new code can be urgent."));
            }
            let mut wait = match kind {
                Kind::Charter if urgent => cfg.rules.delay_ordinary_days,
                Kind::Charter => cfg.rules.delay_charter_days,
                Kind::Recall => 0, // a recall takes effect at once
                Kind::Ordinary => cfg.rules.delay_ordinary_days,
            };
            if actions.iter().any(Action::is_spend) {
                wait = wait.max(cfg.rules.spend_delay_days);
            }
            let ready_at = counted_at.max(now) + wait * cfg.day_secs;
            let id = NEXT.load(deps.storage)?;
            NEXT.save(deps.storage, &(id + 1))?;
            if kind == Kind::Ordinary {
                note(deps.storage, &cfg, id, ready_at, false, now, &actions)?;
            }
            QUEUE.save(deps.storage, id, &Queued { proposal_id, kind, actions, queued_at: now, ready_at, done: false, held: false, dropped: false })?;
            OF_PROPOSAL.save(deps.storage, proposal_id, &id)?;
            Ok(Response::new()
                .add_attribute("action", "queue")
                .add_attribute("id", id.to_string())
                .add_attribute("ready_at", ready_at.to_string())
                .set_data(to_json_binary(&id)?))
        }
        ExecuteMsg::Hold { proposal_id } => {
            if info.sender != cfg.assembly {
                return Err(refused("Only the Assembly's contract holds a decision."));
            }
            let id = OF_PROPOSAL.load(deps.storage, proposal_id)?;
            let mut q = QUEUE.load(deps.storage, id)?;
            if q.done || q.held || q.dropped || now >= q.ready_at {
                return Err(refused("Its wait is over."));
            }
            q.held = true;
            QUEUE.save(deps.storage, id, &q)?;
            Ok(Response::new().add_attribute("action", "hold").add_attribute("id", id.to_string()))
        }
        ExecuteMsg::Settle { proposal_id, go_on } => {
            if info.sender != cfg.assembly {
                return Err(refused("Only the Assembly's contract settles a review."));
            }
            let id = OF_PROPOSAL.load(deps.storage, proposal_id)?;
            let mut q = QUEUE.load(deps.storage, id)?;
            if !q.held {
                return Err(refused("No jury reviews this."));
            }
            q.held = false;
            q.dropped = !go_on;
            if q.dropped && q.kind == Kind::Ordinary {
                note(deps.storage, &cfg, id, now, false, now, &[])?;
            }
            QUEUE.save(deps.storage, id, &q)?;
            Ok(Response::new().add_attribute("action", "settle").add_attribute("id", id.to_string()))
        }
        ExecuteMsg::Execute { id } => {
            let mut q = QUEUE.load(deps.storage, id)?;
            if q.held {
                return Err(refused("A jury is looking at this decision."));
            }
            if q.dropped {
                return Err(refused("This decision was dropped after a review."));
            }
            if q.done {
                return Err(refused("Already carried out."));
            }
            if now < q.ready_at {
                return Err(refused(format!("Not before {}: the wait after the vote is not over.", q.ready_at)));
            }
            // checked again: balances and rules may have changed while it waited
            if let Some(why) = problem(deps.as_ref(), &env, &cfg, q.kind, &q.actions, Some(id))? {
                return Err(refused(why));
            }
            let mut msgs: Vec<CosmosMsg> = vec![];
            for a in &q.actions {
                for c in outflow(a) {
                    let mut y = this_year(deps.as_ref(), &env, &cfg, &c.denom)?;
                    y.spent += c.amount;
                    YEARS.save(deps.storage, &c.denom, &y)?;
                }
                let me = env.contract.address.as_str();
                let juries = |msg: jury::ExecuteMsg| -> StdResult<CosmosMsg> {
                    let to = cfg.jury.as_ref().ok_or_else(|| refused("There are no juries here."))?;
                    Ok(WasmMsg::Execute { contract_addr: to.to_string(), msg: to_json_binary(&msg)?, funds: vec![] }.into())
                };
                let token = || cfg.token.clone().ok_or_else(|| refused("The coin of this chain has no contract."));
                let exec = |contract: &Addr, msg: Binary| -> CosmosMsg {
                    WasmMsg::Execute { contract_addr: contract.to_string(), msg, funds: vec![] }.into()
                };
                let to = |whom: &Option<Addr>, msg: Binary, funds: Vec<Coin>| -> StdResult<CosmosMsg> {
                    let whom = whom.as_ref().ok_or_else(|| refused("There is no Senate here."))?;
                    Ok(WasmMsg::Execute { contract_addr: whom.to_string(), msg, funds }.into())
                };
                match a.clone() {
                    Action::Spend { to, amount } => msgs.push(BankMsg::Send { to_address: to, amount: vec![amount] }.into()),
                    Action::UpdateMembers { add, remove } => {
                        msgs.push(exec(&cfg.members, to_json_binary(&members::ExecuteMsg::UpdateMembers { add, remove })?))
                    }
                    Action::SetRegistrar { registrar, daily_cap } => {
                        msgs.push(exec(&cfg.members, to_json_binary(&members::ExecuteMsg::SetRegistrar { registrar, daily_cap })?))
                    }
                    Action::SetMaturity { days } => {
                        msgs.push(exec(&cfg.members, to_json_binary(&members::ExecuteMsg::SetMaturity { days })?))
                    }
                    Action::SetVoteRules { rules } => {
                        msgs.push(exec(&cfg.assembly, to_json_binary(&assembly::ExecuteMsg::UpdateRules { rules })?))
                    }
                    Action::SetTimelockRules { rules } => cfg.rules = rules,
                    Action::SetInflation { rate } => msgs.push(exec(&token()?, to_json_binary(&token::ExecuteMsg::SetInflation { rate })?)),
                    Action::SetIssueRecipient { recipient } => {
                        msgs.push(exec(&token()?, to_json_binary(&token::ExecuteMsg::SetIssueRecipient { recipient })?))
                    }
                    Action::ApproveCode { checksum } => APPROVED.save(deps.storage, &checksum, &())?,
                    Action::Migrate { contract, code_id, msg } => {
                        let info = deps.querier.query_wasm_code_info(code_id)?;
                        if !APPROVED.has(deps.storage, &info.checksum.to_hex()) {
                            return Err(refused("A contract is migrated only to code the Assembly approved by vote."));
                        }
                        msgs.push(WasmMsg::Migrate { contract_addr: contract, new_code_id: code_id, msg }.into())
                    }
                    Action::Instantiate { code_id, label, msg } => {
                        let info = deps.querier.query_wasm_code_info(code_id)?;
                        if !APPROVED.has(deps.storage, &info.checksum.to_hex()) {
                            return Err(refused("A contract is started only from code the Assembly approved by vote."));
                        }
                        msgs.push(WasmMsg::Instantiate { admin: Some(me.to_string()), code_id, msg, funds: vec![], label }.into())
                    }
                    Action::Execute { contract, msg, funds } => {
                        msgs.push(WasmMsg::Execute { contract_addr: contract, msg, funds }.into())
                    }
                    Action::GrantLicence { operator, until } => msgs.push(home::grant_licence(me, &operator, until)),
                    Action::RevokeLicence { operator } => msgs.push(home::revoke_licence(me, &operator)),
                    Action::FundPool { pool, amount } => {
                        if pool == Pool::Validators {
                            let year = year_of(&cfg, now);
                            let sum = reserved(deps.as_ref(), year)? + amount.amount;
                            RESERVED.save(deps.storage, &(year, sum))?;
                        }
                        msgs.push(home::fund_pool(me, pool.name(), amount.amount.u128()))
                    }
                    Action::PostTask { id, reward, spec_hash, auditor, trainers_needed } => {
                        msgs.push(home::post_task(me, &id, reward.u128(), &spec_hash, &auditor, trainers_needed))
                    }
                    Action::CancelTask { id } => msgs.push(home::cancel_task(me, &id)),
                    Action::SetJuryRules { rules } => msgs.push(juries(jury::ExecuteMsg::SetRules { rules })?),
                    Action::SetFactKinds { kinds } => msgs.push(juries(jury::ExecuteMsg::SetKinds { kinds })?),
                    Action::SetVerdict { world, kind, value, verdict } => {
                        msgs.push(juries(jury::ExecuteMsg::SetVerdict { world, kind, value, verdict })?)
                    }
                    Action::SetSenateRules { rules } => msgs.push(to(&cfg.senate, to_json_binary(&senate::ExecuteMsg::UpdateRules { rules })?, vec![])?),
                    Action::RecallSenator { seat, senator } => {
                        msgs.push(to(&cfg.senate, to_json_binary(&senate::ExecuteMsg::Recall { seat, senator })?, vec![])?)
                    }
                    Action::Censure {} => msgs.push(to(&cfg.senate, to_json_binary(&senate::ExecuteMsg::Censure {})?, vec![])?),
                    Action::RatifyPause { days: 0 } if cfg.senate.is_none() => msgs.push(exec(&cfg.members, to_json_binary(&members::ExecuteMsg::Unpause {})?)),
                    Action::RatifyPause { days } => msgs.push(to(&cfg.senate, to_json_binary(&senate::ExecuteMsg::Ratify { days })?, vec![])?),
                    Action::SetCivicRules { rules } => msgs.push(to(&cfg.civic, to_json_binary(&civic::ExecuteMsg::SetRules { rules })?, vec![])?),
                    Action::Programme { seat, grants } => {
                        let y = this_year(deps.as_ref(), &env, &cfg, SUBDENOM)?;
                        let msg = civic::ExecuteMsg::Programme { seat, year: y.year, treasury: y.start_balance, grants };
                        msgs.push(to(&cfg.civic, to_json_binary(&msg)?, outflow(a))?)
                    }
                    Action::GiveHonour { to: member, fact } => {
                        msgs.push(to(&cfg.civic, to_json_binary(&civic::ExecuteMsg::GiveHonour { to: member, fact })?, vec![])?)
                    }
                    Action::StakeTreasury { amount } => msgs.push(home::stake_treasury(me, amount.u128())),
                    Action::Upgrade { name, program } => {
                        msgs.push(home::upgrade(me, &name, env.block.height + cfg.day_secs / BLOCK_SECS, &program))
                    }
                }
            }
            CONFIG.save(deps.storage, &cfg)?;
            if q.kind == Kind::Ordinary {
                note(deps.storage, &cfg, id, now, true, now, &q.actions)?;
            }
            q.done = true;
            QUEUE.save(deps.storage, id, &q)?;
            Ok(Response::new()
                .add_messages(msgs)
                .add_attribute("action", "execute")
                .add_attribute("id", id.to_string())
                .add_attribute("proposal_id", q.proposal_id.to_string()))
        }
    }
}

fn view(id: u64, q: Queued) -> QueuedResponse {
    QueuedResponse { id, proposal_id: q.proposal_id, kind: q.kind, actions: q.actions, queued_at: q.queued_at, ready_at: q.ready_at, done: q.done, held: q.held, dropped: q.dropped }
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn migrate(deps: DepsMut, _env: Env, _msg: Empty) -> StdResult<Response> {
    dao_common::migrate(deps.storage, CONTRACT, env!("CARGO_PKG_VERSION"))
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn query(deps: Deps, env: Env, msg: QueryMsg) -> StdResult<Binary> {
    let cfg = CONFIG.load(deps.storage)?;
    match msg {
        QueryMsg::Config {} => to_json_binary(&ConfigResponse {
            assembly: cfg.assembly.to_string(),
            members: cfg.members.to_string(),
            token: cfg.token.as_ref().map(Addr::to_string),
            vesting: cfg.vesting.as_ref().map(Addr::to_string),
            jury: cfg.jury.as_ref().map(Addr::to_string),
            senate: cfg.senate.as_ref().map(Addr::to_string),
            civic: cfg.civic.as_ref().map(Addr::to_string),
            rules: cfg.rules.clone(),
            approved_code: APPROVED.keys(deps.storage, None, None, Order::Ascending).collect::<StdResult<_>>()?,
            day_secs: cfg.day_secs,
            started: cfg.started,
        }),
        QueryMsg::Queued { id } => to_json_binary(&view(id, QUEUE.load(deps.storage, id)?)),
        QueryMsg::List { start_after, limit } => {
            let list: Vec<QueuedResponse> = QUEUE
                .range(deps.storage, start_after.map(Bound::exclusive), None, Order::Ascending)
                .take(limit.unwrap_or(30).min(100) as usize)
                .map(|r| r.map(|(id, q)| view(id, q)))
                .collect::<StdResult<_>>()?;
            to_json_binary(&list)
        }
        QueryMsg::CheckActions { kind, actions } => to_json_binary(&problem(deps, &env, &cfg, kind, &actions, None)?),
        QueryMsg::Needs { actions } => to_json_binary(&if actions.iter().any(Action::is_recall) {
            NeedsResponse { kind: Kind::Recall, why: Some("This removes a person, by a recall: two thirds, in one vote.".into()) }
        } else {
            let why = charter_reason(deps, &env, &cfg, &actions, None)?;
            NeedsResponse { kind: if why.is_some() { Kind::Charter } else { Kind::Ordinary }, why }
        }),
        QueryMsg::CodeApproved { checksum } => to_json_binary(&APPROVED.has(deps.storage, &checksum)),
        QueryMsg::Year { denom } => {
            let y = this_year(deps, &env, &cfg, &denom)?;
            to_json_binary(&YearResponse { year: y.year, start_balance: y.start_balance, spent: y.spent, ceiling: ceiling(&cfg, &y) })
        }
    }
}
