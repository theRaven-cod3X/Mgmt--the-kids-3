# DUKT treasury pilot

**Adult review only. Your crypto wallet, your funds, your fun.** This is an offline proposal. It creates no coin, claim, payment, account, signature or transaction.

Since 22 December 2026 the [Charter](CHARTER.md) draft and the [tokenomics](TOKENOMICS.md) plan the same 80 / 20 split from 25 April 2027, after a seed stage shared 65 / 35, and use the short name DUKT. The existing contracts, genesis files and wallet evidence still carry the earlier 51% treasury and 49% Founder allocation. This rehearsal differs from the plan in one way: its team schedule runs three years from an actual genesis, while the plan opens the team's share by fixed dates until 25 April 2030.

## What changes in the proposal

| At actual genesis | Share | DUKT |
| --- | ---: | ---: |
| Project treasury, governed by the Assembly | 80% | 9,333,333.60 |
| Team pool, under an approved vesting schedule | 20% | 2,333,333.40 |
| Total | 100% | 11,666,667.00 |

One DUKT is 1,000,000 whole `udukat`. The two pools exhaust the initial supply. No founder wallet receives an automatic share. The author is eligible for the team only through the same community-approved roster as other adults with wallets. The team pool never stakes. A large allocation gives no extra vote.

The pilot requires a complete roster with one positive allocation per fictional member, a passing ordinary Assembly count and the three-day ordinary wait before genesis. The team schedule starts at **actual genesis**. Each full 24 hours unlocks another fraction, rounded down separately per member. The exact final balance becomes vested on the third UTC calendar anniversary. A February 29 start rolls to March 1 in an ordinary year, following the [calendar model](../public/governance.js). Individual rounding can leave a few more units locked than the aggregate preview shows before the final day.

For example, a genesis on 5 June 2031 at noon UTC ends on 5 June 2034 at noon. This never changes the governance handover on **25 April 2030 at 00:00 UTC**. The author may then seek a grant, subject to all conditions below. Passing that date pays nothing.

Inflation begins at 2% a year and cannot exceed 5%. The three-year illustration compounds once a year, rounding each issue down to whole micro-units. It shows 12,380,760.353736 DUKT at 2% or 13,505,625.385875 DUKT at 5%. These are supply illustrations. No interest or return is promised to a person.

## A year of field grants

Take the project allocation as an illustrative opening balance. [Charter Parts IX and XI](CHARTER.md) still govern the programme.

| Rule | DUKT |
| --- | ---: |
| Total annual ceiling, 20% of opening | 1,866,666.72 |
| All field programmes, 5% of opening inside that ceiling | 466,666.68 |
| Each of 27 fields, equal whole units | 17,283.951111 |
| Maximum single award, one quarter of a field rounded down | 4,320.987777 |
| Division remainder retained by the treasury | 0.000003 |

Members may initiate a programme. A senator may propose one for their own field. During the founding term the Founder may propose programmes. Only the Assembly can approve them. A recipient must be an adult with a wallet. A serving senator cannot receive a grant. A programme can award each person only once. Grants fund public work, such as a translation, a lesson, music, a study or a tool. Playing a game never qualifies.

For an author milestone, an independent reviewer must examine its proposed deliverable on or after handover and no later than the opening of the ballot. The author cannot be the reviewer. After approval, the full award counts toward the field budget and annual ceiling immediately on execution. The first half rounds down. The extra micro-unit in an odd award belongs to the second half.

Publication and independent review permit the second half, with fresh confirmations for that programme and recipient. A jury refusal closes it permanently. A 101-unit example commits 101, pays 50 and reserves 51. A refusal leaves those 51 in the treasury and the pilot conservatively keeps the full 101 against the year's limit. It does not silently reallocate cancelled commitments.

## Voting and execution

- Ordinary decisions need 10% turnout and more yes than no. Abstentions count toward turnout alone.
- For a spend above 5% of the remaining uncommitted treasury, each of two votes needs 20% turnout and at least two thirds of decisive votes in favour. The second 14-day poll opens at least 30 days after the first closes. The rehearsal applies this same higher threshold to treasury control and upgrade decisions.
- The wait starts at the later of the count and queue time. An ordinary spend waits seven days. The two-ballot route waits fourteen days. The waits overlap.
- Every spend, control change and second instalment needs confirmation from three distinct seats out of five. Each confirmation belongs to that motion, roster version and payment stage. Control changes advance the roster version in the rehearsal. See also the [five-seat examples](../scripts/treasury-review.mjs).
- The pilot replays one UTC accounting year and counts every voted spend and every full grant against its opening ceiling. It refuses to roll into another year. Cross-year reservations, cancellations, review disputes and signer replacement procedures still need formal decisions.

## Reproduce the checks

From the repository root, with the locked Rust dependencies available locally, run

```sh
node --test test/treasury-pilot.test.js
cargo test --manifest-path contracts/Cargo.toml --offline --locked -p dao-tests --test treasury_pilot
```

The [browser model](../public/treasury-pilot.js) takes UTC milliseconds. Use `pilotSnapshot` for amounts, `pilotRoster` for the individual schedule, `grantEligibility` for individual eligibility and `pilotLedger` for a chronological replay. The [Node examples](../test/treasury-pilot.test.js) use member 0 for the author and fictional seats 1 through 5. The [Rust simulation](../contracts/dao-tests/tests/treasury_v2/mod.rs) uses seconds from a mock chain environment. The [contract tests](../contracts/dao-tests/tests/treasury_pilot.rs) compile under the existing test package only. No Wasm entry points or v1 messages change.

The models accept hypothetical ballots, eligibility, reviewer independence, delivery findings and confirmations. They cannot establish real identities, verify work, operate custody or authorize a release. Actual deployment would require a formally adopted amendment, independent economic and contract review, a reviewed roster and signing policy, testnet evidence, applicable legal review and a separate release decision. Never use private keys, account records or real personal details in these examples.
