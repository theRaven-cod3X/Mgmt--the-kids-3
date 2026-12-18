use cosmwasm_schema::{cw_serde, QueryResponses};
use cosmwasm_std::{Binary, CustomMsg};
use cw721::Expiration;
use cw_ownable::cw_ownable_execute;

#[cw_serde]
pub struct InstantiateMsg {
    pub name: String,
    pub symbol: String,
    /// The only key that mints: the Founder's own key in the founding term (never the game server), later the timelock.
    pub minter: String,
}

/// Metadata omits the wallet field. The public mint transaction links the book and token to the wallet.
#[cw_serde]
pub struct BookMeta {
    /// The book's key in the catalogue (BOOKS in public/config.js).
    pub book: String,
    pub edition: String,
    /// The NFT this one branches from; None for an original.
    pub parent: Option<String>,
    /// 0 for an original, the parent's generation plus one for a branch. Worked out by the contract, never typed.
    pub generation: u32,
    /// A public SHA-256 fingerprint, matchable against any identical copy of the book.
    pub content_sha256: Option<String>,
}

#[cw_ownable_execute]
#[cw_serde]
pub enum ExecuteMsg {
    /// The minter only. Exactly one of `owner` (a Cosmos address, which gets the NFT) or `eth_owner` (a MetaMask
    /// 0x address: the NFT waits in the contract until that wallet claims it). Either address is public.
    Mint {
        token_id: String,
        owner: Option<String>,
        eth_owner: Option<String>,
        token_uri: Option<String>,
        book: String,
        edition: String,
        parent: Option<String>,
        content_sha256: Option<String>,
    },
    /// Anyone may send this, with the MetaMask signature (personal_sign, 0x… 65 bytes) of the text that
    /// `ClaimText` gives. The NFT moves to `recipient`.
    Claim {
        token_id: String,
        recipient: String,
        signature: String,
    },
    // The standard cw721 messages, unchanged in shape, so wallets and explorers work.
    TransferNft { recipient: String, token_id: String },
    SendNft { contract: String, token_id: String, msg: Binary },
    Approve { spender: String, token_id: String, expires: Option<Expiration> },
    Revoke { spender: String, token_id: String },
    ApproveAll { operator: String, expires: Option<Expiration> },
    RevokeAll { operator: String },
    Burn { token_id: String },
}

/// Queries of our own, under cw721's `{"extension": {"msg": …}}`.
#[cw_serde]
#[derive(QueryResponses)]
pub enum BookQuery {
    /// Whether the NFT is waiting in the contract for its MetaMask holder.
    #[returns(EscrowedResponse)]
    Escrowed { token_id: String },
    /// The exact text a MetaMask holder signs to claim this NFT to `recipient`.
    #[returns(String)]
    ClaimText { token_id: String, recipient: String },
}
impl CustomMsg for BookQuery {}

pub type QueryMsg = cw721_base::QueryMsg<BookQuery>;

#[cw_serde]
pub struct EscrowedResponse {
    pub escrowed: bool,
}

#[cw_serde]
pub struct MigrateMsg {}
