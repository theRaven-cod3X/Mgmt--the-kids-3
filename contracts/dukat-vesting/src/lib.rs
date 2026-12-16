//! The Founder's 49%, locked (docs/TOKENOMICS.md, "The lock"; audit findings D7 and D8).
//!
//! Three pools (grab 9.8%, take 29.4%, give 9.8% of the supply), each with its own beneficiary address. Each is
//! released day by day, from the later of 25 April 2027 and the day this contract is made, to the handover on
//! 25 April 2030; nothing is his before its day (`founderVested()` in public/economy.js). The coins sit in this
//! contract, which never delegates them: they never weigh on any chain's security and never vote.
//!
//! The beneficiary of a pool takes what has vested with `claim`, and may move the pool to a new address of theirs.
//! The give pool's rule (gifts only to adults with a wallet) is the Founder's promise; no contract can check age.

use cosmwasm_std::{to_json_binary, Addr, BankMsg, Binary, Coin, Deps, DepsMut, Env, MessageInfo, Response, StdError, StdResult, Uint128};
use cw_storage_plus::{Item, Map};
use dao_common::msg::vesting::*;
use dao_common::{day_secs, pool_amount, FOUNDER_POOLS, FOUNDING_START, HANDOVER, SUBDENOM};
use serde::{Deserialize, Serialize};

const CONTRACT: &str = "crates.io:dukat-vesting";

#[derive(Serialize, Deserialize, Clone)]
struct Config {
    denom: String,
    start: u64,
    end: u64,
    day_secs: u64,
}
#[derive(Serialize, Deserialize, Clone)]
struct Pool {
    beneficiary: Addr,
    total: Uint128,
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
    let (start, end) = if msg.rehearsal {
        (msg.start.unwrap_or(now), msg.end.unwrap_or(now + 1096 * day))
    } else {
        if msg.start.is_some() || msg.end.is_some() {
            return Err(refused("The lock runs from 25 April 2027 (or later, from today) to 25 April 2030, as the Charter says."));
        }
        (FOUNDING_START.max(now), HANDOVER)
    };
    if end <= start {
        return Err(refused("The lock must end after it starts."));
    }
    let token = deps.api.addr_validate(&msg.token)?;
    CONFIG.save(deps.storage, &Config { denom: format!("factory/{token}/{SUBDENOM}"), start, end, day_secs: day })?;
    for (name, who) in FOUNDER_POOLS.iter().zip([msg.grab, msg.take, msg.give]) {
        let pool = Pool { beneficiary: deps.api.addr_validate(&who)?, total: pool_amount(name).unwrap(), claimed: Uint128::zero() };
        POOLS.save(deps.storage, name, &pool)?;
    }
    Ok(Response::new().add_attribute("action", "instantiate").add_attribute("start", start.to_string()).add_attribute("end", end.to_string()))
}

/// What has vested at `at`: whole days only, nothing before the start, everything at the end.
fn vested(cfg: &Config, total: Uint128, at: u64) -> Uint128 {
    if at <= cfg.start {
        return Uint128::zero();
    }
    if at >= cfg.end {
        return total;
    }
    let days = (at - cfg.start) / cfg.day_secs;
    let all = (cfg.end - cfg.start).div_ceil(cfg.day_secs);
    total.multiply_ratio(days, all)
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn execute(deps: DepsMut, env: Env, info: MessageInfo, msg: ExecuteMsg) -> StdResult<Response> {
    let cfg = CONFIG.load(deps.storage)?;
    match msg {
        ExecuteMsg::Claim { pool } => {
            let mut p = POOLS.load(deps.storage, &pool).map_err(|_| refused("The pools are grab, take and give."))?;
            if info.sender != p.beneficiary {
                return Err(refused("Only the pool's beneficiary claims."));
            }
            let due = vested(&cfg, p.total, env.block.time.seconds()) - p.claimed;
            if due.is_zero() {
                return Err(refused("Nothing more has vested yet."));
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
            let mut p = POOLS.load(deps.storage, &pool).map_err(|_| refused("The pools are grab, take and give."))?;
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
            let pools = FOUNDER_POOLS
                .iter()
                .map(|name| {
                    let p = POOLS.load(deps.storage, name)?;
                    Ok(PoolResponse {
                        name: name.to_string(),
                        beneficiary: p.beneficiary.to_string(),
                        total: p.total,
                        vested: vested(&cfg, p.total, now),
                        claimed: p.claimed,
                    })
                })
                .collect::<StdResult<_>>()?;
            to_json_binary(&VestingResponse { denom: cfg.denom, start: cfg.start, end: cfg.end, day_secs: cfg.day_secs, pools })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use cosmwasm_std::testing::{mock_dependencies, mock_env, mock_info};
    use cosmwasm_std::Timestamp;

    #[test]
    fn nothing_before_its_day_all_at_the_handover() {
        let mut deps = mock_dependencies();
        let mut env = mock_env();
        env.block.time = Timestamp::from_seconds(FOUNDING_START - 1000);
        let msg = InstantiateMsg { token: "token".into(), grab: "grab1".into(), take: "take1".into(), give: "give1".into(), start: None, end: None, rehearsal: false };
        instantiate(deps.as_mut(), env.clone(), mock_info("founder", &[]), msg).unwrap();
        let claim = |deps: DepsMut, env: &Env, who: &str| execute(deps, env.clone(), mock_info(who, &[]), ExecuteMsg::Claim { pool: "take".into() });
        assert!(claim(deps.as_mut(), &env, "take1").is_err());
        // half a day after the start: still nothing
        env.block.time = Timestamp::from_seconds(FOUNDING_START + 43_200);
        assert!(claim(deps.as_mut(), &env, "take1").is_err());
        // 548 of 1096 days: half
        env.block.time = Timestamp::from_seconds(FOUNDING_START + 548 * 86_400);
        assert!(claim(deps.as_mut(), &env, "grab1").is_err());
        let res = claim(deps.as_mut(), &env, "take1").unwrap();
        assert_eq!(res.attributes[2].value, (3_430_000_098_000u128 / 2).to_string());
        env.block.time = Timestamp::from_seconds(HANDOVER);
        let res = claim(deps.as_mut(), &env, "take1").unwrap();
        assert_eq!(res.attributes[2].value, (3_430_000_098_000u128 / 2).to_string());
        assert!(claim(deps.as_mut(), &env, "take1").is_err());
    }

    #[test]
    fn a_late_genesis_starts_the_lock_then() {
        let mut deps = mock_dependencies();
        let mut env = mock_env();
        env.block.time = Timestamp::from_seconds(FOUNDING_START + 400 * 86_400);
        let msg = InstantiateMsg { token: "token".into(), grab: "grab1".into(), take: "take1".into(), give: "give1".into(), start: None, end: None, rehearsal: false };
        instantiate(deps.as_mut(), env.clone(), mock_info("founder", &[]), msg).unwrap();
        assert!(execute(deps.as_mut(), env.clone(), mock_info("give1", &[]), ExecuteMsg::Claim { pool: "give".into() }).is_err());
        let bad = InstantiateMsg { token: "token".into(), grab: "grab1".into(), take: "take1".into(), give: "give1".into(), start: Some(0), end: None, rehearsal: false };
        assert!(instantiate(mock_dependencies().as_mut(), env, mock_info("founder", &[]), bad).is_err());
    }
}
