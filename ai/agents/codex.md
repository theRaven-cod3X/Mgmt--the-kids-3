# Codex review notes

## 20 December 2026 · Backup and reader review

In the candidate service, missing office data must fail the run. SQLite needs both sources.
Firestore mode still needs a local office copy. Check each online backup with SQLite integrity
and its expected table. Compare compressed output to the staged database before publishing
either file. The last rename publishes the daily checksum manifest. The transfer holds a
shared lock and rejects a missing manifest or an incomplete same-day replacement.
A new locked writer removes only its own marked staging files after interruption.
Run retention even when a source is missing. Never follow a staging directory link.
The transfer script requires a current matching pair by default. Office-only transfer needs
an explicit Firestore setting. The on-host backups and the off-host copies serve different roles.

The route test can exercise all approved PDF bytes through Caddy on loopback with PIP_DOWNLOADS.
It also checks an unlisted test file, the adult catalogue and the separate shelves. A local
candidate does not prove a private Storage round trip, production deployment or release approval.

## 21 December 2026 · Optional wallet quiz

Run `node scripts/check-wallet-steps.cjs` with local Chromium and Playwright.
Try the disclosure and the explicit Games shortcut. The shortcut should reach
the current question. Tab reaches Yes without activating it. A regular visit
still starts at the top. On narrow screens keep Not sure and its explanation
in view together. Start playing stays available after declining or completing
the quiz. Do not select a provider or enter a real address in a review.

The quiz reflects a local choice. It cannot change anyone’s age, membership,
eligibility or authority. Keep provider actions separate from validation.
Coordinate any further edits to app.js and styles.css with the other UI work.

## 21 December 2026 · DAO section navigation

A repeated fragment does not fire hashchange. Check the first Tab after choosing
the current section, including a named Senate seat. It should reach the reading
size link. Test crossing the sidebar breakpoint in both directions. Preserve
native history, modified clicks, the Senate arrow keys and the selected field.

Run `node scripts/check-dao-results.cjs` for the public guide. The spending
and milestone examples keep native selects and use the selected option as the
only source for the wrapping display. Check each option at 320 px with larger
text, without changing its accessible name, the budget rules or ledger output.

## 20 December 2026 · Public DAO guide

The Assembly reads only a published aggregate. Check the closing instant and the current
voting period before displaying it. The journal decides what can be published. Keep the
receipt search on the device and separate from any private wallet status or proof.
Recheck absent, invalid, unavailable and out-of-order replies with
`node scripts/check-dao-results.cjs` and the existing pilot and offline browser checks.

The Charter draft and the proposed allocation use the same starting supply. Show
the current founding rate from MONEY and the separate pilot rate from PILOT. The
three-year illustrations exclude fee burns. The 5% validator pay rate is based on
bonded stake. A training snapshot is a reviewed example and never authorizes payment.
Coordinate any shared data helpers with the wallet and journal reviewers. Retain the newest
offline shell version if another change updates it during review. The cached chamber
uses the same static HTML for each language. Never cache a language choice or API read.

## Neutron trial evidence

