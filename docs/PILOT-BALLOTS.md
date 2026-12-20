# Private advisory ballot pilot

The pilot is **off by default**. One private journal serves one ordinary advisory
question and round. A vote cannot release software, move assets, mint a token,
award points, elect an officer or change the Charter. The sample ballot on the
DAO page remains practice. Use the adult game's wallet drawer for a signed vote.

## What members agree to

Membership and voting require separate signatures. A signed-in adult with a
linked Cosmos wallet reviews the exact proposal, UTC dates and one final choice
of yes, no or abstain. Keplr or Leap signs a free ADR-036 message. No transaction
goes to a chain. A saved address, office role or Firebase login alone grants no
vote. The treasury and team have no additional weight.

This is a **private review with public aggregate results**, unsuitable for
secret elections, recalls or censures. The service and authorized reviewers
can associate a choice with a wallet and signature. A member can keep a
downloadable proof. It can reveal the choice to anyone who gets a copy.
Sharing the receipt hash also links its holder to a published receipt.
Small groups and unanimous outcomes may allow inferences.

Leaving the DAO, deleting a game or closing an account never reverses a cast
ballot. The member should save the proof first. Withdrawal ends access to
that proof through the wallet. A rejoin cannot reuse the original place.
The separate pilot keeps its private roster and accepted records through
the review period, ending 30 days after closing. The service removes them
at the deadline on its next maintenance sweep, on access or on reopening
the journal. At least five votes are required to keep an aggregate result.
For a publishable round, the public question, totals and sorted receipt
hashes remain. For fewer than five votes, the question and closed status
remain, and the unpublished counts and hashes are erased. The operator
must also remove any separate copies.

Before inviting real participants, have the operator and privacy reviewer
approve the notice, retention basis, access and erasure handling, backup
lifetime and disclosure text. The pilot has no external audit. Use synthetic
accounts in isolation until review is complete.

## Prepare one round

Use the game service account on one trusted host with a reliable UTC clock.
Work in a new directory owned by that account with mode 0700, outside Git,
the release, the web roots and all static shares. Use a protected volume.
Keep the account, office and pilot databases separate, even when the game
uses Firestore. Do not copy the journal into deployment bundles.

Two operators should check the exact question, its reasons, the public
wording in every supported language and the scheduled 14-day window.
Allow the draft's deliberation period before opening. Publish no personal
details in the title or summary. Review a single unique proposal ID and
round across installations. Running multiple journals for one question
would defeat the single-record guarantee.

The private input has exactly two fields. `proposal` contains the fields
below. `roster` is an array of 1–1,000 approved entries. This schema example
uses placeholders and will be refused as written.

```json
{
  "proposal": {
    "id": "caption-replay",
    "round": 1,
    "title": "Caption replay",
    "summary": "Should the adult tutorial offer a button to replay a missed caption?",
    "opensAt": "2027-05-01T12:00:00.000Z",
    "closesAt": "2027-05-15T12:00:00.000Z"
  },
  "roster": [
    {
      "accountId": "<internal game account ID>",
      "address": "<verified canonical Cosmos address>",
      "joinedAt": "<exact UTC membership timestamp>"
    }
  ]
}
```

- Use a lowercase alphanumeric slug with optional hyphens, at most 64
  characters, and a positive round number up to 9999. Keep title and
  summary on single lines of at most 140 and 1,000 characters.
- Approve one adult per account and wallet from the active game store.
  The account ID is the random 24-hex game record ID. Never use a provider
  UID, login, name, key, session or player number. Match its verified wallet
  and the full signed membership join timestamp including milliseconds.
  No public directory or browser form can build this roster.
- Check eligibility at opening. The roster freezes before opening and can
  never grow. Each check requires that exact link to remain current. A
  member needs 30 elapsed days and seven distinct UTC days of verified
  wallet-linked adult shares since joining and strictly before opening.
  At least one such share must be less than 365 days old at opening.
  This pilot accepts game evidence only. Sign-in time proves no activity.
  Missing, legacy or uncertain evidence cannot qualify a member. The
  bounded recheck reads at most 256 newest games for that account.
  Deleting games or pushing evidence outside the window can prevent a
  pending vote. The approved roster does not prove a unique human.

