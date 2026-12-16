//! The Game of Life's book NFTs on a Cosmos chain (CosmWasm), built on cw721-base 0.18 so every wallet and explorer
//! that reads cw721 reads these. What this contract adds, and the chain itself enforces:
//!
//! - **Only the minter mints**: the Founder's own key, offline (ai/RULES.md: every NFT is signed only by the owner).
//!   The game server never holds this key; it only prepares the list (scripts/book-mint.mjs).
//! - **One per wallet.** A Cosmos address holds at most one book NFT (mints and transfers to a wallet that has one are
//!   refused); a MetaMask wallet is minted to at most once, ever.
//! - **Branches.** A branch names its parent, which must have been minted here; the generation is worked out on the
//!   chain, and a line grows 33 generations at most (0 to 32), as `BRANCH_DEPTH` in server/office.js.
//! - **MetaMask holders claim.** The game's book NFTs were asked for with MetaMask (0x addresses), which a Cosmos chain
//!   cannot send to. Such an NFT waits in the contract under a hash of the 0x address, and moves to a Cosmos address
//!   only with a personal_sign signature from that 0x wallet, checked by the chain.
pub mod claim;
pub mod contract;
pub mod error;
pub mod msg;
pub mod state;

#[cfg(test)]
mod tests;

pub use crate::error::ContractError;
