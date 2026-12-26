# How a decision travels through the DAO

**Adult community guide · draft governance.** The [Charter](CHARTER.md) is the source of the rules. This page helps a reader follow one question. It does not activate the Charter, open an election or authorize a release.

[Community](../GOVERNANCE.md) · [Testnet](TESTNET.md) · [Review register](../meta/analysis/DAO-REVIEW.md) · [Home](README.md)

## A worked example

**Can I replay a caption?** A line in the adult tutorial disappears before a reader finishes it. The [community worksheet](https://github.com/theRaven-cod3X/The-forum/blob/main/PROPOSALS.md) asks for one button to show those same words again. A poll can help phrase that request. Only the Assembly can adopt it under the draft.

**Try it privately.** Run `node scripts/dao-proposal.mjs` from the repository root. The [exercise](../scripts/dao-proposal.mjs) uses fictional participants and dates. It creates no proposal, ballot, approval or release. Check the [tests](../test/dao-proposal.test.js) against the [draft voting rules](CHARTER.md).

### Before the vote

- **Write down one test and a way back.** In the adult and larger views, mute sound, zoom to 200% and use Tab and Enter to replay the same caption twice. Keep focus on Replay and the tutorial on the current step. If it advances or focus disappears, hold the change. To restore the previous controls after publication, roll back only to a signed revision whose separate DAO approval is still valid and eligible.
- **Read Part I.** Replay must work without measuring reading speed, linking accounts or recording anyone’s actions. It gives no voting or financial advantage. It changes no seat, term, right to leave, age rule, fee or authority to run or update the chain. No majority can remove a protected promise.
- **Resolve an objection first.** A jury of 25 drawn by lot considers a claim that Part I would be broken. A true claim stops the ballot. A contested claim takes the Charter route, including both votes and the citizens’ panel. A false claim leaves the original route in place. The code can model an outcome. People must consider the actual words.
- **Submit the exact text.** The Senate may propose it. A members’ initiative needs 1% of all members rounded up, with at least ten endorsements. The Senate has up to 21 days to explain its view. Even without an opinion, the Assembly vote opens. One member drawn by lot writes the best case against the proposal, and that stops nothing either. During the founding term the Founder performs the Senate’s work.

### Count the members

The signature threshold is fixed when an initiative opens. With 1,001 members,
including one who just joined, 1% rounds up to **11 signatures**. If the
newcomer is still waiting when the vote opens and everyone else qualifies,
the ordinary turnout threshold is **100 of 1,000 voters**. Compare the
[Assembly exercise](../contracts/dao-tests/tests/founding_term.rs) and the
[browser counts](../test/governance.test.js). The trial still requires
voting eligibility to start or endorse an initiative.

The exercise starts with 203 fictional members. One joined fewer than 30 days ago and one has only six qualifying play days. Another has been inactive for a year and stays asleep throughout this example. That leaves **200 eligible, awake members**. A sleeping member keeps their rights and wakes by playing or voting. The exercise assumes distinct participants. A local count cannot establish real membership or uniqueness.

Count each person once. Abstentions help meet quorum. Only yes and no decide the majority. These are three alternative outcomes for the same ordinary question.

| Yes | No | Abstain | Turnout | Why |
| ---: | ---: | ---: | ---: | --- |
| 12 | 8 | 2 | 22 / 200 · 11% | Passes. Yes has 12 of 20 decisive votes, or 60%. |
| 10 | 10 | 2 | 22 / 200 · 11% | Fails. A tie is insufficient. |
| 10 | 6 | 2 | 18 / 200 · 9% | Fails. A majority cannot make up for missing quorum. |

### Two dates to compare

For the passing example, all dates below are at **00:00 UTC in 2031**. The first observation is hypothetical.

| Date | What a reviewer can check |
| --- | --- |
| 1 January | The submitted wording, reason, acceptance test and rollback plan are fixed. |
| 22 January | Deliberation ends. The Assembly ballot opens for 14 days. |
| 5 February | Voting closes. Record the count, electorate and reasons. A review by lot can still be requested during the wait. |
| 7 February | Suppose the release server first sees a valid, separately signed adoption tag for the exact signed revision. |
| 8 February | Three days after the count, the ordinary decision’s observation period ends. The server still waits. |
| 10 February | Three days after the later of the count and first observation, the **earliest** release window opens if all other checks hold. |

A new commit needs its own approval. A merged pull request, a passing test or a date alone cannot switch the game. Compare the [signed approval procedure](CHANGES-BY-VOTE.md) with the [isolated release tests](../test/deploy.test.js). Treasury spending has separate limits and a minimum seven-day wait.

**Return to the reader.** After a separately authorized release, repeat the test with keyboard and assistive technology. Report the exact revision, what worked, what remains untested and how to get back. Leave a failed or incomplete check open. Never attach a player’s reading history.

## Review a wallet before joining

On the adult game, open **Keep your player → Cosmos wallet** after the
optional questions. Choose **Check the public listing** to read an address
without attaching it to this player. Typing an address never grants control.

With the wallet app connected, open **Review DAO membership**. Read the
address, the public fields and where the list is kept. The game suggests a
generated display name. Only a player with an approved public nickname can
choose that nickname instead. A signed join links the wallet to the signed-in
account. Sharing a game still takes its own review.

If the address is already listed, **Use this membership** explains how a new
signature changes the public display name. **Leave the DAO** removes the
public entry and clears matching wallet links from accounts and shared games.
Disconnecting a wallet only changes the local player. Public blockchain
history survives withdrawal. If a signed request loses its reply, check the
listing before doing anything else.

For a private exercise, [play Pip’s world jury](#try-pips-world-jury). A
practice score never establishes membership or changes voting power.

## Roles and thresholds

| Body | Authority | Limit |
| --- | --- | --- |
| Assembly | Eligible adult members vote equally. | A wallet balance, grant, title or game score gives no extra vote. |
| Senate | 27 seats prepare proposals, deliberate and report. | No veto. The Assembly elects senators for three-year terms, at most two consecutive terms. |
| Founder | Performs the Senate’s work for the proposed first term from 25 April 2027 to 25 April 2030. | The draft requires confirmation. After handover the honorary chair carries one ordinary vote. |
| Timelock | Enforces approved actions and delays in the contract exercise. | A test contract, web session or forum role cannot approve server code. |
| Registrar | Can add eligible members within its cap and remove only its own registrations in the trial. | No general treasury or migration authority. |

An adult sign-in and a wallet challenge establish different facts. Neither alone proves membership, age, eligibility or a unique person. The draft ties membership to one adult, one account and one wallet. A new member waits 30 days and shares games on seven distinct days. Members who have neither voted nor played for a year are excluded from turnout while asleep. Read [Part II](CHARTER.md#part-ii-the-assembly) for the full rule and the [testnet limits](NEUTRON.md) for what is actually implemented.

| Question | Turnout | Decision |
| --- | ---: | --- |
| Ordinary proposal | 10% | More yes than no |
| Charter change or ending the DAO | 20% each round | At least two thirds in both votes, at least 30 days apart |
| Loosening a rule that protects the members, new code, or more than 50 new members within 30 days | 20% each round | The same as a Charter change. An urgent repair needs one vote after a jury's yes |
| Recall or censure | 20% | At least two thirds |

New members count together for 30 days, and the treasury’s spends for 90, whatever number of ordinary votes decides them. Abstentions count toward turnout only. The draft protects election, recall and censure ballots. Juries work in [our own chain's program](../tools/dukat-chain/README.md#juries), not in the trial on Neutron. Full activity checks and Senate elections still need implementation.

## A fact about a world

Imagine a member sees a bird in a mosaic. If the Assembly has approved *Myth*
as a kind of fact, a jury can consider that interpretation. The jury has seven
days. Count all 25 seats. If 14 say true, six say false and five stay silent,
the verdict is **contested**. One more true answer would reach the required
15. The same threshold applies to false. A contested verdict stands on its
own. Any member may appeal through an initiative. The latest decision counts
toward that world's rank and earlier decisions remain in its history.

See [Part VIII](CHARTER.md#part-viii-worlds-and-their-facts) and the
[vote examples](../test/governance.test.js). The local model cannot seat a
real jury, publish a fact or mint a world.

### Try Pip’s world jury

[Play three practice rounds](MANUAL.md#pips-world-jury) with the same threshold.
The [exercise](../public/jury.js) assumes *Myth* is available for its three
fictional stories. It cannot approve that vocabulary. The [world model](../public/governance.js)
gives the last revision one point per generation. True, contested and false
stories add 10, 5 and 0 respectively. A player who misses every prediction
sees the same world rank as a player who earns three stars.

Pip's example grows from a four-cell block to a world that runs for 132
generations. Each of its three revisions links to the previous one. Playing
with your own solo result studies one thumbnail and keeps one revision for
all three stories. The practice screen never looks up a parent board.

**Check the links** recomputes a SHA-256 digest on the device for each
32 × 32 mosaic, generation count, position and preceding digest under the
separate practice format `pip/world-jury/v1`. The [tests](../test/world-jury.test.js)
cover a changed thumbnail and a missing link. This checks local consistency
only. Ownership, signatures, verdicts and on-chain publication are outside
the check. The [account collection](../public/collection.js) uses its own
server-supplied roots. Neither preview can mint or move a token.

The collection has a separate [replay check](../public/world-replay.js).
Opening the individual games after the wallet quiz requests receipts for
eligible histories under the account’s signed DAO link. A receipt contains
only the public UTC day and the existing game fingerprint. No account
timestamp or wallet address is needed. The player chooses when to replay.
The device rebuilds each world from the saved drawings and the full end
board of its predecessor. It compares all measurements, the displayed
mosaic and each available v1 or v2 fingerprint, including the prediction.
A missing drawing stops the replay. A legacy receipt or unavailable digest
leaves the check partial. A mismatch stops the entire history. The check
cannot establish ledger inclusion, identity or an asset’s ownership.

After all three predictions, **Save a practice card** offers a picture of
the last mosaic, score and rank. The house, heart and rocket are alternative
illustrations of that same world. The [picture maker](../public/jury-card.js)
works offline. A picture cannot establish ownership, voting rights or
membership. The player chooses whether to download it.

## The money has a separate path

The contract exercise creates 11,666,667 DUKT at genesis. The name was DKT until 22 December 2026, which another coin uses. The [draft motion for DKT](../meta/analysis/DAO-REVIEW.md#draft-motion-for-dkt) compares pages 10 and 17 of the book and walks through two fictional ballots. That [decision remains open](../meta/analysis/DAO-REVIEW.md#still-a-decision-for-people).

A timelock holds 80%. A vesting contract holds the team's 20% and opens it day by day until 25 April 2030, as [the plan](TOKENOMICS.md) says. The initial annual rate is 0% with a 5% ceiling. The Neutron trial starts without an issuance recipient. The genesis figure is an initial supply. No coin is awarded for playing. There is no live bridge or sale here.

[Verify the wallet roles](WALLETS.md) · [Run the contract rehearsal](../contracts/README.md) · [Reconcile the bridge](../bridge/README.md) · [Read token policy](TOKENOMICS.md)

### Try an Assembly appeal

After the three jury predictions, choose **Try an Assembly appeal**.
The [practice game](../public/jury-appeal.js) treats the appeal as an
ordinary members’ initiative. The motion would change one contested
story to True. It does not challenge a promise of Part I.

The fictional Assembly has 203 members. It needs 10 endorsements to
open this initiative. One new member, one member with six play days
and one sleeping member count among the 203. The voting electorate has
200 members, so 20 ballots meet the turnout threshold.

| For | Against | Abstain | What happens |
| ---: | ---: | ---: | --- |
| 10 | 9 | 1 | All 20 count for turnout. Ten of the 19 decisive votes support the change. |
| 10 | 10 | 0 | Turnout is sufficient. A tie leaves the verdict contested. |
| 10 | 9 | 0 | Only 19 take part. The verdict stays contested. |

These are three alternative results for the same motion. Day 0 is
submission. Voting opens on day 21 and ends on day 35. In the first
example the new verdict takes effect on day 38 after the ordinary wait.
The two unsuccessful attempts end at the count on day 35.
The original verdict remains in the history. The example world’s rank
rises from 147 to 152 because True earns 10 story points and Contested
earns 5. The board keeps all three revisions. Your predictions have no
effect on that calculation. No appeal is filed.

## Review the difference between design and implementation

The draft’s founding language discusses the Founder holding an admin key. The five-contract trial makes the timelock the wasm admin from the start. Treat the choice of custody and the scope of any emergency authority as an explicit review decision. Keep the signed text intact until the appropriate process approves an edition.

[Next · DAO review](../meta/analysis/DAO-REVIEW.md) · [Back to the project guide](README.md)
