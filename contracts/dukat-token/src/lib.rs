//! The dukát (DKT) on Neutron, made with Neutron's token factory: `factory/<this contract>/udukat`, 6 decimals.
//! docs/TOKENOMICS.md and `public/economy.js` are the specification.
//!
//! - **Genesis, once.** When the contract is made it creates the coin and mints exactly 11,666,667 dukáty: 51% to the
//!   treasury (the timelock), the Founder's 49% (grab, take, give) to the vesting contract, where it is locked. The
//!   amounts are fixed in code, not in the message, so nobody can instantiate it with another split.
//! - **Inflation.** One number the Assembly sets, 0% to 5% a year (the Charter's 0% in the founding term). After each full year
//!   since genesis anyone may call `issue`: that year's new dukáty go to the recipient the Assembly named. With no
//!   recipient, no new dukáty are made that year (on Neutron nobody stakes dukáty, so the Charter's "to those who
//!   stake" needs the Assembly's decision first: docs/NEUTRON.md).
//! - **Nothing else.** The coin's admin in the token factory is this contract, forever: it never burns anyone's
//!   coins, never forces a transfer, never hands the admin on. Only the timelock is its wasm admin, and only to
//!   code the Assembly approved.

use cosmwasm_std::{to_json_binary, Addr, Binary, Decimal, Deps, DepsMut, Env, MessageInfo, Response, StdError, StdResult, Uint128};
use cw_storage_plus::Item;
use dao_common::msg::token::*;
use dao_common::proto::{create_denom, mint, set_denom_metadata, Metadata};
use dao_common::{day_secs, default_inflation, founder_share, inflation_ok, pool_amount, DECIMALS, GENESIS_SUPPLY, SUBDENOM};
use serde::{Deserialize, Serialize};

const CONTRACT: &str = "crates.io:dukat-token";
/// Wallets show this under the coin.
const DESCRIPTION: &str = "The dukat, the coin of the Game of Life DAO. Not a reward for playing; never for children. Testnet coins are worth nothing.";

#[derive(Serialize, Deserialize, Clone)]
struct State {
    denom: String,
    symbol: String,
    timelock: Addr,
    vesting: Addr,
    genesis: u64,
    day_secs: u64,
    supply: Uint128,
    inflation: Decimal,
    recipient: Option<Addr>,
    years_settled: u64,
}
const STATE: Item<State> = Item::new("state");

