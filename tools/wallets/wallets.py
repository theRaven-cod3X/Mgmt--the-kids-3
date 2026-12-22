#!/usr/bin/env python3
"""Offline wallets for the Game of Life DAO: two BIP-39 vaults (community, founder), their addresses on the major
chains, signed proofs of control, Shamir backups, and the dukát's genesis allocations.

Run it on an offline machine (ideally air-gapped, a live system without swap):  python3 -I tools/wallets/wallets.py
Python 3.9+, standard library only. docs/WALLETS.md is the ceremony.

  make         new vaults: prints the 24 words (and Shamir shares) once, writes only public files
  show-public  rebuild the public manifest from the words or shares, to test a backup (--check)
  split        Shamir shares (k-of-n) of existing 24 words
  combine      the 24 words from k shares
  verify       check a public manifest offline (shape, addresses, signatures); safe anywhere, the VPS included
  merge        one public manifest from several of the same date
  genesis      genesis-allocations.json for the Cosmos app-chain, from a public manifest
  selftest     the published test vectors, before a ceremony
"""
import argparse
import gc
import hashlib
import json
import os
import re
import secrets
import socket
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(_HERE))  # so that "wallets" is this package, even under python3 -I

from wallets import bip39, manifest, selftest, shamir  # noqa: E402
from wallets.bip39 import MnemonicError  # noqa: E402
from wallets.chains import ChainError  # noqa: E402
from wallets.manifest import ManifestError  # noqa: E402
from wallets.shamir import ShareError  # noqa: E402

PUBLIC_NAME = "wallets-public.json"
GENESIS_NAME = "genesis-allocations.json"
SERVER_MARKERS = ("/etc/game/game.env", "/etc/game")
SERVER_HOSTNAME = re.compile(r"^srv\d+|hstgr|gameoflife|violent-?night", re.I)
PROBES = (("1.1.1.1", 53), ("8.8.8.8", 53), ("9.9.9.9", 53), ("2606:4700:4700::1111", 53))
CLEAR = "\033[2J\033[3J\033[H"


class WalletError(Exception):
    """A message for the owner. Never built from secret input."""


# ---------- safety rails ----------
def no_core_dumps():
    try:
        import resource
        resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    except (ImportError, ValueError, OSError):
        pass


def on_game_server():
    extra = os.environ.get("WALLETS_EXTRA_SERVER_MARKER")  # can only add a refusal, never remove one
    markers = SERVER_MARKERS + ((extra,) if extra else ())
    if any(os.path.exists(m) for m in markers):
        return True
    return bool(SERVER_HOSTNAME.search(socket.gethostname()))


def interfaces_up(root="/sys/class/net"):
    """Network interfaces other than loopback that are up (Linux). A network that blocks the probes below (DNS to
    public resolvers) is still a network: a cable, Wi-Fi or a phone's hotspot shows here."""
    try:
        names = sorted(os.listdir(root))
    except OSError:
        return []
    up = []
    for name in names:
        if name == "lo":
            continue
        try:
            with open(os.path.join(root, name, "operstate"), encoding="ascii") as f:
                state = f.read().strip()
        except OSError:
            continue
        if state in ("up", "unknown"):  # "unknown": some links (tunnels, some Wi-Fi drivers) never say "up"
            up.append(name)
    return up


def network_reachable():
    probes = list(PROBES)
    extra = os.environ.get("WALLETS_EXTRA_PROBE")  # host:port; can only add a refusal
    if extra and ":" in extra:
        host, _, port = extra.rpartition(":")
        probes.insert(0, (host.strip("[]"), int(port)))
    for host, port in probes:
        try:
            with socket.create_connection((host, port), timeout=1):
                return True
        except (OSError, ValueError):
            continue
    return False


