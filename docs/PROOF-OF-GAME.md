# Proof of Game · Adult operator guide

[Play three linked boards](../public/dao.html#validators) · [SDK keeper](../tools/worldchain/README.md) · [Private ballot](PILOT-BALLOTS.md) · [Treasury proposal](TREASURY-PILOT.md)

A player asks whether any cell survives. The answer comes from running the original game. Another player can check that answer, and two continuations of the same ending can both be valid.

## From a drawing to a world

1. Open the adult DAO and choose **Validators**. Try the supplied drawing or change a cell. Predict the outcome and inspect the generation slider.
2. Select **Grow this world**. The parent’s final board fills the upper left quarter of the next board. The new small drawing sits in the upper right quarter. The new large drawing fills the lower right. The remaining area is space for the colony to grow.
3. Inspect the history after each prediction. Every record commits to its parent, both drawings, colour, actual generation count, ending and final cells. The prediction, account, wallet and screen name stay out.
4. For a real private replay, unlock an adult game profile that completed the wallet questions. Choose a finished game in the local gallery. Read the export notice before saving. Keep the file private. The drawings themselves can be recognizable. Missing or ambiguous ancestors prevent export. No upload is required.

| Level | Board | Generation limit | Reserved cell steps |
|---|---|---|---|
| Root | 32 × 32 | 33 | 33,792 |
| Continuation | 64 × 64 | 66 | 270,336 |
| Continuation | 128 × 128 | 132 | 2,162,688 |

The limits follow the prediction game. Empty, still or repeating worlds can finish sooner. No waiting for a model, penalty for a wrong guess or payment for playing is involved.

## Where the records go

One confirmed Cosmos height can hold several application records. The keeper charges the maximum work for each level against the 100 million cell-step limit before replay. A rejected record rolls back that batch. The keeper uses the recorded parent’s state even when two children compete for attention. A world ID confirms the data and its lineage. Ownership and chain inclusion each require separate evidence.

Use the [local replay command](../tools/worldchain/README.md#replay-an-export) to compare a game export against the Go implementation. The command uses an in-memory store. A production chain would need independently reviewed transaction admission, module wiring, gas limits, consent for permanent publication and validators on separate machines. All signing and network submission stay outside this release.

## What Pip can learn

The private training exercise starts only from the fixed synthetic examples produced by `node scripts/world-chain.mjs --lesson`. The script accepts no player file or extra arguments. Split by root before deriving examples, keeping every descendant with its parent. The training target is the next binary state of a cell given its 3 × 3 neighbourhood. The original game supplies the correct transition, including at the edges.

The small language exercise learns public FAQ answers separately. A training order can reference the final synthetic checkpoint without changing it. Two trainers submit updates, two coordinators and an external controller review the candidate, and an independent auditor checks the record. A human must still approve any release. These exercises cannot activate a model for players. The larger model requires separately reviewed data rights and hardware qualification. Licensing checks and operator independence require human evidence.

A successful replay demonstrates a result. It cannot establish how many GPU hours were used or whether separate people operated each machine. Beeps are nontransferable test points. A closed-month estimate cannot mint, pay or delegate DUKT.

## Optional reviewed report

The adult game serves a proposal and simulated annual limits at `GET /api/dao/v1/overview`. Monetary amounts are integer micro-DUKT strings. The validators panel requests the report only when the reader chooses to check. Leave the two report settings unset to publish nothing.

After independent audit and approval, supply only the public `pip-pool-summary/v1` file from a reviewed round. Set `DAO_POOL_REPORT_FILE` to its absolute path outside the web root and `DAO_POOL_REPORT_SHA256` to the approved digest through the private operator workflow. Never publish demo output, signers, task packets, the journal, training data or model weights. The operator must verify origin and consent before pinning any report. The game checks the bytes and fixed public schema on startup. A missing, changed or invalid report yields no training result. Remove both settings at the next approved release to withdraw the summary.

This pilot is separate from signed releases, grants, the main game database and the chain’s authority. Nothing here changes the Charter, issuance, delegation, book editions or any existing release gate.
