# The offline kit: wallets and Neutron signing on an air-gapped machine

*For the Founder. Everything that touches a seed word, a share or a private key happens on a machine with no network,
from a kit you made and checked yourself. These scripts never print, store or send a secret: words are shown on the
screen once by `tools/wallets` (which refuses a pipe or a file), or typed into `neutrond` directly. The design and the
reasons are in [docs/WALLETS.md](../../docs/WALLETS.md); this is the hands-on road.*

| Script | Where it runs | What it does |
|---|---|---|
| `make-kit.sh` | online computer, in the repository | copies `tools/wallets` and these scripts onto a stick, with `SHA256SUMS`; prints one line for paper |
| `ceremony.sh` | **offline** | checks the kit and the machine, runs the self-test, makes both vaults, tests the restore, verifies the manifest |
| `neutron-sign.sh` | **offline** | puts a key into a RAM keyring (or uses a Ledger), shows each Neutron transaction in plain words, signs it |
| `scripts/neutron-account.mjs` | online | fetches an account's number and sequence (public) for offline signing |
| `scripts/release-check.mjs` | online | the checks before a public release ([docs/RELEASE.md](../../docs/RELEASE.md)) |

## What you need

- An offline machine: best a live USB system with no network hardware in use and no swap (Tails, or a Debian live
  image), so nothing stays after power-off.
- Three sticks: **kit** (made online), **public** (empty; only public files go onto it), and nothing else.
- Paper, a pen, a fair die. Steel plates if you want fire resistance.
- For Neutron: `neutrond` downloaded by you from Neutron's own release page, with the checksum that page publishes.

## 1. Make the kit (online)

```sh
git pull && git log -1 --show-signature          # a commit you know
bash tools/offline/make-kit.sh /media/kit
# with Neutron signing:
bash tools/offline/make-kit.sh /media/kit --neutrond ~/Downloads/neutrond-linux-amd64 --neutrond-sha256 <64 hex from Neutron's page>
```

Write the printed `KIT …` line on paper. Eject the stick.

## 2. The ceremony (offline)

Boot the offline machine, mount the kit and the empty public stick, open a terminal (no `script`, no recorder):

```sh
bash /media/kit/ceremony.sh check <the KIT line from paper>
bash /media/kit/ceremony.sh make /media/public          # add --passphrase for a 25th word (back it up apart)
bash /media/kit/ceremony.sh restore /media/public       # from paper: words, then two shares per vault
bash /media/kit/ceremony.sh verify /media/public [--expected-sha256 HEX]   # prints the SHA-256
bash /media/kit/ceremony.sh addresses /media/public     # the neutron1… addresses of the same keys (public)
```

Then power off. Write, label neutrally, and store the words and shares as docs/WALLETS.md steps 4, 6 and 7 say.

The manifest lists `cosmos1…` and `dukat1…` addresses, the two prefixes the server accepts (`server/wallets.js`). The
`addresses` step shows the same keys as `neutron1…`, from the public file alone.

## 3. Publish the manifest (online)

Follow docs/WALLETS.md step 8: both public readers with the independently approved fingerprint
(`tools/wallets/wallets.py verify … --expected-sha256` and `node scripts/check-wallets.mjs … --expected-sha256`),
the pin in a separately signed release, `check-wallets.mjs --require-pin`, then `deploy/setup.py --wallets` from a
verified checkout.

## 4. Sign Neutron transactions (offline)

Online first: make the unsigned files (`node scripts/dao-deploy.mjs plan …` or `node scripts/book-mint.mjs plan …`,
docs/NEUTRON.md and docs/TESTNET.md) and the account file:

```sh
node scripts/neutron-account.mjs --rest $REST --address <founder neutron1…> --chain-id $CHAIN_ID --out account.json
```

Copy the tx files and `account.json` onto the public stick. Offline:

```sh
bash /media/kit/neutron-sign.sh key founder --account 0       # neutrond asks for the 24 words; or add --ledger
bash /media/kit/neutron-sign.sh sign founder /media/public/account.json /media/public /media/public/genesis-tx.json
bash /media/kit/neutron-sign.sh forget
```

Each transaction is shown in full (messages, contracts, coins sent) and signed only after you type `yes`. The script
knows three kinds of message: sending coins, calling a contract and making a contract. It refuses every other kind, such
as a permission for someone else to spend your coins, any field it does not know, and any message for another sender.
Several files (mint batches) are signed in order with the sequence counting up. Back online, broadcast them in that
order: `neutrond tx broadcast /media/public/signed-genesis-tx.json --node $RPC`, each in a block before the next.

Which account is which key: the founder vault's account *N* is `--account N` (docs/WALLETS.md, "Two vaults"). The
key that creates the DAO is your choice (docs/NEUTRON.md, "1. Addresses"); a Ledger keeps it off every computer.

## The rules these scripts keep

- No network: they refuse to run while any interface but `lo` is up, and make no connection themselves.
  (`tools/wallets` once tries four public DNS servers, as a guard rail, and stops if one answers.)
- No secret on disk: no swap allowed, the Neutron keyring only in RAM, nothing written but public files.
- No secret on screen except the words `tools/wallets` shows once, then clears.
- Nothing runs from a kit whose files differ from the list you wrote on paper.
