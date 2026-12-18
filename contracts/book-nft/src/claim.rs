// A MetaMask holder claims their NFT with a personal_sign (EIP-191) signature. The chain checks it itself, so no server
// and no key in between: whoever holds the 0x wallet, and only they, can move the NFT to a Cosmos address of their own.
use cosmwasm_std::{Api, StdError, StdResult};
use sha2::Sha256;
use sha3::{Digest, Keccak256};

/// A 0x address as its 20 bytes, or None.
pub fn parse_eth(address: &str) -> Option<[u8; 20]> {
    let hex = address.strip_prefix("0x").or_else(|| address.strip_prefix("0X"))?;
    let bytes = decode_hex(hex)?;
    bytes.try_into().ok()
}

pub fn decode_hex(hex: &str) -> Option<Vec<u8>> {
    if hex.len() % 2 != 0 {
        return None;
    }
    (0..hex.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(hex.get(i..i + 2)?, 16).ok())
        .collect()
}

/// Deterministic lookup key. Anyone can hash a known wallet. Mint publishes the full address.
pub fn eth_key(address: &[u8; 20]) -> [u8; 32] {
    let mut data = b"violent-night-book-nft/eth:v1:".to_vec();
    data.extend_from_slice(address);
    Sha256::digest(&data).into()
}

/// The text a holder signs. It names the chain and the contract, so a signature cannot be used anywhere else.
pub fn claim_text(chain_id: &str, contract: &str, token_id: &str, recipient: &str) -> String {
    format!(
        "I claim my Game of Life book NFT.\nToken: {token_id}\nTo: {recipient}\nChain: {chain_id}\nContract: {contract}\nThis moves no funds."
    )
}

/// The MetaMask wallet that signed `text` with personal_sign.
pub fn recover_eth(api: &dyn Api, text: &str, signature: &str) -> StdResult<[u8; 20]> {
    let bad = || StdError::generic_err("the signature is 65 bytes in hexadecimal (0x…), as MetaMask gives it");
    let sig = decode_hex(signature.strip_prefix("0x").unwrap_or(signature)).ok_or_else(bad)?;
    if sig.len() != 65 {
        return Err(bad());
    }
    let recovery = match sig[64] {
        0 | 27 => 0u8,
        1 | 28 => 1u8,
        _ => return Err(bad()),
    };
    let mut prefixed = format!("\x19Ethereum Signed Message:\n{}", text.len()).into_bytes();
    prefixed.extend_from_slice(text.as_bytes());
    let hash = Keccak256::digest(&prefixed);
    let public = api
        .secp256k1_recover_pubkey(&hash, &sig[..64], recovery)
        .map_err(|_| StdError::generic_err("the signature could not be read"))?;
    if public.len() != 65 || public[0] != 4 {
        return Err(StdError::generic_err("the signature could not be read"));
    }
    let digest = Keccak256::digest(&public[1..]);
    let mut out = [0u8; 20];
    out.copy_from_slice(&digest[12..]);
    Ok(out)
}
