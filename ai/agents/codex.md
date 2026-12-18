# Codex review notes

16 December 2026. Baseline main at bdc1186. VIOLET NIGHT is the public name. Preserve Silent Night X on Play,
the app identifier, signing formats, DAO editions and book fingerprints. Keep the game and accounts on the
adult site. No uploads from youth sites, tracking, paid features for youth, or external media on their pages.

The five attachments are book packages. The separate change archive, its handover and the earlier Codex
review were unavailable. The owner confirmed the package cannot be supplied. The written request and current main are the baseline. Compare any recovered work separately. Work only on the
review branch. Keep book bytes and import inventories outside Git. Existing Git history is public and must
not be rewritten. Offer approved downloads from the kids' own site without sending requests to Firebase.
The storage work is independent of Firestore, player data and the Android app.

Open checks include the private Storage destination, the live server configuration, physical devices,
manual screen reader play and owner and DAO release approval. No production changes.

## Review outcome

The proposal on `codex/violet-night-private-books-review` addresses the [initial findings](codex-ui-review.md).
The youth hosts now serve separate files and idea boxes. Age fragments are display choices only.
The game uses a transient youth exit and requires an adult choice for player features. Age remains
self-declared. Postcard intake is disabled even with the legacy switch on. Failed file removals stay
eligible for retry. Erasure after crashes and from backups still needs review.

The music page, SAUL shrine and Unsung Heroes use the existing five board tunes and seven dedications.
Only explicit music controls start playback. The owner's SAUL playlist is pending. The older DAO edition
and historical signatures are unchanged. Compare any recovered edition with the approved record.

The [private library proposal](../../tools/library/README.md) uses a dedicated bucket in Belgium and a
same-origin, hash-checked public cache. The existing public Git history still includes previously released
books. Keep all private drafts and the source inventory outside Git and the web root. No live bucket was
created. Confirm rights, translations and local contacts before approving more downloads.

Local checks included Node 22 and 24, strict TypeScript, all 34 translations, wallet vectors, local Caddy,
Chromium at phone and desktop sizes and the Storage emulator with synthetic data. Public HTTP checks found
the forum and wiki unavailable (503). Check these services and the active VPS rules before rollout.
The initial review was local. No server login or deployment took place. Provisioning, the restored cache,
the Caddy switch and the game release require coordination and approval.

## 16 December follow-up

Public main advanced to 00436a7. The earlier review only covered bdc1186. Keep the new SQLite and
Neutron changes, DKT symbol, book chain checks and edition ef57faa0b8df. The startup conflict must
preserve both the closed postcard intake and the configured mint check. Keep both sets of ignore rules.
Use the public review branch for the application. Review the forum, hosting notes and independent
studio on their own branches. The prior private review is a record of the earlier snapshot.


Merged main into the review branch and retained both startup safeguards. Published edition filenames
and ledger entries now have overwrite checks. Preserve the existing cover and its fingerprint. Apply
the name correction only to a future approved edition. Legacy restricted profiles can erase their local
data. Direct visits to the book and office pages now require an 18+ declaration for wallet actions each
visit. The book files remain readable without a wallet.

The catalogue is outside the shared playground directory, including for sites with older routing.
Local Caddy checks covered both configurations. Chromium checks covered new tabs, navigation history,
reloads and senior mode at 320, 390 and 1280 pixels. Orca announced selected controls and drawer
navigation with a silent audio device. Test the game with screen reader users and on physical phones
before claiming accessibility. No live server settings, private Storage resources or DAO approvals changed.

## Pip’s three roles and age paths

Pip the Bot is coming. Preserve the destination between pages, show where the visitor is and keep a
route back. A youth view of Mars asks for a separate choice before an adult path. Changing from the
game to a youth site signs out on that tab. The guide and forum previews remain script-free. Their
larger reading style follows the URL, even when a new section changes the fragment.

The initial review found chat admission checked only in the UI, blocked inbox lines returning in later
chat context, and unsafe environment file handling. The API now requires the game’s adult declaration
and checks cross-origin requests. It still cannot verify age. Only accepted turns in the open chat can
supply context. Local youth prompts use ordinary disclosure controls. No model or Firebase calls there.

The three OpenAI roles share the voice budget. Preserve the two safety checks before using an answer.
Shared memory is limited to five public FAQ records. No generated text, original messages or visitor
records may enter Firebase. See docs/PIP.md and the Hostinger configuration in deploy/HOSTINGER.md.
Local tests use simulated OpenAI responses and the Firestore emulator. Real model availability, prices,
processor terms, a separate EU database, IAM and the actual VPS environment still need operator checks.

