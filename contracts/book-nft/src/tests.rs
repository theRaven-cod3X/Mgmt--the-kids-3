use cosmwasm_std::testing::{mock_dependencies, mock_env, mock_info, MockApi, MockQuerier, MockStorage};
use cosmwasm_std::{from_json, Empty, OwnedDeps};
use cw721::{NftInfoResponse, NumTokensResponse, OwnerOfResponse};
use k256::ecdsa::SigningKey;
use sha3::{Digest, Keccak256};

use crate::claim::claim_text;
use crate::contract::{execute, instantiate, migrate, query, MAX_GENERATION};
use crate::error::ContractError;
use crate::msg::{BookMeta, BookQuery, EscrowedResponse, ExecuteMsg, InstantiateMsg, MigrateMsg, QueryMsg};

type Deps = OwnedDeps<MockStorage, MockApi, MockQuerier, Empty>;
const FOUNDER: &str = "founder";
const CONTRACT: &str = "cosmos2contract"; // mock_env's contract address

fn token(n: u8) -> String { format!("{:032x}", n) }

fn setup() -> Deps {
    let mut deps = mock_dependencies();
    let msg = InstantiateMsg { name: "Game of Life books".into(), symbol: "GOLBOOK".into(), minter: FOUNDER.into() };
    instantiate(deps.as_mut(), mock_env(), mock_info("deployer", &[]), msg).unwrap();
    deps
}

fn mint(owner: Option<&str>, eth: Option<&str>, id: &str, parent: Option<&str>) -> ExecuteMsg {
    ExecuteMsg::Mint {
        token_id: id.into(), owner: owner.map(Into::into), eth_owner: eth.map(Into::into),
        token_uri: Some(format!("https://gameoflife.digital/api/books/nft/{id}/metadata")),
        book: "dao".into(), edition: "1".into(), parent: parent.map(Into::into), content_sha256: None,
    }
}
fn run(deps: &mut Deps, sender: &str, msg: ExecuteMsg) -> Result<cosmwasm_std::Response, ContractError> {
    execute(deps.as_mut(), mock_env(), mock_info(sender, &[]), msg)
}
fn owner_of(deps: &Deps, id: &str) -> String {
    let r: OwnerOfResponse = from_json(query(deps.as_ref(), mock_env(), QueryMsg::OwnerOf { token_id: id.into(), include_expired: None }).unwrap()).unwrap();
    r.owner
}
fn meta(deps: &Deps, id: &str) -> BookMeta {
    let r: NftInfoResponse<BookMeta> = from_json(query(deps.as_ref(), mock_env(), QueryMsg::NftInfo { token_id: id.into() }).unwrap()).unwrap();
    r.extension
}

struct Eth { key: SigningKey, address: String }
fn eth(seed: u8) -> Eth {
    let key = SigningKey::from_bytes(&[seed; 32].into()).unwrap();
    let point = key.verifying_key().to_encoded_point(false);
    let digest = Keccak256::digest(&point.as_bytes()[1..]);
    Eth { key, address: format!("0x{}", hex(&digest[12..])) }
}
fn hex(bytes: &[u8]) -> String { bytes.iter().map(|b| format!("{b:02x}")).collect() }
/// personal_sign, as MetaMask does it: v is 27 or 28.
fn personal_sign(who: &Eth, text: &str) -> String {
    let mut data = format!("\x19Ethereum Signed Message:\n{}", text.len()).into_bytes();
    data.extend_from_slice(text.as_bytes());
    let (sig, rec) = who.key.sign_prehash_recoverable(&Keccak256::digest(&data)).unwrap();
    format!("0x{}{:02x}", hex(&sig.to_bytes()), 27 + rec.to_byte())
}
fn text_for(id: &str, to: &str) -> String { claim_text(&mock_env().block.chain_id, CONTRACT, id, to) }

#[test]
fn only_the_minter_mints() {
    let mut deps = setup();
    let err = run(&mut deps, "alice", mint(Some("alice"), None, &token(1), None)).unwrap_err();
    assert!(matches!(err, ContractError::Ownership(_)));
    run(&mut deps, FOUNDER, mint(Some("alice"), None, &token(1), None)).unwrap();
    assert_eq!(owner_of(&deps, &token(1)), "alice");
    assert_eq!(meta(&deps, &token(1)).generation, 0);
}