def preflight(args, prints_secrets):
    no_core_dumps()
    if on_game_server():
        raise WalletError("This looks like the game server (/etc/game or its host name). Keys are never made or typed "
                          "here: run this on your own offline machine and copy only " + PUBLIC_NAME + " to the server.")
    if not args.online_ok and interfaces_up():
        raise WalletError("This machine has a network connection up (" + ", ".join(interfaces_up()) + "). Disconnect it (cable out, "
                          "Wi-Fi and Bluetooth off, or 'ip link set <name> down'), or better, boot an offline live system. "
                          "--online-ok skips this check, for tests with throwaway words only.")
    if not args.online_ok and network_reachable():
        raise WalletError("This machine can reach the internet. Disconnect it (cable out, Wi-Fi and Bluetooth off), or "
                          "better, boot an offline live system. --online-ok skips this check, for tests with throwaway words only.")
    if prints_secrets and not sys.stdout.isatty() and not args.allow_pipe:
        raise WalletError("Standard output is not a terminal, so the secret words would go into a file or a pipe. "
                          "Run it in a terminal, or add --allow-pipe if you really mean it.")
    if not args.words_from_stdin and not sys.stdin.isatty():
        raise WalletError("No terminal to type secrets into. Run it in a terminal (or use --words-from-stdin for tests).")
    if getattr(args, "secret_out", None):
        if not os.path.isdir(args.secret_out):
            raise WalletError("--secret-out must name an existing folder (meant for removable media).")


def wipe(buf):
    if isinstance(buf, bytearray):
        for i in range(len(buf)):
            buf[i] = 0


# ---------- secret input ----------
class SecretInput:
    """Prompts without echo (getpass), or, with --words-from-stdin, one line of standard input per answer."""

    def __init__(self, from_stdin):
        self.lines = iter(sys.stdin.read().splitlines()) if from_stdin else None

    def ask(self, prompt):
        if self.lines is not None:
            try:
                return next(self.lines)
            except StopIteration:
                raise WalletError("standard input ended before: " + prompt.strip().rstrip(":")) from None
        import getpass
        return getpass.getpass(prompt)

    @property
    def interactive(self):
        return self.lines is None


def ask_words(src, label):
    try:
        return bip39.canonical_words(src.ask("%s vault, the words (hidden; spaces between them): " % label))
    except MnemonicError as e:
        raise WalletError("%s vault: %s" % (label, e)) from None


def ask_passphrase(src, label, confirm):
    first = src.ask("%s vault, BIP-39 passphrase (hidden; empty for none): " % label)
    if confirm and src.interactive and first:
        if src.ask("Again, to be sure: ") != first:
            raise WalletError("the two passphrases differ")
    return first


def ask_shares(src, label):
    shares = []
    need = None
    while need is None or len(shares) < need:
        n = len(shares) + 1
        try:
            share = shamir.words_to_share(src.ask("%s vault, share %d (28 words, hidden): " % (label, n)))
        except ShareError as e:
            raise WalletError("%s vault, share %d: %s" % (label, n, e)) from None
        need = need or shamir.describe(share)[0]
        shares.append(share)
    try:
        entropy = shamir.combine(shares)
    except ShareError as e:
        raise WalletError("%s vault: %s" % (label, e)) from None
    words = bip39.entropy_to_words(entropy)
    wipe(entropy)
    return words


def new_entropy(dice=None):
    """32 bytes from the OS (secrets.token_bytes), XOR SHA-256 of the dice rolls if any: the dice can only add."""
    entropy = bytearray(secrets.token_bytes(32))
    if dice:
        mix = hashlib.sha256(dice.encode("ascii")).digest()
        for i in range(32):
            entropy[i] ^= mix[i]
    return entropy


def ask_dice(src):
    rolls = re.sub(r"\s+", "", src.ask("Dice rolls, 1 to 6 (hidden; 100 or more for 256 bits on their own): "))
    if not rolls or not re.fullmatch(r"[1-6]+", rolls):
        raise WalletError("dice rolls are the digits 1 to 6 only")
    if len(rolls) < 100:
        sys.stderr.write("Note: %d rolls carry about %d bits; the machine's own randomness is still mixed in.\n" % (len(rolls), int(len(rolls) * 2.585)))
    return rolls


