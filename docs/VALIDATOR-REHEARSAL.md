# From the Life workshop to an independent testnet

**Hold public launch.** The current software exercises local consensus and checks synthetic accounts. There is no public chain, spending authority or real mining reward here. Work only with test identities and a private copy of the reviewed revision. No game service, production database or real wallet is needed.

**The node program now exists.** [The first validator](FIRST-VALIDATOR.md) sets up a private workshop of one on the project's server with [dukatd](../tools/dukat-chain/README.md), a Cosmos SDK chain. The same guide has the steps [from one to four](FIRST-VALIDATOR.md#from-one-to-four) machines. This page covers the older practice ledger and what a public testnet still needs.

## Run the checks

Use Node 22.13 or newer. From the repository root, run

```sh
node scripts/life-chain.mjs demo 186 > demo.json
node scripts/life-audit.mjs demo.json > audit.json
node scripts/life-view.mjs --from demo.json > replay.html
node --test test/life-*.test.js test/compute-*.test.js
```

All amounts in the audit are integer micro-DUKT or whole Beeps. The JSON is a public test recording. Keep operator homes separate and private. The [operator guide](LIFE-CHAIN.md) covers the journal, vote locks, scoped work, closed-month grant previews and manual recovery.

### Exercise CometBFT on one computer

This optional Go test module is separate from the website. Use Go 1.25 or newer, Node on PATH and a machine that allows local loopback connections. The first run downloads pinned Go modules. It installs no service.

```sh
cd tools/life-consensus
go mod download
go mod verify
go test -mod=readonly -count=1 -timeout 120s -v .
```

