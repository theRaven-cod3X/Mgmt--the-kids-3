use cosmwasm_std::{
    to_json_binary, Addr, Binary, Deps, DepsMut, Empty, Env, MessageInfo, Order, Response, StdResult,
};
use cw721::Cw721Execute;

use crate::claim::{claim_text, eth_key, parse_eth, recover_eth};
use crate::error::ContractError;
use crate::msg::{BookMeta, BookQuery, EscrowedResponse, ExecuteMsg, InstantiateMsg, MigrateMsg, QueryMsg};
use crate::state::{ESCROW, ETH_WALLETS, LINE};

pub const CONTRACT_NAME: &str = "violent-night:book-nft";
pub const CONTRACT_VERSION: &str = env!("CARGO_PKG_VERSION");
/// The deepest generation a branch may have: 33 generations, 0 to 32 (BRANCH_DEPTH in server/office.js).
pub const MAX_GENERATION: u32 = 32;

pub type Base<'a> = cw721_base::Cw721Contract<'a, BookMeta, Empty, Empty, BookQuery>;

fn is_token(id: &str) -> bool {
    id.len() == 32 && id.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}
fn check(field: &str, ok: bool) -> Result<(), ContractError> {
    if ok { Ok(()) } else { Err(ContractError::BadField { field: field.to_string() }) }
}
fn slug(text: &str, max: usize, extra: &[u8]) -> bool {
    !text.is_empty() && text.len() <= max && text.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || extra.contains(&b))
}