# ---------- showing secrets ----------
def word_grid(words, columns=4):
    rows = (len(words) + columns - 1) // columns
    lines = []
    for r in range(rows):
        cells = []
        for c in range(columns):
            i = c * rows + r
            if i < len(words):
                cells.append("%2d %-9s" % (i + 1, words[i]))
        lines.append("   " + "   ".join(cells).rstrip())
    return "\n".join(lines)


def secret_text(vault, words, passphrase, shares, k, n):
    out = ["", "=" * 72, "%s VAULT: 24 words (BIP-39, English). Write them on paper or steel, in order." % vault.upper(), "=" * 72,
           word_grid(words), ""]
    out.append("   BIP-39 passphrase: " + ("SET (not shown; back it up apart from the words)" if passphrase else "none"))
    for share in shares or ():
        out += ["", share_text(vault, share, n)]
    out.append("")
    return "\n".join(out)


def share_text(vault, share, n):
    k, x, set_id = shamir.describe(share)
    return ("-- %s share %d of %d (any %d rebuild the vault; set %s). Keep each share in a different place. --\n%s\n"
            % (vault, x, n, k, set_id, word_grid(shamir.share_to_words(share))))


def write_secret_file(folder, name, text):
    path = os.path.join(folder, name)
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0)
    try:
        fd = os.open(path, flags, 0o600)
    except FileExistsError:
        raise WalletError(path + " already exists; refusing to overwrite a backup") from None
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(text)
    sys.stderr.write("WROTE SECRET " + path + " (mode 0600; FAT/exFAT sticks ignore modes). Keep that medium offline.\n")


def show_secrets(args, src, vault, words, passphrase, shares, k, n):
    text = secret_text(vault, words, passphrase, shares, k, n)
    if args.secret_out:
        write_secret_file(args.secret_out, "%s-words.txt" % vault, secret_text(vault, words, passphrase, None, k, n))
        for share in shares or ():
            write_secret_file(args.secret_out, "%s-share-%d-of-%d.txt" % (vault, shamir.describe(share)[1], n), share_text(vault, share, n))
    interactive = src.interactive and sys.stdout.isatty()
    while True:
        sys.stdout.write(text + "\n")
        sys.stdout.flush()
        if not interactive:
            return
        src.ask("Written down? Press Enter, and the screen is cleared. ")
        sys.stdout.write(CLEAR)
        sys.stdout.flush()
        positions = sorted(secrets.SystemRandom().sample(range(24), 3))
        ok = True
        for p in positions:
            typed = bip39.normalize_words(src.ask("To check your copy, word %d: " % (p + 1)))
            if len(typed) != 1 or not (typed[0] == words[p] or (len(typed[0]) == 4 and words[p].startswith(typed[0]))):
                ok = False
        if ok:
            sys.stdout.write("Your copy matches. Next.\n")
            return
        sys.stdout.write("That does not match your copy. The words are shown again.\n")


# ---------- public output ----------
def write_public(path, text, force):
    if os.path.exists(path) and not force:
        raise WalletError(path + " exists; move it away or add --force")
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


def summary(m):
    lines = []
    for w in m["wallets"]:
        lines.append("  %-9s %-10s %-8s %s" % (w["vault"], w["role"], w["chain"], w["address"]))
    return "\n".join(lines)


def parse_shares(text):
    m = re.fullmatch(r"(\d+)-of-(\d+)", text or "")
    if not m:
        raise WalletError("--shares is k-of-n, such as 2-of-3")
    k, n = int(m.group(1)), int(m.group(2))
    if not 2 <= k <= n <= 15:
        raise WalletError("--shares needs 2 <= k <= n <= 15")
    return k, n


def vaults_of(args):
    return [args.vault] if args.vault else list(manifest.VAULTS)


def prefixes_of(args):
    return [manifest.check_prefix(p) for p in (args.prefix or [])]