Four instances of [CometBFT v0.38.27](https://github.com/cometbft/cometbft/tree/v0.38.27) run in one Go test process. Each instance has its own in-memory store, disposable test credentials and a separate Node process. Only peer traffic on randomly selected IPv4 loopback ports is allowed. No RPC, discovery, metrics or permanent keys are needed. Do not expose this setup to the internet.

The test harness supplies a synthetic genesis, signed stake orders and 16 previously signed test jobs. The proposer computes the next generation. Each application independently replays the proposal before voting, checks it again at finalization and advances only on commit. The resulting Life block ID becomes the application hash. The reference tips are held outside the applications. CometBFT provides the votes, separate from the workshop's JSON vote certificates.

Check the test log for these results.

- Two of four equal validators cannot finalize. All four connect. One goes offline after at least five heights and the other three reach height 21.
- Signed commits at heights 1–20 verify against their actual voting powers. The next header carries the preceding application's hash. A new observer with no signer or work queue replays 19 generations and checks the result against the signed header at height 20.
- The 16 work results account for 14,748 test Beeps. Additional generations carry no compute credits. The jobs are pre-signed, so this tests consensus during an outage. It does not show that an unavailable worker can finish a new job.

The simulation advances its own clock to exercise a 21-day exit. CometBFT itself keeps normal time. CometBFT applies power changes from height H at H+2. The standalone workshop uses H+1 for the next stake snapshot. A production integration must choose the canonical activation schedule for rewards, worker selection and consensus and use the SDK's staking state everywhere. The test checks the native two-height delay and keeps test accounting separate. It does not implement a production Cosmos SDK application, a durable remote signer, public transaction ingress, upgrades or cross-machine state sync.

### Check the commissioned test operators

First verify adult eligibility, non-senator status, membership, separate control and licences through the Assembly process. Provision at least four machines under independent administration. Keep signing devices separate from network-facing hosts. Use separate non-production keys and the same reviewed genesis and roster as described in [the workshop guide](LIFE-CHAIN.md#connect-private-operators).

For the file-based workshop, pause new rounds at an agreed tip. On the observing replica, set `PIP_LIFE_PIN` to an independently retained checkpoint where available. Run

```sh
node scripts/life-presence.mjs challenge > challenge.json
```

The observer keeps its original file. Each operator checks the checkpoint and responds on its own machine, choosing a distinct output name.

```sh
node scripts/life-presence.mjs attest challenge.json > attestation-01.json
```

Return only the signed response. Within five minutes and before another block, the observer runs

```sh
node scripts/life-presence.mjs verify challenge.json attestation-*.json
```

Exit 0 means every active key answered, 2 means a valid partial set, and 1 means invalid or stale input. The report lists missing IDs, exact stake coverage and quorum. Always create a fresh challenge. No persistent nonce registry is used. Responses are bound to the chain, height, tip, active set, deadline and nonce. The journal opens read-only.

The dedicated adapter receives four newline-terminated fields on stdin. These are `pip-life-presence/1`, `attest`, the operator ID and a challenge digest. This role cannot substitute for a block vote. The test checks access to the matching key. It cannot certify independent ownership, hardware custody, non-exportability or rollback protection. The CometBFT test keys are ephemeral and unrelated to this protocol. Its mock signers are unsuitable for a deployed network.

Before carrying value, independently witness physical device provisioning and test loss of connectivity, device failover, backup restore, refusal of conflicting height/round/step requests, an older journal and a different chain ID. Demonstrate that only one authorized consensus signer can be active for each key. Never send anyone a seed, PIN, private key or signer configuration.

### Benchmark a physical GPU

On a consenting adult operator's workstation run

```sh
node scripts/pip-gpu.mjs --benchmark > benchmark.json
```

Open the temporary loopback URL printed on standard error and choose the benchmark. The default refuses a fallback or unclassified adapter. For software parity testing only, add `--allow-software`. The output contains no device identifier, reward or signable model. One warm-up and eleven measured fits must all match the integer reference. A held-out check also runs. Node CPU time includes preparing features and fitting. Browser time includes uploading the prepared inputs, dispatch and readback after setup. These scopes differ.

Record wall energy separately with an external meter, subtract idle consumption over the same duration, repeat at a realistic workload and compare total operating cost with actual avoided paid calls. Do not infer watts, hardware use or cost savings from elapsed time. A non-fallback browser report alone cannot prove physical expenditure. Keep payment based on useful independently verified results and never depend on GPU ownership for voting power.

## Economic review

The read-only checker verifies the signed recording and reconciles each transition with separately calculated allocations, timed issuance, stake, exits, rounding, credit distribution and monthly limits. This is an engineering check. It cannot replace independent tokenomics or legal review.

At the current supply the annual 2% issue is 233,333.34 test DUKT. The demo ends with 4,005 bonded test DUKT. Issuance divided by that stake is approximately **58.26×**. A small nominal inflation rate can therefore create a very large validator subsidy when little of the supply is bonded.

The report also models two hypothetical ways to increase active stake using equal treasury delegations. These illustrations assume constant closing weights, zero commission and a full year of issuance at the genesis rate. They make no transfers.

| Example | Extra test DUKT per validator | Annual issue divided by total stake | Extra treasury exposure to one 5% penalty |
|---|---:|---:|---:|
| Current demo | 0 | 5,826.05% | 0 |
| 10% of genesis bonded | 290,665.425 | 20% | 14,533.27125 |
| 25% of genesis bonded | 728,165.4375 | 8% | 36,408.271875 |

Delegation income returns to the treasury. Larger delegations expose more treasury funds to penalties. These are sensitivity cases, with no promise of return, recommended bond, automatic delegation or change to the Charter. Compare alternative issuance and funding proposals with independent reviewers before any decision. Keep test Beeps outside the DUKT supply and never convert this ledger to a claim on real assets.

## Evidence still needed for a launch decision

1. **Network operators** should supply independently witnessed testnet results for partitions, loss of one validator, recovery from backups, key rotation, state sync and upgrade compatibility across at least four separately administered machines. Inspect the canonical SDK modules and the power activation schedule.
2. **Hardware and work reviewers** should verify non-exportable signing controls and double-sign protection. Collect physical benchmark and energy results for proposed tasks. Check that genuinely requested work is useful, independently verifiable and economical. No user chats, children's data or private material belong in a job.
3. **Independent economic and legal reviewers** should evaluate stake concentration, issuance, penalties, treasury exposure, grant eligibility, modelling assumptions, software and model licensing, and the project's EU requirements including MiCA. Preserve the existing restrictions on custody, sales and game rewards.
4. **The Assembly** must separately authorize the exact proposed network and epoch through its applicable process. Record the source revision, reviewed release digest, genesis and validator-set commitments, rules, migration plan, evidence, authenticated vote result and elapsed timelock. Confirm there is no active pause. Follow [the Charter](CHARTER.md), [changes by vote](CHANGES-BY-VOTE.md) and [the chain design](CHAIN.md). A game release tag, a passing test, a signature challenge or a validator quorum cannot authorize a chain launch.

There is no production activation command in this rehearsal.
