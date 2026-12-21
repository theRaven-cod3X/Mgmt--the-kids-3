//! Rewards for keeping the DAO going (docs/REWARDS-PROPOSAL.md, option A, the Founder's choice of 20 December 2026).
//!
//! **Validators.** The Assembly grants a licence (Charter, Part X). A licensed operator bonds at least 1,000 dukáty of
//! its own; members may delegate to it. Every bonded dukát earns the yearly rate (5%, never more), paid from the
//! **reserve**: dukáty the timelock moves here from the treasury, as a spend inside its yearly ceiling. On top, this
//! contract pays out at most `yearly_budget` a year. What the reserve or the budget cannot pay yet stays owed, never
//! lost. The operator keeps at most 10% of its delegators' rewards. No operator may hold a third of all stake or
//! more than twice an equal share, once four operators are active. The timelock jails and slashes (at most 5% for
//! a lie); slashed dukáty go back to the reserve.
//!
//! **Training work, the useful part of proof of game.** The timelock posts a task with its reward, a hash of what is to
//! be done, an auditor and how many independent trainers must agree. Trainers submit the hash of their result. The
//! auditor accepts a result only when at least that many trainers submitted the same hash; each of them is paid an
//! equal share from the **contributor pool**. Playing never pays: no message here looks at a game.
//!
//! On Neutron's testnet this contract stands in for what our own chain will do with `x/staking`, `x/distribution`
//! and `x/mint`; Neutron's own validators are not ours. The server holds no key for it.

use cosmwasm_schema::{cw_serde, QueryResponses};
use cosmwasm_std::{
    to_json_binary, Addr, BankMsg, Binary, Coin, Decimal, Deps, DepsMut, Env, MessageInfo, Order, Response, StdError, StdResult, Storage,
    Uint128,
};
use cw_storage_plus::{Bound, Item, Map};
use dao_common::day_secs;

const CONTRACT: &str = "crates.io:dukat-rewards";
/// The Charter's bond: 1,000 dukáty of the operator's own (Part X).
pub const MIN_SELF_BOND: u128 = 1_000_000_000;
pub const MAX_APR_PERCENT: u64 = 5;
pub const MAX_COMMISSION_PERCENT: u64 = 10;
pub const MAX_SLASH_PERCENT: u64 = 5;
pub const UNBONDING_DAYS: u64 = 21;
pub const MAX_UNBONDING_ENTRIES: usize = 7;
/// Below this many active operators the equal-weight limits cannot hold: the Charter's network starts at four.
pub const EQUAL_WEIGHT_FROM: u64 = 4;
pub const MAX_TRAINERS: u32 = 9;

// ---------- messages ----------

#[cw_serde]
pub struct InstantiateMsg {
    pub timelock: String,
    /// The dukát: factory/<token>/udukat.
    pub denom: String,
    /// The DAO's member list (cw4). When set, operators, delegators' operators and trainers must be members.
    pub members: Option<String>,
    /// Defaults to 5%. Never more.
    pub apr: Option<Decimal>,
    /// The most this contract pays to validators in one year, in udukat.
    pub yearly_budget: Uint128,
    pub rehearsal: bool,
}

#[cw_serde]
pub enum Pool {
    Reserve,
    Contributors,
}

#[cw_serde]
pub enum ExecuteMsg {
    /// Add the attached dukáty to a pool. Anyone may; the treasury does it through the timelock.
    Fund { pool: Pool },
    // the timelock, after the Assembly's vote
    GrantLicence { operator: String },
    RevokeLicence { operator: String },
    SetApr { apr: Decimal },
    SetYearlyBudget { amount: Uint128 },
    Jail { operator: String, days: u64 },
    Slash { operator: String, fraction: Decimal, revoke: bool },
    PostTask { id: String, reward: Uint128, spec_hash: String, auditor: String, trainers_needed: u32 },
    CancelTask { id: String },
    // operators
    SetCommission { rate: Decimal },
    Unjail {},
    // anyone with dukáty
    Bond { operator: String },
    Unbond { operator: String, amount: Uint128 },
    /// Take every unbonding that has matured.
    Withdraw {},
    /// Take the rewards of one bond (and, for an operator, its commission).
    Claim { operator: String },
    // training work
    SubmitWork { id: String, result_hash: String },
    AcceptTask { id: String, result_hash: String },
}