## Pip’s signal from Mars and release checks

The comparison on Music for SAUL starts from the selected tune's original pattern. Reveal stays
silent. Hear both plays two bars once, while Play still plays eight. Keep the two boards usable
without sound and the lullaby example readable without JavaScript. The game handbook now covers
the activity in all 34 translations.

The senior shop shortcut needs the same larger-text setting as the senior game. Keep the standalone
Caddy installer’s case-sensitive list aligned with tools/library/published.json. Verify every file by
hash even with exact routing. Local simulations do not fulfil the private EU upload and clean restore
requirement. Keep this release under review until the operator verifies those steps and the VPS,
and the Assembly approves the exact release commit under docs/CHANGES-BY-VOTE.md.

## From Mars to home

The game uses the existing local opening preference. Never derive a visitor or profile from device
characteristics. On the first visit to Home, play the five scenes once, silently. Keep direct links,
invitations, Android returns and the youth landing outside that sequence. Use manual chapters for
reduced motion. Keep the two shell copies identical and their short arrivals stateless. The credits
have a separate transcript, seven dedications and a family ending. Keep the music opt-in.

Practice uses only the local adult gate and preview engine. It makes no player. Choose player opens
the list explicitly. Home, switching, reload and page departure lock the player. Preserve the active
profile across ordinary tab switches, but invalidate it on deletion or a changed PIN elsewhere.
Use the store’s PIN check and verify the same player object after asynchronous work. Only that player
can resume a pending Android return. Test with two synthetic players in separate tabs and with storage
blocked. Local PINs cannot protect against someone who can inspect the browser’s storage directly.

Keep the release on hold for the approved private EU upload, clean restore, exact DAO approval,
waiting period and authorized VPS verification. Check on physical Android devices and ask native
speakers to review translations before claiming coverage beyond the local browser checks.

## Web and installed app release candidate

Keep the header, drawer and companion controls keyboard accessible. Check reduced motion with an
actual screen reader. A short visibility transition used to leave focus behind the open drawer.
Run `node scripts/boot-copy.mjs` after changing the three boot messages. Add public offline files
to the fixed list in `public/sw.js` and increment the worker version for a new shell release.
Account returns, private API responses and query-bearing response URLs do not belong in that list.

A finished result is local first. Sharing needs an opted-in unlocked adult, an active session, a
durable local save and a decision on that result. Check the preview and player again after nickname
approval. A lost response can mean a world was published. Never automatically repeat a submission.
Limit device games and offline scores to the unlocked profile. Retain the public origin of a parent
board even when local history is trimmed. Never look up or publish a missing private parent.

With Chromium and Playwright installed outside the project, run each of the optional browser checks
with Node: `scripts/check-sharing.cjs`, `scripts/check-shared-device.cjs`, `scripts/check-offline.cjs` and
`scripts/check-installed.cjs`. The install check needs Chromium with the PWA automation API.
They use synthetic profiles or a local server. Run the normal Node suites, strict TypeScript and
`node scripts/untranslated.mjs --check` as well. A review build of Silent Night X uses a separate
test certificate. It cannot update a production installation. Test on a separate ARM64 device or
emulator without a production profile. The release hold and DAO procedure above remain in effect.

## Cross-domain navigation

Keep the shortcut roles in the VPS installer aligned with the hosting plan. A saved alias can
survive an upgrade, so validate it against the current site and shop groups too. Caddy decodes
the path before redirect substitution. Test encoded delimiters as well as ordinary queries.
Run `node --test test/domain-routes.test.js` with Caddy on PATH to check the final response.

Keep both copies of navigation.js and shell.js identical. A shared topic on Mars is a prompt
for a choice. The youth alternatives go to the local activity, idea box, map or talk corner.
Larger text follows adult reading links, including script-free forum and guide pages.
Check Books and Community offline after changing the game menu. The production hold still applies.

## Optional adult Firebase access

Use the official Firebase skills and deploy/FIREBASE.md. A dedicated window gets the web SDK after
adult confirmation. The server checks signed Firebase proofs and live status, then stores a keyed UID
hash. Preserve the existing Google provider separately. The in-process guard assumes one Node service.
The youth chat stays on device. No service credentials, project deployment or new client database access.
Registration, real provider tests and a live EU Firestore check need authenticated project access.

## Shared sign-in and Pip questions

