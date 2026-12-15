"""Ed25519 (RFC 8032) in pure Python: public key from a 32-byte seed, signing and verification.

Like ec.py, not constant-time: for the offline machine only.
"""
from .hashes import sha512

p = 2 ** 255 - 19
L = 2 ** 252 + 27742317777372353535851937790883648493
d = -121665 * pow(121666, -1, p) % p
SQRT_M1 = pow(2, (p - 1) // 4, p)


class Ed25519Error(ValueError):
    pass


def _recover_x(y, sign):
    if y >= p:
        return None
    x2 = (y * y - 1) * pow(d * y * y + 1, -1, p) % p
    if x2 == 0:
        return None if sign else 0
    x = pow(x2, (p + 3) // 8, p)
    if (x * x - x2) % p != 0:
        x = x * SQRT_M1 % p
    if (x * x - x2) % p != 0:
        return None
    if (x & 1) != sign:
        x = p - x
    return x


_GY = 4 * pow(5, -1, p) % p
_GX = _recover_x(_GY, 0)
# Extended coordinates (X, Y, Z, T) with x = X/Z, y = Y/Z, x*y = T/Z.
B = (_GX, _GY, 1, _GX * _GY % p)
ZERO = (0, 1, 1, 0)


def _add(P1, Q):
    A = (P1[1] - P1[0]) * (Q[1] - Q[0]) % p
    Bv = (P1[1] + P1[0]) * (Q[1] + Q[0]) % p
    C = 2 * P1[3] * Q[3] * d % p
    D = 2 * P1[2] * Q[2] % p
    E, F, Gv, H = Bv - A, D - C, D + C, Bv + A
    return (E * F % p, Gv * H % p, F * Gv % p, E * H % p)


def _mul(s, P1):
    Q = ZERO
    while s > 0:
        if s & 1:
            Q = _add(Q, P1)
        P1 = _add(P1, P1)
        s >>= 1
    return Q


def _equal(P1, Q):
    return (P1[0] * Q[2] - Q[0] * P1[2]) % p == 0 and (P1[1] * Q[2] - Q[1] * P1[2]) % p == 0


def _compress(P1):
    zi = pow(P1[2], -1, p)
    x, y = P1[0] * zi % p, P1[1] * zi % p
    return (y | ((x & 1) << 255)).to_bytes(32, "little")


def _decompress(s):
    if len(s) != 32:
        raise Ed25519Error("an Ed25519 public key is 32 bytes")
    y = int.from_bytes(s, "little")
    sign = y >> 255
    y &= (1 << 255) - 1
    x = _recover_x(y, sign)
    if x is None:
        return None
    return (x, y, 1, x * y % p)


def _expand(seed):
    if len(seed) != 32:
        raise Ed25519Error("an Ed25519 seed is 32 bytes")
    h = sha512(seed)
    a = int.from_bytes(h[:32], "little")
    a &= (1 << 254) - 8
    a |= 1 << 254
    return a, h[32:]


def public_key(seed):
    a, _ = _expand(bytes(seed))
    return _compress(_mul(a, B))


def sign(seed, message):
    seed, message = bytes(seed), bytes(message)
    a, prefix = _expand(seed)
    A = _compress(_mul(a, B))
    r = int.from_bytes(sha512(prefix + message), "little") % L
    R = _compress(_mul(r, B))
    h = int.from_bytes(sha512(R + A + message), "little") % L
    s = (r + h * a) % L
    return R + s.to_bytes(32, "little")


def verify(public, message, signature):
    public, message, signature = bytes(public), bytes(message), bytes(signature)
    if len(public) != 32 or len(signature) != 64:
        return False
    A = _decompress(public)
    R = _decompress(signature[:32])
    if A is None or R is None:
        return False
    s = int.from_bytes(signature[32:], "little")
    if s >= L:
        return False
    h = int.from_bytes(sha512(signature[:32] + public + message), "little") % L
    return _equal(_mul(s, B), _add(R, _mul(h, A)))
