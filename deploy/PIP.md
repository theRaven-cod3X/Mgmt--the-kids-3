# Pip on Hostinger

The garden and workshop serve prepared questions locally, including with scripts off. They have no
sign-in, wallet, live chat or Firestore client. Keep uploads disabled. The steps here apply to the
adult game and its accessible view. An 18+ declaration is self-reported. A login, URL or wallet
cannot verify age.

## One adult sign-in

Follow [Firebase setup](FIREBASE.md) to check both web apps in `pip-the-bot-dbd88`. PIP THE BOT LLM
provides the adult login. The PIP-THE-BOT client runs inside the game and reuses an unlocked
player’s server session. Existing game logins still work. There is no account merge or second prompt.
Firebase identity deletion affects the whole project's linked sign-in methods.

Use a private administrator session to merge missing settings into the existing protected
`/etc/game/game.env`. Keep `ACCOUNT_SECRET`, `ADMIN_TOKEN`, `NICKNAME_SECRET` and all existing
values intact. Never print settings, source the file as a shell script or place credentials in the
release. Use one game process with persistent `office.db`. These checks require no service restart.

## Populate the reviewed questions

1. Inspect the active rules, database name, EU location and IAM as in
   [Hostinger setup](HOSTINGER.md#optional-shared-memory-in-firebase). Confirm both authenticated
   and guest clients are denied direct reads and writes to both collections. Keep the game service
   account separate. The seed operator needs the named database credentials only.
2. Run the offline plan from this release. For the connected commands use the service user with
   privately injected `FIREBASE_AUTH_PROJECT_ID`, `FIREBASE_AUTH_APP_ID`, `PIP_FIREBASE_APP_ID`,
   `PIP_MEMORY_PROJECT_ID`, `PIP_MEMORY_DATABASE` and `PIP_MEMORY_CREDENTIALS`. Both project IDs must
   equal `pip-the-bot-dbd88`. The two web app IDs must differ. Use `pip-memory` in `europe-west1`
   or `eur3`. Set no emulator or endpoint overrides.

   ```sh
   node scripts/pip-faq.mjs
   node scripts/pip-faq.mjs --check
   ```

3. A missing count returns a nonzero exit. Continue only on a verified target with missing records
   and approved write access. Stop on any conflict or error. The seed creates missing documents in
   one conditional commit, verifies all 317 and refuses to replace existing content.

   ```sh
   node scripts/pip-faq.mjs --apply
   node scripts/pip-faq.mjs --check
   ```

Expect **317 verified records** in `faq`: 13 game entries, two per youth page and 300 prepared
questions for children, each with its category, subcategory and tags. A current
17-entry installation should have 300 missing. Keep its existing records unchanged.
The youth pages serve their own files. The game reads only the 13 approved adult records
during startup. No player interaction causes a Firestore write. The model's optional next
question lasts for that response alone. Ignore any old `suggestions` records. Omit all three
`PIP_MEMORY_*` settings to use local answers without Firestore.

Separate the read-only service from the seed operator. The service needs database metadata
and individual document reads on `pip-memory` alone. Only the operator needs temporary create
permission, after a separate review of the target, ID list and missing count. Run the operator
commands in an isolated process. Never give the running game the writer’s credentials.

## Switch on Ask Pip together

New answers for a child with a grown-up are off by default, and no menu links to the page. Two switches must both be
set: `PIP_CROSS=passed` and `PIP_CHILD_DAILY_ANSWERS`. The cross is the last check of Pip’s values before he answers a
child, and only the owner says it is passed. Before switching them on:

1. Ask OpenAI for zero data retention on the project and wait until it is confirmed. OpenAI's terms do not allow
   personal data of children under 13 without it, and a typed question can hold some by mistake.
2. Check the prices of both models against `PRICES` in `server/office.js`. The answers share the USD 20 voice budget.
3. Run the 32 test messages through both models and have a person read every answer.
4. Update the privacy notice.
5. When the owner says the cross is passed, set `PIP_CROSS=passed` and `PIP_CHILD_DAILY_ANSWERS`, for example to 50,
   and restart the game. To stop, remove either one and restart.
6. Put the link *Ask Pip together* back in the menus: `scripts/site-menu.mjs` (then `node scripts/community-demo.mjs`,
   `node scripts/raven.mjs` and `npm run layout`), `public/stage.js`, `public/community.html` and `shop-adults/catalogue.html`.
   `test/pip-kids.test.js` holds the menus to this rule.

Questions that grown-ups chose to share wait in `office.db`. Read them as the service user, with `OFFICE_DB_PATH` set:

```sh
node scripts/pip-shared.mjs
node scripts/pip-shared.mjs --approve 12
node scripts/pip-shared.mjs --erase 12
```

Approving prints one line. Read it again for personal details and check the facts, add it at the end of `items` in
`scripts/pip-kids.json`, run `node scripts/pip-kids.mjs` and `node scripts/pip-kids-words.mjs`, and open a pull request.
The tests hold it to 35 words, 15 in a sentence, so shorten it if they say so. It shows in English until its
translations are added to `scripts/pip-kids-words/`. After the release, run
`node scripts/pip-faq.mjs --apply` as above so that Firebase holds it too. Then erase the waiting copy.
The nightly backups of `office.db` still hold erased words until those backups expire.

## Set daily answers

An unlocked adult account, a valid server session, available model budgets and a successful
review are required. The server reads the account’s verified sign-in method. Prepared questions
stay on the device even if a live service is available. The personal limits reset at UTC midnight.

| Private service setting | Default and maximum successful answers/day |
| --- | --- |
| `PIP_FIREBASE_DAILY_ANSWERS` | 3 for an account verified through Firebase |
| `PIP_REGISTERED_DAILY_ANSWERS` | 1 for other registered adults |

A single digit can lower a limit to zero. A larger digit is clamped, malformed settings disable
the affected base allowance. To run prepared questions only, disable paid chat as well as the
testnet flow. No per-person monthly history is needed. Changing client options cannot select
an account tier. Profiles using the same account share one counter.

Compare the public Love Pool state with the signed balance after a pause. A player may have
unused answers even while the service is unavailable. The wallet offer must stay closed.
Retrying checks availability without forwarding messages typed while the pool was resting.

## Verify the testnet grant

The optional grant raises that day’s total to five. Leave all three settings below unset to disable
the grant flow. Before any activation verify that the approved Neutron testnet is still `pion-1`,
that the faucet holds valueless test coins and that the LCD returns the expected indexed transactions.
Use a trusted HTTPS service. It receives the public address after the wallet proof. The verifier
trusts that service for chain data. It does not run its own consensus client.

| Setting | Required public identifier |
| --- | --- |
| `PIP_GRANT_REST_URL` | HTTPS DNS origin of the approved Cosmos SDK v0.50+ LCD with transaction indexing |
| `PIP_GRANT_CONTRACT` | Neutron token factory contract address with 32 bytes |
| `PIP_GRANT_FAUCET` | Separate approved testnet sender address with 20 bytes |

The operator can prepare a single unsigned bank transfer for an eligible adult. First check the
faucet history for an existing or pending grant today. Never send a duplicate. Use only a public
recipient address and reviewed faucet and contract settings in the offline signing workflow.
Keep wallet addresses out of shared command histories and logs.

```sh
umask 077
node scripts/pip-grant.mjs "$RECIPIENT" "$(date -u +%F)" > "$PRIVATE_DIR/unsigned.json"
```

Use a fresh private output path. Review the recipient, network, fee, gas and memo independently.
The planner neither signs nor broadcasts. An authorized operator must approve each transfer outside
the app. There is no automatic faucet or mainnet path. A dated memo limits recognition by Pip.
The transfer itself is public and permanent. Never retry a pending payout on a failed lookup.

The verifier expects one successful `MsgSend` of `1000000 factory/<contract>/udukat` from the
faucet with memo `pip-grant/v1/YYYY-MM-DD` on that UTC date, a matching transfer event and at least
one later committed block. It inspects the ten most recent indexed matches. An unavailable or
inconsistent index blocks verification. Check the trusted index before retrying.

In the adult game, complete the wallet safety quiz and choose **Verify testnet grant**. Keplr or
Leap must support `pion-1`. The game checks the exact ADR-036 message before prompting. The
challenge is single use, bound to the session and expires after three minutes or at midnight UTC.
Signing links the wallet for that day and moves no funds. The receipt raises the ceiling once
per wallet and account per UTC day. An adult who already used two answers has three left. There is no separate token burn or transfer.
Prepared answers, refusals, moderation and errors cost no answers. The server counts a reviewed
answer when it commits the result. Losing the connection after that point can hide a counted reply.
Signing links the wallet for that day and moves no funds. The receipt unlocks five new handbook
answers once per wallet and account per UTC day. There is no separate token burn or transfer.
Prepared answers, refusals, moderation and errors cost no answers. Closing chat or leaving the Inbox
cancels a pending question. When the server sees a disconnect before it commits the answer, it
releases the player's reservation. Losing the connection after that point can hide a counted reply.
An upstream request already sent can still incur provider costs and remains in the spending ledger.

SQLite keeps a keyed account reference and count for that day. A grant adds keyed references
for the wallet and receipt. There is no email, Firebase UID, prompt or answer in this ledger.
One pending answer per account expires after two minutes. Account deletion clears the link and leaves
only replay protection until rollover. The active table drops previous days at startup, on use and
during cleanup. Apply the existing backup retention policy to `office.db`. Public chain records persist.

## Bound spending and verify

Use [the model settings](HOSTINGER.md#enable-chatgpt-for-adult-chat) with reviewed prices. All
OpenAI traffic through this ledger shares a USD 40 ceiling per UTC month, including outstanding
reservations. Voice, review and memory share a maximum of USD 20. The guardian defaults to
USD 10. A legacy voice setting above USD 20 is clamped. Daily limits also apply. A rejected answer may still incur provider
cost. The ceiling depends on accurate prices and a single durable ledger. It cannot cap other API
clients, Firebase, SMS, hosting or network fees. Check provider controls separately.

The EUR 25 voice and EUR 50 total targets assume an all-in rate of at most EUR 1.25 per USD.
Confirm the provider’s rates, tax and card charges privately. These are USD ledger limits.
If the conversion or fees could exceed the assumption, reduce the configured budgets below
the safe amounts or stop paid calls. Do not promise a final bank charge in EUR.

Run `node --test test/pip*.test.js test/love-pool.test.js test/office.test.js` and `npm run typecheck`
in the review copy. Use `node scripts/check-support.cjs` with the optional browser test tools.
In a controlled release, check a guest (zero), a registered adult (one), a Firebase adult (three)
and a confirmed grant after one or more answers (five total). Check refusal, two concurrent
sessions, UTC rollover and account deletion. Verify the youth sites make no such requests.
Keep the existing release in place until the owner's release checks and DAO review are complete.

## Verify running costs

The [public inventory](../server/running-costs.json) starts with every amount and `lastVerified`
set to `null`. Keep it that way until checked. In **hPanel → Billing → Subscriptions** open each
renewal and compare with **Billing → Payment history**. Check prepaid periods, currency, tax,
renewal dates and whether any line is already bundled.

- [ ] EU Hostinger KVM VPS plan, current recurring term.
- [ ] Domain renewals, one each for `gameoflife.digital`, `malign.io`, `malign.me`, `malign.tech`
      and `malign.shop`. Subdomains have no separate registration line.
- [ ] Optional forum mailbox and SMTP service, including separately billed seats.
- [ ] VPS snapshots and backup add-ons, only if billed separately.

Enter only whole monthly EUR cents in `monthlyEurCents`. Divide the recurring price including tax
by the months covered, then round to the nearest cent. Leave unknown items `null`. Use zero only
for a confirmed included, free or unused item. Record the date checked as `YYYY-MM-DD` in UTC.
Recheck at renewal. Do not include an invoice, identity, billing reference or account URL.
Review the diff, run `node --test test/love-pool.test.js` and load the file at the next approved
service start. The page shows the current voice limit separately from infrastructure prices.
The combined limit already includes voice. Neither limit is an invoice.

## Count gifts received

[The gifts file](../server/gifts-received.json) holds one hand-counted month: `month` as `YYYY-MM`
(UTC, not in the future) and `eurCents`, the whole EUR cents received that month across the bank
account and the approved fundraiser wallets, before the 20/80 split. Leave both `null` until the
first month is counted; the page then says "not counted yet". Count only after the money has
arrived. Convert crypto at the rate on the day it arrived and round to the nearest cent. Never add
a donor, a transaction ID, an address or a note: the file accepts exactly these two fields, and
a bad file falls back to "not counted yet". Review the diff, run `node --test test/love-pool.test.js`
and load the file at the next approved service start.

## Free look-alike questions

Before any paid call, the device and the server both compare a short message (at most six
meaningful words, 120 characters) with the reviewed questions and their translations. Only a
single clear match with at least 75% word overlap returns the prepared answer, for free and
without sign-in. A second topic, a personal detail, a lone "help" or an unkind word sends the
message on to the normal live path. Answers are never cached from the model: the server keeps no
transcript, so add a frequent question to the reviewed FAQ instead.

## Adult support

`/support.html` asks for the birth year on each visit (`age-door.js`). The unlocked game has the
same screen at `#donate`. A read of `/api/pip/love-pool` exposes only the UTC month, availability,
a broad remaining band, USD limits and the public inventory. Check the no-store response and
verify the two pages with the AI disabled as well. A gift never changes credits, gameplay,
membership or votes. Keep the published 20% for trees and 80% for the founder. The founder
may cover shared costs from that 80%. Confirm accounting for both shares before accepting gifts.

Keep [wallets](../docs/WALLETS.md) unavailable until independent review and the matching
`WALLETS_SHA256` pin. Only approved public founder fundraiser entries can appear.

**OpenBank stays off.** SEPA payee verification can disclose a legal name, even if a page
uses a pseudonym. Once enabled, the displayed payment instructions are public. An age
declaration cannot make them confidential. Keep the feature off for a personal account or
if the bank might reveal the founder. Require independent confirmation of a dedicated project
organisation account, bank display name, approved 20/80 allocation and privacy review first.

Only after approval, an administrator may set `PIP_OPENBANK_RECIPIENT` and `PIP_OPENBANK_IBAN`
in the root-only service environment outside Git. Set `PIP_OPENBANK_REVIEW` to
`verified-project-organisation` and `PIP_OPENBANK_ENABLED` to `1` only after those checks.
Never enter bank login data, credentials or a natural person’s details. Never log or share
configuration or response bodies. The checksum cannot establish ownership. Requesting the
card’s availability returns a flag only. A second explicit choice requests the public transfer
instructions. Clear the enable setting and restart through the approved maintenance process
to switch the feature off. No part of this app submits, verifies or records a payment.
