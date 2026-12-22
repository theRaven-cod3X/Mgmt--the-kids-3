//! The team's 20%, opened day by day (docs/TOKENOMICS.md, "The plan"; audit finding D7).
//!
//! One pool, "team", with one beneficiary address and two steps, as `teamOpened()` in public/economy.js counts them:
//! the seed from 25 December 2026 to 25 April 2027, then the rest to the handover on 25 April 2030. The dates are the
//! Charter's and do not move with the day this contract is made: made later, it has already opened the days that
//! passed. The coins sit in this contract, which never delegates them: they never weigh on any chain's security and
//! never vote.
//!
//! The beneficiary takes what has opened with `claim`, and may move the pool to a new address of theirs. That the
//! share pays the project's running costs is the team's promise; no contract can check it.

use cosmwasm_std::{to_json_binary, Addr, BankMsg, Binary, Coin, Deps, DepsMut, Env, MessageInfo, Response, StdError, StdResult, Uint128};
use cw_storage_plus::{Item, Map};
use dao_common::msg::vesting::*;
use dao_common::{day_secs, team_share, DAY, FOUNDING_START, HANDOVER, SEED, SEED_START, SUBDENOM, TEAM_POOL};
use serde::{Deserialize, Serialize};

const CONTRACT: &str = "crates.io:dukat-vesting";

#[derive(Serialize, Deserialize, Clone)]
struct Config {
    denom: String,
    start: u64,
    turn: u64,
    end: u64,
    day_secs: u64,
}
#[derive(Serialize, Deserialize, Clone)]
struct Pool {
    beneficiary: Addr,
    total: Uint128,
    seed: Uint128,
    claimed: Uint128,
}

const CONFIG: Item<Config> = Item::new("config");
const POOLS: Map<&str, Pool> = Map::new("pools");

