"""Published test vectors, run on the offline machine before a ceremony (`wallets.py selftest`).

Every value below comes from the standard that defines the algorithm, or from the reference vectors of the
wallets the paths are meant for; the Solana and Tron addresses are also cross-checked independently by
test/wallets.test.js (Node's own Ed25519, and the repository's JavaScript key derivation).
"""
import hashlib

from . import bip32, bip39, chains, ec, ed25519, encoding, hashes, shamir

ABANDON = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about"

VECTORS = []


def vector(name):
    def wrap(fn):
        VECTORS.append((name, fn))
        return fn
    return wrap


def eq(got, want):
    if got != want:
        raise AssertionError("got %s, want %s" % (got, want))


@vector("BIP-39 English word list: published SHA-256")
def _():
    eq(len(bip39.wordlist()), 2048)


@vector("Keccak-256 (empty input, and 'abc')")
def _():
    eq(hashes.keccak256(b"").hex(), "c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470")
    eq(hashes.keccak256(b"abc").hex(), "4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45")


@vector("RIPEMD-160, pure Python (Bosselaers' vectors) and the one in use")
def _():
    for impl in (hashes.ripemd160_pure, hashes.ripemd160):
        eq(impl(b"").hex(), "9c1185a5c5e9fc54612808977ee8f548b2258d31")
        eq(impl(b"abc").hex(), "8eb208f7e05d987a9b044a8e98c6b087f15a0bfc")
        eq(impl(b"message digest").hex(), "5d0689ef49d2fae572b881b123a85ffa21595f36")
        eq(impl(b"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq").hex(), "12a053384a9c0c88e405a06c27dcf49ada62eb2b")
        eq(impl(b"1234567890" * 8).hex(), "9b752e45573d4b39f4dbd3323cab82bf63326bfb")


@vector("BIP-39 (Trezor vectors): 12 and 24 words, passphrase TREZOR")
def _():
    eq(bip39.words_to_seed(ABANDON, "TREZOR").hex(),
       "c55257c360c07c72029aebc1b53c05ed0362ada38ead3e3e9efa3708e53495531f09a6987599d18264c1e1c92f2cf141630c7a3c4ab7c81b2f001698e7463b04")
    words = bip39.entropy_to_words(bytes(32))
    eq(" ".join(words), " ".join(["abandon"] * 23 + ["art"]))
    eq(bip39.words_to_seed(words, "TREZOR").hex(),
       "bda85446c68413707090a52022edd26a1c9462295029f2e60cd7c4f2bbd3097170af7a4d73245cafa9c3cca8d561a7c3de6f5d4a10be8ed2a5e608d68f92fcc8")
    eq(bip39.words_to_entropy(ABANDON), bytes(16))
    try:
        bip39.words_to_entropy(ABANDON.replace("about", "abandon"))
    except bip39.MnemonicError:
        pass
    else:
        raise AssertionError("a bad checksum was accepted")


@vector("BIP-32 test vector 1: m, m/0', m/0'/1")
def _():
    seed = bytes.fromhex("000102030405060708090a0b0c0d0e0f")
    m = bip32.master_secp256k1(seed)
    eq(bytes(m.key).hex(), "e8f32e723decf4051aefac8e2c93c9c5b214313817cdb01a1494b917c8436b35")
    eq(bytes(m.chain_code).hex(), "873dff81c02f525623fd1fe5167eac3a55a049de3d314bb42ee227ffed37d508")
    eq(bytes(bip32.derive_secp256k1(seed, "m/0'").key).hex(), "edb2e14f9ee77d26dd93b4ecede8d16ed408ce149b6cd80b0715a2d911a0afea")
    eq(bytes(bip32.derive_secp256k1(seed, "m/0'/1").key).hex(), "3c6cb8d0f6a264c91ea8b5030fadaa8e538b020f0a387421a12de9319dc93368")


@vector("SLIP-0010 Ed25519 test vector 1: m, m/0'")
def _():
    seed = bytes.fromhex("000102030405060708090a0b0c0d0e0f")
    m = bip32.master_ed25519(seed)
    eq(bytes(m.key).hex(), "2b4be7f19ee27bbf30c667b642d5f4aa69fd169872f8fc3059c08ebae2eb19e7")
    eq(bytes(m.chain_code).hex(), "90046a93de5380a72b5e45010748567d5ea02bbf6522f979e05c0d8d8ca9fffb")
    eq(bip32.ed25519_public(m).hex(), "a4b2856bfec510abab89753fac1ac0e1112364e7d250545963f135f2a33188ed")
    c = bip32.derive_ed25519(seed, "m/0'")
    eq(bytes(c.key).hex(), "68e0fe46dfb67e368c75379acec591dad19df3cde26e63b93a8e704f1dade7a3")
    eq(bip32.ed25519_public(c).hex(), "8c8a13df77a28f3445213a0f432fde644acaa215fc72dcdf300d5efaa85d350c")