#[cw_serde]
#[derive(QueryResponses)]
pub enum QueryMsg {
    #[returns(ConfigResponse)]
    Config {},
    #[returns(StateResponse)]
    State {},
    #[returns(OperatorResponse)]
    Operator { operator: String },
    #[returns(Vec<OperatorResponse>)]
    Operators { start_after: Option<String>, limit: Option<u32> },
    #[returns(BondResponse)]
    Bond { operator: String, delegator: String },
    #[returns(Vec<UnbondingEntry>)]
    Unbonding { delegator: String },
    #[returns(TaskResponse)]
    Task { id: String },
}

#[cw_serde]
pub struct ConfigResponse {
    pub timelock: String,
    pub denom: String,
    pub members: Option<String>,
    pub apr: Decimal,
    pub yearly_budget: Uint128,
    pub day_secs: u64,
    pub started: u64,
}
#[cw_serde]
pub struct StateResponse {
    pub reserve: Uint128,
    pub contributors: Uint128,
    /// Reserved for posted tasks, inside `contributors`.
    pub promised: Uint128,
    pub total_bonded: Uint128,
    pub active_operators: u64,
    pub year: u64,
    pub paid_this_year: Uint128,
    /// What a full year costs at today's rate and stake.
    pub yearly_need: Uint128,
    /// Whole years the reserve lasts at today's rate and stake; None when nothing is bonded.
    pub runway_years: Option<u64>,
}
#[cw_serde]
pub struct OperatorResponse {
    pub operator: String,
    pub licensed: bool,
    pub jailed_until: Option<u64>,
    pub commission: Decimal,
    pub tokens: Uint128,
    pub self_bond: Uint128,
    pub commission_owed: Uint128,
    pub active: bool,
}
#[cw_serde]
pub struct BondResponse {
    pub tokens: Uint128,
    /// Earned and not yet taken, before the operator's commission.
    pub pending: Uint128,
}
#[cw_serde]
pub struct UnbondingEntry {
    pub operator: String,
    pub amount: Uint128,
    pub release_at: u64,
}
#[cw_serde]
pub struct TaskResponse {
    pub id: String,
    pub reward: Uint128,
    pub spec_hash: String,
    pub auditor: String,
    pub trainers_needed: u32,
    pub submissions: u32,
    pub done: bool,
}

// ---------- state ----------

#[cw_serde]
struct Config {
    timelock: Addr,
    denom: String,
    members: Option<Addr>,
    apr: Decimal,
    yearly_budget: Uint128,
    day_secs: u64,
    started: u64,
}
#[cw_serde]
struct Totals {
    reserve: Uint128,
    contributors: Uint128,
    promised: Uint128,
    total_bonded: Uint128,
    active_operators: u64,
    /// Rewards per bonded udukat since the start, at the yearly rate.
    index: Decimal,
    updated: u64,
    year: u64,
    paid_this_year: Uint128,
}
#[cw_serde]
struct SlashPoint {
    index: Decimal,
    keep: Decimal,
}
#[cw_serde]
struct Operator {
    licensed: bool,
    jailed_until: Option<u64>,
    commission: Decimal,
    tokens: Uint128,
    /// This operator's own reward index: it moves with the global one only while the operator is active.
    index: Decimal,
    /// The global index when `index` was last brought up to date.
    seen: Decimal,
    slashes: Vec<SlashPoint>,
    commission_owed: Uint128,
    active: bool,
    /// Slashed with its licence taken: the Charter says gone for good.
    banned: bool,
}
#[cw_serde]
struct Position {
    tokens: Uint128,
    index: Decimal,
    slashes_seen: u32,
    /// Earned, before commission, not yet paid.
    owed: Uint128,
}
#[cw_serde]
struct Task {
    reward: Uint128,
    spec_hash: String,
    auditor: Addr,
    trainers_needed: u32,
    done: bool,
}

const CONFIG: Item<Config> = Item::new("config");
const TOTALS: Item<Totals> = Item::new("totals");
const OPERATORS: Map<&Addr, Operator> = Map::new("operators");
const POSITIONS: Map<(&Addr, &Addr), Position> = Map::new("positions");
const UNBONDING: Map<&Addr, Vec<UnbondingEntry>> = Map::new("unbonding");
const TASKS: Map<&str, Task> = Map::new("tasks");
const SUBMISSIONS: Map<(&str, &Addr), String> = Map::new("submissions");
/// Who has coins unbonding from which operator, and in how many entries: a slash visits only those.
const LEAVING: Map<(&Addr, &Addr), u32> = Map::new("leaving");

fn refused(why: impl Into<String>) -> StdError {
    StdError::generic_err(why)
}
fn year_secs(cfg: &Config) -> u64 {
    365 * cfg.day_secs
}
fn is_hash(s: &str) -> bool {
    s.len() == 64 && s.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}