## Operator commands

Use Node 22.13 or newer from the project root. Set `PILOT_DIR` privately to
the absolute 0700 directory above. Provide the reviewed input only through
protected standard input. The following assumes a temporary 0600 file in
that directory. Never paste the roster, signed votes or review file in chat.

```sh
umask 077
node server/ballot-admin.js init "$PILOT_DIR/round.db" < "$PILOT_DIR/approved-input.json"
```

Initialization requires a new file and a future opening. Invalid input can
leave an unusable empty file. Never overwrite or recreate an active round.
After checking initialization, remove the temporary roster from staging
and its backups. The journal stores a proposal-specific digest of the random
account ID, the wallet address and the original join time. SQLite enforces
unique members, addresses, nonces and receipts.

Only after separate operational approval, configure `DAO_PILOT_DB` as the
absolute path to the initialized database in the existing private service
environment. Keep registered-only accounts and the existing lasting
`ACCOUNT_SECRET`. No new sign-in or signing secret is needed. A configured
missing, shared or invalid database stops startup. Leave the variable
unset to keep this feature disabled. No CLI command reloads the game.

On reopening, the service checks the 14-day window, roster and signed
records again. A sealed count in the review period must still agree with
the evidence. If that check fails, keep the round offline and review the
restored copy against the original approved material. Never reset a live
round to make a restored copy pass.

## Recount privately

After closing and before the 30-day deadline, the authorized local operator
can export to a **new** private file. The reviewer must have access to that
file through a private administrator workflow.

```sh
node server/ballot-admin.js export "$PILOT_DIR/round.db" "$PILOT_DIR/review.json"
node server/ballot-admin.js recount "$PILOT_DIR/review.json"
```

The recount rebuilds the exact signed messages, checks each signature and
receipt, roster membership, uniqueness, voting window and challenge expiry,
then compares the totals and sorted hashes to the sealed result. It prints
only verification status and counts. Check the original approved proposal
and roster separately. A local file cannot prove that the operator included
every ballot, that the clock was honest or that every member was eligible.
Compare member-held hashes to the public list and investigate discrepancies
before relying on any result.

Remove the private review file and any private backup copies by the deadline.
If the service is offline, disabled or serving another round, run the retention
check for **each** prior journal at the deadline under the same service account.

```sh
node server/ballot-admin.js sweep "$PILOT_DIR/round.db"
```

An overdue journal runs erasure first. A count that no longer agrees with
the private record is withheld, and the private record still expires.
Reopening an already retired journal preserves its published aggregate
without requiring erased evidence. Run the same sweep on older retired
journals to remove any small-round counts their original version kept.

SQLite secure deletion covers live database pages. The operator remains
responsible for storage snapshots, copied files and member-held downloads.

## API contract

All routes use the adult game origin guard and no-store responses. Private
requests use a bearer session and JSON with `adult: true` and the linked
canonical address. No cookies, query parameters, web exports or remote
operator actions are supported.

| Route under `/api/dao/v1/ballot/` | Behaviour |
|---|---|
| POST `status` | Disabled or a proposal, phase, eligibility, own receipt when available and publishable totals. |
| POST `challenge` | Add `id`, `round`, `choice` and `disclosed: true`. The one-use challenge expires within five minutes and at closing. |
| POST `cast` | Repeat those fields and include `nonce`, `publicKey` and `signature`. Returns only the randomized receipt hash. Check status after a lost response. |
| POST `proof` | The current linked member can recover their own signed message, public key, signature and receipt during retention. |
| GET `results` | Only after closing with at least five ballots. Returns the public proposal, totals and lexicographically sorted receipt hashes. Otherwise 404. |

Use `node --test test/ballot-server.test.js` for local checks with generated
wallets, SQLite and an in-memory Firestore simulation. No wallet app, live
account, daemon or network credentials are needed.
