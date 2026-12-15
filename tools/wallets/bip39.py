"""BIP-39: entropy <-> English words, and words (+ optional passphrase) -> 64-byte seed.

The English list is read from bip39-english.txt next to this file and refused unless its SHA-256 is the published
one, so a tampered or mistyped list can never produce words that no other wallet would recognise.
"""
import hashlib
import os
import unicodedata

from .hashes import sha256

WORDLIST_SHA256 = "2f5eed53a4727b4bf8880d8f3f199efc90e58503646d9ff8eff3a2ed3b24dbda"
WORDLIST_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "bip39-english.txt")


class MnemonicError(ValueError):
    """Messages never include the words themselves, only positions and counts."""


_words = None
_index = None


def wordlist():
    global _words, _index
    if _words is None:
        try:
            with open(WORDLIST_PATH, "rb") as f:
                raw = f.read()
        except OSError:
            raise MnemonicError("bip39-english.txt is missing next to the tool") from None
        if hashlib.sha256(raw).hexdigest() != WORDLIST_SHA256:
            raise MnemonicError("bip39-english.txt does not have the published SHA-256 (" + WORDLIST_SHA256 + "); refusing to run")
        words = raw.decode("ascii").split("\n")
        if words and words[-1] == "":
            words.pop()
        if len(words) != 2048:
            raise MnemonicError("the word list must have 2048 words")
        _words = words
        _index = {w: i for i, w in enumerate(words)}
    return _words


def _bits_of(data):
    return "".join(format(b, "08b") for b in data)


def entropy_to_words(entropy):
    entropy = bytes(entropy)
    if len(entropy) not in (16, 20, 24, 28, 32):
        raise MnemonicError("entropy must be 128 to 256 bits, in steps of 32")
    words = wordlist()
    cs = len(entropy) * 8 // 32
    bits = _bits_of(entropy) + _bits_of(sha256(entropy))[:cs]
    return [words[int(bits[i:i + 11], 2)] for i in range(0, len(bits), 11)]


def normalize_words(text):
    """Splits typed words: lower case, any whitespace, NFKD."""
    return unicodedata.normalize("NFKD", text).lower().split()


def words_to_entropy(words):
    if isinstance(words, str):
        words = normalize_words(words)
    wordlist()
    if len(words) not in (12, 15, 18, 21, 24):
        raise MnemonicError("expected 12, 15, 18, 21 or 24 words, got %d" % len(words))
    bits = ""
    for pos, w in enumerate(words, 1):
        i = _index.get(w)
        if i is None and len(w) == 4:
            # BIP-39 words are unique in their first four letters, as many people stamp them into steel.
            matches = [j for j, cand in enumerate(_words) if cand.startswith(w)]
            i = matches[0] if len(matches) == 1 else None
        if i is None:
            raise MnemonicError("word %d is not in the BIP-39 English list" % pos)
        bits += format(i, "011b")
    cs = len(bits) // 33
    ent_bits, check = bits[:-cs], bits[-cs:]
    entropy = int(ent_bits, 2).to_bytes(len(ent_bits) // 8, "big")
    if _bits_of(sha256(entropy))[:cs] != check:
        raise MnemonicError("the checksum of the words does not match (a word is wrong or out of order)")
    return entropy


def canonical_words(words):
    """The full words, as a wallet expects them, from full or four-letter typed words (checks the checksum)."""
    return entropy_to_words(words_to_entropy(words))


def words_to_seed(words, passphrase=""):
    if isinstance(words, (list, tuple)):
        words = " ".join(words)
    mnemonic = unicodedata.normalize("NFKD", words).encode("utf-8")
    salt = ("mnemonic" + unicodedata.normalize("NFKD", passphrase)).encode("utf-8")
    return hashlib.pbkdf2_hmac("sha512", mnemonic, salt, 2048, 64)