#[test]
fn checks_the_shape_of_what_is_minted() {
    let mut deps = setup();
    assert_eq!(run(&mut deps, FOUNDER, mint(Some("alice"), None, "ABC", None)).unwrap_err(), ContractError::BadTokenId {});
    assert_eq!(run(&mut deps, FOUNDER, mint(Some("alice"), None, &token(0xab).to_uppercase(), None)).unwrap_err(), ContractError::BadTokenId {});
    let mut bad = mint(Some("alice"), None, &token(1), None);
    if let ExecuteMsg::Mint { token_uri, .. } = &mut bad { *token_uri = Some("javascript:alert(1)".into()); }
    assert!(matches!(run(&mut deps, FOUNDER, bad).unwrap_err(), ContractError::BadField { .. }));
    let mut bad = mint(Some("alice"), None, &token(1), None);
    if let ExecuteMsg::Mint { book, .. } = &mut bad { *book = "Dao Book".into(); }
    assert!(matches!(run(&mut deps, FOUNDER, bad).unwrap_err(), ContractError::BadField { .. }));
    assert_eq!(run(&mut deps, FOUNDER, mint(Some("alice"), Some(&eth(1).address), &token(1), None)).unwrap_err(), ContractError::OneOwner {});
    assert_eq!(run(&mut deps, FOUNDER, mint(None, None, &token(1), None)).unwrap_err(), ContractError::OneOwner {});
}

#[test]
fn one_per_wallet_on_mint_and_transfer() {
    let mut deps = setup();
    run(&mut deps, FOUNDER, mint(Some("alice"), None, &token(1), None)).unwrap();
    assert_eq!(run(&mut deps, FOUNDER, mint(Some("alice"), None, &token(2), None)).unwrap_err(), ContractError::WalletHasOne {});
    run(&mut deps, FOUNDER, mint(Some("bobby"), None, &token(2), None)).unwrap();
    // bobby has one, so alice cannot give hers to him; carol has none, so she can.
    assert_eq!(run(&mut deps, "alice", ExecuteMsg::TransferNft { recipient: "bobby".into(), token_id: token(1) }).unwrap_err(), ContractError::WalletHasOne {});
    run(&mut deps, "alice", ExecuteMsg::TransferNft { recipient: "carol".into(), token_id: token(1) }).unwrap();
    assert_eq!(owner_of(&deps, &token(1)), "carol");
    // nobody sends one into the contract itself, where it would be stuck
    assert_eq!(run(&mut deps, "carol", ExecuteMsg::TransferNft { recipient: CONTRACT.into(), token_id: token(1) }).unwrap_err(), ContractError::SelfRecipient {});
}

#[test]
fn a_token_id_is_never_used_twice() {
    let mut deps = setup();
    run(&mut deps, FOUNDER, mint(Some("alice"), None, &token(1), None)).unwrap();
    run(&mut deps, "alice", ExecuteMsg::Burn { token_id: token(1) }).unwrap();
    assert!(run(&mut deps, FOUNDER, mint(Some("bobby"), None, &token(1), None)).is_err());
}

#[test]
fn branches_know_their_line_and_stop_at_33_generations() {
    let mut deps = setup();
    assert_eq!(run(&mut deps, FOUNDER, mint(Some("w0"), None, &token(1), Some(&token(9)))).unwrap_err(), ContractError::NoParent { parent: token(9) });
    run(&mut deps, FOUNDER, mint(Some("w00"), None, &token(0), None)).unwrap();
    for g in 1..=MAX_GENERATION {
        let parent = token((g - 1) as u8);
        run(&mut deps, FOUNDER, mint(Some(&format!("w{g:02}")), None, &token(g as u8), Some(&parent))).unwrap();
        assert_eq!(meta(&deps, &token(g as u8)).generation, g);
    }
    let err = run(&mut deps, FOUNDER, mint(Some("w99"), None, &token(200), Some(&token(MAX_GENERATION as u8)))).unwrap_err();
    assert_eq!(err, ContractError::TooDeep { max: 33 });
    // a burnt parent still has its line
    run(&mut deps, "w05", ExecuteMsg::Burn { token_id: token(5) }).unwrap();
    run(&mut deps, FOUNDER, mint(Some("w88"), None, &token(201), Some(&token(5)))).unwrap();
    assert_eq!(meta(&deps, &token(201)).generation, 6);
}

