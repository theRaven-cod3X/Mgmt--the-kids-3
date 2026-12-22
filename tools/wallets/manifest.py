"""The public manifest (the only file that ever reaches the VPS) and the genesis allocations for the Cosmos app-chain.

Both hold public data only: addresses, public keys, signatures, amounts. Never an xpub, a name, a device, a
fingerprint of the seed, or anything else that would link the wallets to a person or to each other beyond what the
signed statements themselves say.
"""
import datetime
import json
import re

from . import FORMAT
from .encoding import EncodingError, bech32_payload
from .chains import CHAINS, ChainError, address_of, check_proof, cosmos_prefix_of, derive, path_for, prove, statement_for, statement_template, with_prefix

# The vaults, their roles and each role's account index. Two seeds, so the community's money and the Founder's
# never share a key.
VAULTS = {
    "community": (("treasury", 0),),
    "founder": (("fundraiser", 0), ("team", 1)),
}
ROLE_ACCOUNT = {role: a for roles in VAULTS.values() for role, a in roles}
ROLE_VAULT = {role: v for v, roles in VAULTS.items() for role, _ in roles}
# Treasury and fundraiser: one address on every major chain. The team's dukát pool lives on the Cosmos app-chain
# only.
ROLE_CHAINS = {
    "treasury": CHAINS,
    "fundraiser": CHAINS,
    "team": ("cosmos",),
}
WALLET_KEYS = ("vault", "role", "chain", "address", "path", "publicKey", "proof")
TOP_KEYS = ("format", "made", "statement", "wallets")
PREFIX_RE = re.compile(r"^[a-z][a-z0-9]{0,82}$")

# The dukát at genesis, as public/economy.js GENESIS says (test/wallets.test.js checks they agree).
DENOM = "udukat"
SUPPLY = 11_666_667 * 10 ** 6
SHARES = (("treasury", 8000), ("team", 2000))  # basis points
# The team's calendar, as public/economy.js PLAN says: the seed opens from OPENS to TURNS, the rest from TURNS to ENDS.
OPENS = "2026-12-25T00:00:00Z"
TURNS = "2027-04-25T00:00:00Z"  # the founding term begins (Charter)
ENDS = "2030-04-25T00:00:00Z"  # the handover
SEED_PACE = 49  # percent of the supply the seed's pace would open from OPENS to ENDS
DAY = 86_400


class ManifestError(ValueError):
    pass


def check_prefix(prefix):
    if not PREFIX_RE.match(prefix):
        raise ManifestError("a bech32 prefix is lower-case letters and digits, starting with a letter")
    return prefix


def check_date(text):
    if not isinstance(text, str) or not re.match(r"^\d{4}-\d{2}-\d{2}$", text):
        raise ManifestError("a date is YYYY-MM-DD")
    try:
        datetime.date.fromisoformat(text)
    except ValueError:
        raise ManifestError("no such date") from None
    return text


def today():
    return datetime.datetime.now(datetime.timezone.utc).date().isoformat()


def vault_wallets(seed, vault, made, prefixes=()):
    """The public entries for one vault, from its 64-byte BIP-39 seed. Every derived private key is wiped after use."""
    template = statement_template(made)
    extra = [p for p in dict.fromkeys(prefixes) if p != "cosmos"]
    out = []
    for role, account in VAULTS[vault]:
        cache = {}
        for chain in ROLE_CHAINS[role]:
            path = path_for(chain, account)
            key = cache.get(path)  # ethereum and bnb share one key; each signs its own statement
            if key is None:
                key = cache[path] = derive(seed, chain, account)
            addresses = [address_of(chain, key.public)]
            if chain == "cosmos":
                addresses += [with_prefix(addresses[0], p) for p in extra]
            for address in addresses:
                message = statement_for(template, vault, role, chain, address)
                out.append({
                    "vault": vault, "role": role, "chain": chain, "address": address, "path": path,
                    "publicKey": _b64(key.public), "proof": prove(key, address, message),
                })
        for key in cache.values():
            key.wipe()
    return out


def build(made, wallets):
    return {"format": FORMAT, "made": made, "statement": statement_template(made), "wallets": wallets}


def dumps(obj):
    return json.dumps(obj, indent=2, ensure_ascii=False) + "\n"


def _b64(data):
    import base64
    return base64.b64encode(bytes(data)).decode("ascii")


