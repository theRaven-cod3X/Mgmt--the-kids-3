//! Gifts to the project, shared out by the contract itself (the Founder's choice of 26 December 2026).
//!
//! Whoever gives sends dukáty with `donate`. In the same block four fifths go to the treasury, for funding the chain,
//! and one fifth is the owner's. The giver gets nothing back: no coin, no vote, no rank and no place in a list.
//!
//! The contract starts without an owner, because the owner makes that address themselves and no key is ever made for
//! them. Until the treasury names it, by a vote, the owner's fifth waits here, and it is paid out with the naming. The
//! treasury names the owner once. After that only the owner moves the share to another address of theirs.
//!
//! Coins that reach the contract by a plain transfer run no code. Anyone may send `share`, which shares them the same
//! way. Nothing here can change the two parts, and the contract has no `migrate`.
//!
//! For a practice chain with test coins. Before a gift has any value, a donation that pays its organiser needs legal
//! advice.

use cosmwasm_schema::{cw_serde, QueryResponses};
use cosmwasm_std::{to_json_binary, Addr, BankMsg, Binary, Coin, Deps, DepsMut, Env, MessageInfo, Response, StdError, StdResult, Uint128};
use cw_storage_plus::Item;

const CONTRACT: &str = "crates.io:dukat-donations";
/// The owner's part of every gift, in hundredths. The treasury gets the rest, and what does not divide.
pub const OWNER_PERCENT: u128 = 20;

#[cw_serde]
pub struct InstantiateMsg {
    /// Where the treasury's part goes, and who names the owner: on the dukát chain, the timelock.
    pub treasury: String,
    /// The coin this contract takes, for example `udukat`.
    pub denom: String,
}

#[cw_serde]
pub enum ExecuteMsg {
    /// Give the coins sent with this message.
    Donate {},
    /// Share out coins that came by a plain transfer. Anyone may send it.
    Share {},
    /// The treasury names the owner, once. What has waited is paid out.
    SetOwner { owner: String },
    /// The owner moves their share to another address of theirs.
    MoveOwner { owner: String },
}

#[cw_serde]
#[derive(QueryResponses)]
pub enum QueryMsg {
    #[returns(SplitResponse)]
    Split {},
}

#[cw_serde]
pub struct SplitResponse {
    pub treasury: String,
    pub owner: Option<String>,
    pub denom: String,
    pub owner_percent: u8,
    /// Everything given so far, and where it went.
    pub given: Uint128,
    pub to_treasury: Uint128,
    pub to_owner: Uint128,
    /// The owner's part that waits here until the treasury names the owner.
    pub waiting: Uint128,
}

#[cw_serde]
struct State {
    treasury: Addr,
    owner: Option<Addr>,
    denom: String,
    given: Uint128,
    to_treasury: Uint128,
    to_owner: Uint128,
    waiting: Uint128,
}

const STATE: Item<State> = Item::new("state");

fn refused(why: impl Into<String>) -> StdError {
    StdError::generic_err(why)
}