# ---------- commands ----------
def cmd_make(args):
    k, n = parse_shares(args.shares) if args.shares else (0, 0)
    prefixes = prefixes_of(args)
    made = manifest.check_date(args.date) if args.date else manifest.today()
    if args.dice and args.words_from_stdin:
        raise WalletError("--dice is for new words; with --words-from-stdin the words are given")
    preflight(args, prints_secrets=True)
    out_dir = args.out or "."
    if not os.path.isdir(out_dir):
        raise WalletError("--out must name an existing folder")
    public_path = os.path.join(out_dir, PUBLIC_NAME)
    genesis_path = os.path.join(out_dir, GENESIS_NAME)
    for p in (public_path, genesis_path):
        if os.path.exists(p) and not args.force:
            raise WalletError(p + " exists; move it away or add --force")
    src = SecretInput(args.words_from_stdin)
    wallets = []
    for vault in vaults_of(args):
        label = vault.capitalize()
        if args.words_from_stdin:
            words = ask_words(src, label)
            entropy = bytearray(bip39.words_to_entropy(words))
        else:
            entropy = new_entropy(ask_dice(src) if args.dice else None)
            words = bip39.entropy_to_words(entropy)
        if len(words) != 24:
            raise WalletError("a vault has 24 words (256 bits)")
        passphrase = ask_passphrase(src, label, confirm=True) if args.passphrase else ""
        shares = shamir.split(entropy, k, n) if k else None
        wipe(entropy)
        seed = bytearray(bip39.words_to_seed(words, passphrase))
        wallets += manifest.vault_wallets(seed, vault, made, prefixes)
        wipe(seed)
        if manifest.shared_keys(wallets):
            raise WalletError("the two vaults give the same keys: each vault needs its own words")
        show_secrets(args, src, vault, words, passphrase, shares, k, n)
        del words, passphrase, shares, seed, entropy
        gc.collect()
    m = manifest.build(made, wallets)
    write_public(public_path, manifest.dumps(m), args.force)
    lines = ["", "Public manifest: " + public_path + " (the only file for the VPS)"]
    if not args.vault:
        g = manifest.genesis(m, manifest.check_prefix(args.genesis_prefix))
        write_public(genesis_path, manifest.dumps(g), args.force)
        lines.append("Genesis allocations: " + genesis_path)
    sys.stdout.write("\n".join(lines) + "\n" + summary(m) + "\n")
    return 0


def cmd_show_public(args):
    preflight(args, prints_secrets=False)
    check = None
    prefixes = prefixes_of(args)
    if args.check:
        check = manifest.load(args.check)
        made = args.date or check.get("made")
        for w in check.get("wallets", []):
            if w.get("chain") == "cosmos":
                hrp = str(w.get("address", "")).rpartition("1")[0]
                if hrp and hrp not in prefixes:
                    prefixes.append(hrp)
    else:
        made = args.date or manifest.today()
    made = manifest.check_date(made)
    src = SecretInput(args.words_from_stdin)
    wallets = []
    for vault in vaults_of(args):
        label = vault.capitalize()
        words = ask_shares(src, label) if args.from_shares else ask_words(src, label)
        passphrase = ask_passphrase(src, label, confirm=False) if args.passphrase else ""
        seed = bytearray(bip39.words_to_seed(words, passphrase))
        wallets += manifest.vault_wallets(seed, vault, made, prefixes)
        wipe(seed)
        del words, passphrase, seed
        gc.collect()
    m = manifest.build(made, wallets)
    if check is None:
        text = manifest.dumps(m)
        if args.out:
            write_public(args.out, text, args.force)
            sys.stdout.write("Wrote " + args.out + "\n" + summary(m) + "\n")
        else:
            sys.stdout.write(text)
        return 0
    rebuilt = {(w["vault"], w["role"], w["chain"], w["address"]): w for w in m["wallets"]}
    mismatches = 0
    for w in check.get("wallets", []):
        if w.get("vault") not in vaults_of(args):
            continue
        key = (w.get("vault"), w.get("role"), w.get("chain"), w.get("address"))
        same = rebuilt.get(key) == w
        mismatches += 0 if same else 1
        sys.stdout.write("%s  %s/%s on %s: %s\n" % ("match   " if same else "MISMATCH", key[0], key[1], key[2], key[3]))
    listed = {(w.get("vault"), w.get("role"), w.get("chain"), w.get("address")) for w in check.get("wallets", [])}
    for key in rebuilt:
        if key not in listed:
            mismatches += 1
            sys.stdout.write("MISSING   %s/%s on %s: %s (not in %s)\n" % (key[0], key[1], key[2], key[3], args.check))
    if mismatches:
        sys.stdout.write("These words do NOT rebuild %s (%d differences). Wrong words, passphrase, or order?\n" % (args.check, mismatches))
        return 1
    sys.stdout.write("The backup rebuilds every listed wallet of %s exactly.\n" % args.check)
    return 0


