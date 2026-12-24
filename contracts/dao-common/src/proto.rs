//! Neutron's token factory messages, encoded by hand (protobuf, a few string and message fields), so the contracts
//! need no protobuf library. Field numbers are those of Neutron's `osmosis/tokenfactory/v1beta1/tx.proto` and
//! `cosmos/bank/v1beta1/bank.proto`. Only these are ever sent there: create the denom, set its metadata, mint. The
//! token factory also offers burning from others and forced transfers; no contract here ever sends those.

use cosmwasm_std::{Binary, CosmosMsg};

fn varint(mut n: u64, out: &mut Vec<u8>) {
    while n >= 0x80 {
        out.push((n as u8) | 0x80);
        n >>= 7;
    }
    out.push(n as u8);
}
fn bytes_field(field: u32, data: &[u8], out: &mut Vec<u8>) {
    varint(((field as u64) << 3) | 2, out);
    varint(data.len() as u64, out);
    out.extend_from_slice(data);
}
fn string_field(field: u32, s: &str, out: &mut Vec<u8>) {
    if !s.is_empty() {
        bytes_field(field, s.as_bytes(), out);
    }
}
fn uint_field(field: u32, n: u64, out: &mut Vec<u8>) {
    if n != 0 {
        varint((field as u64) << 3, out);
        varint(n, out);
    }
}
fn coin(denom: &str, amount: u128) -> Vec<u8> {
    let mut c = vec![];
    string_field(1, denom, &mut c);
    string_field(2, &amount.to_string(), &mut c);
    c
}
fn stargate(type_url: &str, value: Vec<u8>) -> CosmosMsg {
    CosmosMsg::Stargate { type_url: type_url.to_string(), value: Binary(value) }
}

pub fn create_denom(sender: &str, subdenom: &str) -> CosmosMsg {
    let mut v = vec![];
    string_field(1, sender, &mut v);
    string_field(2, subdenom, &mut v);
    stargate("/osmosis.tokenfactory.v1beta1.MsgCreateDenom", v)
}

pub fn mint(sender: &str, denom: &str, amount: u128, to: &str) -> CosmosMsg {
    let mut v = vec![];
    string_field(1, sender, &mut v);
    bytes_field(2, &coin(denom, amount), &mut v);
    string_field(3, to, &mut v);
    stargate("/osmosis.tokenfactory.v1beta1.MsgMint", v)
}

/// The messages of our own chain's dukat module (tools/dukat-chain/proto/pip/dukat/v1/dukat.proto). The sender is
/// always this contract: the chain takes them only from the Assembly's timelock.
pub mod home {
    use super::*;

    pub fn grant_licence(authority: &str, operator: &str, until: u64) -> CosmosMsg {
        let mut v = vec![];
        string_field(1, authority, &mut v);
        string_field(2, operator, &mut v);
        uint_field(3, until, &mut v);
        stargate("/pip.dukat.v1.MsgGrantLicence", v)
    }
    pub fn revoke_licence(authority: &str, operator: &str) -> CosmosMsg {
        let mut v = vec![];
        string_field(1, authority, &mut v);
        string_field(2, operator, &mut v);
        stargate("/pip.dukat.v1.MsgRevokeLicence", v)
    }
    pub fn fund_pool(sender: &str, pool: &str, amount: u128) -> CosmosMsg {
        let mut v = vec![];
        string_field(1, sender, &mut v);
        string_field(2, pool, &mut v);
        string_field(3, &amount.to_string(), &mut v);
        stargate("/pip.dukat.v1.MsgFundPool", v)
    }
    pub fn post_task(authority: &str, id: &str, reward: u128, spec_hash: &str, auditor: &str, trainers_needed: u32) -> CosmosMsg {
        let mut v = vec![];
        string_field(1, authority, &mut v);
        string_field(2, id, &mut v);
        string_field(3, &reward.to_string(), &mut v);
        string_field(4, spec_hash, &mut v);
        string_field(5, auditor, &mut v);
        uint_field(6, trainers_needed.into(), &mut v);
        stargate("/pip.dukat.v1.MsgPostTask", v)
    }
    pub fn cancel_task(authority: &str, id: &str) -> CosmosMsg {
        let mut v = vec![];
        string_field(1, authority, &mut v);
        string_field(2, id, &mut v);
        stargate("/pip.dukat.v1.MsgCancelTask", v)
    }
    pub fn stake_treasury(authority: &str, amount: u128) -> CosmosMsg {
        let mut v = vec![];
        string_field(1, authority, &mut v);
        string_field(2, &amount.to_string(), &mut v);
        stargate("/pip.dukat.v1.MsgStakeTreasury", v)
    }
    /// The Cosmos SDK's own message. The plan's note is the program's checksum.
    pub fn upgrade(authority: &str, name: &str, height: u64, program: &str) -> CosmosMsg {
        let mut plan = vec![];
        string_field(1, name, &mut plan);
        uint_field(3, height, &mut plan);
        string_field(4, program, &mut plan);
        let mut v = vec![];
        string_field(1, authority, &mut v);
        bytes_field(2, &plan, &mut v);
        stargate("/cosmos.upgrade.v1beta1.MsgSoftwareUpgrade", v)
    }
}

/// The coin's name, symbol and units, as wallets show them (cosmos.bank.v1beta1.Metadata).
pub struct Metadata<'a> {
    pub description: &'a str,
    pub base: &'a str,
    pub display: &'a str,
    pub exponent: u32,
    pub name: &'a str,
    pub symbol: &'a str,
    pub uri: &'a str,
}

pub fn set_denom_metadata(sender: &str, m: &Metadata) -> CosmosMsg {
    let unit = |denom: &str, exponent: u32| {
        let mut u = vec![];
        string_field(1, denom, &mut u);
        uint_field(2, exponent as u64, &mut u);
        u
    };
    let mut meta = vec![];
    string_field(1, m.description, &mut meta);
    bytes_field(2, &unit(m.base, 0), &mut meta);
    bytes_field(2, &unit(m.display, m.exponent), &mut meta);
    string_field(3, m.base, &mut meta);
    string_field(4, m.display, &mut meta);
    string_field(5, m.name, &mut meta);
    string_field(6, m.symbol, &mut meta);
    string_field(7, m.uri, &mut meta);
    let mut v = vec![];
    string_field(1, sender, &mut v);
    bytes_field(2, &meta, &mut v);
    stargate("/osmosis.tokenfactory.v1beta1.MsgSetDenomMetadata", v)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mint_encodes_like_protobuf() {
        let CosmosMsg::Stargate { type_url, value } = mint("a", "d", 5, "b") else { panic!() };
        assert_eq!(type_url, "/osmosis.tokenfactory.v1beta1.MsgMint");
        // 0a 01 'a' | 12 06 (0a 01 'd' 12 01 '5') | 1a 01 'b'
        assert_eq!(value.0, vec![0x0a, 1, b'a', 0x12, 6, 0x0a, 1, b'd', 0x12, 1, b'5', 0x1a, 1, b'b']);
    }

    #[test]
    fn long_fields_use_varint_lengths() {
        let sender = "n".repeat(200);
        let CosmosMsg::Stargate { value, .. } = create_denom(&sender, "udukat") else { panic!() };
        assert_eq!(&value.0[..3], &[0x0a, 0xc8, 0x01]);
    }
}