fn refused(why: impl Into<String>) -> StdError {
    StdError::generic_err(why)
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn instantiate(deps: DepsMut, env: Env, _info: MessageInfo, msg: InstantiateMsg) -> StdResult<Response> {
    cw2::set_contract_version(deps.storage, CONTRACT, env!("CARGO_PKG_VERSION"))?;
    let now = env.block.time.seconds();
    let day = day_secs(msg.rehearsal, &env.block.chain_id).map_err(refused)?;
    let (seed_days, all_days) = ((FOUNDING_START - SEED_START) / DAY, (HANDOVER - SEED_START) / DAY);
    let (start, turn, end) = if msg.rehearsal {
        let start = msg.start.unwrap_or(now);
        let end = msg.end.unwrap_or(start + all_days * day);
        if end <= start {
            return Err(refused("The share must finish opening after it starts."));
        }
        (start, start + (end - start) * seed_days / all_days, end)
    } else {
        if msg.start.is_some() || msg.end.is_some() {
            return Err(refused("The team's share opens from 25 December 2026 to 25 April 2030, as the Charter says."));
        }
        (SEED_START, FOUNDING_START, HANDOVER)
    };
    if end <= now {
        return Err(refused("The share would be open already: nothing is left to lock."));
    }
    let token = deps.api.addr_validate(&msg.token)?;
    CONFIG.save(deps.storage, &Config { denom: format!("factory/{token}/{SUBDENOM}"), start, turn, end, day_secs: day })?;
    let pool = Pool { beneficiary: deps.api.addr_validate(&msg.team)?, total: team_share(), seed: Uint128::new(SEED), claimed: Uint128::zero() };
    POOLS.save(deps.storage, TEAM_POOL, &pool)?;
    Ok(Response::new().add_attribute("action", "instantiate").add_attribute("start", start.to_string()).add_attribute("end", end.to_string()))
}

/// What has opened at `at`: whole days only, nothing before the start, the seed at the turn, everything at the end.
fn vested(cfg: &Config, pool: &Pool, at: u64) -> Uint128 {
    if at <= cfg.start {
        return Uint128::zero();
    }
    if at >= cfg.end {
        return pool.total;
    }
    let (from, to, before, share) =
        if at < cfg.turn { (cfg.start, cfg.turn, Uint128::zero(), pool.seed) } else { (cfg.turn, cfg.end, pool.seed, pool.total - pool.seed) };
    let days = (at - from) / cfg.day_secs;
    before + share.multiply_ratio(days, (to - from).div_ceil(cfg.day_secs))
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn execute(deps: DepsMut, env: Env, info: MessageInfo, msg: ExecuteMsg) -> StdResult<Response> {
    let cfg = CONFIG.load(deps.storage)?;
    match msg {
        ExecuteMsg::Claim { pool } => {
            let mut p = POOLS.load(deps.storage, &pool).map_err(|_| refused("The only pool is team."))?;
            if info.sender != p.beneficiary {
                return Err(refused("Only the pool's beneficiary claims."));
            }
            let due = vested(&cfg, &p, env.block.time.seconds()) - p.claimed;
            if due.is_zero() {
                return Err(refused("Nothing more has opened yet."));
            }
            p.claimed += due;
            POOLS.save(deps.storage, &pool, &p)?;
            Ok(Response::new()
                .add_message(BankMsg::Send { to_address: p.beneficiary.to_string(), amount: vec![Coin { denom: cfg.denom, amount: due }] })
                .add_attribute("action", "claim")
                .add_attribute("pool", pool)
                .add_attribute("amount", due))
        }
        ExecuteMsg::SetBeneficiary { pool, beneficiary } => {
            let mut p = POOLS.load(deps.storage, &pool).map_err(|_| refused("The only pool is team."))?;
            if info.sender != p.beneficiary {
                return Err(refused("Only the pool's beneficiary moves it."));
            }
            p.beneficiary = deps.api.addr_validate(&beneficiary)?;
            POOLS.save(deps.storage, &pool, &p)?;
            Ok(Response::new().add_attribute("action", "set_beneficiary").add_attribute("pool", pool))
        }
    }
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn query(deps: Deps, env: Env, msg: QueryMsg) -> StdResult<Binary> {
    let cfg = CONFIG.load(deps.storage)?;
    match msg {
        QueryMsg::Pools {} => {
            let now = env.block.time.seconds();
            let p = POOLS.load(deps.storage, TEAM_POOL)?;
            let pools = vec![PoolResponse {
                name: TEAM_POOL.into(),
                beneficiary: p.beneficiary.to_string(),
                total: p.total,
                seed: p.seed,
                vested: vested(&cfg, &p, now),
                claimed: p.claimed,
            }];
            to_json_binary(&VestingResponse { denom: cfg.denom, start: cfg.start, turn: cfg.turn, end: cfg.end, day_secs: cfg.day_secs, pools })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use cosmwasm_std::testing::{mock_dependencies, mock_env, mock_info};
    use cosmwasm_std::Timestamp;

    fn made(at: u64) -> (cosmwasm_std::OwnedDeps<cosmwasm_std::MemoryStorage, cosmwasm_std::testing::MockApi, cosmwasm_std::testing::MockQuerier>, Env) {
        let mut deps = mock_dependencies();
        let mut env = mock_env();
        env.block.time = Timestamp::from_seconds(at);
        let msg = InstantiateMsg { token: "token".into(), team: "team1".into(), start: None, end: None, rehearsal: false };
        instantiate(deps.as_mut(), env.clone(), mock_info("founder", &[]), msg).unwrap();
        (deps, env)
    }
    fn claim(deps: DepsMut, env: &Env, who: &str) -> StdResult<u128> {
        let res = execute(deps, env.clone(), mock_info(who, &[]), ExecuteMsg::Claim { pool: TEAM_POOL.into() })?;
        Ok(res.attributes[2].value.parse().unwrap())
    }

    #[test]
    fn the_seed_then_the_rest_and_all_at_the_handover() {
        let (mut deps, mut env) = made(SEED_START - 1000);
        assert!(claim(deps.as_mut(), &env, "team1").is_err());
        // half a day after the start: still nothing
        env.block.time = Timestamp::from_seconds(SEED_START + 43_200);
        assert!(claim(deps.as_mut(), &env, "team1").is_err());
        env.block.time = Timestamp::from_seconds(SEED_START + DAY);
        assert!(claim(deps.as_mut(), &env, "stranger").is_err());
        assert_eq!(claim(deps.as_mut(), &env, "team1").unwrap(), SEED / 121);
        // 25 April 2027: the whole seed, and not one more
        env.block.time = Timestamp::from_seconds(FOUNDING_START);
        assert_eq!(claim(deps.as_mut(), &env, "team1").unwrap(), SEED - SEED / 121);
        assert!(claim(deps.as_mut(), &env, "team1").is_err());
        // 548 of the other 1096 days: half of the rest
        let rest = team_share().u128() - SEED;
        env.block.time = Timestamp::from_seconds(FOUNDING_START + 548 * DAY);
        assert_eq!(claim(deps.as_mut(), &env, "team1").unwrap(), rest / 2);
        env.block.time = Timestamp::from_seconds(HANDOVER);
        assert_eq!(claim(deps.as_mut(), &env, "team1").unwrap(), rest - rest / 2);
        assert!(claim(deps.as_mut(), &env, "team1").is_err());
    }

    #[test]
    fn a_late_contract_keeps_the_charters_dates() {
        let (mut deps, env) = made(FOUNDING_START + 400 * DAY);
        let rest = team_share().u128() - SEED;
        assert_eq!(claim(deps.as_mut(), &env, "team1").unwrap(), SEED + rest * 400 / 1096);
        let msg = |start| InstantiateMsg { token: "token".into(), team: "team1".into(), start, end: None, rehearsal: false };
        assert!(instantiate(mock_dependencies().as_mut(), env, mock_info("founder", &[]), msg(Some(0))).is_err(), "no other dates");
        let mut after = mock_env();
        after.block.time = Timestamp::from_seconds(HANDOVER);
        assert!(instantiate(mock_dependencies().as_mut(), after, mock_info("founder", &[]), msg(None)).is_err());
    }
}