/// Whether `who` holds a book NFT now.
fn holds_one(deps: Deps, who: &Addr) -> StdResult<bool> {
    let base = Base::default();
    Ok(base.tokens.idx.owner.prefix(who.clone()).keys(deps.storage, None, None, Order::Ascending).next().is_some())
}
/// A wallet that may receive a book NFT: a valid address, not this contract, holding none yet.
fn receiver(deps: Deps, env: &Env, who: &str) -> Result<Addr, ContractError> {
    let addr = deps.api.addr_validate(who)?;
    if addr == env.contract.address {
        return Err(ContractError::SelfRecipient {});
    }
    if holds_one(deps, &addr)? {
        return Err(ContractError::WalletHasOne {});
    }
    Ok(addr)
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn instantiate(deps: DepsMut, env: Env, info: MessageInfo, msg: InstantiateMsg) -> Result<Response, ContractError> {
    cw2::set_contract_version(deps.storage, CONTRACT_NAME, CONTRACT_VERSION)?;
    let minter = msg.minter.clone();
    Base::default().instantiate(deps, env, info, cw721_base::InstantiateMsg { name: msg.name, symbol: msg.symbol, minter: msg.minter })?;
    Ok(Response::new().add_attribute("action", "instantiate").add_attribute("minter", minter))
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn execute(deps: DepsMut, env: Env, info: MessageInfo, msg: ExecuteMsg) -> Result<Response, ContractError> {
    let base = Base::default();
    match msg {
        ExecuteMsg::Mint { token_id, owner, eth_owner, token_uri, book, edition, parent, content_sha256 } => {
            // The minter first, so nobody else learns anything from the other checks.
            cw_ownable::assert_owner(deps.storage, &info.sender)?;
            if !is_token(&token_id) {
                return Err(ContractError::BadTokenId {});
            }
            check("book", slug(&book, 40, b"-"))?;
            check("edition", !edition.is_empty() && edition.len() <= 16 && edition.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-'))?;
            if let Some(sum) = &content_sha256 {
                check("content_sha256", sum.len() == 64 && sum.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)))?;
            }
            if let Some(uri) = &token_uri {
                check("token_uri", uri.len() <= 256 && (uri.starts_with("https://") || uri.starts_with("ipfs://")) && !uri.bytes().any(|b| b.is_ascii_whitespace() || b == b'"' || b == b'<' || b == b'>'))?;
            }
            let generation = match &parent {
                None => 0,
                Some(p) => {
                    let above = LINE.may_load(deps.storage, p)?.ok_or_else(|| ContractError::NoParent { parent: p.clone() })?;
                    if above + 1 > MAX_GENERATION {
                        return Err(ContractError::TooDeep { max: MAX_GENERATION + 1 });
                    }
                    above + 1
                }
            };
            let to = match (owner, eth_owner) {
                (Some(owner), None) => receiver(deps.as_ref(), &env, &owner)?,
                (None, Some(eth)) => {
                    let bytes = parse_eth(&eth).ok_or(ContractError::BadField { field: "eth_owner".into() })?;
                    let key = eth_key(&bytes);
                    if ETH_WALLETS.has(deps.storage, &key) {
                        return Err(ContractError::EthWalletUsed {});
                    }
                    ETH_WALLETS.save(deps.storage, &key, &token_id)?;
                    ESCROW.save(deps.storage, &token_id, &key)?;
                    env.contract.address.clone()
                }
                _ => return Err(ContractError::OneOwner {}),
            };
            // A token id is never used twice, even after a burn.
            if LINE.has(deps.storage, &token_id) {
                return Err(cw721_base::ContractError::Claimed {}.into());
            }
            LINE.save(deps.storage, &token_id, &generation)?;
            let meta = BookMeta { book, edition, parent, generation, content_sha256 };
            let res = base.mint(deps, info, token_id, to.to_string(), token_uri, meta)?;
            Ok(res.add_attribute("generation", generation.to_string()).add_attribute("escrowed", (to == env.contract.address).to_string()))
        }
        ExecuteMsg::Claim { token_id, recipient, signature } => {
            let key = ESCROW.may_load(deps.storage, &token_id)?.ok_or(ContractError::NotEscrowed {})?;
            let to = receiver(deps.as_ref(), &env, &recipient)?;
            let text = claim_text(&env.block.chain_id, env.contract.address.as_str(), &token_id, to.as_str());
            let signer = recover_eth(deps.api, &text, &signature)?;
            if eth_key(&signer) != key {
                return Err(ContractError::WrongSigner {});
            }
            let mut token = base.tokens.load(deps.storage, &token_id)?;
            token.owner = to.clone();
            token.approvals = vec![];
            base.tokens.save(deps.storage, &token_id, &token)?;
            ESCROW.remove(deps.storage, &token_id);
            Ok(Response::new().add_attribute("action", "claim").add_attribute("token_id", token_id).add_attribute("recipient", to))
        }
        ExecuteMsg::TransferNft { recipient, token_id } => {
            receiver(deps.as_ref(), &env, &recipient)?;
            Ok(base.transfer_nft(deps, env, info, recipient, token_id)?)
        }
        ExecuteMsg::SendNft { contract, token_id, msg } => {
            receiver(deps.as_ref(), &env, &contract)?;
            Ok(base.send_nft(deps, env, info, contract, token_id, msg)?)
        }
        ExecuteMsg::Approve { spender, token_id, expires } => Ok(base.approve(deps, env, info, spender, token_id, expires)?),
        ExecuteMsg::Revoke { spender, token_id } => Ok(base.revoke(deps, env, info, spender, token_id)?),
        ExecuteMsg::ApproveAll { operator, expires } => Ok(base.approve_all(deps, env, info, operator, expires)?),
        ExecuteMsg::RevokeAll { operator } => Ok(base.revoke_all(deps, env, info, operator)?),
        ExecuteMsg::Burn { token_id } => {
            // An NFT that waits for its MetaMask holder belongs to nobody yet: nobody can burn it.
            if ESCROW.has(deps.storage, &token_id) {
                return Err(ContractError::Waiting {});
            }
            Ok(base.burn(deps, env, info, token_id)?)
        }
        ExecuteMsg::UpdateOwnership(action) => Ok(Base::update_ownership(deps, env, info, action)?),
    }
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn query(deps: Deps, env: Env, msg: QueryMsg) -> StdResult<Binary> {
    match msg {
        cw721_base::QueryMsg::Extension { msg: BookQuery::Escrowed { token_id } } => {
            to_json_binary(&EscrowedResponse { escrowed: ESCROW.has(deps.storage, &token_id) })
        }
        cw721_base::QueryMsg::Extension { msg: BookQuery::ClaimText { token_id, recipient } } => {
            to_json_binary(&claim_text(&env.block.chain_id, env.contract.address.as_str(), &token_id, &recipient))
        }
        other => Base::default().query(deps, env, other),
    }
}

/// Only the chain's wasm admin can call this (the Founder's key now, the timelock after the handover), and only to a
/// newer version of this same contract.
#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn migrate(deps: DepsMut, _env: Env, _msg: MigrateMsg) -> Result<Response, ContractError> {
    let stored = cw2::get_contract_version(deps.storage)?;
    if stored.contract != CONTRACT_NAME {
        return Err(ContractError::WrongContract { expected: CONTRACT_NAME.into(), found: stored.contract });
    }
    let parse = |v: &str| v.split('.').map(|n| n.parse::<u64>().unwrap_or(0)).collect::<Vec<_>>();
    if parse(&stored.version) >= parse(CONTRACT_VERSION) {
        return Err(ContractError::WrongContract { expected: format!("older than {CONTRACT_VERSION}"), found: stored.version });
    }
    cw2::set_contract_version(deps.storage, CONTRACT_NAME, CONTRACT_VERSION)?;
    Ok(Response::new().add_attribute("action", "migrate").add_attribute("version", CONTRACT_VERSION))
}
