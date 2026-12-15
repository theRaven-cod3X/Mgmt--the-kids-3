"""Address encodings: bech32 (BIP-173; Cosmos and SegWit v0) and base58 / base58check (Solana, Tron)."""
from .hashes import double_sha256

CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l"
_GEN = [0x3B6A57B2, 0x26508E6D, 0x1EA119FA, 0x3D4233DD, 0x2A1462B3]


class EncodingError(ValueError):
    pass


def _polymod(values):
    chk = 1
    for v in values:
        top = chk >> 25
        chk = (chk & 0x1FFFFFF) << 5 ^ v
        for i in range(5):
            chk ^= _GEN[i] if (top >> i) & 1 else 0
    return chk


def _hrp_expand(hrp):
    return [ord(c) >> 5 for c in hrp] + [0] + [ord(c) & 31 for c in hrp]


def convertbits(data, frombits, tobits, pad=True):
    acc = bits = 0
    out = []
    maxv = (1 << tobits) - 1
    for value in data:
        if value < 0 or value >> frombits:
            raise EncodingError("value out of range")
        acc = (acc << frombits) | value
        bits += frombits
        while bits >= tobits:
            bits -= tobits
            out.append((acc >> bits) & maxv)
    if pad:
        if bits:
            out.append((acc << (tobits - bits)) & maxv)
    elif bits >= frombits or ((acc << (tobits - bits)) & maxv):
        raise EncodingError("bits do not regroup exactly")
    return out


def bech32_encode(hrp, data5):
    hrp = hrp.lower()
    if not hrp or any(ord(c) < 33 or ord(c) > 126 for c in hrp):
        raise EncodingError("bad bech32 prefix")
    mod = _polymod(_hrp_expand(hrp) + list(data5) + [0] * 6) ^ 1
    checksum = [(mod >> 5 * (5 - i)) & 31 for i in range(6)]
    out = hrp + "1" + "".join(CHARSET[d] for d in list(data5) + checksum)
    if len(out) > 90:
        raise EncodingError("bech32 string too long")
    return out


def bech32_decode(text):
    """(hrp, 5-bit data) of a valid bech32 string (BIP-173 checksum constant 1), or raises."""
    if not isinstance(text, str) or len(text) > 90 or len(text) < 8:
        raise EncodingError("not bech32")
    if text.lower() != text and text.upper() != text:
        raise EncodingError("mixed case")
    text = text.lower()
    pos = text.rfind("1")
    if pos < 1 or pos + 7 > len(text):
        raise EncodingError("not bech32")
    hrp = text[:pos]
    if any(ord(c) < 33 or ord(c) > 126 for c in hrp):
        raise EncodingError("not bech32")
    try:
        data = [CHARSET.index(c) for c in text[pos + 1:]]
    except ValueError:
        raise EncodingError("not bech32") from None
    if _polymod(_hrp_expand(hrp) + data) != 1:
        raise EncodingError("bad bech32 checksum")
    return hrp, data[:-6]


def bech32_address(hrp, payload):
    """A Cosmos-style address: bech32 of the raw bytes."""
    return bech32_encode(hrp, convertbits(payload, 8, 5, True))


def bech32_payload(address):
    hrp, data = bech32_decode(address)
    return hrp, bytes(convertbits(data, 5, 8, False))


def segwit_address(hrp, witver, program):
    """SegWit v0 (BIP-173 bech32). v1+ would need bech32m (BIP-350), which this tool does not make."""
    if witver != 0:
        raise EncodingError("only witness version 0 is made here")
    if len(program) not in (20, 32):
        raise EncodingError("a v0 witness program is 20 or 32 bytes")
    return bech32_encode(hrp, [witver] + convertbits(program, 8, 5, True))


def segwit_decode(hrp, address):
    got, data = bech32_decode(address)
    if got != hrp or not data:
        raise EncodingError("wrong network")
    if data[0] != 0:
        raise EncodingError("only witness version 0 is checked here")
    program = bytes(convertbits(data[1:], 5, 8, False))
    if len(program) not in (20, 32):
        raise EncodingError("bad witness program")
    return 0, program


# ---------- base58 ----------
B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"


def b58encode(data):
    data = bytes(data)
    n = int.from_bytes(data, "big")
    out = ""
    while n:
        n, r = divmod(n, 58)
        out = B58[r] + out
    pad = len(data) - len(data.lstrip(b"\x00"))
    return "1" * pad + out


def b58decode(text):
    n = 0
    for c in text:
        i = B58.find(c)
        if i < 0:
            raise EncodingError("not base58")
        n = n * 58 + i
    body = n.to_bytes((n.bit_length() + 7) // 8, "big") if n else b""
    pad = len(text) - len(text.lstrip("1"))
    return b"\x00" * pad + body


def b58check_encode(payload):
    payload = bytes(payload)
    return b58encode(payload + double_sha256(payload)[:4])


def b58check_decode(text):
    raw = b58decode(text)
    if len(raw) < 5 or double_sha256(raw[:-4])[:4] != raw[-4:]:
        raise EncodingError("bad base58check checksum")
    return raw[:-4]