fn pay(to: &Addr, denom: &str, amount: Uint128) -> BankMsg {
    BankMsg::Send { to_address: to.to_string(), amount: vec![Coin { denom: denom.into(), amount }] }
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn instantiate(deps: DepsMut, _env: Env, _info: MessageInfo, msg: InstantiateMsg) -> StdResult<Response> {
    cw2::set_contract_version(deps.storage, CONTRACT, env!("CARGO_PKG_VERSION"))?;
    if msg.denom.is_empty() {
        return Err(refused("Name the coin this contract takes."));
    }
    let zero = Uint128::zero();
    let state =
        State { treasury: deps.api.addr_validate(&msg.treasury)?, owner: None, denom: msg.denom, given: zero, to_treasury: zero, to_owner: zero, waiting: zero };
    STATE.save(deps.storage, &state)?;
    Ok(Response::new().add_attribute("action", "instantiate"))
}

/// Shares `amount` that lies in the contract: the owner's fifth, rounded down, and the rest for the treasury.
fn share(state: &mut State, amount: Uint128) -> Response {
    let owners = amount.multiply_ratio(OWNER_PERCENT, 100u128);
    let treasurys = amount - owners;
    state.given += amount;
    state.to_treasury += treasurys;
    let mut res = Response::new().add_attribute("given", amount).add_attribute("treasury", treasurys).add_attribute("owner", owners);
    if !treasurys.is_zero() {
        res = res.add_message(pay(&state.treasury, &state.denom, treasurys));
    }
    match &state.owner {
        Some(owner) if !owners.is_zero() => {
            state.to_owner += owners;
            res = res.add_message(pay(owner, &state.denom, owners));
        }
        Some(_) => {}
        None => state.waiting += owners,
    }
    res
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn execute(deps: DepsMut, env: Env, info: MessageInfo, msg: ExecuteMsg) -> StdResult<Response> {
    let mut state = STATE.load(deps.storage)?;
    let res = match msg {
        ExecuteMsg::Donate {} => {
            let [coin] = info.funds.as_slice() else {
                return Err(refused(format!("Send {} with a gift, and nothing else.", state.denom)));
            };
            if coin.denom != state.denom || coin.amount.is_zero() {
                return Err(refused(format!("Send {} with a gift, and nothing else.", state.denom)));
            }
            share(&mut state, coin.amount).add_attribute("action", "donate")
        }
        ExecuteMsg::Share {} => {
            if !info.funds.is_empty() {
                return Err(refused("Give coins with donate."));
            }
            let held = deps.querier.query_balance(&env.contract.address, &state.denom)?.amount;
            let new = held.checked_sub(state.waiting).map_err(|_| refused("The contract holds less than what waits for the owner."))?;
            if new.is_zero() {
                return Err(refused("Nothing has come in that is not shared yet."));
            }
            share(&mut state, new).add_attribute("action", "share")
        }
        ExecuteMsg::SetOwner { owner } => {
            if info.sender != state.treasury {
                return Err(refused("Only the treasury names the owner, by vote."));
            }
            if state.owner.is_some() {
                return Err(refused("The owner is named already. Only they move their share now."));
            }
            let owner = deps.api.addr_validate(&owner)?;
            let waited = state.waiting;
            state.waiting = Uint128::zero();
            state.to_owner += waited;
            let mut res = Response::new().add_attribute("action", "set_owner").add_attribute("paid", waited);
            if !waited.is_zero() {
                res = res.add_message(pay(&owner, &state.denom, waited));
            }
            state.owner = Some(owner);
            res
        }
        ExecuteMsg::MoveOwner { owner } => {
            if state.owner.as_ref() != Some(&info.sender) {
                return Err(refused("Only the owner moves their share."));
            }
            state.owner = Some(deps.api.addr_validate(&owner)?);
            Response::new().add_attribute("action", "move_owner")
        }
    };
    STATE.save(deps.storage, &state)?;
    Ok(res)
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn query(deps: Deps, _env: Env, msg: QueryMsg) -> StdResult<Binary> {
    let s = STATE.load(deps.storage)?;
    match msg {
        QueryMsg::Split {} => to_json_binary(&SplitResponse {
            treasury: s.treasury.to_string(),
            owner: s.owner.map(|o| o.to_string()),
            denom: s.denom,
            owner_percent: OWNER_PERCENT as u8,
            given: s.given,
            to_treasury: s.to_treasury,
            to_owner: s.to_owner,
            waiting: s.waiting,
        }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use cosmwasm_std::testing::{mock_dependencies, mock_dependencies_with_balance, mock_env, mock_info};
    use cosmwasm_std::{coins, from_json, CosmosMsg, SubMsg};

    const D: &str = "udukat";

    fn sent(res: &Response) -> Vec<(String, u128)> {
        res.messages
            .iter()
            .map(|SubMsg { msg, .. }| match msg {
                CosmosMsg::Bank(BankMsg::Send { to_address, amount }) => (to_address.clone(), amount[0].amount.u128()),
                other => panic!("{other:?}"),
            })
            .collect()
    }
    fn split(deps: Deps) -> SplitResponse {
        from_json(query(deps, mock_env(), QueryMsg::Split {}).unwrap()).unwrap()
    }
    fn start(deps: DepsMut) {
        instantiate(deps, mock_env(), mock_info("anyone", &[]), InstantiateMsg { treasury: "timelock".into(), denom: D.into() }).unwrap();
    }

    #[test]
    fn a_gift_is_shared_four_to_one_and_the_owners_part_waits_for_a_name() {
        let mut deps = mock_dependencies();
        start(deps.as_mut());
        let give = |deps: DepsMut, n: u128| execute(deps, mock_env(), mock_info("giver", &coins(n, D)), ExecuteMsg::Donate {});

        let res = give(deps.as_mut(), 1_000_000).unwrap();
        assert_eq!(sent(&res), vec![("timelock".to_string(), 800_000)], "the owner has no address yet");
        // What does not divide is the treasury's.
        assert_eq!(sent(&give(deps.as_mut(), 7).unwrap()), vec![("timelock".to_string(), 6)]);
        let s = split(deps.as_ref());
        assert_eq!((s.given.u128(), s.to_treasury.u128(), s.to_owner.u128(), s.waiting.u128(), s.owner), (1_000_007, 800_006, 0, 200_001, None));

        // Nobody names the owner but the treasury, and only once. The naming pays what has waited.
        let name = |deps: DepsMut, who: &str, owner: &str| execute(deps, mock_env(), mock_info(who, &[]), ExecuteMsg::SetOwner { owner: owner.into() });
        assert!(name(deps.as_mut(), "giver", "giver").is_err());
        assert_eq!(sent(&name(deps.as_mut(), "timelock", "owner1").unwrap()), vec![("owner1".to_string(), 200_001)]);
        assert!(name(deps.as_mut(), "timelock", "other").is_err());

        // From now on both parts leave in the same block.
        assert_eq!(sent(&give(deps.as_mut(), 500).unwrap()), vec![("timelock".to_string(), 400), ("owner1".to_string(), 100)]);
        let s = split(deps.as_ref());
        assert_eq!((s.given.u128(), s.to_treasury.u128(), s.to_owner.u128(), s.waiting.u128()), (1_000_507, 800_406, 200_101, 0));
        assert_eq!(s.to_treasury + s.to_owner + s.waiting, s.given);

        // Only the owner moves the share.
        let moved = |deps: DepsMut, who: &str| execute(deps, mock_env(), mock_info(who, &[]), ExecuteMsg::MoveOwner { owner: "owner2".into() });
        assert!(moved(deps.as_mut(), "timelock").is_err());
        moved(deps.as_mut(), "owner1").unwrap();
        assert_eq!(sent(&give(deps.as_mut(), 10).unwrap()), vec![("timelock".to_string(), 8), ("owner2".to_string(), 2)]);
    }

    #[test]
    fn only_the_one_coin_is_a_gift() {
        let mut deps = mock_dependencies();
        start(deps.as_mut());
        let give = |deps: DepsMut, funds: &[Coin]| execute(deps, mock_env(), mock_info("giver", funds), ExecuteMsg::Donate {});
        assert!(give(deps.as_mut(), &[]).is_err());
        assert!(give(deps.as_mut(), &coins(5, "other")).is_err());
        assert!(give(deps.as_mut(), &coins(0, D)).is_err());
        assert!(give(deps.as_mut(), &[Coin::new(5, D), Coin::new(5, "other")]).is_err());
        assert!(instantiate(deps.as_mut(), mock_env(), mock_info("a", &[]), InstantiateMsg { treasury: "t".into(), denom: "".into() }).is_err());
    }

    #[test]
    fn a_plain_transfer_is_shared_by_anyone_and_never_twice() {
        // 1,000 came by a plain transfer.
        let mut deps = mock_dependencies_with_balance(&coins(1_000, D));
        start(deps.as_mut());
        let share = |deps: DepsMut| execute(deps, mock_env(), mock_info("anyone", &[]), ExecuteMsg::Share {});
        assert_eq!(sent(&share(deps.as_mut()).unwrap()), vec![("timelock".to_string(), 800)]);
        // The 800 have left, and the owner's 200 wait.
        deps.querier.update_balance(mock_env().contract.address, coins(200, D));
        assert!(share(deps.as_mut()).is_err(), "what waits for the owner is not shared again");
        assert_eq!(split(deps.as_ref()).waiting.u128(), 200);
        assert!(execute(deps.as_mut(), mock_env(), mock_info("anyone", &coins(5, D)), ExecuteMsg::Share {}).is_err());
    }
}