Both web registrations already exist according to the owner. Verify them privately with
`scripts/firebase-web.mjs --check`. The project-level identity stays in the game. Pip uses the
existing server session. Use [the Pip runbook](../../deploy/PIP.md) for the nine reviewed FAQs,
the unsigned testnet grant plan, the wallet challenge and the combined monthly budget. Adult
allowances are local to the game server. The EU library must never receive conversations or proof
material. Live Firebase, the actual indexer, approved faucet and provider prices need private checks.
No paid calls, signing, production changes, live seed or service restart in this review.

## Pip’s flight from Mars

The crossroads assembles the Nikolai Tesla from the same local `flight.svg` used for arrivals.
Keep the copies in `crossroads/`, `playground/` and `public/` identical. The two local Latin variable
fonts come from the Fredoka and Nunito Fontsource packages (5.3.1), with their OFL notices beside them.
The launch, optional seven-gate flight and three-heart rescue use no visitor storage or network calls.
A game result never changes the chosen link or unlocks an age gate. Keep normal links, skip and
untimed play available. Use `node --test test/meteor-run.test.js` for physics and
`node scripts/check-flight.cjs` with optional Playwright and Chromium for the local browser checks.
Production needs the shared SVG in the Caddy static file list when this release is installed.

The final in-flight questions draw on the teen talk corner, Beep’s no-peeking rule and Pip’s
dream from the adult game. They are separate from the adult record against Beep. Keep the 2+1
heart log in memory for the current page only. Test giving, receiving, Undo and clearing on Back.

## Private world records

Server-calculated facts accompany an adult’s explicit Share in both stores. Account world details
and the account export require a session. Only an active DAO wallet can see its own unminted world
previews. The metadata uses the existing governance model. No user identity, quiz, heart log or
voice transcript belongs there. Publication would require a separately approved world contract,
Assembly rules for the facts and wallet authorization. Never use the book contract for game worlds.

## Guided arrival and dedications

The first home visit uses the existing opening preference, then a language choice and four
guide steps. The first drawing lesson has its own flag. Direct links bypass the introduction.
Completed credits and the family farewell replace their own history entry with `#friends`.
The gallery waits for selection or explicit playback. The seven messages are Pip’s wishes.
Keep `public/hero-art.js` and `crossroads/heroes.js` identical for the independent offline root.
The private player note stays under `#hero`. Run `node scripts/check-arrival.cjs` with
Playwright and Chromium to exercise this path. Shared site credits offer a link only when
the gallery is already a permitted destination. Keep the youth hosts isolated.

Each film setting has one permanent game number shared with the main menu at `#games`.
Play holds the current scene. Next scene and the credits hand-off stay available without
solving a puzzle. Keep answers and check marks in memory only, and the main game behind
the existing age check. Mirror `crossroads/family-round.js` in `public/family-round.js`
for offline use. Run `node scripts/check-scene-games.cjs` and `node scripts/check-installed.cjs`
with Playwright and Chromium to exercise the film, quizzes, replay and offline paths.


## Private gaming totals

The account holds only aggregate gameplay counters for marked adult Shares. Keep
`mosaics.profile_version` together with `accounts.gaming_profile` across restores.
Ordinary account writes must preserve the counters. Leaving the DAO clears linked-game
counts and crypto flags. Verify wallet indexes on the actual database before cutover.
Use a disposable local Firestore emulator for the REST transaction checks. Keep the
game, private account summary and public world proofs separate.

## Adult access and private receipts

Keep local youth activities anonymous. No device identification or guardian contact store.
Adult sign-ins remain separate for password, legacy Google, MetaMask and Firebase.
The native handoff reuses a session. An origin check and a declaration can reject
requests but cannot verify age. An under-16 declaration returns `ask-parent` and
cannot unlock an account. Any future parental authorization flow needs its own review
before any child data is processed. No new age field is required from existing clients.

This branch includes the private profile work from #24. Verify new exports against
`server/WORLD-MEASUREMENTS.md`. A world checksum is independent of the historical
game proof and never goes to the chain. Retest both storage paths and the official
loopback emulator before release. Do not infer cloud permissions from emulator tests.

## Wake it up and the prediction

The three screens in a new game use 6, 12 and 24 generations on the 8, 16 and 32 cell boards.
The 64 and 128 cell worlds use 48 and 96. Practice uses six. The garden follows the same sequence
on its own host. It still saves only on request. Extinction and the existing repeat checks can end a
run early. The separate teen workshop remains a free-running sandbox.