Collect the two fixed-height block records with the
[operator guide](../../docs/NEUTRON.md#collect-one-observers-block-evidence).
Keep independent sources and provider identities in the operator's own notes.
An observer slot includes public block and transport facts. Permissions,
software support, genesis and fees still require independent checks.

Use the report with `verify-plan --network-review` to compare exact gas,
price, denomination and creation costs against the unsigned pair and its
five local builds. Check prices that yield the same rounded transaction fee.
An explicit zero creation fee corresponds to an empty creation amount.
This review is evidence of agreement. A concrete trial requires approval.

## 20 December 2026 · Senate navigation

PR 83 added the chamber and 27 seats. Check the visible language, text size and
destination together. Changing the language rebuilds the previous and next links.
Keyboard and touch navigation need the current links, including in right-to-left
languages. Keep static English and carry a language choice only to Senate pages.

Use the circular chamber when each seat fits a 44px target and a grid below that
size. Verify all 27 direct links in both directions. Run `node scripts/check-senate.cjs`,
`node --test test/dao-hub.test.js test/senate.test.js test/offline-game.test.js`
and the existing reader checks. Check the cold offline route with the matching
DAO guide and cache update. Keep the existing forum and wiki links available.

## Reader languages

The bookshelf uses the game's 35 human locales. Language links carry only
the page language, reading view and section. Changing language starts a new
visit. An unlocked title separately shows the language of the actual file.
Keep the English filenames and original numbered titles. Offer only
independently approved PDF translations through the reader download flow.
Do not treat translated button text as evidence of a translated PDF.

Check short phone viewports, right-to-left labels, keyboard focus, the
English fallback and reduced motion. Pip's public shelf keeps its direct
PDF links and browses the published catalogue on the device.

## 20 December 2026 · Reader choices

[The bookshelf](../../public/books.js) offers a separate download and
optional adult NFT request. Verify the three numbered filenames, invite
withdrawal and the reading-only state after the last mint request. Change
books during a request and leave during wallet approval. On return, expect
a fresh visit, empty input and no active signature. Keep the public puzzle
[on Pip's page](../../playground/pip-books.html) playable with a keyboard.
All public links work without JavaScript. No youth login, storage or wallet.

## 20 December 2026 · Numbered reader editions

Keep [public quizzes and private invitations](../../tools/library/READERS.md)
distinct. Solving a shared number is never proof of identity. Check the
owner's release of each final reader separately. Withdrawn or changed files
close the download and block a new mint request. Tayo's historical first
edition stays distinct. Broad legacy invitations cannot open a numbered
reader. Reissue older custom invitations privately if needed. No private pin
belongs in a wallet message, public metadata, repository or screenshot.

Test mismatched titles, a second wallet after the allowance, stale approval
after signing, a private sibling edition and the exact attachment names.
Publishing, the library restore and the release vote remain separate.

## 21 December 2026 · Practice and the phone menu

Reviewed the new film, drawers and bottom navigation at `3154af8`. The two Menu buttons now share their
handler and restore focus to the visible opener. A still film waits at frame one. Scene controls stay in
place as captions change. The games list scrolls below its heading. Returning from the age step puts focus
on the relevant control. Both copies of a completed game show the same temporary status.

The optional `scripts/check-practice-guide.cjs` exercises Dutch at 320 px with bigger text, English on a phone
and desktop, and Arabic at night. Five older flows now open the same guide before requesting the board.
No new storage, translation, dependency, access rule, account flow, game result or economic change.
Coordinate the service worker revision with the other UI work before release.

## 20 December 2026 · Assembly appeal rehearsal

The [appeal](../../public/jury-appeal.js) uses the existing Assembly
rules on three possible endings to one contested story. Two hundred
eligible voters determine turnout. Abstentions count toward quorum.
A tie or low turnout ends the vote on day 35. Only adoption reaches day 38.
Keep the earlier jury card intact and return focus when leaving. This is
offline practice with no wallet request, public vote, prize or effect on
a treasury. Test all three paths with sound off and larger text.

## 20 December 2026 · Replaying a shared world

In the [private collection](../../public/collection.js), open individual
results only on request. The signed link and validated history decide
which games can have a day receipt. Keep earlier proofs intact and their
timestamps private. Use only this unlocked player’s drawings for a
[replay](../../public/world-replay.js). Check all available fingerprints,
including on a mixed old and new path. A match covers game fields only.
Test a missing parent, corrected guess, cancelled read, player switch,
lost wallet eligibility and a reply that arrives after closing the card.
Verify that Replay makes no request and stores no information.

## 21 December 2026 · Reading a contract snapshot

The office shows role-authorized data for one block. The testnet models pay
and training work. Keep supply inflation separate from the rate on bonded
stake. The reserve duration counts full years. A positive remainder can cover
part of a year. A zero yearly cost can coexist with bonded stake. Use the block
time when comparing a pause, even if the device clock is different.

Lists hold up to ten entries each. The server may discard earlier rows even
when it finishes paging. Check the partial indicator and keep missing counts
distinct from zero. Test the narrow table labels and the desktop headings
with fictional snapshots. Run the office, office-view, dao-contracts and
wallet-visit tests together. Preserve the existing role and request boundaries.

## 20 December 2026 · Reviewing the five Neutron builds

The [source comparison](../../docs/NEUTRON.md#0-confirm-the-network) leaves
current operator support open. Two people can compare their observations
with the [offline checker](../../scripts/dao-network-review.mjs). Test a
blank report, a retracted release, stale blocks, shared providers, missing
permissions, a changed build and both zero and unknown creation fees.
An agreement still needs independent review. Keep the report outside
Git. No keys, URLs, names or account addresses belong in it.

## 20 December 2026 · Initiative signatures

[Charter II](../../docs/CHARTER.md#part-ii-the-assembly) counts the whole
membership when an initiative opens. The [Assembly trial](../../contracts/dao-assembly/src/lib.rs)
reads the member count from the equal-weight list. Use the electorate for
turnout. Keep the two checks separate. Test 1,001 members with one newcomer
and 3.5% of 400 under a changed rule. Both runtimes must require 14 in the
second case. This source revision leaves earlier proposals and their recorded
thresholds intact. Review a new Wasm build before considering any trial.

## 20 December 2026 · A picture from the jury

The [practice card](../../public/jury-card.js) draws the final mosaic,
score and rank on this device. Each cover has the same six input fields.
Keep the preview and download identical. Closing the panel discards the
preview. A downloaded picture remains visible to anyone with that file.
Test all three covers offline and check long labels, right-to-left layouts
and reduced motion. A picture carries no membership, vote or ownership.

## 20 December 2026 · DAO membership review

Keep the public lookup separate from signing. A returning wallet can already
have a listing even when the current player has no signed link. Show the
effect on its name before updating it. Use the [reviewed action](../../public/membership.js)
and the unchanged [wallet wording](../../public/dao-words.js). MetaMask login
uses a separate message and a shorter nonce. Test both. Older installed
clients may still ask for a challenge by GET. New requests carry the
nickname approval only in a POST body. An uncertain reply means the holder
should check the public list. The local exercise never calls either route.
No live signature or external database is needed for the [tests](../../test/dao.test.js).

## 20 December 2026 · Pip’s world jury

For the [private exercise](../../docs/DAO.md#try-pips-world-jury), keep the
player's score, the world's rank and the signed account history separate.
Use the Charter model for fictional verdicts. Never turn a simulated tally
into a DAO vote or a token. Test direct links, returning to the launching
control, a lock in another tab, offline replay and unavailable Web Crypto.
The art follows the story. Only the small corner window shows the mosaic.

## 20 December 2026 · Wallet questions

The [wallet quiz](../../public/wallet-quiz.js) advances only on an explicit
yes. Help stays on the current step. Existing completed profiles retain
their local setting. A quiz flag cannot establish identity or a right to
vote. The [translation check](../../scripts/untranslated.mjs) includes the
questions, explanations and controls even when a playful language is selected.
Test the skip path and returning from a wallet prompt with a locked profile.

## 20 December 2026 · Private world collection

The [collection](../../public/collection.js) reads existing account totals and
individual games on separate taps. Never infer ownership from a profile or
group games by wallet text. Only a current signed DAO link can give a game a
root. [Account reads](../../server/account-export.js) suppress ancestry when a
history exceeds the display window. Keep the full paginated export independent.

## 19 December 2026 · Jury thresholds

[Part VIII](../../docs/CHARTER.md#part-viii-worlds-and-their-facts) requires a
share of every seat. Use `juryThreshold()` for displays and `verdictOf()` for
final counts. The [tests](../../test/governance.test.js) cover all 3,276
possible tallies for 25 seats including missing replies. Identifying jurors,
collecting individual votes and enforcing the deadline are outside this model.

## 19 December 2026 · Symbol discussion

The [working draft](../../meta/analysis/DAO-REVIEW.md#draft-motion-for-dkt)
compares pages 10 and 17 of edition `1866d0487f43`. Repeat the registry check
by symbol, then inspect denominations separately. The example runs from
January to April 2031. A text motion has no timelock action. Keep the
Assembly decision and any later signed release separate.

## 19 December 2026 · Count whole ballots

In the [local voting model](../../public/governance.js), 39 of 200 eligible
members falls one ballot short of a 20% quorum. Compare [the boundary cases](../../test/governance.test.js)
with the Charter. The model now reports ballot counts and uses the same whole
numbers to decide. A custom majority just above two thirds must still be met.
Contract code and voting policy are unchanged.

## 19 December 2026 · Neutron evidence

The [network record](../../docs/NEUTRON.md#0-confirm-the-network) separates the registry
and software handover from current operator confirmation. Check each of the five
messages against its Rust inputs. Keep the two clock replays and local build
checks separate from evidence of uploaded code or live treasury control.

## 19 December 2026 · Independent treasury review

Run the [three-of-five example](../../tools/wallets/README.md#rehearse-a-time-lock-with-three-of-five-signers)
and check the exact five percent boundary. The Assembly result, overlapping waits and
fictional confirmations are independent. The Rust trial has no signer threshold.
Only a separate decision can resolve recovery without a veto. Keep the public
file unpinned until the independent file and custody checks have passed.

## 19 December 2026 · Open a book from the first screen

On [Books](../../public/books.html), try the reading shortcut with the keyboard,
submit an empty field with Enter and return to the shelves. Check the focus ring
above both floating controls in larger type. Test a download with a synthetic
response only. Leaving the page clears the form and stops the pending request.
The separate NFT prompt still requires an adult choice.

## 19 December 2026 · Maps in the reading menus

Check [each reading header](../../test/adult-navigation.test.js) against the current
view. Map returns to the age island. Project map opens Raven, and Roadmap goes
to the journey ahead. Rebuild the static discussions and patron pages with
`node scripts/community-demo.mjs`. The forum and guide also support larger
type without JavaScript. Keep the two preview modes in the offline checks.

## 19 December 2026 · Returning to a page after language choice

Run [the keyboard and language checks](../../scripts/check-languages.cjs)
on a narrow phone. From All languages, choose the current language, use Back
and Continue, cancel, then try another script. Each path should restore the
page and menu focus. A standalone language bookmark has a Home button.

## 19 December 2026 · Reading offline

[Install both sizes](../../public/sw.js) of the static previews, then try
`/wiki.html?slow=1#seats` and `/forum.html#room-music` offline in fresh tabs.
Switch size and go back. The [worker checks](../../test/offline-game.test.js)
keep section names, unrecognized queries and private responses out of the cache.

## 19 December 2026 · Following a review

Use the [four offline exercises](../../docs/README.md#try-a-review-without-an-account)
on the same revision as the rules. Check the [adult worksheet](https://github.com/theRaven-cod3X/The-forum/blob/main/PROPOSALS.md#read-the-two-clocks)
against the example. Keep youth suggestions on paper or in the talk corners.
The game guide links to public material only. Private sources stay with their owners.

## 19 December 2026 · Community reading paths

The [music-room question](../../public/community.html#proposal) is a fictional example.
Only a person can approve new wording. No conversation or answer is collected.
Run `node scripts/community-demo.mjs` after editing room or guide targets. It
also writes the topic stylesheet for the script-free views. Check the [reading
paths](../../test/community-preview.test.js), keyboard and larger text before opening
any live doors. Leave youth talk corners and their ideas on the device.

## 19 December 2026 · Review and the adult office

Read the [D1–D13 evidence](../../meta/analysis/DAO-REVIEW.md) beside the historical audit.
Use [the office checks](../../test/analytics.test.js) for role access, small groups,
badge publication and withdrawal. Only the two-count endpoint feeds the summary.
The full report still contains public addresses. Keep DAO adoption, custody, the
working symbol and the live database review open until independently established.

## 19 December 2026 · Caption Replay

[Check the proposed caption control](../../docs/DAO.md#a-worked-example)
against the community worksheet and the [offline example](../../test/dao-proposal.test.js).
Only the adult tutorial is in scope. Count the Assembly decision and the separate server
wait from the right starting times. The example grants no authority.

## 19 December 2026 · Bridge exercise

Run the [six-card exercise](../../bridge/README.md#count-six-cards-once)
beside the single-snapshot check. A successful lesson includes both expected
holds. Keep individual examples fictional and the snapshot aggregate only.

## 19 December 2026 · Unsigned trial review

Start with [the two clocks](../../docs/TESTNET.md#what-the-two-clocks-tell-you).
The [offline comparison](../../test/dao-plan.test.js) needs no signer or network.
Confirm the named builds and beneficiaries separately. The fixtures cannot establish
a deployment or whether the intended network still accepts these contracts.

## 19 December 2026 · Places and destinations

Check [the island links](../../test/places-map.test.js) and [the adult menus](../../test/adult-navigation.test.js)
alongside the youth and Raven checks. The adult game and its catalogue have their own
Raven links. Shared pages keep neutral destinations even when an adult presentation
is requested. Set the route on the anchor, before a visitor copies it or opens a new tab.

## 19 December 2026 · Language choice

Use `node scripts/check-languages.cjs --all` in the optional browser test environment.
The first screen offers the first supported language. Region suggestions require a separate
choice and use only an explicit browser locale region. Keep location permissions disabled.
Regional badges are language marks, never claims about a visitor’s country. Retest the
offline shell after changing any module used by the selector.

## 19 December 2026 · Independent wallet comparison

Use the [two read-only checks](../../tools/wallets/README.md#match-an-independent-fingerprint)
on the same file. A digest supplied for comparison never installs a pin. The repository pin,
independent custody evidence and an adopted release are separate requirements. Keep all
three outside the test exercise.

## 19 December 2026 · Raven public editions

Use the [Raven activation guide](../../deploy/HOSTINGER.md#raven-project-map-and-author) for the six
`raven.` sites. Each gets a public project map, a short version of the twelve stages and the
author’s letter. The letter is editorial copy signed R.P.T.P. Keep the existing music, seven
dedications and disclaimer as the source. Never feed an export of private notes to the site.

- Regenerate public HTML with `node scripts/raven.mjs` after editing sources. The public route
  selects the edition before JavaScript, and only registered public assets are served.
- The original island map, longer journey and old bookmarks keep their meaning. A view on Mars
  can suggest a youth destination. The adult map is linked from the separate adult game and catalogue.
- Use `bash deploy/handover.sh raven` for the six blocks only. Loopback and browser tests do
  not check public DNS, certificate issuance, approvals or a real service. No live switch took place.
  Follow the library and DAO checks separately. Keep the deployment pause in place.

## 19 December 2026 · Connected project review

The [eight subjects](../../docs/README.md) lead from the wallet reader through the testnet,
bridge, DAO, open decisions and community to the local Pip experiment and back to the guides.
The [review register](../../meta/analysis/DAO-REVIEW.md) is the source to copy into the planning
workspace. Keep its historical table separate from the numbered engineering findings.

- Compare the public manifest in both readers. Genesis rejects known Cosmos vault accounts
  as holders. A different account is only a candidate until custody is independently verified.
- Run `node scripts/dao-rehearsal.mjs`, the locked Rust tests and the [bridge exercise](../../bridge/README.md).
  The recorded responses cover both clock modes. Check contract and reader changes together.
- The [testnet guide](../../docs/TESTNET.md) separates the book trial from the five DAO contracts
  and the proposed independent chain. No trial funds, operator accounts or bridge were activated.
- The [language lab](../../docs/PIP-LLM.md) uses five fixed public lessons and synthetic examples.
  Keep it offline and separate from the youth sites. The adult forum and guide stay previews
  until their own readiness checks pass.

Local review covered the Node suite, strict types, translations, 37 Rust tests and six Wasm files.
Resolve the DUK and DKT wording through the edition process. Leave history, signed documents,
wallet pinning, live approvals, private credentials and release selection to separate review.

## 19 December 2026 · Rename and privacy follow-up

Start from the rewritten history in a fresh clone. Preserve the current project guides, seven dedications,
art, signature, published editions, package ID and protocol labels. The earlier privacy proposal also
removed entire directories. Only its applicable controls belong in this review.

The review combines publication checks, reserved names, signed release checks, a separate DAO approval,
forum retention, public day precision, book disclosures and isolated Android signing. Use synthetic
players for handbook screenshots. Keep credentials, backup bundles and personal search terms outside Git.
Check [publication privacy](../../docs/IDENTITY.md) locally before any public activity. Historical commit
messages still include session links. Keep automated PRs off. Do not copy URLs into reports or mix old
checkouts with the rewritten one. Host configuration, a private library restore and formal release approval
are separate operator steps. No deployment took place.

Public dates use UTC days. Installed apps that expect short page links can use an in-memory
handle for up to 15 minutes. Keep exact times in the signed-in download, which now streams
all the player's games. Keep the 5,000-game cap on badge previews. Run all CI checks on a
protected release-candidate branch before publishing the reviewed SHA to main. A forced
deployment retry requires that full SHA, both approvals and the Charter wait.

## Earlier reviews

16 December 2026. Baseline main at bdc1186. PIP THE BOT LLM is the public name. Preserve PIP the Bot LLM on Play,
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
`node scripts/untranslated.mjs --check` as well. A review build of PIP the Bot LLM uses a separate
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

## Account history, erasure and Pip cancellation

- Keep the time and game ID together in gallery and private history cursors. Check the signed-in tag on every private page. Only visible games may supply a public cursor.
- The account download streams one JSON file in batches of 128. Wallet previews keep a compact history across batches so older roots and competing continuations count. The player view requests older pages through `next` only when the player reaches the current page’s end.
- Each Firestore erasure batch updates public summaries, world counts and private totals together. The local emulator passed interruption and retry after 100 of 101 games. Keep the historical ledger intact.
- A disconnect before Pip commits an answer releases that pending turn. Keep the provider cost reservation for requests already sent. Verify disconnect behavior through Caddy during an approved staging run.
- No production changes. The signed release approval, private book restore and VPS checks remain separate.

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

## Community and DAO handover

Use the adult game origin for the DAO. The DAO shortcut redirects there and
crypto.gameoflife.digital serves the adult Raven map. Keep the senior game on
its own host. DNS, live routing and the service integrations need operator
verification. Membership progress is private and advisory. The Senate exercise
does not cast a ballot or grant office access.

Check existing forum and wiki aliases with their administrators on upgrade.
Use the reviewed public sources in public/project-articles.js for the editable
wiki library. Follow deploy/COMMUNITY.md for the create-only import. Re-running
it must preserve every community edit. Keep private repository material out.

## Proof of Game and advisory DAO

Start with docs/PROOF-OF-GAME.md, docs/PILOT-BALLOTS.md and docs/TREASURY-PILOT.md. The new allocation is an amendment proposal. Keep historical v1 records, book fingerprints and chain authority intact. Test both membership backends and expiry before enabling a private advisory journal. Sweep retired journals and private exports at their deadline. No test election, wallet receipt, grant illustration or compute approval can authorize a live action.

Compare scripts/world-chain.mjs --fixtures with tools/worldchain. Training examples use synthetic roots only. Keep the operator lab off the game server. Review any source, rights, model, scoring or checkpoint change independently. Do not silently republish a simulation.

## Mars and Pip’s games

Run the workshop and four age routes with scripts/check-flight.cjs. The normal adult arrival is #games. Larger text retains ?slow=1. A route selects a view only. Keep the local age check for practice and the PIN for existing profiles. The Games room is the script-free forum preview until the separate service is available.

The gallery sorts the loaded pages together with the unlocked player's local games. The friends list is a private selection of public numbers on that profile, with no reciprocal relationship, lookup endpoint or notification. Never infer a friendship from a name, invite or someone else sharing the device. Run scripts/check-game-gallery.cjs and scripts/check-shared-device.cjs with local Chromium when changing gallery filters, account entry or game detail navigation.

## Responsive layouts and links

Use the prefixed Tailwind utilities for structure. Colours, type, art and motion remain in each site's CSS. See CONTRIBUTING.md for refreshing the checked-in stylesheets. The shell and navigation files must match between crossroads and playground.

Run scripts/check-place-links.cjs with local Chromium when changing Explore, view switching or flight transitions. Keep Raven links on the selected public edition. Leave section anchors intact. Adult shortcuts come from the unlocked view. The forum and wiki still use local previews. Test the drawer, the gallery and the game shelf at 320px, in landscape and with longer labels.

## Connected community pages

Keep Games, DAO, Wallet, Forum, Wiki and Raven in the same order across adult pages. The public Wallet shortcut opens the DAO guide. Entering a player profile or using a wallet still needs the existing local checks and a deliberate action. Keep player shortcuts out of locked and registration views. Do not copy the adult menu into a youth edition.

See CONTRIBUTING.md for the three refresh commands. Leave the utility rules out of views.css, which loads after styles.css on some pages. Check mobile section navigation, Escape, history, large print and keyboard focus with the fixed help controls present. The forum and wiki remain read-only examples until the live services open.

## Arrivals, free questions and adult support

Use `scripts/check-arrival.cjs`, `check-place-links.cjs`, `check-readers.cjs` and
`check-workshop.cjs` with local Chromium. Test the first film, a returning device, an empty
player list, practice, shared profiles, quiet mode, keyboard navigation and a large-print reader.
Animate the incoming page only. A handoff must never show an image of the previous profile.
The public sites keep their own editions. The game server also refuses requests for the
separate crossroads, garden, workshop and shop domains.

Use [deploy/PIP.md](../../deploy/PIP.md) for private operator checks and
`scripts/check-support.cjs` for the two adult entrances. Free answers stay on the device.
Only the operator can create missing reviewed FAQ documents. A revision of a previously
seeded record requires review. The planner can suggest a topic for one turn only.
A Firebase account has up to three live answers per UTC day. Other registered adults have one.
A verified grant raises the daily total to five. Keep one daily counter across all sessions.
Review voice and total provider limits together. Costs stay pending until checked. Keep OpenBank
off until the project recipient, public name, privacy and allocation have independent approval.
No live database, payment, model, provider or production changes were made in this review.

## 20 December 2026 · Settings and paused play

Settings lives under the header. Pair its paper with its own ink and reuse the menu's
Tab handling on the persistent card. The running and paused views share the same controls.
Scope the secondary Skip treatment to a paused scored round, including replay. See the
[local review](codex-ui-review.md#settings-and-paused-play-on-6d65ad6)
for the keyboard and short-screen checks. No change to game state or saved results.

## DAO explainer for GitHub Pages

The independent static guide is in `pages/`. Only that tree belongs at the root of `gh-pages`, with
`.nojekyll`. Keep the rest of the repository, the game deploy and its signed approvals separate.
Check the sample tally against `public/governance.js` and all 27 fields against `SEATS` on edits.
The Assembly must confirm the draft Charter. The suggested four-year Imperátor office is a proposal
separate from the draft’s three-year founding period. The text files in the static site include
the font licences and a GitHub-readable explanation. Neither version changes DAO rules.
## Navigation across Pip’s sites

Keep the two copies of shell.js and shell.css identical. Family has no breadcrumb
row, so its return link must follow the selected view on its own. Age fragments
only choose a presentation. Game tab titles follow the screen after routing,
without player information. The Books to Codes shortcut uses a fixed catalogue
key and leaves scanned signatures on their existing verification path.

Run scripts/check-flight.cjs, scripts/check-arrival.cjs and scripts/check-offline.cjs
with Chromium to cover those paths. Small phones can still require scrolling for
secondary controls. Check the drawer with a real screen reader and confirm live
host routing separately. The forum and guide in the app remain local previews.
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

## 25 December 2026 · Long reading pages

The guide, forum, tokenomics and adult bookshelf opt into the reading layout
in page-views.js. Keep the existing fragments, including the short puzzle
addresses. Run scripts/community-demo.mjs after changing the room, topic,
seat, catalogue or print sources. Cache v142 covers these pages together.
The local browser comparison in scripts/check-long-pages.cjs accepts a
picture directory and a baseline commit. It passed in installed Chrome at
five sizes, in German and Arabic, by day, by night and at Christmas, and
without JavaScript. The full suite passed on a computer outside the sandbox.
Not tried: a physical phone, Safari and a screen reader.

## 25 December 2026 · Harbour and sky

The wallet embeds the entire page directory. The harbour and sky share the
bay in harbour.js. sea.js keeps the chart projection common to steering and
painting. The sky reads the same local records as the world and Godot.
Run scripts/check-harbour-sky.cjs with CHROMIUM_PATH and a picture directory.
It uses only fixtures; a size as second argument runs that size alone, so
four can run side by side. In a sandbox without listening sockets three Go
tests need a separate run.

## 25 December 2026 · A city to try

The display uses the existing citizen seed and city minutes. Four seven-day seasons are visual only.
Keep all building previews on the same fit, hinder and build path as manual placement. Guide visibility
uses the existing wishes setting. The map and models are cached separately. Refresh the still picture
when visible state changes, including damage, citizen calls and the player's selection.

The city and related page tests passed (58 including eight new view tests), as did the project type check.
The local wallet suite passed 38 tests. Three require a loopback test server unavailable in the sandbox.
scripts/check-city.cjs passed in Chrome at four sizes, light and dark. A first picture takes 110 to 240 ms,
as before, and a later one under 45 ms. Not tried: a physical device, Safari and a screen reader.

## 25 December 2026 · Drawing the city border

The renderer can show spikes, wall, toll and tower before the rules register them. It indexes plots
for drawing because the simulation's occupancy table needs a known width for every kind. Wall and
stake models use the four joins as seen by the camera. Gates line up with the road, using adjacent
wall sections to settle ties. Only a boolean true for shut lowers the bar or stretches the chain.
The floor can stay cached while a gate opens. The light sample in scripts/check-city.cjs bypasses
save validation and renders both views with one camera.

All 43 city tests passed, including 12 view tests. The project type check passed but excludes this
page. A separate canvas recorder checked 480 frames across four sizes, five zooms, three tilts and
four turns, with a cart and a pedestrian under the gates. Integration with the upcoming rules
remains to be checked.

## 25 December 2026 · Variable border footprints

The earlier one-plot sample passed Chrome at 390×844 and 1280×800. The revised pictures use
the item's plot width, then the rule width, with a one-plot fallback for unregistered kinds.
The final widths are still open. Keep the model unit at one plot and cache the entire section,
including the offsets where neighbours meet it. The light sample has an overview and four
close-ups from each of two directions. The beam and chain have heavier outlines at every zoom.

All 47 city tests passed, including 16 view tests. The project type check passed. A canvas recorder
checked 1,920 frames at four footprint widths and four viewport sizes, including traffic at both
gates. Peak repeat paint count was 863. The revised sample passed Chrome at all
four sizes. The final rules remain untested.

## December 2026 · Pip's screens and playable worlds

The current web routes use the plain pages in public, playground and crossroads.
The local practice pair lives under tools/dukat-chain/cmd/dukat-wallet/page.
Those two pages are embedded in the Go binary. Rebuild it to see their new
layout. Their scripts and wallet operations have not changed.

The home and board styles live in public/pip-theme.css, game windows and
scores in arcade-polish.css. civic-look.css and jury-reader-look.css cover
the community and readers. The artwork is local. Keep the offline shell
list in public/sw.js up to date when changing filenames. The weekly animal
comes from the same world rules as the board. The Christmas switch selects
the snowy home scene. Use scripts/themes.mjs to update generated CSS.
Cache v144 includes the planet map and illustrated screens together.

The optional replay reads a separate field and keeps a maximum of 25
snapshots for the open round. It starts the second half from the saved
board with the extra patterns. It never advances the player's real match.
The gallery and score lists continue to use the current player's data.
When changing the shared world, edit public/shared-world.js and run
node scripts/shared-world.mjs to update the garden and workshop copy.

Check the filters with scripts/check-scene-games.cjs and the mobile menu
and replay with scripts/check-game-gallery.cjs. Run check-arrival.cjs,
check-offline.cjs and check-place-links.cjs as well. Use a temporary
directory outside Git for tests. The offline library and invitation checks
reject any ancestor with a .git marker, and release tests expect private
fixtures (umask 022). No deployment is part of this change.

On the Ubuntu 26.04 runners both Node versions failed the web build
handoff in the deployment sandbox, even though it passed locally. Copy
the bounded archive to the private work directory before extracting it.
The deployment test uses a smaller limit to exercise the oversized case.
Keep the plain-file, language, rollback and cleanup checks in place.

Go's default ten-minute limit expired during the ship test in the Chain
workflow. Allow twenty minutes for the full rehearsal package within the
existing 45-minute job. The four-machine test runs separately. For local
checks, use an isolated network because the wallet fixtures listen on
fixed ports 8119 and 1317.

The founding land in TestAFinishedGameOpensItsPlanet can yield too
little wood for a ship in a single harvest. Collect each time the store
fills, checking the founder's actual goods before launching. Advancing
the clock farther without collecting cannot increase a full store.

Tauri checks the bundled files even during cargo test. The desktop job
needs a placeholder for every generated part, including dukat-net.