fn task_id_ok(s: &str) -> bool {
    !s.is_empty() && s.len() <= 64 && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

/// Bring the global index and the payout year up to `now`.
fn advance(cfg: &Config, t: &mut Totals, now: u64) {
    if now > t.updated {
        let dt = now - t.updated;
        t.index += cfg.apr * Decimal::from_ratio(dt, year_secs(cfg));
        t.updated = now;
    }
    let year = (now.saturating_sub(cfg.started)) / year_secs(cfg);
    if year != t.year {
        t.year = year;
        t.paid_this_year = Uint128::zero();
    }
}

/// Bring an operator's index up to the global one, if it is earning.
fn sync_operator(t: &Totals, op: &mut Operator) {
    if op.active {
        op.index += t.index - op.seen;
    }
    op.seen = t.index;
}

fn earning(op: &Operator, now: u64) -> bool {
    op.licensed && op.jailed_until.map_or(true, |u| u <= now)
}

/// After anything that changes whether an operator earns: keep the count of active operators right.
fn set_active(t: &mut Totals, op: &mut Operator, self_bond: Uint128, now: u64) {
    let should = earning(op, now) && self_bond.u128() >= MIN_SELF_BOND;
    if should != op.active {
        sync_operator(t, op);
        op.active = should;
        if should {
            t.active_operators += 1;
        } else {
            t.active_operators -= 1;
        }
    }
}

/// Settle a position against its operator: slashes first, then what it earned since.
fn settle(op: &Operator, p: &mut Position) {
    for s in op.slashes.iter().skip(p.slashes_seen as usize) {
        p.owed += p.tokens.mul_floor(s.index - p.index);
        p.tokens = p.tokens.mul_floor(s.keep);
        p.index = s.index;
    }
    p.slashes_seen = op.slashes.len() as u32;
    p.owed += p.tokens.mul_floor(op.index - p.index);
    p.index = op.index;
}

fn self_bond(storage: &dyn Storage, op: &Operator, operator: &Addr) -> StdResult<Uint128> {
    Ok(match POSITIONS.may_load(storage, (operator, operator))? {
        Some(mut p) => {
            settle(op, &mut p);
            p.tokens
        }
        None => Uint128::zero(),
    })
}

#[cw_serde]
enum MemberQuery {
    Member { addr: String, at_height: Option<u64> },
}
#[cw_serde]
struct MemberResponse {
    weight: Option<u64>,
}
/// Is `who` on the DAO's member list (cw4)? Always yes when no list is configured.
fn is_member(deps: Deps, cfg: &Config, who: &Addr) -> StdResult<bool> {
    let Some(members) = &cfg.members else { return Ok(true) };
    let r: MemberResponse = deps.querier.query_wasm_smart(members, &MemberQuery::Member { addr: who.to_string(), at_height: None })?;
    Ok(r.weight.unwrap_or(0) > 0)
}

fn send(to: &Addr, denom: &str, amount: Uint128) -> BankMsg {
    BankMsg::Send { to_address: to.to_string(), amount: vec![Coin { denom: denom.to_string(), amount }] }
}

fn paid_in(info: &MessageInfo, denom: &str) -> StdResult<Uint128> {
    match info.funds.as_slice() {
        [c] if c.denom == denom && !c.amount.is_zero() => Ok(c.amount),
        _ => Err(refused(format!("Attach dukáty ({denom}) and nothing else."))),
    }
}

// ---------- entry points ----------

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn instantiate(deps: DepsMut, env: Env, _info: MessageInfo, msg: InstantiateMsg) -> StdResult<Response> {
    cw2::set_contract_version(deps.storage, CONTRACT, env!("CARGO_PKG_VERSION"))?;
    let day = day_secs(msg.rehearsal, &env.block.chain_id).map_err(refused)?;
    let apr = msg.apr.unwrap_or(Decimal::percent(MAX_APR_PERCENT));
    if apr > Decimal::percent(MAX_APR_PERCENT) {
        return Err(refused("Validators earn at most 5% a year."));
    }
    if !msg.denom.starts_with("factory/") || !msg.denom.ends_with("/udukat") {
        return Err(refused("The denom is the dukát: factory/<token>/udukat."));
    }
    let now = env.block.time.seconds();
    let cfg = Config {
        timelock: deps.api.addr_validate(&msg.timelock)?,
        denom: msg.denom,
        members: msg.members.map(|m| deps.api.addr_validate(&m)).transpose()?,
        apr,
        yearly_budget: msg.yearly_budget,
        day_secs: day,
        started: now,
    };
    CONFIG.save(deps.storage, &cfg)?;
    TOTALS.save(
        deps.storage,
        &Totals {
            reserve: Uint128::zero(),
            contributors: Uint128::zero(),
            promised: Uint128::zero(),
            total_bonded: Uint128::zero(),
            active_operators: 0,
            index: Decimal::zero(),
            updated: now,
            year: 0,
            paid_this_year: Uint128::zero(),
        },
    )?;
    Ok(Response::new().add_attribute("action", "instantiate").add_attribute("apr", apr.to_string()))
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn execute(deps: DepsMut, env: Env, info: MessageInfo, msg: ExecuteMsg) -> StdResult<Response> {
    let cfg = CONFIG.load(deps.storage)?;
    let mut t = TOTALS.load(deps.storage)?;
    let now = env.block.time.seconds();
    advance(&cfg, &mut t, now);
    let by_timelock = info.sender == cfg.timelock;
    let only_timelock = || -> StdResult<()> {
        if by_timelock {
            Ok(())
        } else {
            Err(refused("Only the timelock does this, after the Assembly's vote."))
        }
    };
    let none_attached = |info: &MessageInfo| -> StdResult<()> {
        if info.funds.is_empty() {
            Ok(())
        } else {
            Err(refused("This message takes no coins."))
        }
    };
    let mut res = Response::new();
    match msg {
        ExecuteMsg::Fund { pool } => {
            let amount = paid_in(&info, &cfg.denom)?;
            match pool {
                Pool::Reserve => t.reserve += amount,
                Pool::Contributors => t.contributors += amount,
            }
            res = res.add_attribute("action", "fund").add_attribute("amount", amount);
        }
        ExecuteMsg::GrantLicence { operator } => {
            only_timelock()?;
            none_attached(&info)?;
            let who = deps.api.addr_validate(&operator)?;
            if !is_member(deps.as_ref(), &cfg, &who)? {
                return Err(refused("A validator's operator must be a member of the DAO."));
            }
            let mut op = OPERATORS.may_load(deps.storage, &who)?.unwrap_or(Operator {
                licensed: false,
                jailed_until: None,
                commission: Decimal::percent(MAX_COMMISSION_PERCENT),
                tokens: Uint128::zero(),
                index: Decimal::zero(),
                seen: t.index,
                slashes: vec![],
                commission_owed: Uint128::zero(),
                active: false,
                banned: false,
            });
            if op.licensed {
                return Err(refused("That operator already holds a licence."));
            }
            if op.banned {
                return Err(refused("A validator slashed for a lie never gets a licence again."));
            }
            op.licensed = true;
            let sb = self_bond(deps.storage, &op, &who)?;
            set_active(&mut t, &mut op, sb, now);
            OPERATORS.save(deps.storage, &who, &op)?;
            res = res.add_attribute("action", "grant_licence").add_attribute("operator", who);
        }
        ExecuteMsg::RevokeLicence { operator } => {
            only_timelock()?;
            none_attached(&info)?;
            let who = deps.api.addr_validate(&operator)?;
            let mut op = OPERATORS.load(deps.storage, &who).map_err(|_| refused("No such operator."))?;
            op.licensed = false;
            let sb = self_bond(deps.storage, &op, &who)?;
            set_active(&mut t, &mut op, sb, now);
            OPERATORS.save(deps.storage, &who, &op)?;
            res = res.add_attribute("action", "revoke_licence").add_attribute("operator", who);
        }
        ExecuteMsg::SetApr { apr } => {
            only_timelock()?;
            none_attached(&info)?;
            if apr > Decimal::percent(MAX_APR_PERCENT) {
                return Err(refused("Validators earn at most 5% a year."));
            }
            let mut c = cfg.clone();
            c.apr = apr;
            CONFIG.save(deps.storage, &c)?;
            res = res.add_attribute("action", "set_apr").add_attribute("apr", apr.to_string());
        }
        ExecuteMsg::SetYearlyBudget { amount } => {
            only_timelock()?;
            none_attached(&info)?;
            let mut c = cfg.clone();
            c.yearly_budget = amount;
            CONFIG.save(deps.storage, &c)?;
            res = res.add_attribute("action", "set_yearly_budget").add_attribute("amount", amount);
        }
        ExecuteMsg::Jail { operator, days } => {
            only_timelock()?;
            none_attached(&info)?;
            if !(1..=365).contains(&days) {
                return Err(refused("A jail lasts 1 to 365 days."));
            }
            let who = deps.api.addr_validate(&operator)?;
            let mut op = OPERATORS.load(deps.storage, &who).map_err(|_| refused("No such operator."))?;
            op.jailed_until = Some(now + days * cfg.day_secs);
            let sb = self_bond(deps.storage, &op, &who)?;
            set_active(&mut t, &mut op, sb, now);
            OPERATORS.save(deps.storage, &who, &op)?;
            res = res.add_attribute("action", "jail").add_attribute("operator", who);
        }
        ExecuteMsg::Slash { operator, fraction, revoke } => {
            only_timelock()?;
            none_attached(&info)?;
            if fraction.is_zero() || fraction > Decimal::percent(MAX_SLASH_PERCENT) {
                return Err(refused("A slash takes more than 0% and at most 5%."));
            }
            let who = deps.api.addr_validate(&operator)?;
            let mut op = OPERATORS.load(deps.storage, &who).map_err(|_| refused("No such operator."))?;
            sync_operator(&t, &mut op);
            let keep = Decimal::one() - fraction;
            let before = op.tokens;
            op.tokens = before.mul_ceil(keep);
            let taken = before - op.tokens;
            op.slashes.push(SlashPoint { index: op.index, keep });
            t.total_bonded -= taken;
            t.reserve += taken;
            // Coins on their way out are slashed too: leaving does not escape a fault.
            let mut also = Uint128::zero();
            let holders: Vec<Addr> = LEAVING.prefix(&who).keys(deps.storage, None, None, Order::Ascending).collect::<StdResult<_>>()?;
            for h in holders {
                let mut entries = UNBONDING.load(deps.storage, &h)?;
                for e in entries.iter_mut().filter(|e| e.operator == who.as_str() && e.release_at > now) {
                    let kept = e.amount.mul_ceil(keep);
                    also += e.amount - kept;
                    e.amount = kept;
                }
                UNBONDING.save(deps.storage, &h, &entries)?;
            }
            t.reserve += also;
            if revoke {
                op.licensed = false;
                op.banned = true;
            }
            let sb = self_bond(deps.storage, &op, &who)?;
            set_active(&mut t, &mut op, sb, now);
            OPERATORS.save(deps.storage, &who, &op)?;
            res = res.add_attribute("action", "slash").add_attribute("operator", who).add_attribute("taken", taken + also);
        }
        ExecuteMsg::PostTask { id, reward, spec_hash, auditor, trainers_needed } => {
            only_timelock()?;
            none_attached(&info)?;
            if !task_id_ok(&id) || !is_hash(&spec_hash) {
                return Err(refused("A task id is 1 to 64 letters, digits, - or _; the spec is a SHA-256 in lowercase hex."));
            }
            if !(2..=MAX_TRAINERS).contains(&trainers_needed) {
                return Err(refused("At least two independent trainers must agree, and at most nine."));
            }
            if reward.is_zero() || t.promised + reward > t.contributors {
                return Err(refused("The contributor pool cannot cover that reward."));
            }
            if TASKS.has(deps.storage, &id) {
                return Err(refused("That task id is taken."));
            }
            t.promised += reward;
            let auditor = deps.api.addr_validate(&auditor)?;
            TASKS.save(deps.storage, &id, &Task { reward, spec_hash, auditor, trainers_needed, done: false })?;
            res = res.add_attribute("action", "post_task").add_attribute("id", id);
        }
        ExecuteMsg::CancelTask { id } => {
            only_timelock()?;
            none_attached(&info)?;
            let mut task = TASKS.load(deps.storage, &id).map_err(|_| refused("No such task."))?;
            if task.done {
                return Err(refused("That task is finished."));
            }
            task.done = true;
            t.promised -= task.reward;
            TASKS.save(deps.storage, &id, &task)?;
            res = res.add_attribute("action", "cancel_task").add_attribute("id", id);
        }
        ExecuteMsg::SetCommission { rate } => {
            none_attached(&info)?;
            if rate > Decimal::percent(MAX_COMMISSION_PERCENT) {
                return Err(refused("An operator keeps at most 10% of its delegators' rewards."));
            }
            let mut op = OPERATORS.load(deps.storage, &info.sender).map_err(|_| refused("Only an operator sets its commission."))?;
            op.commission = rate;
            OPERATORS.save(deps.storage, &info.sender, &op)?;
            res = res.add_attribute("action", "set_commission").add_attribute("rate", rate.to_string());
        }
        ExecuteMsg::Unjail {} => {
            none_attached(&info)?;
            let mut op = OPERATORS.load(deps.storage, &info.sender).map_err(|_| refused("Only an operator leaves its own jail."))?;
            if op.jailed_until.map_or(false, |u| u > now) {
                return Err(refused("The jail has not ended yet."));
            }
            op.jailed_until = None;
            let sb = self_bond(deps.storage, &op, &info.sender)?;
            set_active(&mut t, &mut op, sb, now);
            OPERATORS.save(deps.storage, &info.sender, &op)?;
            res = res.add_attribute("action", "unjail");
        }
        ExecuteMsg::Bond { operator } => {
            let amount = paid_in(&info, &cfg.denom)?;
            let who = deps.api.addr_validate(&operator)?;
            let mut op = OPERATORS.load(deps.storage, &who).map_err(|_| refused("No such operator."))?;
            if !op.licensed {
                return Err(refused("That operator holds no licence."));
            }
            let own = info.sender == who;
            let sb_before = self_bond(deps.storage, &op, &who)?;
            if !own && sb_before.u128() < MIN_SELF_BOND {
                return Err(refused("That operator has not bonded its own 1,000 dukáty yet."));
            }
            if own && sb_before.u128() + amount.u128() < MIN_SELF_BOND {
                return Err(refused("An operator bonds at least 1,000 dukáty of its own."));
            }
            sync_operator(&t, &mut op);
            let mut p = POSITIONS.may_load(deps.storage, (&who, &info.sender))?.unwrap_or(Position {
                tokens: Uint128::zero(),
                index: op.index,
                slashes_seen: op.slashes.len() as u32,
                owed: Uint128::zero(),
            });
            settle(&op, &mut p);
            p.tokens += amount;
            op.tokens += amount;
            t.total_bonded += amount;
            POSITIONS.save(deps.storage, (&who, &info.sender), &p)?;
            let sb = if own { p.tokens } else { sb_before };
            set_active(&mut t, &mut op, sb, now);
            // Equal weight (Part X), checked once the network has four operators.
            if op.active && t.active_operators >= EQUAL_WEIGHT_FROM {
                let total = t.total_bonded.u128();
                let mine = op.tokens.u128();
                if mine * 3 >= total || mine * t.active_operators as u128 > 2 * total {
                    return Err(refused("That would give this operator a third of all stake, or more than twice an equal share."));
                }
            }
            OPERATORS.save(deps.storage, &who, &op)?;
            res = res.add_attribute("action", "bond").add_attribute("operator", who).add_attribute("amount", amount);
        }
        ExecuteMsg::Unbond { operator, amount } => {
            none_attached(&info)?;
            let who = deps.api.addr_validate(&operator)?;
            let mut op = OPERATORS.load(deps.storage, &who).map_err(|_| refused("No such operator."))?;
            sync_operator(&t, &mut op);
            let mut p = POSITIONS.load(deps.storage, (&who, &info.sender)).map_err(|_| refused("Nothing is bonded there."))?;
            settle(&op, &mut p);
            if amount.is_zero() || amount > p.tokens {
                return Err(refused("You can unbond at most what you bonded there."));
            }
            let mut entries = UNBONDING.may_load(deps.storage, &info.sender)?.unwrap_or_default();
            if entries.len() >= MAX_UNBONDING_ENTRIES {
                return Err(refused("Seven unbondings are already on their way: withdraw first."));
            }
            p.tokens -= amount;
            op.tokens -= amount;
            t.total_bonded -= amount;
            entries.push(UnbondingEntry { operator: who.to_string(), amount, release_at: now + UNBONDING_DAYS * cfg.day_secs });
            LEAVING.update(deps.storage, (&who, &info.sender), |n| -> StdResult<u32> { Ok(n.unwrap_or(0) + 1) })?;
            UNBONDING.save(deps.storage, &info.sender, &entries)?;
            POSITIONS.save(deps.storage, (&who, &info.sender), &p)?;
            let sb = if info.sender == who { p.tokens } else { self_bond(deps.storage, &op, &who)? };
            set_active(&mut t, &mut op, sb, now);
            OPERATORS.save(deps.storage, &who, &op)?;
            res = res.add_attribute("action", "unbond").add_attribute("amount", amount);
        }
        ExecuteMsg::Withdraw {} => {
            none_attached(&info)?;
            let entries = UNBONDING.may_load(deps.storage, &info.sender)?.unwrap_or_default();
            let (ready, waiting): (Vec<_>, Vec<_>) = entries.into_iter().partition(|e| e.release_at <= now);
            let total: Uint128 = ready.iter().map(|e| e.amount).sum();
            if total.is_zero() {
                return Err(refused("Nothing has finished unbonding yet."));
            }
            UNBONDING.save(deps.storage, &info.sender, &waiting)?;
            for e in &ready {
                let op = Addr::unchecked(&e.operator);
                let left = LEAVING.load(deps.storage, (&op, &info.sender))? - 1;
                if left == 0 {
                    LEAVING.remove(deps.storage, (&op, &info.sender));
                } else {
                    LEAVING.save(deps.storage, (&op, &info.sender), &left)?;
                }
            }
            res = res.add_message(send(&info.sender, &cfg.denom, total)).add_attribute("action", "withdraw").add_attribute("amount", total);
        }
        ExecuteMsg::Claim { operator } => {
            none_attached(&info)?;
            let who = deps.api.addr_validate(&operator)?;
            let mut op = OPERATORS.load(deps.storage, &who).map_err(|_| refused("No such operator."))?;
            sync_operator(&t, &mut op);
            let mut p = POSITIONS.may_load(deps.storage, (&who, &info.sender))?.unwrap_or(Position {
                tokens: Uint128::zero(),
                index: op.index,
                slashes_seen: op.slashes.len() as u32,
                owed: Uint128::zero(),
            });
            settle(&op, &mut p);
            // The operator's commission moves to it when a delegator's reward is settled.
            if info.sender != who && !p.owed.is_zero() {
                let cut = p.owed.mul_floor(op.commission);
                p.owed -= cut;
                op.commission_owed += cut;
            }
            let mut due = p.owed;
            let own = info.sender == who;
            if own {
                due += op.commission_owed;
            }
            let room = cfg.yearly_budget.saturating_sub(t.paid_this_year);
            let pay = due.min(t.reserve).min(room);
            if pay.is_zero() {
                return Err(refused(if due.is_zero() { "Nothing to claim yet." } else { "The reserve or this year's budget is spent: what you earned stays owed." }));
            }
            // Pay the bond's own reward first, then the commission.
            let from_bond = pay.min(p.owed);
            p.owed -= from_bond;
            if own {
                op.commission_owed -= pay - from_bond;
            }
            t.reserve -= pay;
            t.paid_this_year += pay;
            if p.tokens.is_zero() && p.owed.is_zero() {
                POSITIONS.remove(deps.storage, (&who, &info.sender));
            } else {
                POSITIONS.save(deps.storage, (&who, &info.sender), &p)?;
            }
            OPERATORS.save(deps.storage, &who, &op)?;
            res = res.add_message(send(&info.sender, &cfg.denom, pay)).add_attribute("action", "claim").add_attribute("amount", pay);
        }
        ExecuteMsg::SubmitWork { id, result_hash } => {
            none_attached(&info)?;
            let task = TASKS.load(deps.storage, &id).map_err(|_| refused("No such task."))?;
            if task.done {
                return Err(refused("That task is finished."));
            }
            if !is_hash(&result_hash) {
                return Err(refused("A result is a SHA-256 in lowercase hex."));
            }
            if info.sender == task.auditor {
                return Err(refused("The auditor cannot also train."));
            }
            if !is_member(deps.as_ref(), &cfg, &info.sender)? {
                return Err(refused("Trainers are members of the DAO."));
            }
            if SUBMISSIONS.has(deps.storage, (&id, &info.sender)) {
                return Err(refused("Each trainer submits once."));
            }
            SUBMISSIONS.save(deps.storage, (&id, &info.sender), &result_hash)?;
            res = res.add_attribute("action", "submit_work").add_attribute("id", id);
        }
        ExecuteMsg::AcceptTask { id, result_hash } => {
            none_attached(&info)?;
            let mut task = TASKS.load(deps.storage, &id).map_err(|_| refused("No such task."))?;
            if task.done {
                return Err(refused("That task is finished."));
            }
            if info.sender != task.auditor {
                return Err(refused("Only the task's auditor accepts it."));
            }
            let agree: Vec<Addr> = SUBMISSIONS
                .prefix(&id)
                .range(deps.storage, None, None, Order::Ascending)
                .filter_map(|r| r.ok())
                .filter(|(_, h)| *h == result_hash)
                .map(|(a, _)| a)
                .collect();
            if (agree.len() as u32) < task.trainers_needed {
                return Err(refused("Not enough independent trainers reached that result."));
            }
            let share = task.reward.multiply_ratio(1u128, agree.len() as u128);
            let paid = share * Uint128::from(agree.len() as u128);
            task.done = true;
            t.promised -= task.reward;
            t.contributors -= paid;
            TASKS.save(deps.storage, &id, &task)?;
            for a in &agree {
                res = res.add_message(send(a, &cfg.denom, share));
            }
            res = res.add_attribute("action", "accept_task").add_attribute("id", id).add_attribute("trainers", agree.len().to_string());
        }
    }
    TOTALS.save(deps.storage, &t)?;
    Ok(res)
}

fn operator_response(storage: &dyn Storage, t: &Totals, who: &Addr, mut op: Operator) -> StdResult<OperatorResponse> {
    sync_operator(t, &mut op);
    Ok(OperatorResponse {
        operator: who.to_string(),
        licensed: op.licensed,
        jailed_until: op.jailed_until,
        commission: op.commission,
        tokens: op.tokens,
        self_bond: self_bond(storage, &op, who)?,
        commission_owed: op.commission_owed,
        active: op.active,
    })
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn query(deps: Deps, env: Env, msg: QueryMsg) -> StdResult<Binary> {
    let cfg = CONFIG.load(deps.storage)?;
    let mut t = TOTALS.load(deps.storage)?;
    advance(&cfg, &mut t, env.block.time.seconds());
    match msg {
        QueryMsg::Config {} => to_json_binary(&ConfigResponse {
            timelock: cfg.timelock.to_string(),
            denom: cfg.denom.clone(),
            members: cfg.members.as_ref().map(|m| m.to_string()),
            apr: cfg.apr,
            yearly_budget: cfg.yearly_budget,
            day_secs: cfg.day_secs,
            started: cfg.started,
        }),
        QueryMsg::State {} => {
            let yearly_need = t.total_bonded.mul_floor(cfg.apr);
            to_json_binary(&StateResponse {
                reserve: t.reserve,
                contributors: t.contributors,
                promised: t.promised,
                total_bonded: t.total_bonded,
                active_operators: t.active_operators,
                year: t.year,
                paid_this_year: t.paid_this_year,
                yearly_need,
                runway_years: if yearly_need.is_zero() { None } else { Some((t.reserve / yearly_need).u128() as u64) },
            })
        }
        QueryMsg::Operator { operator } => {
            let who = deps.api.addr_validate(&operator)?;
            let op = OPERATORS.load(deps.storage, &who).map_err(|_| refused("No such operator."))?;
            to_json_binary(&operator_response(deps.storage, &t, &who, op)?)
        }
        QueryMsg::Operators { start_after, limit } => {
            let after = start_after.map(|s| deps.api.addr_validate(&s)).transpose()?;
            let list = OPERATORS
                .range(deps.storage, after.as_ref().map(Bound::exclusive), None, Order::Ascending)
                .take(limit.unwrap_or(30).min(100) as usize)
                .map(|r| r.and_then(|(who, op)| operator_response(deps.storage, &t, &who, op)))
                .collect::<StdResult<Vec<_>>>()?;
            to_json_binary(&list)
        }
        QueryMsg::Bond { operator, delegator } => {
            let who = deps.api.addr_validate(&operator)?;
            let del = deps.api.addr_validate(&delegator)?;
            let mut op = OPERATORS.load(deps.storage, &who).map_err(|_| refused("No such operator."))?;
            sync_operator(&t, &mut op);
            let r = match POSITIONS.may_load(deps.storage, (&who, &del))? {
                Some(mut p) => {
                    settle(&op, &mut p);
                    BondResponse { tokens: p.tokens, pending: p.owed }
                }
                None => BondResponse { tokens: Uint128::zero(), pending: Uint128::zero() },
            };
            to_json_binary(&r)
        }
        QueryMsg::Unbonding { delegator } => {
            let del = deps.api.addr_validate(&delegator)?;
            to_json_binary(&UNBONDING.may_load(deps.storage, &del)?.unwrap_or_default())
        }
        QueryMsg::Task { id } => {
            let task = TASKS.load(deps.storage, &id).map_err(|_| refused("No such task."))?;
            let submissions = SUBMISSIONS.prefix(&id).keys(deps.storage, None, None, Order::Ascending).count() as u32;
            to_json_binary(&TaskResponse {
                id,
                reward: task.reward,
                spec_hash: task.spec_hash,
                auditor: task.auditor.to_string(),
                trainers_needed: task.trainers_needed,
                submissions,
                done: task.done,
            })
        }
    }
}

#[cfg(test)]
mod tests;
