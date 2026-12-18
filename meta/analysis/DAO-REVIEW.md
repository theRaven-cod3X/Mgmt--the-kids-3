# DAO review

Read the [Charter](../../docs/CHARTER.md) alongside the [governance model](../../public/governance.js). Preserve one vote per member, no veto, and a member’s right to leave. A patron, honor or wallet balance grants no additional vote.

## Review checklist

1. Compare proposed rule changes with the protected promises, [token model](../../docs/TOKENOMICS.md), [chain design](../../docs/CHAIN.md) and [bridge](../../docs/BRIDGE.md). Keep the text, code and published DAO book consistent.
2. Check proposal type, adoption criteria and execution delay. Review contract code hashes, administrator roles and timelock configuration in isolation. Keep private signing material offline.
3. Treat public wallet addresses and transaction references as linkable. Exclude player records, private answers, youth activity and account identifiers from public proofs. Preserve existing fingerprints and verify historical receipts.
4. Distinguish a signed vote from a server release. The [deployment procedure](../../docs/CHANGES-BY-VOTE.md) requires an authorized SSH signature on the exact commit and a separate authorized SSH signature on its DAO approval tag.
5. The [deployer](../../deploy/game-deploy.sh) counts the wait from the later of the vote count and first observation of the signed approval. It requires three days for an ordinary decision and fourteen for a Charter change. A different commit requires fresh approval.

Run `node --test test/governance.test.js test/civic.test.js test/dao.test.js test/dao-deploy.test.js test/timelock.test.js test/ledger-receipts.test.js`. Contract tests and a [testnet rehearsal](../../docs/TESTNET.md) provide separate evidence. None of these steps authorizes production signing or a transfer.
