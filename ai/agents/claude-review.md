# Claude's review: cryptography and privacy first

15 Dec 2026, evening. Read against `main` at 42e438e. Nothing is changed yet: each finding waits for the owner's yes,
then one commit per fix. Severity: **High** (money, secrets or many people's data at risk), **Medium** (one person's
account or a broken promise in the privacy notice), **Low** (hardening, wording), **Info** (no action needed).

Baseline: `node --test` 357 tests, 355 pass, 2 skipped; `npx tsc -p .` 0 errors; `node scripts/untranslated.mjs` 0 waiting.

## Summary

| # | Area | Severity | One line |
|---|---|---|---|
| C1 | Wallet manifest | **High**, fixed | The proofs are self-signed: a swapped address with the attacker's own valid proof passes every check |
| C2 | Deploy | **High**, fixed (owner turns it on) | Any push to `main` is live in 5 minutes with the game's secrets in reach; commits are not verified |
| C3 | DAO join | Medium, fixed | The DAO challenge is not tied to the signed-in account; a phished signature attaches a wallet to someone else's account |
| C4 | Keplr messages | Medium, fixed | DAO, back-office and mint messages for Cosmos wallets name no site, URI or expiry (phishing of the owner's back office) |
| C5 | Sign-in secret | Medium, fixed | Name-and-password and MetaMask sign-in work without `ACCOUNT_SECRET`; a restart then loses every such account |
| C6 | Passwords | Medium, fixed | Changing a password needs no current password; recovery and changes leave old sessions alive |
| C7 | Passwords | Low, fixed | Timing shows whether a sign-in name exists |
| C8 | NFT mint list | Low, fixed | Anyone can fill the mint list with fresh wallets; no cap, no membership needed |
| C9 | OIDC | Low, fixed | Pairwise subjects, but the same username on both sites; a malformed Basic header throws |
| C10 | Wallet tool | Low, fixed | The offline check probes four DNS servers only; a network that blocks those passes as offline |
| C11 | Signatures | Info | No low-s rule when verifying EIP-191; Shamir `combine` trusts a share's k; both harmless today |
| P1 | Privacy notice | Medium, fixed | MANUAL section 5 says only Google signs in and no password is kept; the code (and the game's own About page) say otherwise |
| P2 | Privacy notice | Medium, fixed | The back office's wallet records, the NFT mint list and the tag log are not in the notice and are never erased |
| P3 | Network addresses | Medium, fixed | Daily limits (chat, reports, postcards, games) keep raw IP keys in memory up to a day; the notice says one minute |
| P4 | Wallet linkage | Low, fixed | A wallet stays on the account and in games after leaving the DAO |
| P5 | Kids' shop | Low, fixed | The grown-ups' shelf in Pip's shop links to the adults' site; one tap away for a child |
| O1 | Docs | Low, fixed | Test counts in AGENTS.md and ai/README.md are out of date (356/1 vs 357/2) |

## Status

- **C1 fixed** (owner approved, 15 Dec): `WALLETS_SHA256` in `public/config.js` pins the wallet file; proofs required
  on Cosmos, Ethereum, BNB and Solana. The owner pins the hash after his ceremony (docs/WALLETS.md, step 8).
- **C2 fixed** (owner approved, 15 Dec): `game-deploy` requires a signature by a key in `/etc/game/allowed_signers`
  once that file exists. The owner makes the file and reinstalls the deploy tools (HANDOVER step 27).
- **C3, C4, C5, C6, P1, P2, P3 fixed** (owner: "Proceed next", 15 Dec), one commit each, with tests: the DAO join
  challenge is tied to the asking account; Keplr messages carry URI, Issued At and Expiration Time; name and
  MetaMask sign-in stay off without a lasting `ACCOUNT_SECRET`; a password change needs the current one and ends other
  sessions; MANUAL section 5 names every sign-in and the back office's records; a leaving wallet is forgotten and
  unminted NFT requests are erased after a year; daily allowances keep a day-keyed code, not an address.
- **C7, C8, C9, C10, P4, P5, O1 fixed** (owner: "Yes proceed", 15 Dec), one commit each, with tests: a missing
  name costs the same scrypt time as a wrong password; new NFT mint requests stop at `MINTS_DAILY_CAP` a day (500);
  a bad OIDC Basic header gets 401 and `auth_time` is the real sign-in time; the wallet tool also refuses while a
  network interface is up; leaving the DAO unlinks the wallet from accounts and shared games; the grown-ups' shelf
  links out only on shop.gameoflife.digital; the docs give 366 tests, 2 skipped.
- Still open: C11 (info only, no change proposed).

## Cryptography

### C1. The wallet proofs do not prove who published the address — High
- **Where:** `server/wallets.js:69-83` (`proven`), `:105-109`; `docs/WALLETS.md:15` ("that is what the proofs are
  for"); `public/app.js:2700-2701`; `tools/wallets/manifest.py`.
- **What is wrong:** each entry's proof is a signature by the key behind the address itself. Anyone can make a key,
  sign the statement with it, and get a valid proof. The proof shows control of a key, not that the owner made the
  manifest. Also, an entry with `proof: null` is accepted on every chain, not only Bitcoin and Tron.
- **Case that fails:** someone who can write `/etc/game/wallets.json` (a VPS compromise, or a bad push, see C2)
  replaces the Founder's Ethereum fundraiser address. Reproduced: a fresh random key, its address and its own
  EIP-191 proof pass `checkWallets` with `proven: true`. Donors on the Donate page send to the attacker.
- **Fix proposed:** anchor trust outside the VPS. (a) Commit the public manifest's addresses, or its SHA-256, to the
  repository (`public/config.js`, e.g. `WALLETS_SHA256`), so the address is checked against what GitHub shows and the
  page shows only what matches; (b) add one manifest-level signature by a key that is not on the server (the
  community vault's Cosmos key already signs; make it sign the whole canonical file), with its public key pinned in the
  repository; (c) refuse `proof: null` for cosmos, ethereum, bnb and solana; (d) correct WALLETS.md: the per-entry
  proofs show the keys exist and were not mistyped, the pinned hash shows the project published them.

### C2. Every push to `main` goes live, unverified — High
- **Where:** `deploy/game-deploy.sh:1-20, 361-369`; `deploy/game-deploy.timer`.
- **What is wrong:** the timer fetches `main` every 5 minutes and makes the newest commit live after its own tests
  pass. Nothing checks who made the commit. The game runs as `game`, which reads `/etc/game/game.env`
  (`ACCOUNT_SECRET`, `ADMIN_TOKEN`, OpenAI key), the OIDC signing key, the chain operator key and the wallet file.
  Root never runs pushed code, which is good, but the secrets do not need root.
- **Case that fails:** an agent's token leaks, or a mistaken commit adds a line that sends `process.env` somewhere,
  or swaps the wallet file (C1). It is live within 5 minutes; its tests are its own, so they pass.
- **Fix proposed:** sign commits (SSH signing is enough: `git config gpg.format ssh`) by the owner, or a merge commit
  he signs; keep `/etc/game/allowed_signers` (public keys only, root-owned); in `game-deploy.sh` run
  `git -c gpg.ssh.allowedSignersFile=/etc/game/allowed_signers verify-commit "$NEW"` and hold the commit if it fails.
  On GitHub: branch protection on `main` (owner's step). This changes how every agent works, so it is the owner's call.

### C3. The DAO challenge is not bound to the account that redeems it — Medium
- **Where:** `server/server.js:797-808` (challenge), `:826-836` (join writes `member.account.wallet`).
- **What is wrong:** anyone can ask for a challenge for any address without a session. The signature is checked, but
  then the wallet is written to whichever account sent the PUT.
- **Case that fails:** a lookalike site asks the server for a join challenge for the victim's Keplr address and shows
  the exact text in Keplr. The victim signs. The attacker sends it with their own session: the victim's wallet is now
  the attacker's proven wallet, so the attacker's shared games carry it (`server.js:510-511`) and the victim's own
  account can no longer claim it.
- **Fix proposed:** store the session's account ID in the challenge when one exists, and accept the PUT only from the
  same account; add the site and an expiry to the message (C4).

### C4. Cosmos wallet messages name no site and no expiry — Medium
- **Where:** `server/dao.js:230-240` (`daoMessage`), `server/office-api.js:33-35` (`officeMessage`), `:175` (Cosmos mint message).
- **What is wrong:** MetaMask gets Sign-In with Ethereum (domain, URI, expiry; MetaMask warns on a wrong domain). Keplr
  and Leap get a message with no domain, no URI and no time. Keplr shows the requesting site, but nothing in the signed
  text says which site it is for.
- **Case that fails:** the owner's Keplr address is in `OFFICE_OWNER_WALLETS`. A lookalike office page fetches a real
  challenge for that address and asks him to sign "PIP the Bot LLM back office … I want to sign in". The signature opens
  an owner session (8 h): every wallet, tag, postcard and the mint list.
- **Fix proposed:** add `URI: https://<OFFICE_DOMAIN>/office.html` (or the DAO page), `Issued At` and `Expiration Time`
  lines, in the same shape as the SIWE message; teach the office and DAO pages to show the address the browser is on
  next to the request. Consider letting the owner's role sign in with the MetaMask (SIWE) wallet only.

### C5. Sign-in without `ACCOUNT_SECRET` loses accounts on restart — Medium
- **Where:** `server/server.js:172` (a random secret when unset), `:921` (required only with `GOOGLE_CLIENT_ID`), `:943`.
- **What is wrong:** name-and-password and MetaMask sign-in are always on. Their account key is
  `HMAC(ACCOUNT_SECRET, …)`. Without the setting, the secret changes at every restart.
- **Case that fails:** a server whose `game.env` predates `ACCOUNT_SECRET` (vps-setup only warns, `deploy/vps-setup.sh:504-505`)
  takes name sign-ups; after the next deploy nobody can sign in, the same names can be taken again, and old games
  are orphaned.
- **Fix proposed:** in production (`requireAccount`), refuse to start without an `ACCOUNT_SECRET` of 32+ characters,
  or switch the wallet and password routes off without it, with a clear message.

### C6. Password change and recovery — Medium
- **Where:** `server/sign-in.js:151-163` (PUT), `:143-147` (recover).
- **What is wrong:** `PUT /api/account/password` needs only a session, not the current password, and returns a new
  recovery code. Neither the change nor a recovery ends the account's other sessions.
- **Case that fails:** a session token read from a shared device's `localStorage` lets someone set a new password and
  take the recovery code: the owner of the account is locked out for good (no e-mail exists to get it back). And after
  the real owner recovers, the thief's 30-day session still works.
- **Fix proposed:** require the current password (or the recovery code) for a change; on change and on recovery,
  delete every other session of the account (a `deleteSessionsOf(accountId)` in both stores). This also gives the
  missing "sign out everywhere" (SECURITY.md item 15).

### C7. Timing shows whether a name exists — Low
- **Where:** `server/sign-in.js:126-127`, `:141-142`.
- **What is wrong:** an unknown name answers at once; a known name runs scrypt first (about 50 ms).
- **Case that fails:** anyone can learn which sign-in names exist. (Creating with `create: true` tells too, but it also
  takes the name, so it is noisier.)
- **Fix proposed:** when no record exists, run `secretMatches` against a fixed dummy hash made at start.

### C8. The NFT mint list takes any number of fresh wallets — Low
- **Where:** `server/office-api.js:162-188`, `server/office.js:382-395`.
- **What is wrong:** a mint request needs only a signature from any wallet. A script makes keys for free; the list
  grows without limit (only 30 writes a minute per address), and the owner later pays gas for each.
- **Fix proposed:** decide who may ask (DAO members, or signed-in players with a proven wallet); a daily cap for the
  whole server, as for games and reports.

### C9. OpenID Connect details — Low
- **Where:** `server/oidc.js:6-8, 66-71` (claims), `:129` (Basic header), `:147` (`auth_time`).
- **What is wrong:** (a) `sub` is pairwise, but `preferred_username` and `name` are the same on the forum and the wiki
  (and on the leaderboard), so the two sites can match their records; the comment says they cannot. (b) A Basic
  header with a stray `%` makes `decodeURIComponent` throw. (c) `auth_time` is the token's time, not the sign-in's.
- **Fix proposed:** correct the comment and the privacy notice (or give each site its own made-up name); wrap the
  decode in a try and answer `invalid_client`; drop `auth_time` or send the session's start.

### C10. The ceremony's offline check is narrow — Low
- **Where:** `tools/wallets/wallets.py:39, 64-76`; `docs/WALLETS.md` ("the tool checks too").
- **What is wrong:** "offline" means "TCP port 53 of four public resolvers does not answer". A network that filters
  outbound DNS (hotels, offices, some phones as hotspots) passes as offline.
- **Fix proposed:** also refuse when any interface other than `lo` is up with an address (`/sys/class/net/*/operstate`
  and `socket.if_nameindex()`), and probe port 443 too; say in WALLETS.md that the check is a guard rail, not proof.

### C11. Info, no change needed now
- `server/eth.js:152-158` accepts high-s signatures. Harmless: every message carries a single-use nonce. Worth a
  rejection only if a signature is ever used as an ID.
- `tools/wallets/shamir.py:145-165`: `combine` takes k from the first share and does not refuse k < 2. Shares come
  from the owner's own paper; the checksum and `show-public --check` catch a wrong result.
- The pure-Python and BigInt elliptic-curve code is not constant time. Fine where it is used: offline, or on public
  data (verification and recovery on the server).
- Good: no private key or secret reaches the server; secrets are domain-separated under `ACCOUNT_SECRET`; sessions,
  codes and tokens are stored as SHA-256 hashes; constant-time comparisons; PKCE done right in `app-link.js`;
  the BIP-39 list is pinned by hash; `selftest` runs published vectors.

## Privacy

### P1. The privacy notice is behind the code on sign-in — Medium
- **Where:** `docs/MANUAL.md:99, 271, 300, 840` ("the game keeps no e-mail and no password", "Registering is Google
  sign-in"). The game's own About page (`public/app.js:2566-2571`) is already right, so this is the manual lagging.
- **What is wrong:** since 15 Dec the server keeps, for name players, a keyed hash of the name and scrypt hashes of the
  password and the recovery code; for MetaMask players a keyed hash of the address; the forum and wiki get a name and
  a per-site number (`server/oidc.js`). Section 5 still says Google only and no password.
- **Fix proposed:** rewrite the "Registering" paragraph and lines 99, 271 and 840 of MANUAL.md to match the About
  page: each sign-in and what is kept, and the forum's and wiki's claims. Docs only, no translations needed.

### P2. Back-office records that nothing erases — Medium
- **Where:** `server/office.js:259-300` (`wallets`, `last_seen`, `wallet_tags`, `tag_log`), `:382-395` (`book_mints`).
- **What is wrong:** the time of each wallet's last shared game, every wallet that asked for an NFT (address, edition,
  time), and every tag change are kept with no end date. Leaving the DAO or erasing the player does not touch them.
  None of it is in section 5 or on the About page.
- **Fix proposed:** add them to section 5 with a purpose and a period; erase `last_seen` and the wallet row when the
  wallet leaves the DAO or the account is erased (unless the owner tagged it); keep mint requests until minted plus a
  stated time, and the minted list as long as the chain has the NFT.

### P3. Network addresses kept in memory for a day — Medium
- **Where:** `server/server.js:287-300` (`daily`), used with `visitor(req)` at `:606` (chat), `:714` (reports),
  `:365` and `server/office-api.js:120` (kids' postcards); `ai/RULES.md:50` ("IPs only in memory for one minute").
  The About page says "in memory only, for a minute or a day", which is true but does not say an address is kept.
- **What is wrong:** the per-visitor daily allowances key a `Map` by the raw IPv4 address (or IPv6 /64) until midnight
  UTC. That is up to 24 h, not a minute, and for postcards it is a child's household's address.
- **Fix proposed:** key the daily maps by `HMAC(dayKey, visitor)` with a random key replaced at midnight, as
  `reporterCode` already does (`server.js:353-359`); then the notice can say truthfully that the address is not kept.

### P4. A wallet stays linked after leaving — Low
- **Where:** `server/server.js:510-511, 527, 848-855`.
- **What is wrong:** leaving the DAO clears `account.wallet` only when the leaver is signed in with that account;
  games already shared keep their `wallet` field until the player is erased.
- **Fix proposed:** on leave, clear the wallet from every account and game that carries it (or store a keyed hash in
  games: nothing reads the address back from a game).

### P5. Pip's shop: the grown-ups' shelf links to the adults' site — Low
- **Where:** `playground/shop.html:56-66`, `playground/shop.js:41-46`.
- **What is wrong:** the shelf is behind a "for grown-ups" button, but a child is one tap from gameoflife.digital,
  whose books page asks for a crypto wallet for the NFT. The rule says kids' pages never link to the adults' game.
- **Fix proposed:** show the book titles as plain text on malign.me's shop, and keep the link only on the adults' shop
  (shop.gameoflife.digital), or put the shelf behind the same guardian's question as the community page.

### Checked and fine
- Kids' and teenagers' pages: no `fetch`, storage or beacons in `playground/`; Caddy serves them with
  `connect-src 'none'` and `form-action 'none'` (`deploy/vps-setup.sh:165, 202`).
- No access log; Caddy's error log is off too; the server logs no request data.
- Reporters are counted by a daily-keyed HMAC; nothing personal goes to OpenAI with Pip's replies.

## Everything else (short pass; deeper review later)

- **O1 Low:** AGENTS.md:15 and ai/README.md:49 say 356 tests and 1 skipped; the suite now has 357 and 2 skipped
  (sqlite3, and the wallet test that only runs on the server). Update both.
- Accessibility, translations and the Tauri app were not reviewed in depth this round. `sso.html`, `office.html` and
  `app-sign-in.html` are English only (known, HANDOVER 22).

## Proposed order of fixes

1. C1 and C2 (money and secrets), after the owner chooses the anchor (hash in the repository, signed commits).
2. C5, C6, C3 (accounts).
3. P3, P1, P2 (privacy notice and the code agreeing again), with translations.
4. C4, C7, C8, C9, C10, P4, P5, O1.