def cmd_split(args):
    k, n = parse_shares(args.shares or "2-of-3")
    preflight(args, prints_secrets=True)
    src = SecretInput(args.words_from_stdin)
    label = (args.vault or "vault").capitalize()
    words = ask_words(src, label)
    if len(words) != 24:
        raise WalletError("only 24-word vaults are split here")
    entropy = bytearray(bip39.words_to_entropy(words))
    shares = shamir.split(entropy, k, n)
    wipe(entropy)
    vault = args.vault or "vault"
    text = ["", "%d shares of the %s words, any %d rebuild them. Keep each in a different place." % (n, vault, k)]
    for share in shares:
        text += ["", share_text(vault, share, n)]
        if args.secret_out:
            write_secret_file(args.secret_out, "%s-share-%d-of-%d.txt" % (vault, shamir.describe(share)[1], n), share_text(vault, share, n))
    sys.stdout.write("\n".join(text) + "\n\n")
    return 0


def cmd_combine(args):
    preflight(args, prints_secrets=True)
    src = SecretInput(args.words_from_stdin)
    label = (args.vault or "vault").capitalize()
    words = ask_shares(src, label)
    sys.stdout.write("\n%s: the 24 words rebuilt from the shares\n%s\n\n" % (label, word_grid(words)))
    if args.secret_out:
        write_secret_file(args.secret_out, "%s-words.txt" % (args.vault or "vault"), word_grid(words) + "\n")
    return 0


def _load_verified(paths, quiet=False, expected=None):
    loaded, digests = [], []
    ok = True
    for path in paths:
        m, raw = manifest.read_public(path)
        digest = hashlib.sha256(raw).hexdigest()
        if expected and digest != expected:
            sys.stderr.write("Refused: the file differs from the expected SHA-256.\n")
            return [], False, []
        digests.append(digest)
        try:
            results = manifest.verify(m)
        except (ManifestError, ValueError) as e:
            raise WalletError(str(e)) from None
        for label, good, reason in results:
            ok = ok and good
            if not quiet or not good:
                sys.stdout.write("%s  %s  %s\n" % ("ok  " if good else "FAIL", label, reason))
        loaded.append(m)
    return loaded, ok, digests


def cmd_verify(args):
    expected = args.expected_sha256
    if expected and (len(expected) != 1 or len(args.manifest) != 1 or not re.fullmatch(r"[a-fA-F0-9]{64}", expected[0])):
        raise WalletError("provide one manifest and one expected SHA-256 of 64 hex digits")
    loaded, ok, digests = _load_verified(args.manifest, expected=expected[0].lower() if expected else None)
    if not loaded:
        return 1
    for number, (m, digest) in enumerate(zip(loaded, digests), start=1):
        have = {(w["vault"], w["role"], w["chain"]) for w in m["wallets"]}
        missing = ["%s/%s on %s" % (v, r, c) for v, roles in manifest.VAULTS.items() for r, _ in roles
                   for c in manifest.ROLE_CHAINS[r] if (v, r, c) not in have]
        sys.stdout.write("File %d: %d wallets, made %s; %s.\n" % (number, len(m["wallets"]), m["made"],
                         "every role on every chain" if not missing else "not listed: " + ", ".join(missing)))
        sys.stdout.write("  SHA-256 %s\n" % digest)
    sys.stdout.write("Expected SHA-256 matches.\n" if expected else "No independent SHA-256 supplied.\n")
    sys.stdout.write("Treasury custody requires independent evidence.\n")
    sys.stdout.write(("All proofs verify.\n" if ok else "Some entries do NOT verify.\n"))
    return 0 if ok else 1