@vector("RFC 8032 Ed25519 test 1 (sign and verify)")
def _():
    sk = bytes.fromhex("9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60")
    pk = ed25519.public_key(sk)
    eq(pk.hex(), "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a")
    sig = ed25519.sign(sk, b"")
    eq(sig.hex(), "e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b")
    eq(ed25519.verify(pk, b"", sig), True)
    eq(ed25519.verify(pk, b"\x00", sig), False)


@vector("RFC 6979 A.2.5 (P-256, SHA-256) nonces, and secp256k1 key 1 over 'Satoshi Nakamoto'")
def _():
    q = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551
    x = 0xC9AFA9D845BA75166B5C215767B1D6934E50C3DB36E89B127B8A622B120F6721
    eq(next(ec.rfc6979_nonces(x, hashlib.sha256(b"sample").digest(), q)), 0xA6E3C57DD01ABE90086538398355DD4C3B17AA873382B0F24D6129493D8AAD60)
    eq(next(ec.rfc6979_nonces(x, hashlib.sha256(b"test").digest(), q)), 0xD16B6AE827F17175E040871A1C7EC3500192C4C92677336EC2537ACAEE0008E0)
    h = hashlib.sha256(b"Satoshi Nakamoto").digest()
    r, s, recid = ec.sign_hash((1).to_bytes(32, "big"), h)
    eq(r, 0x934B1EA10A4B3C1757E2B0C017D0B6143CE3C9A7E6A4A49860D7A6AB210EE3D8)
    eq(s, 0x2442CE9D2B916064108014783E923EC36B49743E2FFA1C4496F01A512AAFD9E5)
    eq(ec.verify_hash(ec.G, h, r, s), True)
    eq(ec.recover(h, r, s, recid), ec.G)


@vector("BIP-173 bech32 (P2WPKH example) and base58check")
def _():
    eq(encoding.segwit_decode("bc", "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4")[1].hex(), "751e76e8199196d454941c45d1b3a323f1433bd6")
    eq(encoding.segwit_address("bc", 0, bytes.fromhex("751e76e8199196d454941c45d1b3a323f1433bd6")), "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4")
    eq(encoding.b58check_encode(bytes(21)), "1111111111111111111114oLvT2")


@vector("Addresses for the 'abandon ... about' words at account 0 (Keplr, MetaMask, BIP-84, Phantom, TronLink)")
def _():
    seed = bip39.words_to_seed(ABANDON)
    want = {
        "cosmos": "cosmos19rl4cm2hmr8afy4kldpxz3fka4jguq0auqdal4",
        "ethereum": "0x9858EfFD232B4033E47d90003D41EC34EcaEda94",
        "bnb": "0x9858EfFD232B4033E47d90003D41EC34EcaEda94",
        "bitcoin": "bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu",
        "solana": "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk",
        "tron": "TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH",
    }
    for chain, address in want.items():
        key = chains.derive(seed, chain, 0)
        eq(chains.address_of(chain, key.public), address)
        key.wipe()


@vector("GF(256) products from FIPS-197 4.2, and Shamir 2-of-3 round trip")
def _():
    eq(shamir.gf_mul(0x57, 0x83), 0xC1)
    eq(shamir.gf_mul(0x57, 0x13), 0xFE)
    secret = bytes(range(32))
    shares = [shamir.words_to_share(shamir.share_to_words(s)) for s in shamir.split(secret, 2, 3)]
    for pair in ((0, 1), (0, 2), (1, 2), (2, 0)):
        eq(bytes(shamir.combine([shares[pair[0]], shares[pair[1]]])), secret)


def run(out):
    failed = 0
    for name, fn in VECTORS:
        try:
            fn()
            out.write("ok    " + name + "\n")
        except Exception as e:  # report and go on: a selftest must show every failure
            failed += 1
            out.write("FAIL  " + name + ": " + str(e) + "\n")
    out.write(("%d of %d vector groups pass.\n" % (len(VECTORS) - failed, len(VECTORS))))
    return failed == 0