#[test]
fn a_metamask_holder_claims_with_their_signature() {
    let mut deps = setup();
    let holder = eth(7);
    run(&mut deps, FOUNDER, mint(None, Some(&holder.address), &token(1), None)).unwrap();
    assert_eq!(owner_of(&deps, &token(1)), CONTRACT);
    let escrowed: EscrowedResponse = from_json(query(deps.as_ref(), mock_env(), QueryMsg::Extension { msg: BookQuery::Escrowed { token_id: token(1) } }).unwrap()).unwrap();
    assert!(escrowed.escrowed);
    // AllNftInfo omits the escrow holder's address. The public Mint message includes it in full.
    let info = String::from_utf8(query(deps.as_ref(), mock_env(), QueryMsg::AllNftInfo { token_id: token(1), include_expired: None }).unwrap().0).unwrap();
    assert!(!info.contains(&holder.address[2..]));
    // The same MetaMask wallet never gets a second one.
    assert_eq!(run(&mut deps, FOUNDER, mint(None, Some(&holder.address.to_uppercase().replace("0X", "0x")), &token(2), None)).unwrap_err(), ContractError::EthWalletUsed {});

    // Somebody else's signature does not move it, nor one made for another recipient.
    let thief = eth(8);
    let wrong = personal_sign(&thief, &text_for(&token(1), "mallory"));
    assert_eq!(run(&mut deps, "mallory", ExecuteMsg::Claim { token_id: token(1), recipient: "mallory".into(), signature: wrong }).unwrap_err(), ContractError::WrongSigner {});
    let for_alice = personal_sign(&holder, &text_for(&token(1), "alice"));
    assert_eq!(run(&mut deps, "mallory", ExecuteMsg::Claim { token_id: token(1), recipient: "mallory".into(), signature: for_alice.clone() }).unwrap_err(), ContractError::WrongSigner {});
    // Nobody burns or moves it while it waits.
    assert_eq!(run(&mut deps, CONTRACT, ExecuteMsg::Burn { token_id: token(1) }).unwrap_err(), ContractError::Waiting {});
    assert!(run(&mut deps, FOUNDER, ExecuteMsg::TransferNft { recipient: "mallory".into(), token_id: token(1) }).is_err());

    // The holder's own signature: anyone may send it, the NFT goes where the signature says.
    run(&mut deps, "relayer", ExecuteMsg::Claim { token_id: token(1), recipient: "alice".into(), signature: for_alice.clone() }).unwrap();
    assert_eq!(owner_of(&deps, &token(1)), "alice");
    // and only once
    assert_eq!(run(&mut deps, "relayer", ExecuteMsg::Claim { token_id: token(1), recipient: "alice".into(), signature: for_alice }).unwrap_err(), ContractError::NotEscrowed {});
}

#[test]
fn a_claim_text_names_this_chain_and_contract() {
    let deps = setup();
    let text: String = from_json(query(deps.as_ref(), mock_env(), QueryMsg::Extension { msg: BookQuery::ClaimText { token_id: token(1), recipient: "alice".into() } }).unwrap()).unwrap();
    assert!(text.contains(&mock_env().block.chain_id) && text.contains(CONTRACT) && text.contains("alice") && text.contains(&token(1)));
    // A signature for another chain does not work here.
    let mut deps = setup();
    let holder = eth(3);
    run(&mut deps, FOUNDER, mint(None, Some(&holder.address), &token(1), None)).unwrap();
    let other = claim_text("another-chain-1", CONTRACT, &token(1), "alice");
    let sig = personal_sign(&holder, &other);
    assert_eq!(run(&mut deps, "alice", ExecuteMsg::Claim { token_id: token(1), recipient: "alice".into(), signature: sig }).unwrap_err(), ContractError::WrongSigner {});
}

#[test]
fn a_claim_respects_one_per_wallet() {
    let mut deps = setup();
    let holder = eth(4);
    run(&mut deps, FOUNDER, mint(Some("alice"), None, &token(1), None)).unwrap();
    run(&mut deps, FOUNDER, mint(None, Some(&holder.address), &token(2), None)).unwrap();
    let sig = personal_sign(&holder, &text_for(&token(2), "alice"));
    assert_eq!(run(&mut deps, "alice", ExecuteMsg::Claim { token_id: token(2), recipient: "alice".into(), signature: sig }).unwrap_err(), ContractError::WalletHasOne {});
}

#[test]
fn counts_and_hands_the_minter_role_on() {
    let mut deps = setup();
    run(&mut deps, FOUNDER, mint(Some("alice"), None, &token(1), None)).unwrap();
    let n: NumTokensResponse = from_json(query(deps.as_ref(), mock_env(), QueryMsg::NumTokens {}).unwrap()).unwrap();
    assert_eq!(n.count, 1);
    // The Founder hands minting to the timelock; the timelock must accept; then the Founder can no longer mint.
    run(&mut deps, FOUNDER, ExecuteMsg::UpdateOwnership(cw_ownable::Action::TransferOwnership { new_owner: "timelock".into(), expiry: None })).unwrap();
    run(&mut deps, "timelock", ExecuteMsg::UpdateOwnership(cw_ownable::Action::AcceptOwnership)).unwrap();
    assert!(matches!(run(&mut deps, FOUNDER, mint(Some("bobby"), None, &token(2), None)).unwrap_err(), ContractError::Ownership(_)));
    run(&mut deps, "timelock", mint(Some("bobby"), None, &token(2), None)).unwrap();
}

#[test]
fn migrates_only_forward() {
    let mut deps = setup();
    assert!(matches!(migrate(deps.as_mut(), mock_env(), MigrateMsg {}).unwrap_err(), ContractError::WrongContract { .. }));
    cw2::set_contract_version(deps.as_mut().storage, "crates.io:cw721-base", "0.18.0").unwrap();
    assert!(matches!(migrate(deps.as_mut(), mock_env(), MigrateMsg {}).unwrap_err(), ContractError::WrongContract { .. }));
    cw2::set_contract_version(deps.as_mut().storage, crate::contract::CONTRACT_NAME, "0.0.1").unwrap();
    migrate(deps.as_mut(), mock_env(), MigrateMsg {}).unwrap();
}