def cmd_merge(args):
    loaded, ok, _ = _load_verified(args.manifest, quiet=True)
    if not ok:
        raise WalletError("a manifest does not verify; run verify on it")
    try:
        m = manifest.merge(loaded)
    except ManifestError as e:
        raise WalletError(str(e)) from None
    write_public(args.out, manifest.dumps(m), args.force)
    sys.stdout.write("Wrote " + args.out + "\n" + summary(m) + "\n")
    return 0


def cmd_genesis(args):
    loaded, ok, _ = _load_verified(args.manifest, quiet=True)
    if not ok:
        raise WalletError("a manifest does not verify; run verify on it")
    try:
        if not args.treasury_holder and not args.single_key_treasury:
            raise WalletError("name the treasury's holder at genesis (--treasury-holder: the timelock contract or a "
                              "multisig), or say --single-key-treasury for a draft that must not be launched")
        g = manifest.genesis(manifest.merge(loaded), args.prefix, args.treasury_holder, args.genesis_time)
    except ManifestError as e:
        raise WalletError(str(e)) from None
    if args.treasury_holder:
        sys.stderr.write("Treasury custody is unverified. Confirm the holder and control policy independently.\n")
    text = manifest.dumps(g)
    if args.out:
        write_public(args.out, text, args.force)
        sys.stdout.write("Wrote " + args.out + "\n")
    else:
        sys.stdout.write(text)
    return 0


def cmd_selftest(_args):
    return 0 if selftest.run(sys.stdout) else 1


