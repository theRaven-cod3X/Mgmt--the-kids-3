# The wallets: two offline vaults, one public manifest

**18+ · Your crypto wallet, your funds, your fun.** A game profile can stay entirely local. Start with the [public verification exercise](../tools/wallets/README.md) before considering custody. [Testnet setup](TESTNET.md) uses separate accounts. [DAO review](../meta/analysis/DAO-REVIEW.md) tracks the unresolved custody decisions. [Back to the project guide](README.md).

The web manifest accepts Cosmos accounts with the Cosmos or dukat prefix. If both appear for the same role, the key must match. The publication gate checks a fixed statement and field set, role paths, unique network slots, Gregorian dates, key/address correspondence and the required non-empty proofs. The server verifies Bitcoin and Tron address derivation without asserting proof of ownership. The historical format identifier and signed message stay unchanged.

*The design and the key ceremony for the community's and the Founder's wallets. The tool is `tools/wallets/` (Python 3.9+, standard library only, no network); `test/wallets.test.js` proves it against the published vectors and against the repository's own JavaScript. Nothing here is financial or legal advice.*

## The rule

Vault private keys exist only on an offline machine and on paper or steel. The VPS gets only the public vault manifest, `wallets-public.json`, with addresses, public keys and signatures. Keep identifying details, secrets and xpubs out of it.

## Threat model

| Asset | Where it lives | What would take it |
|---|---|---|
| Community seed (public treasury reference and drafts only) | Paper/steel shares in three places; RAM of the offline machine during the ceremony | Theft of 2 of 3 shares; malware on the ceremony machine; a weak RNG |
| Founder seed (fundraiser; team: the locked 20%) | The same, kept apart from the community's | The same |
| Public manifest | The VPS, the website, anyone's copy | Nothing to steal. An attacker who owns the VPS can *replace* the addresses shown to donors: that is what the fingerprint in the repository is for (below) |
| The game's chain operator key (`CHAIN_OPERATOR_KEY_FILE`) | The VPS, hot | A VPS compromise. So it is **never a vault key** |