Use the current limits for new scores and server validation. Only saved worlds and rematches use
`replayCap`. A historical run that went past today's limit needs its old 33, 66 or 132 cap to
reconstruct its final cells. Earlier endings replay identically. Do not rewrite game digests, ledger
entries or previous DAO book editions. The new DAO book edition updates the chain's replay budget.

## Adult profile privacy and game history

Keep the unlocked local player, private device snapshot, verified Share totals and wallet
draft distinct. Local play never starts an upload. Only an explicit backup saves the latest
solo counts and world badges, with no drawings, identifiers or play history in its payload.
No score, receipt, DAO state or NFT preview can consume this self-reported snapshot.

The server resolves ownership through the game session. SQLite and Firestore reject
conflicting account bindings. Use a single account erase request. Removing optional details
keeps published worlds and proofs, clears nicknames, private answers, wallet links and game
activity, and leaves separately signed DAO membership intact. The website requests a
generated DAO handle. A confirmed game only links to a verified wallet with explicit consent.
The forum and wiki use separate generated aliases with unchanged per-client subjects.

Keep the new private maps out of Firestore indexes. Test restores on disposable data, including
historic duplicate wallet links, erasure retries, long histories and interrupted DAO departures.
Use scripts/check-profile.cjs alongside the sharing, offline and shared-device browser checks.
Live provider access, index activation, native-language review and the approved release are
separate from local checks. The NFT profile is an off-chain preview only.

## Home, map and shared results

Home groups illustrated instructions, games and discovery links. Keep the senior reading
preference on the way to Community. The map shows one island at a time and keeps youth
activities on the appropriate hosts. The forum and guide stay behind COMMUNITY_OPEN.

The gallery and standings share a source selector for the visit. Locking clears it. Device
views use only the unlocked player's games. A failed public request must never substitute
device data. Public standings reuse /api/world and read /api/leaderboard only for Humans.
Community reads shared totals on request. Check a public thumbnail again before continuing it.

Run scripts/check-gallery.cjs, scripts/check-standings.cjs and scripts/check-community.cjs
with the shared-device, offline and installed checks. Review found two regressions now covered
by browser checks. Guest Play starts age-checked practice, and Back restores the controls
after a cached page returns. Standings were tested against disposable SQLite. Live provider,
real device and assistive technology verification remain separate release checks.

## Pip compute workshop

See docs/COMPUTE.md. Keep the existing chain proofs, genesis and entrenched no-sale,
no-pay-for-play rules. The 666/777 share applies to one million monthly test Beeps only.
There is one requester journal. Signed reviews and a reproducible output do not establish
physical GPU use. Never turn public exercises into automatic claims on real funds.

Check node scripts/pip-compute.mjs demo, test/compute-*.test.js and the optional WebGPU
smoke test. The browser and game API recognize fifteen additional whole English questions
without paid calls. Do not send private text to workers. The Qwen trial misclassified one
of the fifteen. The exact local table is the cheaper, reliable path for these questions.
Before a larger trial verify actual independent machines, energy costs, key provisioning,
membership provenance, model licensing and the economics with DAO and legal review.

## Proof of Game of Life workshop

Follow docs/LIFE-CHAIN.md. Each synthetic world generation is independently
checked with the game engine. Licensed operators vote with the previous
block's stake. Life and voter count never earn Beeps. One scoped compute
certificate may credit a new public catalogue item. The separate lab journal
and this chain cannot exchange credit. A closed-month grant is a preview only.

Run node scripts/life-chain.mjs demo 186 > demo.json, verify-demo on the
same file and node scripts/life-view.mjs --from demo.json > replay.html
in a private scratch directory using absolute script paths when needed.
The JSON contains signed public simulation blocks. Never share validator
homes or roll back vote locks. Real consensus, chain provenance, key rotation,
recovery, independent operators and DAO review remain separate launch work.
No change to the live chain design, player data, game rewards or wallets.

## Validator rehearsal follow-up

Read docs/VALIDATOR-REHEARSAL.md. tools/life-consensus is an optional,
test-only Go module. It runs four CometBFT peers on one machine with Node
applications over pipes. Voting power changes at H+2 there and H+1 in
the workshop. Align these with SDK staking before any real integration.
The work certificates are precomputed, so the outage test covers consensus
and replay only. Never reuse the mock validator or load private data.

The presence check identifies responding keys at a checkpoint. Physical
devices and independent control need separate confirmation. The benchmark
checks arithmetic and timings only. The ledger simulation shows extreme
issuance relative to low bonded stake. Model alternative funding, get
independent economic and legal review and a distinct Assembly decision.
No chain launch is authorized by the game's deployment tag.
