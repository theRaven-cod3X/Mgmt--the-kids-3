use cosmwasm_std::StdError;
use thiserror::Error;

#[derive(Error, Debug, PartialEq)]
pub enum ContractError {
    #[error("{0}")]
    Std(#[from] StdError),

    #[error("{0}")]
    Base(#[from] cw721_base::ContractError),

    #[error("{0}")]
    Ownership(#[from] cw_ownable::OwnershipError),

    #[error("a token id is 32 lowercase hexadecimal signs, as the game gives it")]
    BadTokenId {},

    #[error("{field} is not in the shape the game uses")]
    BadField { field: String },

    #[error("a mint names exactly one of owner (a Cosmos address) or eth_owner (a MetaMask 0x address)")]
    OneOwner {},

    #[error("this wallet already holds a book NFT: one per wallet")]
    WalletHasOne {},

    #[error("this MetaMask wallet already has its book NFT: one per wallet, ever")]
    EthWalletUsed {},

    #[error("the parent NFT {parent} was never minted here")]
    NoParent { parent: String },

    #[error("a line grows {max} generations at most")]
    TooDeep { max: u32 },

    #[error("this NFT is not waiting to be claimed")]
    NotEscrowed {},

    #[error("this NFT waits for its MetaMask holder to claim it; nobody can burn or move it before")]
    Waiting {},

    #[error("the signature is not from the MetaMask wallet this NFT waits for")]
    WrongSigner {},

    #[error("the contract itself cannot receive a book NFT")]
    SelfRecipient {},

    #[error("this contract was {found}, not {expected}: refusing to migrate")]
    WrongContract { expected: String, found: String },
}