fn refused(why: impl Into<String>) -> StdError {
    StdError::generic_err(why)
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn instantiate(deps: DepsMut, env: Env, _info: MessageInfo, msg: InstantiateMsg) -> StdResult<Response> {
    cw2::set_contract_version(deps.storage, CONTRACT, env!("CARGO_PKG_VERSION"))?;
    let me = env.contract.address.to_string();
    let denom = format!("factory/{me}/{SUBDENOM}");
    let symbol = msg.symbol.unwrap_or_else(|| "DKT".into());
    if !(2..=8).contains(&symbol.len()) || !symbol.bytes().all(|b| b.is_ascii_uppercase()) {
        return Err(refused("A symbol is 2 to 8 capital letters."));
    }
    let uri = msg.uri.unwrap_or_default();
    if !(uri.is_empty() || (uri.starts_with("https://") && uri.len() <= 300)) {
        return Err(refused("The coin's link is https://, at most 300 characters."));
    }
    let inflation = msg.inflation.unwrap_or_else(default_inflation);
    if !inflation_ok(inflation) {
        return Err(refused("Inflation must be between 0% and 5% a year."));
    }
    let timelock = deps.api.addr_validate(&msg.timelock)?;
    let vesting = deps.api.addr_validate(&msg.vesting)?;
    let treasury = pool_amount("treasury").unwrap();
    let locked = founder_share();
    debug_assert_eq!(treasury + locked, Uint128::new(GENESIS_SUPPLY));
    STATE.save(
        deps.storage,
        &State {
            denom: denom.clone(),
            symbol: symbol.clone(),
            timelock: timelock.clone(),
            vesting: vesting.clone(),
            genesis: env.block.time.seconds(),
            day_secs: day_secs(msg.rehearsal, &env.block.chain_id).map_err(refused)?,
            supply: Uint128::new(GENESIS_SUPPLY),
            inflation,
            recipient: None,
            years_settled: 0,
        },
    )?;
    let meta = Metadata {
        description: DESCRIPTION,
        base: &denom,
        display: "dukat",
        exponent: DECIMALS,
        name: "Dukat",
        symbol: &symbol,
        uri: &uri,
    };
    Ok(Response::new()
        // the token factory's creation fee is paid from the coins sent with this message
        .add_message(create_denom(&me, SUBDENOM))
        .add_message(set_denom_metadata(&me, &meta))
        .add_message(mint(&me, &denom, treasury.u128(), timelock.as_str()))
        .add_message(mint(&me, &denom, locked.u128(), vesting.as_str()))
        .add_attribute("action", "genesis")
        .add_attribute("denom", denom)
        .add_attribute("treasury", treasury)
        .add_attribute("locked", locked))
}

fn year_secs(s: &State) -> u64 {
    365 * s.day_secs
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn execute(deps: DepsMut, env: Env, info: MessageInfo, msg: ExecuteMsg) -> StdResult<Response> {
    let mut s = STATE.load(deps.storage)?;
    let now = env.block.time.seconds();
    match msg {
        ExecuteMsg::SetInflation { rate } => {
            if info.sender != s.timelock {
                return Err(refused("Only the timelock sets the inflation, after the Assembly's vote."));
            }
            if !inflation_ok(rate) {
                return Err(refused("Inflation must be between 0% and 5% a year."));
            }
            s.inflation = rate;
            STATE.save(deps.storage, &s)?;
            Ok(Response::new().add_attribute("action", "set_inflation").add_attribute("rate", rate.to_string()))
        }
        ExecuteMsg::SetIssueRecipient { recipient } => {
            if info.sender != s.timelock {
                return Err(refused("Only the timelock names the recipient, after the Assembly's vote."));
            }
            s.recipient = recipient.map(|r| deps.api.addr_validate(&r)).transpose()?;
            STATE.save(deps.storage, &s)?;
            Ok(Response::new().add_attribute("action", "set_issue_recipient"))
        }
        ExecuteMsg::Issue {} => {
            let due = (now - s.genesis) / year_secs(&s);
            if due <= s.years_settled {
                return Err(refused("The next year's new dukáty are not due yet."));
            }
            let me = env.contract.address.to_string();
            let mut res = Response::new().add_attribute("action", "issue");
            let mut made = Uint128::zero();
            // at most ten years at a time, compounded yearly as supplyAfter() counts it
            let stop = due.min(s.years_settled + 10);
            while s.years_settled < stop {
                s.years_settled += 1;
                if let Some(r) = &s.recipient {
                    let amount = s.supply.mul_floor(s.inflation);
                    if !amount.is_zero() {
                        res = res.add_message(mint(&me, &s.denom, amount.u128(), r.as_str()));
                        s.supply += amount;
                        made += amount;
                    }
                }
            }
            STATE.save(deps.storage, &s)?;
            Ok(res.add_attribute("minted", made).add_attribute("years_settled", s.years_settled.to_string()))
        }
    }
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn query(deps: Deps, _env: Env, msg: QueryMsg) -> StdResult<Binary> {
    let s = STATE.load(deps.storage)?;
    match msg {
        QueryMsg::Token {} => to_json_binary(&TokenResponse {
            denom: s.denom.clone(),
            symbol: s.symbol.clone(),
            supply: s.supply,
            genesis: s.genesis,
            inflation: s.inflation,
            issue_recipient: s.recipient.as_ref().map(|r| r.to_string()),
            years_settled: s.years_settled,
            next_issue_at: s.genesis + (s.years_settled + 1) * year_secs(&s),
            timelock: s.timelock.to_string(),
            vesting: s.vesting.to_string(),
        }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use cosmwasm_std::testing::{mock_dependencies, mock_env, mock_info};
    use cosmwasm_std::{from_json, CosmosMsg};

    fn init() -> (cosmwasm_std::OwnedDeps<cosmwasm_std::MemoryStorage, cosmwasm_std::testing::MockApi, cosmwasm_std::testing::MockQuerier>, Response) {
        let mut deps = mock_dependencies();
        let msg = InstantiateMsg { timelock: "timelock".into(), vesting: "vesting".into(), symbol: None, uri: None, inflation: None, rehearsal: false };
        let res = instantiate(deps.as_mut(), mock_env(), mock_info("founder", &[]), msg).unwrap();
        (deps, res)
    }

    #[test]
    fn genesis_mints_the_split_once() {
        let (_, res) = init();
        assert_eq!(res.messages.len(), 4);
        let urls: Vec<_> = res.messages.iter().map(|m| match &m.msg {
            CosmosMsg::Stargate { type_url, .. } => type_url.clone(),
            _ => panic!(),
        }).collect();
        assert!(urls[0].ends_with("MsgCreateDenom") && urls[2].ends_with("MsgMint") && urls[3].ends_with("MsgMint"));
        let attr = |k: &str| res.attributes.iter().find(|a| a.key == k).unwrap().value.clone();
        assert_eq!(attr("treasury"), "5950000170000");
        assert_eq!(attr("locked"), "5716666830000");
        assert_eq!(attr("denom"), "factory/cosmos2contract/udukat");
    }

    #[test]
    fn no_recipient_no_new_coins_and_the_cap_holds() {
        let (mut deps, _) = init();
        let mut env = mock_env();
        assert!(execute(deps.as_mut(), env.clone(), mock_info("anyone", &[]), ExecuteMsg::Issue {}).is_err());
        env.block.time = env.block.time.plus_seconds(365 * 86_400);
        let res = execute(deps.as_mut(), env.clone(), mock_info("anyone", &[]), ExecuteMsg::Issue {}).unwrap();
        assert!(res.messages.is_empty());
        assert!(execute(deps.as_mut(), env.clone(), mock_info("timelock", &[]), ExecuteMsg::SetInflation { rate: Decimal::percent(6) }).is_err());
        assert!(execute(deps.as_mut(), env.clone(), mock_info("founder", &[]), ExecuteMsg::SetIssueRecipient { recipient: Some("treasury".into()) }).is_err());
        execute(deps.as_mut(), env.clone(), mock_info("timelock", &[]), ExecuteMsg::SetIssueRecipient { recipient: Some("treasury".into()) }).unwrap();
        // The founding term makes none, even with a recipient; then the Assembly turns inflation on.
        env.block.time = env.block.time.plus_seconds(365 * 86_400);
        let res = execute(deps.as_mut(), env.clone(), mock_info("anyone", &[]), ExecuteMsg::Issue {}).unwrap();
        assert!(res.messages.is_empty());
        execute(deps.as_mut(), env.clone(), mock_info("timelock", &[]), ExecuteMsg::SetInflation { rate: Decimal::percent(2) }).unwrap();
        env.block.time = env.block.time.plus_seconds(2 * 365 * 86_400);
        let res = execute(deps.as_mut(), env.clone(), mock_info("anyone", &[]), ExecuteMsg::Issue {}).unwrap();
        assert_eq!(res.messages.len(), 2);
        let t: TokenResponse = from_json(query(deps.as_ref(), env, QueryMsg::Token {}).unwrap()).unwrap();
        // 2% compounded twice on 11,666,667 dukáty, rounded down each year
        let y1 = GENESIS_SUPPLY * 2 / 100;
        let y2 = (GENESIS_SUPPLY + y1) * 2 / 100;
        assert_eq!(t.supply.u128(), GENESIS_SUPPLY + y1 + y2);
        assert_eq!(t.years_settled, 4);
    }
}
