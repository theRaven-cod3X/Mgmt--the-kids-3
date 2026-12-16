use cw_storage_plus::Map;

/// NFTs waiting for a MetaMask holder: token → SHA-256 of the holder's 20-byte address (not the address itself).
pub const ESCROW: Map<&str, [u8; 32]> = Map::new("escrow");
/// Every MetaMask wallet that was ever minted to (by the same hash): one NFT per wallet, ever.
pub const ETH_WALLETS: Map<&[u8], String> = Map::new("eth_wallets");
/// Every token ever minted → its generation, kept after a burn so branches still know their line.
pub const LINE: Map<&str, u32> = Map::new("line");
