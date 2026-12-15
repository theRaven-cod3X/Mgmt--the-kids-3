"""Shamir secret sharing of a vault's 32-byte entropy over GF(256), for paper or steel backups kept in different places.

Any k of the n shares rebuild the entropy (and so the 24 words); fewer than k reveal nothing about it, in the
information-theoretic sense. Each share is printed as 28 words from the BIP-39 English list:

    byte 0       version (high 4 bits, = 1) and threshold k (low 4 bits)
    byte 1       the share's x (1 to 15)
    bytes 2-3    a random set id, the same on every share of one split (catches mixing shares of two splits)
    bytes 4-35   the share's y: one point of a random polynomial per entropy byte
    20 bits      checksum: the first 20 bits of SHA-256("violent-night/shamir/v1" || bytes 0-35)

288 + 20 = 308 bits = 28 words of 11 bits. The checksum covers only the share's own bytes, so it says nothing about
the secret. The field is GF(2^8) with the AES polynomial x^8 + x^4 + x^3 + x + 1.

This is not SLIP-39 and no hardware wallet reads these shares: rebuild the 24 words with `wallets.py combine`, then
type the words into any wallet. docs/WALLETS.md says how to keep the shares.
"""
import secrets

from . import bip39
from .hashes import sha256

VERSION = 1
SECRET_LEN = 32
TAG = b"violent-night/shamir/v1"
CHECK_BITS = 20
SHARE_WORDS = 28


class ShareError(ValueError):
    pass


# ---------- GF(256) ----------
_EXP = [0] * 512
_LOG = [0] * 256
_v = 1
for _i in range(255):
    _EXP[_i] = _v
    _LOG[_v] = _i
    _v ^= (_v << 1) ^ (0x11B if _v & 0x80 else 0)  # multiply by the generator 3 = x + 1
    _v &= 0xFF
for _i in range(255, 512):
    _EXP[_i] = _EXP[_i - 255]


def gf_mul(a, b):
    if a == 0 or b == 0:
        return 0
    return _EXP[_LOG[a] + _LOG[b]]


def gf_div(a, b):
    if b == 0:
        raise ZeroDivisionError("division by zero in GF(256)")
    if a == 0:
        return 0
    return _EXP[(_LOG[a] - _LOG[b]) % 255]


def _eval(coeffs, x):
    """Horner's rule; coeffs[0] is the constant term."""
    y = 0
    for c in reversed(coeffs):
        y = gf_mul(y, x) ^ c
    return y


def _interpolate_at_zero(points):
    out = 0
    for i, (xi, yi) in enumerate(points):
        num = den = 1
        for j, (xj, _) in enumerate(points):
            if i != j:
                num = gf_mul(num, xj)
                den = gf_mul(den, xj ^ xi)
        out ^= gf_mul(yi, gf_div(num, den))
    return out


# ---------- shares ----------
def split(secret, k, n):
    """n shares (bytes, 36 each) of a 32-byte secret, any k of which rebuild it."""
    secret = bytes(secret)
    if len(secret) != SECRET_LEN:
        raise ShareError("only a 24-word vault (32 bytes of entropy) is split here")
    if not 2 <= k <= n <= 15:
        raise ShareError("use k-of-n with 2 <= k <= n <= 15")
    set_id = secrets.token_bytes(2)
    ys = [bytearray(SECRET_LEN) for _ in range(n)]
    for b in range(SECRET_LEN):
        coeffs = [secret[b]] + list(secrets.token_bytes(k - 1))
        for x in range(1, n + 1):
            ys[x - 1][b] = _eval(coeffs, x)
        for i in range(len(coeffs)):
            coeffs[i] = 0
    shares = [bytes([(VERSION << 4) | k, x]) + set_id + bytes(ys[x - 1]) for x in range(1, n + 1)]
    for y in ys:
        for i in range(len(y)):
            y[i] = 0
    return shares


def _check(body):
    return int.from_bytes(sha256(TAG + body)[:4], "big") >> (32 - CHECK_BITS)


def share_to_words(share):
    if len(share) != 4 + SECRET_LEN:
        raise ShareError("a share is 36 bytes")
    value = (int.from_bytes(share, "big") << CHECK_BITS) | _check(share)
    words = bip39.wordlist()
    return [words[(value >> (11 * (SHARE_WORDS - 1 - i))) & 0x7FF] for i in range(SHARE_WORDS)]


def words_to_share(words):
    if isinstance(words, str):
        words = bip39.normalize_words(words)
    if len(words) != SHARE_WORDS:
        raise ShareError("a share is %d words, got %d" % (SHARE_WORDS, len(words)))
    wl = bip39.wordlist()
    index = {w: i for i, w in enumerate(wl)}
    value = 0
    for pos, w in enumerate(words, 1):
        i = index.get(w)
        if i is None and len(w) == 4:
            m = [j for j, cand in enumerate(wl) if cand.startswith(w)]
            i = m[0] if len(m) == 1 else None
        if i is None:
            raise ShareError("share word %d is not in the BIP-39 English list" % pos)
        value = (value << 11) | i
    body = (value >> CHECK_BITS).to_bytes(4 + SECRET_LEN, "big")
    if _check(body) != value & ((1 << CHECK_BITS) - 1):
        raise ShareError("the share's checksum does not match (a word is wrong or out of order)")
    if body[0] >> 4 != VERSION:
        raise ShareError("unknown share version")
    return body


def describe(share):
    """(k, x, set id as 4 hex digits): public facts about a share."""
    return share[0] & 0x0F, share[1], share[2:4].hex()


def combine(shares):
    if not shares:
        raise ShareError("no shares")
    k, _, set_id = describe(shares[0])
    xs = set()
    for s in shares:
        sk, sx, sid = describe(s)
        if sid != set_id or sk != k:
            raise ShareError("these shares come from different splits")
        if not 1 <= sx <= 15:
            raise ShareError("bad share number")
        if sx in xs:
            raise ShareError("the same share was given twice")
        xs.add(sx)
    if len(shares) < k:
        raise ShareError("this split needs %d shares, got %d" % (k, len(shares)))
    use = shares[:k]
    out = bytearray(SECRET_LEN)
    for b in range(SECRET_LEN):
        out[b] = _interpolate_at_zero([(s[1], s[4 + b]) for s in use])
    return out
