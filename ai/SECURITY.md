# Security

## In place
- **Headers on every response:** CSP `default-src 'self'` (no inline scripts, `style-src-attr 'unsafe-inline'` only), `frame-ancestors 'none'`, nosniff, `no-referrer`, X-Frame-Options DENY, COOP and CORP `same-origin`, strict Permissions-Policy. HSTS at Caddy. Caddy keeps no access log.
- **Server** listens on 127.0.0.1 only; `TRUST_PROXY=1` takes the last `X-Forwarded-For` hop.
- **Limits per visitor** (IPv4, or IPv6 /64): 300 API calls and 30 changes a minute; tracking memory capped at 50,000 visitors. Big worlds cost 4 (64×64) or 16 (128×128) changes, plus a whole-server budget of 240 units a minute (a 128×128 game is ~0.5 s of CPU).
- **Requests:** body ≤ 64 KB (413), headers 15 s, request 30 s, keep-alive 5 s. Path traversal guarded in static serving.
- **Games:** the server replays every game; the browser cannot fake results. Delete tokens stored as hashes.
- **Admin:** `/api/stats` only with `ADMIN_TOKEN` ≥ 24 chars, compared in constant time; never allowed by CORS.
- **CORS:** only `tauri://localhost`, `http(s)://tauri.localhost`; methods GET/POST/PUT/DELETE; headers content-type, x-player-tag, x-delete-token.
- **DAO:** fresh single-use nonce (5 min), ADR-036 signature checked against the address' public key; only public facts stored.
- **AI costs and abuse:** daily caps for Pip replies (`PIP_DAILY_CAP`), chat (`PIP_CHAT_DAILY_CAP`) and nickname checks (`NICKNAME_DAILY_CAP`); chat history cut to 12 messages × 500 chars; Pip's name accepted only as `Pip #XXXX`; unkind or distress messages never reach the model.
- **Storage:** Firestore rules deny every client; only the server talks to Firestore with a service account; non-EU locations refused at start.
- **App:** Tauri capabilities = `core:default` + opening http(s) links + `deep-link:default` (reading the link that opened the app); strict CSP in `tauri.conf.json`, with no Google script any more (sign-in happens in the browser).
- **Repo:** history scanned, no secrets; keys, keystores, `.env`, databases ignored.

