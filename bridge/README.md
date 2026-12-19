# Bridge review · read the balance sheet

An offline exercise for adult reviewers. **There is no transfer button or live route.** You need Node 22+, a trusted checkout and the [fictional example](example.json). No RPC endpoint, real balances or wallet.

[Story and decisions](../docs/BRIDGE.md) · [Testnet setup](../docs/TESTNET.md) · [DAO](../docs/DAO.md) · [Back to the project guide](../docs/README.md)

## Check a snapshot

From the repository root, run

```sh
node scripts/check-bridge.mjs bridge/example.json
node --test test/bridge-review.test.js test/economy.test.js
```

Read all amounts as **whole micro-dukáty**. One DKT equals 1,000,000 `udukat`. At the example’s UTC cutoff, the Cosmos escrow holds 10 DKT.

| Route | Circulating outside | Awaiting mint | Awaiting release | Escrow owed |
| --- | ---: | ---: | ---: | ---: |
| Ethereum | 5.00 | 0.25 | 0.00 | 5.25 |
| BNB Chain | 3.00 | 0.00 | 0.75 | 3.75 |
| Solana | 1.00 | 0.00 | 0.00 | 1.00 |
| **Total DKT** | **9.00** | **0.25** | **0.75** | **10.00** |

The last column counts each obligation once. A **pending mint** is a finalized lock at home with no finalized mint outside. A **pending release** is a finalized burn outside whose escrow remains locked at home. Move a transfer between states only after finality. Never count an outstanding copy again as pending. Exclude treasury funds and fees from dedicated escrow.

Try changing `home.locked` to `"9999999"` in a scratch copy. Even with 9 DKT circulating and almost 10 locked, one micro-dukát is missing. Expect `HOLD` with `difference` equal to `"-1"`.

## Data contract

- Supply one common UTC `cutoff` with whole seconds and a positive finalized `height` per chain. The day on each route must equal the cutoff’s UTC date. Heights are chain-specific.
- Include Ethereum, BNB and Solana exactly once, even when paused. `paused` is a boolean. Each amount and height is an unsigned decimal string with no leading zeroes, limited to a 128-bit unsigned integer. Each total uses BigInt.
- For this rehearsal `outToday` plus `backToday` is the gross flow since 00:00 UTC, counting each initiated transfer once. Opposite directions never cancel. Compare it with that route’s review `limit`. The numbers are illustrative. A real protocol may measure flow differently.
- The [checker](../scripts/check-bridge.mjs) accepts only the fields in the example. No names, accounts, transaction histories or operator settings belong here.

| Exit | Meaning | Next action |
| --- | --- | --- |
| 0 | `RECONCILED` | Arithmetic agrees within this file. Independently verify the sources. |
| 1 | `HOLD` | Explain any surplus, shortfall, pause, zero limit or excess flow before proceeding. |
| 2 | Incomplete | Rebuild a complete, well-formed snapshot from the same cutoff. |

An internally consistent file cannot establish finality, freshness, custody, authentic chain IDs, completeness of transfers or approval of policy limits. Independently reconcile event IDs, escrow, burn and mint receipts against two trusted sources and the approved deployment registry. Never treat this exercise as a transaction, unpause instruction, attestation or financial advice.

**Stop here.** Any future pilot still needs a reviewed design, independent controls, pause rehearsal, [outside review](../meta/analysis/DAO-REVIEW.md) and a separate governance decision.
