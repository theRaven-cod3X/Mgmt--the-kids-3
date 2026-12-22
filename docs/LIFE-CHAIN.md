# Proof of Game of Life

See the [validator rehearsal](VALIDATOR-REHEARSAL.md) for a separate four-peer CometBFT test, operator challenges, WebGPU timing, economic checks and the remaining conditions for an independent testnet.

**A private development network for VIOLET NIGHT.** One block advances one synthetic Conway world by one generation. You can run four validators locally and replay what each one signed. Everything in this workshop uses test balances. It has no connection to wallets, production, player profiles, Firebase or the game's web server.

## See a chain in two minutes

Use Node 22.13 or newer from the repository root. No install or build is needed.

```sh
node scripts/life-chain.mjs demo 186 > demo.json
node scripts/life-chain.mjs verify-demo demo.json
node scripts/life-view.mjs --from demo.json > replay.html
node --test test/life-*.test.js test/compute-*.test.js
```

Open `replay.html` offline. Play the animation, step a generation or inspect a block and its parent. For a fresh animation alone use `node scripts/life-view.mjs 24 > short.html`.

The demo runs 1–256 blocks with four disposable signing identities, independent in-memory SQLite journals and a simulated clock. The first 16 blocks complete the current work catalogue. Node 02 bonds 10 test DUKT, queues 5 to leave, waits 21 simulated days and withdraws those 5. Subsequent generations can continue without any AI work. Each run has a fresh genesis, so hashes and worlds vary.

The JSON includes public simulation keys, genesis, signed blocks and display frames. Verification replays the complete history and compares the frames and balances. The included roster establishes internal consistency only. To check a specific run, compare the returned chain ID, height and tip against an independently retained record. The HTML contains a compact visualization. Use the JSON and verifier for an independent check.

## How a block earns agreement

1. **World.** The previous block hash seeds the first synthetic drawings. The [world engine](../server/life-chain/world.js) uses the game's own Conway rules. The 8×8 and 16×16 previews run up to 6 and 12 generations. The 32×32 board places the original drawings together. Its 24 generations can continue on 64×64 for 48 and 128×128 for 96. A still, repeating or empty board moves on early. The next cycle starts with a new seed. A seed is predictable and can be influenced by block contents. Never use it to settle bets or award money.
2. **Useful work.** A block can carry one signed training or inference result. The request binds the chain, parent, current weights, catalogue and expiration. A separate worker and at least two reviewers sign. Every node repeats the deterministic checks. Only the original published FAQ answers can be returned. No personal text, drawings or chat records are eligible.
3. **Stake.** Validators check signed stake actions, elapsed issuance, the world and the complete state commitment. Votes must represent **strictly more than two thirds of the previous bonded stake**. The block hash excludes the choice and order of confirming voters. A new bond has no vote on its own inclusion. A valid quorum cannot make an incorrect generation pass replay.

Life is the shared computation each node must reproduce. The work certificate establishes the correctness of a particular public output. Known answers can be copied, so this cannot establish hardware effort, elapsed GPU time or energy spent. Consensus security rests on licensed validators and bonded stake. Playing, submitting worlds and generating more blocks earn no Beeps and give no voting weight.

## Connect private operators

