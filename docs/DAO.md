# How a decision travels through the DAO

**Adult community guide · draft governance.** The [Charter](CHARTER.md) is the source of the rules. This page helps a reader follow one question. It does not activate the Charter, open an election or authorize a release.

[Community](../GOVERNANCE.md) · [Testnet](TESTNET.md) · [Review register](../meta/analysis/DAO-REVIEW.md) · [Home](README.md)

## A worked example

Imagine a reader proposes larger captions in a game tutorial. The change needs no new account information and leaves existing profiles private.

1. **Describe the problem.** Explain which screen is hard to read, show a fictional example, give an acceptance test and explain how to undo the change. A community poll helps shape the proposal.
2. **Choose the decision route.** The Senate can propose it. Members may bring an initiative with at least 1% of members and at least ten endorsements. Part I promises are protected even from a majority.
3. **Deliberate.** The Senate has up to 21 days to publish its reasoning. It can suggest changes. It cannot stop the Assembly from voting. During the founding term the Founder carries out this work.
4. **Vote.** A proposal ballot lasts 14 days. In this example 200 members are eligible and awake. Twelve vote yes, eight vote no and two abstain. Turnout is 22 of 200, or 11%. Twelve of 20 decisive votes support it. That passes the ordinary thresholds. A tie would fail.
5. **Verify and wait.** Record the exact text, eligible count, result and commit under review. An ordinary decision waits three days. Spending has additional limits and a minimum seven-day wait. A release must also satisfy the [signed approval procedure](CHANGES-BY-VOTE.md).
6. **Report back.** After a separately authorized rollout, recheck captions on a phone, with keyboard zoom and with assistive technology. Publish a short result and any remaining gap. Return to the original question.

The numbers above are fictional. They cannot supply a vote record.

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
| Recall or censure | 20% | At least two thirds |

Abstentions count toward turnout only. The draft protects election, recall and censure ballots. Its jury process, full activity checks and Senate elections still need implementation in the contract trial.

## The money has a separate path

The trial creates 11,666,667 DKT at genesis. A timelock holds 51%. A vesting contract holds 49% across Grab (9.8%), Take (29.4%) and Give (9.8%). The initial annual rate is 2% with a 5% ceiling. The Neutron trial starts without an issuance recipient. The genesis figure is an initial supply. No coin is awarded for playing. There is no live bridge or sale here.

[Verify the wallet roles](WALLETS.md) · [Run the contract rehearsal](../contracts/README.md) · [Reconcile the bridge](../bridge/README.md) · [Read token policy](TOKENOMICS.md)

## Review the difference between design and implementation

The draft’s founding language discusses the Founder holding an admin key. The five-contract trial makes the timelock the wasm admin from the start. Treat the choice of custody and the scope of any emergency authority as an explicit review decision. Keep the signed text intact until the appropriate process approves an edition.

[Next · DAO review](../meta/analysis/DAO-REVIEW.md) · [Back to the project guide](README.md)