def verify(manifest):
    """[(label, ok, reason)] for every wallet, after checking the whole file's shape. Raises on a malformed file."""
    import base64
    if not isinstance(manifest, dict):
        raise ManifestError("the manifest is a JSON object")
    if tuple(sorted(manifest)) != tuple(sorted(TOP_KEYS)):
        raise ManifestError("the manifest has exactly the fields " + ", ".join(TOP_KEYS) + " (nothing else may be published)")
    if manifest["format"] != FORMAT:
        raise ManifestError("unknown format")
    made = check_date(manifest["made"])
    template = statement_template(made)
    if manifest["statement"] != template:
        raise ManifestError("the statement is not the one this format signs")
    wallets = manifest["wallets"]
    if not isinstance(wallets, list) or not wallets:
        raise ManifestError("no wallets")
    results, seen = [], set()
    # One key, one role: the community's money and the Founder's never share a key, nor do two roles.
    owners = {}
    for w in wallets:
        if isinstance(w, dict):
            owners.setdefault(_key_id(w), set()).add((w.get("vault"), w.get("role")))
    for i, w in enumerate(wallets):
        label = "#%d" % (i + 1)
        try:
            if not isinstance(w, dict) or tuple(sorted(w)) != tuple(sorted(WALLET_KEYS)):
                raise ManifestError("a wallet has exactly the fields " + ", ".join(WALLET_KEYS))
            vault, role, chain, address = w["vault"], w["role"], w["chain"], w["address"]
            if vault not in VAULTS or ROLE_VAULT.get(role) != vault:
                raise ManifestError("unknown vault or role")
            if chain not in ROLE_CHAINS[role]:
                raise ManifestError("this role has no wallet on that chain")
            label = "%s/%s on %s" % (vault, role, chain)
            if not isinstance(address, str) or (vault, role, chain, address) in seen:
                raise ManifestError("listed twice")
            seen.add((vault, role, chain, address))
            if len(owners[_key_id(w)]) > 1:
                raise ManifestError("this key is listed under more than one vault or role")
            if w["path"] != path_for(chain, ROLE_ACCOUNT[role]):
                raise ManifestError("not the path this role uses")
            public = base64.b64decode(w["publicKey"], validate=True)
            prefix = cosmos_prefix_of(address) if chain == "cosmos" else "cosmos"
            if address_of(chain, public, prefix) != address:
                raise ManifestError("the address does not belong to the public key")
            proof = w["proof"]
            if chain in ("bitcoin", "tron"):
                if proof is not None:
                    raise ManifestError("this format has no proof for this chain")
            elif not check_proof(chain, address, public, statement_for(template, vault, role, chain, address), proof):
                raise ManifestError("the proof does not verify")
            results.append((label + ": " + address, True, "ok" if proof else "ok (address only; no proof on this chain)"))
        except (ManifestError, ChainError, ValueError, TypeError, KeyError) as e:
            results.append((label, False, str(e) if isinstance(e, (ManifestError, ChainError)) else "malformed"))
    return results


def _key_id(w):
    """Which key an entry names: its public key (the same on ethereum and bnb, and under every Cosmos prefix)."""
    return str(w.get("publicKey"))


def shared_keys(wallets):
    """Keys that appear under more than one (vault, role): never allowed."""
    owners = {}
    for w in wallets:
        owners.setdefault(_key_id(w), set()).add((w["vault"], w["role"]))
    return [k for k, v in owners.items() if len(v) > 1]


def read_public(path):
    """Keep the original bytes with the parsed copy so a check never reopens the file."""
    try:
        with open(path, "rb") as f:
            raw = f.read()
        return json.loads(raw.decode("utf-8")), raw
    except (OSError, ValueError):
        raise ManifestError("cannot read the public manifest as JSON") from None


def load(path):
    return read_public(path)[0]


def merge(manifests):
    """One manifest from several of the same date (e.g. one per vault); the same entry twice is kept once."""
    made = {m["made"] for m in manifests}
    if len(made) != 1:
        raise ManifestError("these manifests were made on different dates; rebuild them together with show-public --date")
    out, seen = [], set()
    for m in manifests:
        for w in m["wallets"]:
            key = (w["vault"], w["role"], w["chain"], w["address"])
            if key not in seen:
                seen.add(key)
                out.append(w)
    return build(made.pop(), out)