Use the [compute operator guide](COMPUTE.md#operating-separate-nodes) for the public roster schema and external Ed25519 signer interface. The Life workshop uses a **separate database per node**. Never share that database or use live keys. For each operator prepare the following outside the checkout.

| Setting | Meaning |
|---|---|
| `PIP_LAB_HOME` | Absolute private Unix directory, owned by this operator, mode 0700, containing the approved `roster.json` |
| `PIP_LAB_NODE` | This operator's ID, such as `node-01` |
| `PIP_LAB_SIGNER` | Absolute path to a restricted test signing adapter. Leave unset on a read-only replica |
| `PIP_LIFE_RELAY` | Separate absolute directory with mode 0700 for automated rounds. It must support atomic hard links |
| `PIP_LIFE_PIN` | Optional path to an independently verified JSON checkpoint with numeric `height` and hexadecimal `tip` already in this journal |

Use a trusted private packet channel. On one computer the relay may be a shared directory under the same test user. Across machines use separate private copies and transport only completed relay JSON files atomically. Synchronization is external. Never synchronize signer files or operator homes. There is no public port or peer discovery. The signer receives the protocol, role, operator ID and digest on stdin. The command supplies no arguments or inherited environment. It verifies the returned 64 raw signature bytes against the pinned key.

Run `umask 077`. Use the same reviewed revision, clocks and independently approved public roster everywhere. Only node-01 runs the first command once. Give the same public genesis file to every operator through the trusted channel.

```sh
node scripts/life-chain.mjs genesis > "$PIP_LAB_HOME/genesis.json"

# Every operator once, with its own local database
node scripts/life-chain.mjs init
node scripts/life-chain.mjs status
```

Compare the returned chain IDs independently before signing. An observer can initialize an isolated replica with the same public files and an existing operator ID, without a signer. It can apply and replay certified blocks.

### Run a round

Run the same `mine` command concurrently on participating nodes at the same tip. Wait for one round to complete before starting the next. Commands run once and exit.

```sh
# Each participant
node scripts/life-chain.mjs mine 0
node scripts/life-chain.mjs mine 4
node scripts/life-chain.mjs mine -
```

Item 0 trains the small public FAQ classifier. Items 1–15 classify public questions. List them with `node scripts/pip-compute.mjs catalog`. The first active validator requests the work. The worker rotates by item. All assigned reviewers must be present. Each participant independently verifies the work before voting. A dash advances the world without a job. For that round only, set the same `PIP_LIFE_LEADER` on all participants to choose another active proposer if the first is offline.

CPU is the reference path. On the assigned worker only, use `PIP_LIFE_WORKER=gpu` for item 0 after producing `"$PIP_LAB_HOME/model.json"` with the [local WebGPU procedure](COMPUTE.md#optional-acceleration). Use `PIP_LIFE_WORKER=ollama` for a classification with the reviewed local model. Keep acceleration isolated from signing equipment. Incorrect, stale, unreviewed and repeated results receive zero credit.

### Bond and withdraw

The following example assumes a roster with spare treasury capacity and room below the concentration limits. One operator creates the order. Distribute that signed public order to all participants. Run the second command concurrently with the same file on each node. A different block at that height makes the order stale.

```sh
node scripts/life-chain.mjs stake bond 10000000 > bond.json
node scripts/life-chain.mjs mine - bond.json
```

Repeat with `stake unbond 5000000`. After 21 days, first finalize a block at or beyond maturity, then create and include `stake withdraw 5000000`. Each amount is an integer string in micro-dukáty. The destination is always the same operator's test balance. Orders bind the chain, height, parent and increasing nonce. Each operator can submit one order per block. The transition applies them in operator order.

- Genesis uses the [existing supply and allocation](TOKENOMICS.md). The founder pools stay separate. Test self-bonds, equal treasury delegations and up to 100 liquid test DUKT per validator come out of the unlocked pool. The initial minimum self-bond is 1,000 DUKT. Each operator must maintain that minimum and the project's concentration limits. The workshop assumes zero commission and supports no private delegations.
- Scheduled issuance begins at 2% per 365-day year. Time between certified blocks determines the amount. Integer cumulative shares prevent extra blocks from collecting extra issuance. Delegation rewards return to the treasury. Bond changes close the prior allocation interval and return rounding residue to the treasury.
- Only a finalized work certificate adds points. The monthly worker and review ceilings are 857,142 and 142,858 Beeps. One catalogue item can settle once across all months of this chain. Four equal validators earn **14,748 test Beeps collectively** for the current 16 items. A second lab or a new genesis is an independent simulation. Never aggregate test ledgers as claims.

### Preview a voluntary grant

A later finalized block must close the work's UTC month. A participant can sign an offer for some of their earned Beeps. Any replica can check the offer against its replayed balances. Replace the example month with the actual earlier work month.

```sh
node scripts/life-chain.mjs pledge 2027-05 1000 > offer.json
node scripts/life-chain.mjs preview 2027-05 plan.json offer.json
```

For a single eligible node-02, a hypothetical plan could be

```json
{
  "budget": "100000000",
  "treasuryAtYearStart": "1000000000000",
  "spentThisYear": "0",
  "fieldSpent": "0",
  "eligible": {
    "node-02": { "adult": true, "wallet": true, "senator": false, "founderInFoundingTerm": false }
  }
}
```

The current treasury and earnings come from the chain. Eligibility and spending history remain external inputs for review. Pledges bind the closed earnings statement and chain. At a hypothetical budget of 100 DUKT, 1,000 points would propose 0.1 DUKT. The preview never locks Beeps, creates spendable assets or moves funds. Real grants require the [existing budget, publication and Assembly process](COMPUTE.md#economics-for-review).

## Catch up and recover safely

```sh
# On an up-to-date peer
node scripts/life-chain.mjs block 2 > block-2.json
# On a replica already at height 1
node scripts/life-chain.mjs apply block-2.json
node scripts/life-chain.mjs status
node scripts/life-chain.mjs pending
```

Import missing heights in order. Each restart replays from the pinned genesis. A node stores its vote intent before invoking its signer. A retry can sign the same proposal. An alternate hash at that height is refused. New votes require a proposal at most 120 seconds old, with unexpired work. Future blocks are refused. Each block advances time by at least one second.

If the relay times out, compare tips, locks and the existing signed packets. Resume the same round or import an already certified block. Use a new common numeric `PIP_LIFE_ATTEMPT` only for an expired attempt that nobody locked or signed. Never delete or rewind a journal to change a vote. Use `pending` to recover an exact locked proposal. For manual rounds, `propose [ORDER...]` produces a proposal without work, `vote PROPOSAL` signs it and `seal PROPOSAL VOTE...` checks, commits and outputs a certified block on the collecting node. Send that block to others for `apply`.

For two authentic conflicting votes by the same operator at a past height, use `evidence FIRST_VOTE SECOND_VOTE` to prepare a penalty proposal. Finalize it with the same voting procedure. Revocation is permanent in this network. The workshop sequesters the 5% penalty, includes pending exits in the exposed amount and queues the remaining self-bond for release. Omission from a certificate cannot establish downtime. No downtime penalty runs here.

## Limits before a public chain

This is a fixed-roster development protocol. It can halt after conflicting locks, loss of quorum, licence expiry, an undersized set or excess stake concentration. It lacks automatic consensus rounds, peer synchronization, secure roster rotation and external protection against restoring a whole database including its vote locks. A checkpoint can detect missing finalized history but cannot recover a lost, unfinalized lock. Stop signing on evidence of rollback or conflicting finality.

For a real chain, follow [the existing Cosmos design](CHAIN.md). Carry the reproducible transition into the chain application, use an audited consensus and staking implementation, independently verify validator licences and bonded funds, and test key recovery, partitions, upgrades and delegation accounting across separately operated machines. Prove a real demand and cost saving for compute. Complete independent review, legal checks and the project's signed DAO release process before activating value. No production service is installed by these commands.
