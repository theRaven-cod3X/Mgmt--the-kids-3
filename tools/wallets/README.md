# Public wallet checks · adult maintainers

**Your crypto wallet, your funds, your fun.** No player needs a wallet to play. A player linking a wallet, an operator signing a release and an organization publishing an address are three separate actions.

[Wallet guide](../../docs/WALLETS.md) · [Testnets](../../docs/TESTNET.md) · [Bridge accounting](../../bridge/README.md) · [Project guide](../../docs/README.md)

## A safe first run

Use an isolated development machine, a trusted checkout, Python 3.9+ and Node 22+. Run from the repository root. No wallet, keys, connection or test coins are needed. The self-test uses published vectors. The JavaScript suite uses disposable data.

```sh
python3 -I -B tools/wallets/wallets.py selftest
node --test test/wallets.test.js test/wallets-server.test.js
```

An offline exercise writes a **public** manifest. Do not copy backup media, words, shares or other files to the server. Keep even the public file outside the repository. With its path in `PUBLIC_MANIFEST`, run both checks on the identical bytes.

```sh
python3 -I -B tools/wallets/wallets.py verify "$PUBLIC_MANIFEST"
node scripts/check-wallets.mjs "$PUBLIC_MANIFEST"
```

The first command catches offline format and proof mistakes. The second applies the narrower web publication policy. Stop if either check fails. A successful check alone cannot authorize publication.

| Role | Allowed routes | Review question |
| --- | --- | --- |
| Community treasury | Cosmos, Ethereum, BNB, Solana, Bitcoin, Tron | Who controls changes independently of the founder? |
| Founder fundraiser | Same six networks | Can a reader distinguish it from the treasury? |
| Grab, Take, Give | Cosmos accounts only, path indexes 1, 2, 3 | Does each beneficiary match the vesting plan? |

`cosmos` and `dukat` identify two permitted encodings of one Cosmos account. With both prefixes the complete offline example contains 20 rows, 16 with a proof. A subset can be valid. Check that the **intended** roles are all present before considering the file complete. Bitcoin and Tron entries verify the public key and address only. A matching pair cannot show that someone controls the key.

## Before anything becomes public

1. Rebuild the public file offline from each intended backup method. Compare all roles. The restore check reads prefixes and date from the manifest. Retain the same passphrase choice as at creation.
2. Have a second custodian compare the exact file fingerprint and role list independently. A proof establishes control of a signing key. It cannot identify the intended custodian or authorize a treasury transaction.
3. Review the [privacy checklist](../../docs/IDENTITY.md), [DAO decisions](../../docs/DAO.md) and [approval procedure](../../docs/CHANGES-BY-VOTE.md). Leave the pin empty throughout rehearsal. A wallet change needs a separate reviewed release.
4. An absent, unpinned or mismatched file must leave `/api/dao/wallets` unavailable. Stop on any malformed entry. Do not remove the failing proof, change a role or repin a replacement to make a check pass.

The genesis tool refuses a holder matching any Cosmos vault account present in the input, even if its address uses a different prefix. Use the complete reviewed manifest. The program can rule out a known overlap. It cannot certify who controls an unknown account or enforce the Assembly’s vote. Keep a single-key rehearsal draft out of every launch plan.

For the next exercise, follow the [testnet guide](../../docs/TESTNET.md). Use unrelated, disposable test accounts. Keep the treasury, donation, back-office login and test identities separate.
