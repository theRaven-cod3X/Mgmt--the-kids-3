"""The chains: derivation paths (as the usual wallet apps use them), addresses, and signed proofs of control.

chain      wallet app   path (account a)        address
cosmos     Keplr        m/44'/118'/0'/0/a       bech32 "cosmos" (or another prefix: same key, any Cosmos SDK chain)
ethereum   MetaMask     m/44'/60'/0'/0/a        EIP-55; the same address on BNB Smart Chain, Polygon, Arbitrum,
bnb        MetaMask     m/44'/60'/0'/0/a          Base, Optimism and Avalanche C-chain
solana     Phantom      m/44'/501'/a'/0'        base58 of the Ed25519 public key (SLIP-0010)
bitcoin    any BIP-84   m/84'/0'/a'/0/0         bech32 "bc1q..." (native SegWit, P2WPKH)
tron       TronLink     m/44'/195'/0'/0/a       base58check of 0x41 + the Ethereum-style 20 bytes
"""
import base64
import json

from . import bip32, ec, ed25519
from .encoding import b58check_decode, b58check_encode, b58decode, b58encode, bech32_address, bech32_payload, segwit_address
from .hashes import hash160, keccak256, sha256

CHAINS = ("cosmos", "ethereum", "bnb", "solana", "bitcoin", "tron")
EVM = ("ethereum", "bnb")


class ChainError(ValueError):
    pass


def path_for(chain, account):
    a = int(account)
    if not 0 <= a < bip32.HARDENED:
        raise ChainError("bad account index")
    if chain == "cosmos":
        return "m/44'/118'/0'/0/%d" % a
    if chain in EVM:
        return "m/44'/60'/0'/0/%d" % a
    if chain == "solana":
        return "m/44'/501'/%d'/0'" % a
    if chain == "bitcoin":
        return "m/84'/0'/%d'/0/0" % a
    if chain == "tron":
        return "m/44'/195'/0'/0/%d" % a
    raise ChainError("unknown chain")


def curve_of(chain):
    return "ed25519" if chain == "solana" else "secp256k1"


# ---------- addresses from public keys ----------
def eip55(addr20):
    lower = bytes(addr20).hex()
    h = keccak256(lower.encode("ascii")).hex()
    return "0x" + "".join(c.upper() if int(h[i], 16) >= 8 else c for i, c in enumerate(lower))


def _eth20(pub33):
    return keccak256(ec.encode_point(ec.decode_point(pub33), compressed=False)[1:])[12:]


def cosmos_address(pub33, prefix="cosmos"):
    return bech32_address(prefix, hash160(pub33))


def evm_address(pub33):
    return eip55(_eth20(pub33))


def bitcoin_address(pub33):
    return segwit_address("bc", 0, hash160(pub33))


def tron_address(pub33):
    return b58check_encode(b"\x41" + _eth20(pub33))


def solana_address(pub32):
    return b58encode(pub32)


def address_of(chain, public, prefix="cosmos"):
    public = bytes(public)
    if chain == "solana":
        if len(public) != 32:
            raise ChainError("a Solana public key is 32 bytes")
        return solana_address(public)
    if len(public) != 33 or public[0] not in (2, 3):
        raise ChainError("a secp256k1 public key here is 33 bytes, compressed")
    if chain == "cosmos":
        return cosmos_address(public, prefix)
    if chain in EVM:
        return evm_address(public)
    if chain == "bitcoin":
        return bitcoin_address(public)
    if chain == "tron":
        return tron_address(public)
    raise ChainError("unknown chain")


# ---------- keys ----------
class Key:
    """One derived key. secret is a bytearray (secp256k1 private key or Ed25519 seed); wipe() zeroes it."""

    __slots__ = ("chain", "path", "secret", "public")

    def __init__(self, chain, path, secret, public):
        self.chain, self.path, self.secret, self.public = chain, path, secret, public

    def wipe(self):
        for i in range(len(self.secret)):
            self.secret[i] = 0

    def __repr__(self):
        return "<Key %s %s>" % (self.chain, self.path)


def derive(seed, chain, account):
    path = path_for(chain, account)
    if curve_of(chain) == "ed25519":
        node = bip32.derive_ed25519(seed, path)
        public = ed25519.public_key(bytes(node.key))
    else:
        node = bip32.derive_secp256k1(seed, path)
        public = ec.public_key(bytes(node.key))
    secret = bytearray(node.key)
    node.wipe()
    return Key(chain, path, secret, public)


