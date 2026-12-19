# Pip on Hostinger

The garden and workshop serve prepared questions locally, including with scripts off. They have no
sign-in, wallet, live chat or Firestore client. Keep uploads disabled. The steps here apply to the
adult game and its accessible view. An 18+ declaration is self-reported. A login, URL or wallet
cannot verify age.

## One adult sign-in

Follow [Firebase setup](FIREBASE.md) to check both web apps in `pip-the-bot-dbd88`. VIOLET NIGHT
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
   one conditional commit, verifies all selected records and refuses to replace existing content.

   ```sh
   node scripts/pip-faq.mjs --apply
   node scripts/pip-faq.mjs --check
   ```

The default selection covers nine records in `faq`, five game entries and two per youth page. Some approved
answers recur across age groups. The youth pages continue to work from their own files. The narrator
may change the next question for an adult topic in `suggestions` using reviewed IDs only. New text
requires editorial review and translations. The server serves fixed answers immediately and refreshes
suggestions in the background. No account data, wallet details, visitor text or model drafts belong
in this database. Leave the three `PIP_MEMORY_*` entries unset for local answers without Firestore.

### Optional arcade and invitation guide

The adult Invite page serves [nine English questions](../public/pip-game-tips.js) directly from
the app. Five explain the arcade games. Four cover public links, invitations for one adult,
offline play and privacy. The guide works offline. Opening it does not write to Firebase or send
Pip a message. The translated chat, narrator and youth pages keep their existing question sets.

To include the guide in the operator seed, review the exact release text and use the same
protected settings and checks above. The first command is offline. The second only reads.

```sh
node scripts/pip-faq.mjs --include-games
node scripts/pip-faq.mjs --include-games --check
```

An installation with the original nine intact should report 9 of 18 verified and 9 missing.
After content and write approval, create only the missing records and check the same selection.

```sh
node scripts/pip-faq.mjs --include-games --apply
node scripts/pip-faq.mjs --include-games --check
```

Expect 18 verified and none missing. Running the same approved seed again creates zero records.
A conflicting original or guide entry stops the whole batch. If another writer creates a missing
entry first, run the read-only check again and review any difference. Never delete or replace
records to force the check to pass. Invitation codes, player numbers, scores and game moves do
not belong in Pip’s memory.

## Verify the testnet grant

Live questions require OpenAI and a confirmed grant. Leave all three settings below unset to disable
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
Signing links the wallet for that day and moves no funds. The receipt unlocks five new handbook
answers once per wallet and account per UTC day. There is no separate token burn or transfer.
Prepared answers, refusals, moderation and errors cost no answers. Closing chat or leaving the Inbox
cancels a pending question. When the server sees a disconnect before it commits the answer, it
releases the player's reservation. Losing the connection after that point can hide a counted reply.
An upstream request already sent can still incur provider costs and remains in the spending ledger.

The game keeps daily keyed references for account, wallet and receipt alongside the answer count.
One pending answer per account expires after two minutes. Account deletion clears the link and leaves
only replay protection until rollover. The active table drops previous days at startup, on use and
during cleanup. Apply the existing backup retention policy to `office.db`. Public chain records persist.

## Bound spending and verify

Use [the model settings](HOSTINGER.md#enable-chatgpt-for-adult-chat) with reviewed prices. All
OpenAI traffic through this ledger shares a USD 50 ceiling per UTC month, including outstanding
reservations. The default limits of USD 20 for voice, review and memory together and USD 10 for
the guardian remain in force. Daily limits also apply. A rejected answer may still incur provider
cost. The ceiling depends on accurate prices and a single durable ledger. It cannot cap other API
clients, Firebase, SMS, hosting or network fees. Check provider controls separately.

Run `node --test test/pip*.test.js` and `npm run typecheck` in the review copy. Before any release
verify the live provider and chain in a controlled test. Confirm unsigned visitors get prepared
answers only, both sessions see the same allowance, the sixth new answer is blocked, refusal leaves
the count unchanged, and tomorrow requires a fresh grant. Check the youth sites make no such requests.
Keep the existing release in place until the owner's release checks and DAO review are complete.
