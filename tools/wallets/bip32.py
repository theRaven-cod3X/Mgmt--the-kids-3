"""Hierarchical keys: BIP-32 on secp256k1, and SLIP-0010 on Ed25519 (hardened steps only).

No extended public keys (xpub) are ever produced: one would let anyone link every address of an account.
"""
from . import ec
from .ed25519 import public_key as ed25519_public_key
from .hashes import hmac_sha512

HARDENED = 0x80000000


class PathError(ValueError):
    pass


def parse_path(path):
    parts = path.split("/")
    if parts[0] != "m":
        raise PathError("a path starts with m")
    out = []
    for part in parts[1:]:
        hardened = part.endswith(("'", "h", "H"))
        num = part[:-1] if hardened else part
        if not num.isdigit() or int(num) >= HARDENED:
            raise PathError("bad path step")
        out.append(int(num) + (HARDENED if hardened else 0))
    return out


class Node:
    """A private key and its chain code. Both are bytearrays so they can be zeroed with wipe()."""

    __slots__ = ("key", "chain_code")

    def __init__(self, key, chain_code):
        self.key = bytearray(key)
        self.chain_code = bytearray(chain_code)

    def wipe(self):
        for buf in (self.key, self.chain_code):
            for i in range(len(buf)):
                buf[i] = 0

    def __repr__(self):  # never print key material, even by accident
        return "<Node>"


# ---------- BIP-32, secp256k1 ----------
def master_secp256k1(seed):
    i = hmac_sha512(b"Bitcoin seed", seed)
    k = int.from_bytes(i[:32], "big")
    if not 1 <= k < ec.N:
        raise PathError("this seed gives no valid master key")
    return Node(i[:32], i[32:])


def child_secp256k1(node, index):
    if index >= HARDENED:
        data = b"\x00" + bytes(node.key) + index.to_bytes(4, "big")
    else:
        data = ec.public_key(bytes(node.key)) + index.to_bytes(4, "big")
    i = hmac_sha512(bytes(node.chain_code), data)
    il = int.from_bytes(i[:32], "big")
    k = (il + int.from_bytes(bytes(node.key), "big")) % ec.N
    if il >= ec.N or k == 0:
        raise PathError("this index gives no valid key (probability 2^-127); use the next one")
    return Node(k.to_bytes(32, "big"), i[32:])


def derive_secp256k1(seed, path):
    node = master_secp256k1(seed)
    for index in parse_path(path):
        nxt = child_secp256k1(node, index)
        node.wipe()
        node = nxt
    return node


# ---------- SLIP-0010, Ed25519 ----------
def master_ed25519(seed):
    i = hmac_sha512(b"ed25519 seed", seed)
    return Node(i[:32], i[32:])


def child_ed25519(node, index):
    if index < HARDENED:
        raise PathError("Ed25519 (SLIP-0010) has hardened steps only")
    i = hmac_sha512(bytes(node.chain_code), b"\x00" + bytes(node.key) + index.to_bytes(4, "big"))
    return Node(i[:32], i[32:])


def derive_ed25519(seed, path):
    node = master_ed25519(seed)
    for index in parse_path(path):
        nxt = child_ed25519(node, index)
        node.wipe()
        node = nxt
    return node


def ed25519_public(node):
    return ed25519_public_key(bytes(node.key))
