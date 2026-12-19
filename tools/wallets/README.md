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

### Match an independent fingerprint

Ask a second custodian to provide the reviewed public file’s SHA-256 through the agreed independent channel. Put that public digest in `EXPECTED_SHA256`. Computing an expected digest from the candidate itself only rehearses the comparison.

```sh
python3 -I -B tools/wallets/wallets.py verify "$PUBLIC_MANIFEST" --expected-sha256 "$EXPECTED_SHA256"
node scripts/check-wallets.mjs "$PUBLIC_MANIFEST" --expected-sha256 "$EXPECTED_SHA256"
```

Each command checks one file and uses the same bytes for the fingerprint and the proofs. A changed newline matters. A wrong digest fails even if the addresses and signatures are valid. Both tools still support a rehearsal without that option. Python also accepts multiple files when comparing no external digest.

For a **publication check**, add `--require-pin` to the Node command. It fails unless the reviewed repository already pins these exact bytes. A supplied digest cannot substitute for the pin. Neither command changes the file, the repository or a service.

To check custody, independently compare the proposed holder with the reviewed timelock configuration and its sole execution authority, or verify the actual multisig membership and threshold. Record the network, height, approved policy and result in the private review record. A different prefix, a proof or a match with the supplied digest cannot establish who controls a holder. Treat `timelock-or-multisig` in a draft allocation as the intended role until that review is complete.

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