# ---------- the command line ----------
def build_parser():
    p = argparse.ArgumentParser(prog="wallets.py", description=__doc__.split("\n\n")[0],
                                formatter_class=argparse.RawDescriptionHelpFormatter,
                                epilog="Every command that touches secrets refuses to run on the game server or with the network up.")
    sub = p.add_subparsers(dest="command", metavar="command")
    sub.required = True

    def secret_flags(sp, vault_help):
        sp.add_argument("--vault", choices=list(manifest.VAULTS), help=vault_help)
        sp.add_argument("--words-from-stdin", action="store_true",
                        help="read every secret answer (words, shares, passphrase) as one line of standard input; for tests")
        sp.add_argument("--online-ok", action="store_true", help="skip the offline check (tests with throwaway words only)")

    mk = sub.add_parser("make", help="make new vaults (both, or --vault); print the words once; write the public files",
                        description="Make the vaults. Secrets are printed once; only " + PUBLIC_NAME + " and " + GENESIS_NAME + " are written, unless --secret-out.")
    secret_flags(mk, "make only this vault (default: both, which also writes " + GENESIS_NAME + ")")
    mk.add_argument("--out", metavar="DIR", help="folder for the public files (default: here)")
    mk.add_argument("--date", metavar="YYYY-MM-DD", help="the date in the signed statements (default: today, UTC)")
    mk.add_argument("--prefix", action="append", metavar="HRP", help="also list Cosmos addresses with this bech32 prefix (repeatable)")
    mk.add_argument("--genesis-prefix", default="cosmos", metavar="HRP", help="bech32 prefix of the app-chain, for " + GENESIS_NAME)
    mk.add_argument("--dice", action="store_true", help="also mix in dice rolls you type (hidden)")
    mk.add_argument("--passphrase", action="store_true", help="ask for a BIP-39 passphrase per vault (hidden, never stored)")
    mk.add_argument("--shares", metavar="K-of-N", help="also print Shamir shares, e.g. 2-of-3")
    mk.add_argument("--secret-out", metavar="DIR", help="also write the words and shares to this folder (removable media), mode 0600")
    mk.add_argument("--allow-pipe", action="store_true", help="print secrets even when standard output is not a terminal")
    mk.add_argument("--force", action="store_true", help="overwrite existing public files")
    mk.set_defaults(func=cmd_make)

    sp = sub.add_parser("show-public", help="rebuild the public manifest from words or shares; --check compares with a manifest")
    secret_flags(sp, "rebuild only this vault (default: both)")
    sp.add_argument("--from-shares", action="store_true", help="type Shamir shares instead of the 24 words")
    sp.add_argument("--passphrase", action="store_true", help="the vaults have a BIP-39 passphrase")
    sp.add_argument("--date", metavar="YYYY-MM-DD", help="the statements' date (default: the --check manifest's, or today)")
    sp.add_argument("--prefix", action="append", metavar="HRP", help="also list Cosmos addresses with this prefix")
    sp.add_argument("--check", metavar="MANIFEST", help="compare with this public manifest and say whether the backup rebuilds it")
    sp.add_argument("--out", metavar="FILE", help="write the manifest here (default: print it)")
    sp.add_argument("--force", action="store_true")
    sp.set_defaults(func=cmd_show_public, allow_pipe=True, secret_out=None)

    sl = sub.add_parser("split", help="Shamir shares of existing 24 words")
    secret_flags(sl, "name the vault on the shares")
    sl.add_argument("--shares", metavar="K-of-N", default="2-of-3")
    sl.add_argument("--secret-out", metavar="DIR")
    sl.add_argument("--allow-pipe", action="store_true")
    sl.set_defaults(func=cmd_split)

    cb = sub.add_parser("combine", help="the 24 words from k Shamir shares")
    secret_flags(cb, "name the vault")
    cb.add_argument("--secret-out", metavar="DIR")
    cb.add_argument("--allow-pipe", action="store_true")
    cb.set_defaults(func=cmd_combine)

    vf = sub.add_parser("verify", allow_abbrev=False, help="check public manifests offline: shape, addresses, signatures (public data only)")
    vf.add_argument("manifest", nargs="+")
    vf.add_argument("--expected-sha256", action="append", metavar="HEX",
                    help="compare one exact public file to an independently supplied SHA-256")
    vf.set_defaults(func=cmd_verify)

    mg = sub.add_parser("merge", help="one public manifest from several of the same date")
    mg.add_argument("manifest", nargs="+")
    mg.add_argument("--out", required=True, metavar="FILE")
    mg.add_argument("--force", action="store_true")
    mg.set_defaults(func=cmd_merge)

    gn = sub.add_parser("genesis", help="the dukát's genesis allocations from public manifests")
    gn.add_argument("manifest", nargs="+")
    gn.add_argument("--prefix", default="cosmos", metavar="HRP", help="bech32 prefix of the app-chain")
    custody = gn.add_mutually_exclusive_group()
    custody.add_argument("--treasury-holder", metavar="ADDRESS", help="the timelock contract or multisig that holds the treasury")
    gn.add_argument("--genesis-time", metavar="YYYY-MM-DDTHH:MM:SSZ", help="when the chain starts: shows how much of the team's share is open by then")
    custody.add_argument("--single-key-treasury", action="store_true", help="a draft with the treasury on the community key")
    gn.add_argument("--out", metavar="FILE")
    gn.add_argument("--force", action="store_true")
    gn.set_defaults(func=cmd_genesis)

    st = sub.add_parser("selftest", help="run the published test vectors")
    st.set_defaults(func=cmd_selftest)
    return p


def main(argv=None):
    args = build_parser().parse_args(argv)
    try:
        bip39.wordlist()  # refuse at once if the list is not the published one
        return args.func(args)
    except (WalletError, MnemonicError, ShareError, ManifestError, ChainError) as e:
        sys.stderr.write("wallets: " + str(e) + "\n")
        return 2
    except KeyboardInterrupt:
        sys.stderr.write("\nwallets: stopped; nothing more was written.\n")
        return 130
    except Exception as e:  # no message: it could hold key material
        sys.stderr.write("wallets: unexpected %s; details are withheld because they might contain secrets.\n" % type(e).__name__)
        return 3


if __name__ == "__main__":
    sys.exit(main())