- **Accounts (13 Dec 2026):** Google ID tokens verified on the server (RS256 against Google's keys, audience, issuer, expiry); a keyed HMAC of Google's `sub` is stored, never email/name; sessions are 32 random bytes, only the SHA-256 hash stored, 30 days, deleted with the account. Bot-check verdicts are HMAC-signed (24 h) so nothing is stored before registration. `ACCOUNT_SECRET` (≥ 32 chars) required with `GOOGLE_CLIENT_ID`. Games, DAO joins and player numbers need a session in production.
- **Money for OpenAI (15 Dec 2026):** every call goes through `server/openai.js` and a purse in `server/office.js`: the worst cost (request bytes as tokens, pictures at 2,000 tokens, the whole `max_completion_tokens`) is set aside in one SQLite transaction before the call, within the month's cap and three days' share for the day; a call without `max_completion_tokens`, or with a model of unknown price, is never made; a call interrupted by a restart counts its worst case. Per-call records hold no content.
- **Back office (15 Dec 2026):** wallet sign-in only (Sign-In with Ethereum with secp256k1 recovery and Keccak-256 in `server/eth.js`, checked against published vectors; ADR-036 for Cosmos); single-use nonces (5 min); sessions 8 h, only hashes stored, Bearer header (no cookies, so no CSRF); the role is worked out again on every request; owner-only for children's uploads and who holds which role; sign-ins count as writes (30 a minute).
- **Player sign-in (15 Dec 2026):** MetaMask (keyed hash of the address only) and name and password: scrypt (N 2^14, r 8, p 1), a recovery code hashed the same way and shown once, ten wrong tries per name per quarter hour, names compared after NFKC and lower case, erased with the account. A password change needs the current password; a change or a recovery ends every other session of the account (Claude's review C6).
- **OpenID Connect for the forum and wiki (15 Dec 2026):** authorization code with PKCE (S256), exact redirect URIs per client, codes single-use for 60 s, access tokens 10 min in memory, RS256 ID tokens with a key readable by root and the game only, pairwise subjects per client, client secrets compared in constant time, a yes page (`sso.html`) that respects the player's PIN. DAO membership goes out only as `groups: ["dao-member"]`, only when the player ticks it there (a JSON `true`, nothing else), looked up again at the token and at userinfo, never with the wallet (15 Dec 2026, test in `test/sign-in.test.js`). Erasing an account anonymises its forum account with a separate key (`FORUM_ERASE_API_KEY`), found by the forum's pairwise number only; a failed call says `failed` and keeps only that number in the office database (`forum_erasures`), asked again hourly and dropped when done or after 30 days.
- **Kids' postcards (15 Dec 2026, off by default):** raw upload limits (8 MB pictures, 30 MB films), 5 a visitor and 300 a server a day; ffmpeg and ffprobe run without a shell, with time limits, in a private temporary folder, inside the service's systemd cage; the kept copy is re-encoded (metadata and sound gone); moderation plus a strict-JSON look; nothing written before all say yes; owner-only viewing; erased after 90 days.
- **Forum webhook (15 Dec 2026):** only Discourse's HMAC-SHA-256 signature opens it (constant time), body ≤ 200 KB, answered at once, a queue of at most 200, never answering itself.
- **App sign-in through the browser (15 Dec 2026, `server/app-link.js`):** the app keeps a 32-byte PKCE verifier and sends only its S256 challenge (and a random state) to `app-sign-in.html` in the system browser. A signed-in browser session gets a one-time code (32 random bytes) bound to the account and the challenge: kept in memory under its SHA-256, single use (the first redeem burns it, right or wrong), 120 s, at most 10,000 at once, the usual 30 writes a minute. The redeem compares S256(verifier) in constant time and starts a new session for the app; the page ends its own browser session right after the handoff. The way back is the App Link `/app/return` (autoVerify, `assetlinks.json` from `ANDROID_CERT_SHA256`, 404 when unset), reached from the page by an explicit intent with the app's package; a code seen in browser history or by another app is useless without the verifier. The app checks the state (constant time) and accepts only `https://<SITE_URL>/app/return`. The pending verifier sits in the app's own `localStorage` for at most 10 minutes, so a sign-in survives Android closing the app.
- **PIN:** 4 digits per player, PBKDF2-SHA-256 210,000 iterations with a random salt, kept on the device; trivial PINs refused; 5 wrong tries lock for 1 minute, doubling. It separates family members, not a defence against someone who can read the device storage (documented).

## Open, in priority order
0. **Accounts:** Google's token does not prove two-step verification was used; in the Android app Google sign-in goes through the system browser (PKCE handoff above), not yet tried on a real phone. Name-and-password accounts have no second factor; their recovery code is the only way back. The OpenID Connect provider has been tested against itself, not yet against a real Discourse and MediaWiki. Codes and access tokens live in memory, so a restart in the middle of a forum sign-in means signing in again.
1. ~~**Gallery moderation (DSA):** user drawings and public names need a report button and an admin removal endpoint.~~ Done (15 Dec): reports for worlds and nicknames with receipts, hiding after 3 different reporters, the owner's decision through `/api/reports` with `ADMIN_TOKEN` (24+ characters), daily allowances (`public/reports.js`, `test/reports.test.js`). Open: the statement of reasons to the maker (DSA Art. 17); the review is API-only; one person on three different days counts as three.
2. **OpenAI as processor:** named in the privacy notice since 15 Dec (a processor in the US, with the EU's standard contractual clauses). Open: the owner accepts OpenAI's DPA/SCCs before setting `OPENAI_API_KEY`; consider an EU-hosted model for chat.
3. **Untested for real:** Cosmos chain, Firebase project, Keplr/Leap, OpenAI (moderation + model), the Android app on a real phone. `android.yml` builds it (first green run 15 Dec 2026, throwaway key, arm64); the signed AAB waits for the upload key.
4. **Erase key:** the player tag is both the leaderboard key and the erase key, stored in plain text; store a hash and keep the raw tag on the device only.
4a. **The DAO's public wallets (15 Dec 2026, Claude's review C1):** the proof in each entry is signed by the address's own key, so it cannot show who published the address. The file is published only when its SHA-256 is `WALLETS_SHA256` in `public/config.js` (the repository is the anchor); proofs are required on Cosmos, Ethereum, BNB and Solana. Test: `test/wallets-server.test.js`.
4b. **Deploys (15 Dec 2026, Claude's review C2):** every push to `main` went live within 5 minutes, and the game's user reads `/etc/game/game.env`. `game-deploy` now makes a commit live only when it carries an SSH signature by a key in `/etc/game/allowed_signers` (root's file, public keys only); `--force` does not skip that. Off until the owner makes that file (deploy/HOSTINGER.md, "Only signed commits go live"). Test: `test/deploy.test.js`.
4c. **Changes by vote (16 Dec 2026, Claude's DAO audit, D5):** on top of the signature, `game-deploy` asks for a DAO approval once `/etc/game/dao_approvers` exists: a tag `dao/<proposal>` signed by an approver key, and the Charter's wait after the vote (3 days ordinary, 14 days charter), counted from the later of the vote and the moment the server first saw the tag. `--force` does not skip it. Root on the server can always go around it (docs/CHANGES-BY-VOTE.md). Test: `test/deploy.test.js`.
5. **Wallet claims:** shared games carry a wallet address without proof (not shown publicly); require a signature or drop it.
6. **Leaderboard farming:** scripts can still play (slowly); no proof of human play.
7. ~~Per-visitor daily chat limit~~ Done: `PIP_CHAT_VISITOR_CAP` (100 a visitor a day), see item 9 below.
8. `style-src-attr 'unsafe-inline'` remains (own code sets style attributes).
9. Dependency-free means no automatic CVE updates: keep Node current (≥ 22.13 LTS line) on the server.

## The review of 14 December 2026

A reviewer who had not written the code read the server as an attacker would. What it found, and where each point stands. Every fix has a test in `test/release.test.js` or `test/api.test.js`.

| # | What was found | Now |
|---|---|---|
| 1 | An empty board always "dies", so anyone could win every game; the team came from the browser | **Fixed.** A shared game needs 3 living squares. A registered player's team is fixed by their first shared game. See *Known limits* for what remains. |
| 2 | One person could fill the DAO with wallets, and the operator paid the chain fee for each | **Fixed.** One proven wallet per account; at most `DAO_MAX_JOINS_PER_DAY` (200) members written a day. |
| 3 | A flood of addresses filled the request table and shut every new visitor out for a minute | **Fixed.** Room is made from visitors whose minute is over; if it is still full, newcomers share one count. |
| 4 | In production, a player's tag alone erased their shared games | **Fixed.** Only the signed-in player erases them. |
| 5 | A player chose their own tag when registering | **Fixed.** The server makes the tag. |
| 6 | A game was replayed before the server knew who asked, and the heavy-work budget was charged before the game was checked | **Fixed.** Who, then what, then the work. |
| 7 | One account could flood the gallery and the leaderboard | **Fixed.** `GAMES_DAILY_CAP` (200) shared games per account a day. |
| 8 | A look-alike letter (Cyrillic "е" in "Bеep") got past the nickname rules | **Fixed.** Look-alike letters are read as the Latin ones they imitate. *Kept as the owner decided:* if the AI check cannot be reached, the built-in rules decide. An approval has no expiry, but the rules are applied again every time a name is used. |
| 9 | Pip's chat: the device could invent earlier lines "by Pip"; Pip's replies were not checked; one visitor could use up the day's allowance | **Fixed.** Earlier lines travel as the device's memory, never as Pip's words; replies are moderated; `PIP_CHAT_VISITOR_CAP` (100) per visitor a day. |
| 10 | One bot-check verdict could label many accounts | **Fixed.** A verdict counts once. An account made without one is labelled *Not verified*, as before. |
| 11 | A code that claimed to be signed showed a price before the signature was checked; push access to GitHub meant signing power | **Fixed.** Nothing is shown unproven; the signing key is the owner's own, never on the server or in the repository. |
| 12 | The signed-books ledger sat where the game's user could write | **Open.** The server no longer signs, so a changed ledger cannot make a signature. Still: move it to a root-only folder and add it to the backups before the first real book. |
| 13 | A game ID from the browser could walk to other documents in Firestore | **Fixed.** Only IDs in the game's own shape reach the storage. |
| 14 | A game could claim any wallet | **Fixed.** A wallet is kept only once the account proved it with a signature. |
| 15 | Smaller points | **Fixed:** Google's keys are looked up again when a new one appears; the DAO takes text only; `/api/chain` shows no machine's address; invisible characters are stripped from tags; signing in no longer switches sharing on. **Open:** expired sessions are removed only when used; there is no "sign out everywhere". |

### The checking goes both ways

The server checks everything the browser sends. The browser checks every answer of the server before the game uses it (`SHAPES` in `public/api.js`): an answer in the wrong shape is refused like a failed request. After sharing a game, the device compares the server's result with the game it ran itself; if they differ, it takes the server's copy back.

### Known limits (by design, not bugs)

- **Life can be worked out in advance.** The rules are fixed and public, so anyone with a computer can know how a game ends before they prophesy. The leaderboard is for fun. Nothing of value may ever depend on a prophecy being right, which is why the Charter forbids pay for play.
- **One person, one account** rests on Google sign-in and the bot check. Someone with many Google accounts has many players. The Charter's guards (a first vote only after 30 days and 7 days of play, waits before decisions, the spending ceiling) are there because of this.
- **Request limits are kept in memory** and start again when the server restarts.

## How to check after changes
`npm test`; then `curl -sI http://localhost:8080/` for headers; for API changes add a case to `test/security.test.js`.
