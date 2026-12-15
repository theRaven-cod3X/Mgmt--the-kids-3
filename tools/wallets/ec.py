"""secp256k1 in pure Python: public keys, RFC 6979 deterministic ECDSA (low s), verification and public-key recovery.

Pure Python integers are not constant-time. That is acceptable only because this runs on an offline machine where
nobody else can time it; never import this module into a network service that signs.
"""
from .hashes import hmac_sha256, sha256

P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2F
N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141
G = (0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798,
     0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8)


class ECError(ValueError):
    pass


# ---------- Jacobian arithmetic (X, Y, Z) with x = X/Z^2, y = Y/Z^3; None is the point at infinity ----------
def _to_jac(pt):
    return None if pt is None else (pt[0], pt[1], 1)


def _from_jac(j):
    if j is None or j[2] == 0:
        return None
    zi = pow(j[2], -1, P)
    zi2 = zi * zi % P
    return (j[0] * zi2 % P, j[1] * zi2 * zi % P)


def _jdouble(j):
    if j is None or j[1] == 0:
        return None
    x, y, z = j
    ysq = y * y % P
    s = 4 * x * ysq % P
    m = 3 * x * x % P  # a = 0 on secp256k1
    nx = (m * m - 2 * s) % P
    ny = (m * (s - nx) - 8 * ysq * ysq) % P
    nz = 2 * y * z % P
    return (nx, ny, nz)


def _jadd(a, b):
    if a is None:
        return b
    if b is None:
        return a
    x1, y1, z1 = a
    x2, y2, z2 = b
    z1z1 = z1 * z1 % P
    z2z2 = z2 * z2 % P
    u1 = x1 * z2z2 % P
    u2 = x2 * z1z1 % P
    s1 = y1 * z2 * z2z2 % P
    s2 = y2 * z1 * z1z1 % P
    if u1 == u2:
        return _jdouble(a) if s1 == s2 else None
    h = (u2 - u1) % P
    r = (s2 - s1) % P
    hh = h * h % P
    hhh = h * hh % P
    v = u1 * hh % P
    nx = (r * r - hhh - 2 * v) % P
    ny = (r * (v - nx) - s1 * hhh) % P
    nz = h * z1 * z2 % P
    return (nx, ny, nz)


def point_mul(k, pt=G):
    """k times an affine point, as an affine point (or None)."""
    k %= N
    result, addend = None, _to_jac(pt)
    while k:
        if k & 1:
            result = _jadd(result, addend)
        addend = _jdouble(addend)
        k >>= 1
    return _from_jac(result)


def point_add(a, b):
    return _from_jac(_jadd(_to_jac(a), _to_jac(b)))


def on_curve(pt):
    return pt is not None and 0 <= pt[0] < P and 0 <= pt[1] < P and (pt[1] * pt[1] - pt[0] ** 3 - 7) % P == 0


# ---------- keys ----------
def check_private(priv):
    if len(priv) != 32:
        raise ECError("a private key is 32 bytes")
    d = int.from_bytes(bytes(priv), "big")
    if not 1 <= d < N:
        raise ECError("the private key is out of range")
    return d


def encode_point(pt, compressed=True):
    x, y = pt
    if compressed:
        return bytes([2 + (y & 1)]) + x.to_bytes(32, "big")
    return b"\x04" + x.to_bytes(32, "big") + y.to_bytes(32, "big")


def decode_point(data):
    data = bytes(data)
    if len(data) == 33 and data[0] in (2, 3):
        x = int.from_bytes(data[1:], "big")
        if x >= P:
            raise ECError("not a point on secp256k1")
        ysq = (pow(x, 3, P) + 7) % P
        y = pow(ysq, (P + 1) // 4, P)
        if y * y % P != ysq:
            raise ECError("not a point on secp256k1")
        if (y & 1) != (data[0] & 1):
            y = P - y
        return (x, y)
    if len(data) == 65 and data[0] == 4:
        pt = (int.from_bytes(data[1:33], "big"), int.from_bytes(data[33:], "big"))
        if not on_curve(pt):
            raise ECError("not a point on secp256k1")
        return pt
    raise ECError("a public key is 33 or 65 bytes")


def public_key(priv, compressed=True):
    return encode_point(point_mul(check_private(priv)), compressed)


# ---------- RFC 6979 (deterministic k), generic in the group order so it can be checked against the RFC's own vectors ----------
def _bits2int(data, qlen):
    v = int.from_bytes(data, "big")
    blen = len(data) * 8
    return v >> (blen - qlen) if blen > qlen else v


def rfc6979_nonces(x, h1, q=N, hmac_fn=hmac_sha256):
    """Yields RFC 6979 section 3.2 candidates for k, for private key x and message hash h1 (HMAC-SHA-256)."""
    qlen = q.bit_length()
    rlen = (qlen + 7) // 8
    bx = x.to_bytes(rlen, "big") + (_bits2int(h1, qlen) % q).to_bytes(rlen, "big")
    v = b"\x01" * 32
    k = b"\x00" * 32
    k = hmac_fn(k, v + b"\x00" + bx)
    v = hmac_fn(k, v)
    k = hmac_fn(k, v + b"\x01" + bx)
    v = hmac_fn(k, v)
    while True:
        t = b""
        while len(t) * 8 < qlen:
            v = hmac_fn(k, v)
            t += v
        cand = _bits2int(t, qlen)
        if 1 <= cand < q:
            yield cand
        k = hmac_fn(k, v + b"\x00")
        v = hmac_fn(k, v)


def sign_hash(priv, h32):
    """ECDSA over a 32-byte hash: (r, s, recovery id), s in the lower half (BIP-62 / Cosmos / EIP-2)."""
    if len(h32) != 32:
        raise ECError("sign a 32-byte hash")
    d = check_private(priv)
    e = int.from_bytes(bytes(h32), "big") % N
    for k in rfc6979_nonces(d, bytes(h32)):
        R = point_mul(k)
        r = R[0] % N
        if r == 0:
            continue
        s = pow(k, -1, N) * (e + r * d) % N
        if s == 0:
            continue
        recid = (R[1] & 1) | (2 if R[0] >= N else 0)
        if s > N // 2:
            s = N - s
            recid ^= 1
        return r, s, recid


def verify_hash(pub_pt, h32, r, s):
    if not (1 <= r < N and 1 <= s < N) or not on_curve(pub_pt):
        return False
    e = int.from_bytes(bytes(h32), "big") % N
    w = pow(s, -1, N)
    pt = point_add(point_mul(e * w % N), point_mul(r * w % N, pub_pt))
    return pt is not None and pt[0] % N == r


def recover(h32, r, s, recid):
    """The public point that made (r, s) over h32, given the recovery id; None if there is none."""
    if not (1 <= r < N and 1 <= s < N) or recid not in (0, 1, 2, 3):
        return None
    x = r + (N if recid & 2 else 0)
    if x >= P:
        return None
    try:
        R = decode_point(bytes([2 + (recid & 1)]) + x.to_bytes(32, "big"))
    except ECError:
        return None
    e = int.from_bytes(bytes(h32), "big") % N
    ri = pow(r, -1, N)
    return point_add(point_mul(s * ri % N, R), point_mul((-e) * ri % N))


def sign_sha256(priv, message):
    """Cosmos style: SHA-256 of the message, 64 bytes r || s with low s."""
    r, s, _ = sign_hash(priv, sha256(message))
    return r.to_bytes(32, "big") + s.to_bytes(32, "big")
