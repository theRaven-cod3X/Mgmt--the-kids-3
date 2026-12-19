# Firebase for VIOLET NIGHT

Use the existing project [pip-the-bot-dbd88](https://console.firebase.google.com/project/pip-the-bot-dbd88/overview).
The web game, installed web game and Android browser handoff use one web app. The Android package,
book storage and original Google login stay independent. Keep Analytics off. Pip’s youth sites use
local, prepared conversations without an account, Firebase calls or saved chat history.

## Verify the two existing web apps

**VIOLET NIGHT** owns sign-in. **PIP-THE-BOT** identifies the separate FAQ client. They share the
project’s Firebase Auth pool. The game passes its existing session only to its own adult API. Pip
has no second login, Firebase refresh token or access to game records. The app ID identifies the
Firestore client. Database access depends on IAM. See [Pip on Hostinger](PIP.md) for the adult
wallet check and the nine reviewed seed entries.

Use a private terminal on a trusted workstation with Node 22 or newer. Complete the interactive login
there. Keep codes, account details and settings out of chat, Git, screenshots and logs.

```sh
npx -y firebase-tools@latest login --no-localhost
node scripts/firebase-web.mjs --check
install -d -m 700 "$HOME/.violet-night"
node scripts/firebase-web.mjs --apply --output "$HOME/.violet-night/firebase-auth.env"
```

With no arguments the tool shows an offline plan. The check requires two distinct active registrations
in this project. The export reads the game's web configuration and the Pip registration ID. It creates
a new 0600 file outside Git and refuses ambiguous names or an existing file. Neither command creates
an app, changes a provider or writes to any database. Verify any missing registration in the console.

## Configure Authentication

In [Authentication → Sign-in method](https://console.firebase.google.com/project/pip-the-bot-dbd88/authentication/providers),
check who else uses this project's Auth user pool. An identity and all its linked methods are shared
project-wide. Deleting that identity affects other apps in the project. Verify that this scope is appropriate
before enabling the feature. Retain the original Google button so existing players can recover their games.

1. Enable **Email/Password**. Check verification and password reset templates, email enumeration
   protection and the password policy. The game requires email verification.
2. Enable **Google** with the project's support mailbox. Check the OAuth consent screen and handler
   at `https://pip-the-bot-dbd88.firebaseapp.com/__/auth/handler`.
3. Enable **Phone** in the console. Check billing, SMS costs and quotas. Allow only intended SMS
   regions. Use Firebase fictional test numbers before any paid text and remove test access before launch.
4. Under Settings → Authorized domains, allow the adult hosts `gameoflife.digital` and
   `www.gameoflife.digital` and retain the Firebase handler domain. Keep youth and shop domains out.
   Review existing entries before changing them. Authorized domains do not verify a person's age.
5. Restrict the web API key to the APIs required for Firebase Authentication. Test the actual
   no-referrer window and reCAPTCHA. Use a separate Identity Toolkit key restricted to VPS egress
   for the server when needed. Never send that key or a service account file to the browser.

Merge only missing settings from the four exported entries into root-only `/etc/game/game.env` over the approved
private connection. Keep the existing `ACCOUNT_SECRET` unchanged. The settings are listed in
[game.env.example](game.env.example). Only the three game web settings go to the adult login window.
Keep `PIP_FIREBASE_APP_ID` for the separate FAQ connection.
`FIREBASE_AUTH_SERVER_API_KEY` stays server-side. Omit all Auth settings to leave the feature off.

## Firestore

Inspect the existing databases before any writes.

```sh
npx -y firebase-tools@latest firestore:databases:list --project pip-the-bot-dbd88
npx -y firebase-tools@latest firestore:databases:get '(default)' --project pip-the-bot-dbd88
```

- **Game records.** Verify that `(default)` is dedicated to the game, uses Firestore Native mode
  and has an approved EU location. For a new game database use Standard edition in `europe-west1`.
  Preserve any existing database and its data. Stop on a conflicting purpose or location. Verify the
  service account has the least permissions needed to read metadata and operate on game documents.
  IAM permissions bypass client rules.
- **Access.** Compare live rules and indexes with [the client rules](../firebase/firestore.rules)
  and [the indexes](../firebase/firestore.indexes.json). The game server alone reads and writes data.
  Follow [the storage procedure](../docs/MANUAL.md#storage) for the approved database only. Decline
  unrelated resource creation or index deletion. Test that signed-in and anonymous clients are denied.
- **Cutover.** Back up and restore-test the existing store. Migrate records and verify counts, account
  lookup, sign-out, deletion and historical fingerprints before changing `STORAGE`. Keep a rollback
  copy. Use `STORAGE=firestore`, `FIREBASE_PROJECT_ID=pip-the-bot-dbd88`, `FIRESTORE_DATABASE=(default)`
  and a private `FIREBASE_CREDENTIALS_FILE` readable only by root and the service. Arrange backups
  and test recovery. Enabling Authentication alone leaves the current store in place.
- **Pip memory.** Follow [the separate database procedure](HOSTINGER.md#optional-shared-memory-in-firebase)
  with `PIP_MEMORY_PROJECT_ID=pip-the-bot-dbd88`, `PIP_MEMORY_DATABASE=pip-memory` and a dedicated
  `PIP_MEMORY_CREDENTIALS` path. Only reviewed FAQ pairs and approved next-question IDs belong there. No visitor IDs or chat transcripts.

## Acceptance checks

Use a single Node process on the VPS. The credential exchange and deletion guard reserve the same player
in process. Multiple server processes would need shared coordination. Do not log request bodies or tokens.
An 18+ confirmation is self-declared. Keep sign-in separate from all youth sites.

Check the three providers on the real adult origins in a controlled release, including a mobile browser,
the installed app and the Android handoff. Test cancellation, verification, reset, invalid SMS, switching
player and the original Google login. Confirm no Firebase requests before adult opt-in. Test erasure on
a disposable account. Delete the game account first, then use About → Delete Firebase sign-in.
Firebase changes do not revoke independent game sessions automatically. Review privacy disclosures,
support and incident procedures before launch. Apply the project's release and rollback checks.

### Verify wallet erasure before switching stores

Check the collection-scoped single-field indexes for equality on `mosaics.wallet` and
`accounts.wallet`. The previous exemption on `mosaics.wallet` prevented lookup during DAO
departure. Wait for the approved index to be ready and use a disposable signed wallet to verify
that leaving clears both addresses and removes the games from the crypto filter. The offline
Firestore fixture cannot test index availability. Keep direct client access denied.

### Verify shared worlds before switching stores

Use the approved game database only. A signed-in adult’s Share can add a schema 1 `world_facts`
map to the existing `mosaics/{gameId}` document. All values come from the server’s board replay.
The existing query by player tag and date still supplies the private list. No new query, client
permission, composite index or collection is needed. Leave historical records intact.

Run `node --test test/game-metadata.test.js test/export-world-preview.test.js test/world-preview.test.js`
locally. In an authorized restore rehearsal, compare fingerprints with the source, then verify that
only the sharing account sees its own `GET /api/account/worlds` list and its own export. Erase a
disposable test game and check that its measurements disappear. Preserve the historical ledger
fingerprint. The wallet preview is off chain. No mint, transfer, fee or profile publication is part
of this migration. Flight, family and quiz actions have no database path.


### Private gaming profile

`GET /api/account/profile` returns the signed-in adult’s `violet-night-gaming-profile/v1`
summary. `GET /api/account/export` includes the same shape as `gamingProfile`. Both require
the game session. The compact route reads the account and checks current DAO membership when
linked. It never needs a gallery scan. The result count covers eligible new Share actions,
including results past the first 5,000-row page. The account export streams all pages.

SQLite remains the default. Firestore is an alternative store. Neither a second write nor a
new environment variable is required. A game transaction stores `mosaics.profile_version = 1`
and updates `accounts.gaming_profile` together. SQLite uses nullable columns with the totals
as JSON. Firestore uses a map and the existing collection query capability on `accounts.tag`
(single-field equality). The counters and marker need no indexes. Leave older games unmarked.
Migrate both fields together, preserving numbers, wallet links and game proofs. Never copy
these records into Pip memory, the public DAO profile or a token.

A separate nullable `accounts.device_summary` map holds a single optional adult backup of solo game
totals and counts of world badges. Apply the index exemption in `firebase/firestore.indexes.json`
alongside the existing gaming profile exemption. SQLite adds a nullable JSON column on startup.
No backfill or new credentials are needed. Never derive verified counters from this backup.

Before cutover, check for duplicate player tags and mismatched account documents on an isolated
restore. The game refuses ambiguous ownership. Confirm a signed leave removes wallet links and
badge consent. A failed batched withdrawal can be retried. The public ledger proof stays stable.
Private wallet drafts use `GET /api/account/nft-profile`. The app requests these independently
of the full account export. Never send that export to a wallet or put it on chain.

Verify with `node --test test/gaming-profile.test.js test/profile-storage.test.js test/profile-boundaries.test.js test/firestore-indexes.test.js`.
For a second run with the official emulator, use the following from the repository root with
the Firebase CLI and Java installed. The fixture accepts only loopback and the demo project.

```sh
npx -y firebase-tools@latest emulators:exec --config firebase/firebase.json --only firestore --project demo-profile 'node --test test/profile-boundaries.test.js && node --test test/gaming-profile.test.js'
```

On a disposable adult account compare the two endpoints, delete a result, leave and rejoin the
DAO and erase all games. Verify the count returns to zero and the public ledger proof remains
unchanged. A linked game is a Share with a verified DAO wallet. This is separate from preview
eligibility, a testnet grant and on-chain ownership. No signing key is needed.

## Pip’s arcade

Arcade uses the existing game store, either SQLite or the game Firestore database.
No data goes to Pip memory. There is no second write or new credential. For Firestore,
keep client access denied. Keep automatic single-field indexes on `arcade.tag` for account
operations and `arcade.rank` for the public board. The checked-in exemptions exclude
`arcade.round` and `arcade.result` from indexing. Verify the approved database edition,
location and index configuration before rollout.

A signed-in adult can replace or erase one private move list per competitive game.
Sharing is a separate choice. The server checks the move list and stores only the best
public result for each UTC period, with an internal ownership tag. The board returns a
generated player number, score, outcome, game counters and publication time. It never
returns the tag or moves. Profile export includes both kinds of data. Withdrawing one
game removes all its public periods. Removing public game details keeps private saves.
Clearing all games or deleting the account removes both.

Use a fresh loopback emulator with the current client rules for each run.

```sh
npx -y firebase-tools@latest emulators:exec --config firebase/firebase.json --only firestore --project demo-arcade 'node --test test/arcade-server.test.js'
```

Check that direct client reads and writes to `arcade` are denied. On a disposable
account, run `node scripts/check-arcade-account.cjs` with local Chromium and Playwright
to exercise the UI against disposable SQLite. This does not confirm production IAM or indexes.

## Invitations on the adult game site

Use the existing game store for private invitations. Keep Firestore client access denied.
The server uses the automatic single-field indexes on `accounts.user_id`, `invites.digest`,
`invites.recipient` and `invites.expiresAt`. The checked-in exemptions omit the activity
and starting number from indexing. No new environment variable or separate credential is needed.
Public links and local board codes need no invitation record. The optional prepared guide
belongs only in the separate FAQ database. See [Pip](PIP.md) for the offline plan.

Each sender may have one private invite. A new one replaces it. The document name is
the sender's internal ID. The fields hold the intended recipient's internal ID, code digest,
activity, starting number and UTC expiry. A missing player number gets the same creation
response but no redeemable recipient. This avoids exposing the player directory. Never log
the request, code or full link. Only the intended adult may accept. Expiry is enforced on
acceptance, 24 hours after issue. Daily maintenance removes expired data. Acceptance,
cancellation and account deletion remove the relevant invitations. Export includes only the
sender's pending board and expiry. No score, messages or moves travel with an invite.

Run locally in a clean review copy with the official loopback emulator and disposable accounts.

```sh
npx -y firebase-tools@latest emulators:exec --config firebase/firebase.json --only firestore --project demo-invites 'node --test test/invite-api.test.js'
node scripts/check-invite-account.cjs
node scripts/check-invite-offline.cjs
```

Check denial of client access to `invites` before rollout. Confirm the web host proxies the
three private POST endpoints under `/api/invites` only to the adult game server. The installed
web app uses the same origin. The native wrapper directs private invitations to the browser.
The emulator cannot verify live IAM, index readiness or the public proxy.