- **The VPS is internet-facing** and assumed compromisable. It holds only public vault data. A Cosmos, Ethereum, BNB or Solana entry carries a signature over the vault, role, chain, address and date. Bitcoin and Tron entries carry no signature and can establish only that the public key matches the address. It does **not** show who published the address: anyone can make a key and sign the same statement, so a swapped entry with the attacker's own proof verifies too. What anchors the file is its **fingerprint in the repository**: `WALLETS_SHA256` in `public/config.js`, the SHA-256 of the file's exact bytes. The server publishes the file only when it matches (`server/wallets.js`), `/api/dao/wallets` says the fingerprint, and anyone can compare it with GitHub. A change on the server alone is never shown; a change in the repository needs a commit that the server's deploy accepts (signed, see `deploy/HOSTINGER.md`). Cosmos, Ethereum, BNB and Solana entries without a proof are refused.
- **The operator key** is a separate hot key with a fee balance only. During the founding term the cw4 contract's admin (`DAO_FOUNDER_ADDRESS`) grants it one narrow authz permission (`update_members` on that contract, through `MsgExec`), revocable at any time. Give the admin a dedicated key independent of the five vault roles and fund the operator with fees only.
- **The ceremony machine** is the weak point. Use an offline machine or, better, a live system booted from USB with no network and no swap (Tails, or any Debian live image), so nothing persists after power-off.
- **Randomness** comes from `secrets.token_bytes` (the kernel's `getrandom`). `--dice` XORs in SHA-256 of dice rolls you type: XOR with independent input can only add entropy, so a backdoored RNG alone no longer decides the keys. 100 rolls of a fair d6 carry about 258 bits.
- **Side channels.** The elliptic-curve code is pure Python and not constant-time. Acceptable only because nobody else can time an offline machine; never import it into a network service.
- **Supply chain.** No third-party code: about 2,200 lines of Python, docstrings included, that you can read. The BIP-39 word list is checked against its published SHA-256 (`2f5eed53…24dbda`) at every start; `selftest` runs the published vectors on the machine itself before you trust it.

## Two vaults

| Vault | Account | Role | Chains | Purpose |
|---|---:|---|---|---|
| `community` | 0 | `treasury` | cosmos, ethereum, bnb, solana, bitcoin, tron | Treasury reference for the draft. The 80% launch allocation requires an independently checked timelock or multisig from block one. Only the Assembly can authorize spending. |
| `founder` | 0 | `fundraiser` | cosmos, ethereum, bnb, solana, bitcoin, tron | Donations to the Founder |
| `founder` | 1 | `team` | cosmos | 20%: the project's running costs, opened day by day |

**A manifest made before 22 December 2026** lists `grab`, `take` and `give`. The tool and the server now refuse it whole. The words stay good: rebuild it from them with `show-public`. The `team` key is the one `grab` had (account 1); accounts 2 and 3 are no longer used.

The community and Founder use separate BIP-39 seeds and backups. Losing either one must leave the other recoverable. Both stay separate from the independent holder of the launch treasury. `verify` refuses a manifest in which one key appears under two roles, and `make` refuses the same words for both vaults.

## Paths (what each wallet app shows for the same words)

| Chain | App | Path, account *a* | Address |
|---|---|---|---|
| cosmos | Keplr (and any Cosmos SDK chain with coin type 118) | `m/44'/118'/0'/0/a` | bech32 `cosmos1…`; `--prefix dukat` lists the same key with the app-chain's prefix |
| ethereum, bnb | MetaMask | `m/44'/60'/0'/0/a` | EIP-55; the same address on Polygon, Arbitrum, Base, Optimism and Avalanche C-chain |
| solana | Phantom | `m/44'/501'/a'/0'` (SLIP-0010, hardened only) | base58 of the Ed25519 key |
| bitcoin | any BIP-84 wallet | `m/84'/0'/a'/0/0` | `bc1q…` (P2WPKH) |
| tron | TronLink | `m/44'/195'/0'/0/a` | base58check, `0x41` + Keccak tail |

In Keplr and MetaMask, account *a* is the *a*-th account (address index). Apps differ, Solana most of all: before you move anything, check that the app or hardware wallet shows exactly the address in the manifest.

## The ceremony

*The same steps as scripts, with a checked kit for the offline machine: [tools/offline/README.md](../tools/offline/README.md).*

1. **Prepare.** Take `tools/wallets/` from a commit you know (`git log -1`), on a stick. Boot the offline machine or live USB; check there is no network (`ip link`). The tool checks too: it refuses while any interface other than `lo` is up, and while it can reach one of four public DNS servers. That is a guard rail, not proof: a live system with no network hardware is better. Check the list: `sha256sum tools/wallets/bip39-english.txt` must print `2f5eed53a4727b4bf8880d8f3f199efc90e58503646d9ff8eff3a2ed3b24dbda`.
2. **Self-test.** `python3 -I tools/wallets/wallets.py selftest` must end with `11 of 11 vector groups pass`.
3. **Make.** With a second, empty stick for the public files mounted at, say, `/media/public`:
   ```
   python3 -I tools/wallets/wallets.py make --dice --shares 2-of-3 --prefix dukat --out /media/public
   ```
   Add `--passphrase` for a BIP-39 passphrase (a 25th word): it changes every address, is never echoed or stored, and is **not** in the shares. Back it up apart from them or do not use it.
   For each vault the tool shows the 24 words and three shares once, waits for Enter, clears the screen and scrollback, then asks for three random words to check your copy.
4. **Write.** Words in order, in ink, then on steel if you want fire resistance. Each share (28 words, with its own checksum and a set id) on its own card. Label neutrally: no "treasury", no project name, no amounts.
5. **Test the restore** before anything is funded, from the paper, not from memory:
   ```
   python3 -I tools/wallets/wallets.py show-public --check /media/public/wallets-public.json
   python3 -I tools/wallets/wallets.py show-public --from-shares --check /media/public/wallets-public.json
   ```
   The second takes two shares per vault. Both must say *rebuilds every listed wallet exactly*. Deterministic signatures (RFC 6979, Ed25519) make the rebuilt manifest byte-identical.
6. **Wipe.** Power off (a live system forgets everything). If you used `--secret-out DIR`, that medium now holds both vaults: treat it as one more backup in a safe, or `shred` it. FAT and exFAT sticks ignore file modes.
7. **Store.** Shares of each vault in three different places (e.g. a home safe, a bank box, a trusted person), founder and community in separate envelopes. Any one place lost or robbed costs nothing. Once the shares are tested, keep the full 24 words in at most one of those places, or not at all; never a full copy together with a share.
8. **Publish.** Run [both public readers with the independently approved fingerprint](../tools/wallets/README.md#match-an-independent-fingerprint). Confirm the intended roles and custody separately. Keep `WALLETS_SHA256` empty until those checks pass. Use a separately signed and adopted release for the pin. Check the reviewed file with `--require-pin` before installation. Follow [Verified setup](../deploy/HOSTINGER.md#verified-setup) before running repository code on the VPS, including reruns. After review and approval, install the public manifest from the verified checkout.
   ```
   sudo python3 deploy/setup.py --config deploy/hosting.json --wallets /root/wallets-public.json
   ```
   `verify` runs fine on the VPS (public data only); every command that touches secrets refuses there (`/etc/game` or the Hostinger host name) and refuses with the network up unless `--online-ok`, which is meant for tests with throwaway words.

To spend later, restore the words into a hardware wallet and sign there; never type them into a browser extension on an online computer.

## The public manifest

```json
{ "format": "violent-night-wallets/v1", "made": "YYYY-MM-DD",
  "statement": "Game of Life DAO wallets, made YYYY-MM-DD. <vault>/<role> on <chain>: <address>. Public addresses only; the keys stay offline.",
  "wallets": [ { "vault": "community", "role": "treasury", "chain": "cosmos", "address": "cosmos1…",
                 "path": "m/44'/118'/0'/0/0", "publicKey": "<base64>", "proof": "<base64>" } ] }
```

Each entry signs the statement with its placeholders filled in:

| Chain | Proof | Checked by |
|---|---|---|
| ethereum, bnb | EIP-191 `personal_sign`, `0x` + r ‖ s ‖ v (27/28), low s | `server/eth.js` `verifyEthSignature`; any EVM tool |
| cosmos | ADR-036 sign doc (as `adr036SignDoc` in `server/dao.js`), ECDSA over its SHA-256, 64-byte r ‖ s, low s, base64 | `server/dao.js` `verifyWalletSignature`; Keplr's `verifyArbitrary` |
| solana | Ed25519 over the UTF-8 statement, base64 | any Ed25519 library |
| bitcoin, tron | `null` (address only; BIP-322 and TIP-191 are not done here) | the address is derived from `publicKey` |

An EIP-191 or ADR-036 signature can never be replayed as a transaction (the prefix, and a sign doc with no chain id, fee or account). The manifest's fields are fixed: `verify` refuses any extra field, so nothing (an xpub, a name, a device) can slip in.

To re-make one vault later (rotation): `make --vault founder`, then rebuild one manifest for both with `show-public --date YYYY-MM-DD` from both vaults' words, or `merge` two manifests of the same date.

## Genesis allocations

`make` (both vaults) also writes `genesis-allocations.json` as a **draft** (it says so in `warning`: the treasury is on the community key). Prepare a candidate allocation with `wallets.py genesis wallets-public.json --prefix dukat --treasury-holder <timelock or multisig address>`: the 80% belongs to the timelock contract (or a multisig of different people) from block one, and the community vault's own address is only recorded (`vaultAddress`). Without `--treasury-holder` the command refuses, unless `--single-key-treasury` says the file is a draft (Claude's DAO audit, D4). Amounts are exact integers in `udukat`, equal to `genesisPools()` in `public/economy.js` (a test proves it): treasury 9,333,333,600,000 liquid; team 2,333,333,400,000 in two steps, 568,378,542,670 from 2026-12-25 to 2027-04-25 (121 days) and 1,764,954,857,330 from there to 2030-04-25 (1,096 days).

`vesting` is written as `periodic`, with each step's days and amount. In the SDK that is a `PeriodicVestingAccount` with one period a day; the program that builds the real genesis must spread each step over its days, round down as `teamOpened()` in `public/economy.js` does, and give the last day of the step what is left. A single continuous vesting account cannot carry two speeds. The dates are fixed. With `--genesis-time` the file also says how much is open when the chain starts (`openAtGenesis`).

## The founding-term custody risk

A single-key draft leaves 80% of supply under one person’s control. Splitting a backup into shares improves recovery. It cannot enforce an Assembly vote. **Never launch the draft.**

1. Select the reviewed timelock or an independently controlled multisig at genesis. Check its chain, authority, threshold, recovery process, authorized changes and enforcement of the Assembly’s seven-day spend delay. A multisig by itself cannot guarantee a vote.
2. The allocation tool rejects a holder matching any of the five roles listed in the public Cosmos manifest, including the fundraiser and alternate prefixes. It also rejects combining a draft request with an explicit holder. An unlisted individual account can still have the same format as a multisig. The operator and an independent reviewer must verify custody from chain records. Stop if that evidence is missing.
3. For an authorized trial, compare the [Neutron timelock and vesting evidence](NEUTRON.md) with the [open custody decisions](../meta/analysis/DAO-REVIEW.md). The [bridge plan](BRIDGE.md) needs separate controls for every route.

## Privacy

- The files name no person. The manifest deliberately links the addresses to the project, not to anyone's identity; keep it that way.
- **No xpub is ever written.** An xpub would link every past and future address of an account; with BIP-32's non-hardened last levels, an xpub plus any one child private key also yields the parent private key.
- **One address per role and chain**, from two unrelated seeds. On-chain behaviour can still link them: never move funds directly between the vaults, and do not consolidate.
- **Funding.** Founder and operator addresses are public. Even a small fee transfer can link them to a legal identity through an exchange's KYC records or earlier transfers. Use separate, fresh project funding sources with no personal account history. If the transfer history includes a personally verified account or its origin is uncertain, assume the link can be made. Follow all identification and reporting obligations. Changing keys cannot erase prior transfers.
- **Back office.** Use a dedicated, never funded key solely for signing back-office challenges. Keep it separate from vault, operator, personal MetaMask, ENS and testnet accounts. Install only its public address through the root-owned `/etc/game/owner-wallets` file (0600) and `--install-owner-wallets` during [verified setup](../meta/hosting/README.md#3-the-server-assistant). Setup writes `OFFICE_OWNER_WALLETS` privately. Keep the address out of commands, shell history, chat, logs and the DAO manifest.
- **Chain prefixes.** The same key can yield matching account bytes behind `cosmos1…` and `neutron1…`. A new prefix provides no separation. Use independent keys for testnets and unrelated roles.
- **Donations** to one static Bitcoin or EVM address are all visible and linked to each other; donors should know that.
- **Signing** with these keys only the manifest statement. Every further signature is more public data tied to them.

## Cryptography, briefly

BIP-39 (2048-word English list, checksum, PBKDF2-HMAC-SHA512 × 2048, NFKD), BIP-32 on secp256k1, SLIP-0010 on Ed25519 (hardened only), RFC 6979 deterministic ECDSA with low s, RFC 8032 Ed25519, Keccak-256 (Ethereum's padding, not SHA3-256), RIPEMD-160 (pure Python when OpenSSL 3 lacks it), BIP-173 bech32, base58check. Shamir over GF(256) with the AES polynomial, information-theoretically hiding below the threshold. Shares are this tool's own format, not SLIP-39: rebuild the words with `combine`, then use them anywhere.

Vectors that `selftest` and the tests check: BIP-39 Trezor vectors (12 and 24 words, passphrase `TREZOR`), BIP-32 test vector 1, SLIP-0010 Ed25519 vector 1, RFC 8032 test 1, RFC 6979 A.2.5 nonces, RIPEMD-160 and Keccak-256 reference digests, BIP-173, FIPS-197 GF(256) products, and the addresses of *abandon … about* at account 0 (Keplr `cosmos19rl4cm2…qdal4`, MetaMask `0x9858EfFD…aEda94`, BIP-84 `bc1qcr8te4kr…306fyu`, Phantom `HAgk14Jp…3DKpqk`, TronLink `TUEZSdKs…GWYdH`). Solana and Tron are cross-checked independently too (Node's own Ed25519; the repository's BIP-32 and Keccak).

Secrets live in `bytearray`s and are zeroed after use where Python allows; strings (the words) cannot be wiped, which is why the machine should be amnesic. The tool turns off core dumps, never puts secret input into an error message, writes secret files only where `--secret-out` says (mode 0600, never overwriting), and refuses to print secrets into a pipe or file unless `--allow-pipe`.