# ---------- proofs of control ----------
def statement_template(made):
    return "Game of Life DAO wallets, made %s. <vault>/<role> on <chain>: <address>. Public addresses only; the keys stay offline." % made


def statement_for(template, vault, role, chain, address):
    return (template.replace("<vault>", vault).replace("<role>", role)
            .replace("<chain>", chain).replace("<address>", address))


def adr036_sign_doc(signer, message):
    """Exactly server/dao.js adr036SignDoc: Keplr's signArbitrary document, keys in sorted order, no spaces."""
    doc = {
        "account_number": "0", "chain_id": "", "fee": {"amount": [], "gas": "0"}, "memo": "",
        "msgs": [{"type": "sign/MsgSignData", "value": {"data": base64.b64encode(message.encode("utf-8")).decode("ascii"), "signer": signer}}],
        "sequence": "0",
    }
    return json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def personal_hash(message):
    data = message.encode("utf-8")
    return keccak256(b"\x19Ethereum Signed Message:\n" + str(len(data)).encode("ascii") + data)


def prove(key, address, message):
    """The proof that key controls address, over message; None for chains without one here (bitcoin, tron)."""
    if key.chain in EVM:
        r, s, recid = ec.sign_hash(bytes(key.secret), personal_hash(message))
        if recid > 1:
            raise ChainError("signature needs a recovery id above 1; derive again")  # probability about 2^-128
        return "0x" + r.to_bytes(32, "big").hex() + s.to_bytes(32, "big").hex() + "%02x" % (27 + recid)
    if key.chain == "cosmos":
        return base64.b64encode(ec.sign_sha256(bytes(key.secret), adr036_sign_doc(address, message))).decode("ascii")
    if key.chain == "solana":
        return base64.b64encode(ed25519.sign(bytes(key.secret), message.encode("utf-8"))).decode("ascii")
    return None


def check_proof(chain, address, public, message, proof):
    """True when proof is a valid signature of message by the key behind address. Public data only."""
    try:
        if chain in EVM:
            if not isinstance(proof, str) or len(proof) != 132 or not proof.startswith("0x"):
                return False
            raw = bytes.fromhex(proof[2:])
            v = raw[64]
            recid = v - 27 if v >= 27 else v
            if recid not in (0, 1):
                return False
            r, s = int.from_bytes(raw[:32], "big"), int.from_bytes(raw[32:64], "big")
            if s > ec.N // 2:
                return False
            pt = ec.recover(personal_hash(message), r, s, recid)
            return pt is not None and eip55(keccak256(ec.encode_point(pt, False)[1:])[12:]) == address
        if chain == "cosmos":
            sig = base64.b64decode(proof, validate=True)
            if len(sig) != 64:
                return False
            r, s = int.from_bytes(sig[:32], "big"), int.from_bytes(sig[32:], "big")
            if s > ec.N // 2:
                return False
            return ec.verify_hash(ec.decode_point(public), sha256(adr036_sign_doc(address, message)), r, s)
        if chain == "solana":
            return ed25519.verify(public, message.encode("utf-8"), base64.b64decode(proof, validate=True))
        return proof is None
    except (ValueError, TypeError):
        return False


def cosmos_prefix_of(address):
    hrp, payload = bech32_payload(address)
    if len(payload) != 20:
        raise ChainError("a Cosmos account address holds 20 bytes")
    return hrp


def with_prefix(address, prefix):
    _, payload = bech32_payload(address)
    return bech32_address(prefix, payload)


def address_well_formed(chain, address):
    """Syntax and checksum of an address, without its key (for addresses typed by hand)."""
    try:
        if chain == "cosmos":
            cosmos_prefix_of(address)
            return True
        if chain in EVM:
            return isinstance(address, str) and len(address) == 42 and eip55(bytes.fromhex(address[2:])) == address
        if chain == "solana":
            return len(b58decode(address)) == 32
        if chain == "bitcoin":
            from .encoding import segwit_decode
            segwit_decode("bc", address)
            return True
        if chain == "tron":
            raw = b58check_decode(address)
            return len(raw) == 21 and raw[0] == 0x41
    except (ValueError, TypeError):
        return False
    return False
