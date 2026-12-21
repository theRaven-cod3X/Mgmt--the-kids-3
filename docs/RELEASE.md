# Before a public release

*The checklist for a public release of the game, the DAO's wallets and the contracts. `node scripts/release-check.mjs`
checks what a machine can (it reads files and git only, and never prints a secret it finds); the rest is the owner's.
Nothing here is legal or financial advice.*

## Run the checks

```sh
git checkout main && git pull
node scripts/release-check.mjs --history --full --signers ~/.ssh/allowed_signers --wallets wallets-public.json
```

It must end with `Nothing failed.` Each line:

| Check | What a FAIL means | What to do |
|---|---|---|
| Working tree clean | a release would not be one commit | commit or drop the changes |
| Secrets in tracked files | a key, token, wallet words or a personal address is in the repository | remove it **and rotate it**: it was readable |
| Secret kinds of file | a `.env`, key, database, wallet-word or batch file is tracked | `git rm --cached`, then rotate whatever it held |
| Private book drafts | a file whose SHA-256 is a shelf-"p" book in `public/config.js` is tracked | remove it; only the title, SHA-256 and pages may be public |
| History (`--history`) | something secret was committed once; deleting it later does not remove it | rotate it; rewriting `main` is the owner's decision |
| publication-check (`--history`) | a commit, branch tip or message carries an identity, a non-UTC date, an attribution or a referral (`scripts/publication-check.mjs`, counts only) | merge locally as an agent or with your signed key, in UTC; never with GitHub's button |
| Signed commits (`--signers`) | the server will refuse HEAD once `/etc/game/allowed_signers` exists | merge with a signed merge commit on your own computer |
| `WALLETS_SHA256` | the DAO is live (`DAO_LIVE` in `public/config.js`) but its wallets are not published. Before then an empty pin is only a warning | the ceremony (tools/offline/README.md), then pin the line `check-wallets.mjs` prints and set `DAO_LIVE` to true in the same signed release |
| `--full` | tests, type check or translations fail | fix before release |

## What only the owner can do

- [ ] **Wallets.** The ceremony done offline with the kit (tools/offline/README.md); restore tested from paper and from
      shares; `WALLETS_SHA256` pinned in a signed commit; the manifest installed with `deploy/setup.py --wallets`.
- [ ] **Signed commits.** Your SSH signing key's public half in `/etc/game/allowed_signers`; `vps-setup.sh` run again
      (deploy/HOSTINGER.md, "Only signed commits go live").
- [ ] **Audit status.** No outside audit of `contracts/book-nft` or the DAO and dukát contracts yet. They stay on a
      testnet until one is done (docs/NEUTRON.md, docs/TESTNET.md, docs/BRIDGE.md). Claude's own audit (D1 to D13) is
      not an outside audit.
- [ ] **VACUUM.** Once on the VPS: `sudo bash deploy/vacuum.sh --check`, then `sudo bash deploy/vacuum.sh`. Rows erased
      before secure_delete was turned on stay in free pages until then; older backups age out within 14 days.
- [ ] **What stays private** (never in the repository, a chat or the server's public files):
      the book drafts from project P and their texts and pictures; seed words, shares, passphrases and keyrings;
      `mint-batches/`, `dao-deploy/` and signed transaction files (they hold wallet addresses); `/etc/game/*.env`;
      back-office lists; Lovable's own repository.
- [ ] **Your e-mail** hidden on GitHub, and no real name anywhere (AGENTS.md). The old pull-request refs purged by
      GitHub Support after the history rewrite; `node scripts/publication-check.mjs --github <owner>/<repo>` for the
      pull-request texts (it reads GitHub's API).
- [ ] **Legal.** MiCA and the Charter's promise 9 before anything has value (docs/TOKENOMICS.md).
- [ ] **Release tag.** A signed tag on the checked commit: `git tag -s vX.Y -m "…"` (or `-s` with your SSH key when
      `gpg.format=ssh`), then `git push origin vX.Y`.