# ---------- genesis ----------
def genesis_pools():
    """Each pool's udukat at genesis; any rounding remainder goes to the treasury (as public/economy.js does)."""
    total = sum(bp for _, bp in SHARES)
    if total != 10_000:
        raise ManifestError("the shares do not add up to 100%")
    pools = {name: SUPPLY * bp // 10_000 for name, bp in SHARES}
    pools["treasury"] += SUPPLY - sum(pools.values())
    return pools


def _unix(iso):
    return int(datetime.datetime.strptime(iso, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=datetime.timezone.utc).timestamp())


def check_holder(address, prefix):
    """Require a canonical account or contract address. Its length cannot establish custody."""
    try:
        hrp, data = bech32_payload(address)
    except EncodingError:
        raise ManifestError("the treasury holder is not a bech32 address") from None
    if hrp != prefix:
        raise ManifestError("the treasury holder's address must start with " + prefix + "1")
    if len(data) not in (20, 32):
        raise ManifestError("the treasury holder is neither an account nor a contract address")
    return address.lower()


def team_steps():
    """The two steps of the team's calendar: (start, end, udukat). Each opens in equal whole days."""
    team = genesis_pools()["team"]
    days = lambda a, b: (_unix(b) - _unix(a)) // DAY
    seed = SUPPLY * SEED_PACE // 100 * days(OPENS, TURNS) // days(OPENS, ENDS)
    return ((OPENS, TURNS, seed), (TURNS, ENDS, team - seed))


def team_opened(at):
    """How much of the team's share is open at a unix time (teamOpened in public/economy.js counts the same way)."""
    total = 0
    for start, end, amount in team_steps():
        first, last = _unix(start), _unix(end)
        total += amount if at >= last else 0 if at <= first else amount * ((at - first) // DAY) // ((last - first) // DAY)
    return total


def genesis(manifest, prefix="cosmos", treasury_holder=None, genesis_time=None):
    """The dukát's genesis accounts from a verified manifest: treasury (liquid, 80%) and the team's pool (20%, opened day
    by day in two steps), at addresses with the app-chain's bech32 prefix.

    treasury_holder: the timelock contract or a multisig that holds the 80% from block one, so no single key can move
    it (Claude's DAO audit, D4). Without one, the treasury goes to the community vault's own key and the file says
    so: a draft, not a genesis to launch.

    genesis_time: when the chain starts (YYYY-MM-DDTHH:MM:SSZ). The Charter's dates do not move with it: the days that
    have passed by then are already open, and openAtGenesis says how much that is, so nobody is surprised by it."""
    prefix = check_prefix(prefix)
    if treasury_holder is not None:
        treasury_holder = check_holder(treasury_holder, prefix)
    bad = [label for label, ok, _ in verify(manifest) if not ok]
    if bad:
        raise ManifestError("the manifest does not verify: " + "; ".join(bad))
    by_role = {}
    for w in manifest["wallets"]:
        if w["chain"] != "cosmos":
            continue
        account = with_prefix(w["address"], prefix)
        # Compare account bytes under one prefix, including the non-vesting fundraiser.
        if treasury_holder == account:
            raise ManifestError("the treasury holder must be independent of all listed vault accounts")
        if w["role"] in dict(SHARES):
            by_role.setdefault(w["role"], account)
    missing = [name for name, _ in SHARES if name not in by_role]
    if missing:
        raise ManifestError("the manifest has no cosmos address for: " + ", ".join(missing) + " (make both vaults)")
    pools = genesis_pools()
    allocations = []
    for name, bp in SHARES:
        vesting = None
        if name == "team":
            vesting = {"type": "periodic", "periodSeconds": str(DAY), "steps": [
                {"start": start, "end": end, "start_time": str(_unix(start)), "end_time": str(_unix(end)),
                 "days": (_unix(end) - _unix(start)) // DAY, "amount": str(amount)}
                for start, end, amount in team_steps()]}
            if genesis_time is not None:
                try:
                    at = _unix(genesis_time)
                except ValueError:
                    raise ManifestError("the genesis time is YYYY-MM-DDTHH:MM:SSZ") from None
                if at >= _unix(ENDS):
                    raise ManifestError("a genesis after the handover leaves nothing to vest")
                vesting["openAtGenesis"] = str(team_opened(at))
        allocation = {"pool": name, "vault": ROLE_VAULT[name], "address": by_role[name], "basisPoints": bp,
                      "amount": str(pools[name]), "vesting": vesting}
        if name != "treasury":
            # Vesting accounts may delegate locked coins; these never do (Claude's DAO audit, D7). The chain's
            # delegation check reads this list.
            allocation["delegation"] = "refused"
        if name == "treasury":
            if treasury_holder:
                allocation.update({"address": treasury_holder, "vaultAddress": by_role[name], "holder": "timelock-or-multisig"})
            else:
                allocation["holder"] = "single-key"
        allocations.append(allocation)
    out = {"format": "violent-night-genesis/v1", "made": manifest["made"], "denom": DENOM, "supply": str(SUPPLY),
           "allocations": allocations,
           # x/mint moves inflation between a floor and a ceiling by itself; the Charter sets one number, 0% in the
           # founding term (the treasury pays the validators), so both are fixed to it (Claude's DAO audit, D3).
           # Only the timelock may change them, within 0% to 5%.
           "mint": {"inflation_min": "0.000000000000000000", "inflation_max": "0.000000000000000000", "inflation_rate_change": "0.000000000000000000"}}
    if not treasury_holder:
        out["warning"] = ("A draft: the treasury (80%) sits on one key. Before launch, run genesis again with "
                          "--treasury-holder (the timelock contract or a multisig of different people).")
    return out
