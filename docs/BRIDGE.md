# The dukát across chains

**Design for adult review.** The proposed route is Cosmos → Ethereum → BNB Chain → Solana. There is no live bridge or transfer service. There is a [working offline balance exercise](../bridge/README.md), a [five-contract DAO rehearsal](NEUTRON.md) and separate [book NFT code](../contracts/book-nft/README.md). Each has a different purpose.

[Wallet checks](WALLETS.md) · [Testnet paths](TESTNET.md) · [DAO and oversight](DAO.md) · [Project guide](README.md)

## What would travel

The [economic model](../public/economy.js) uses **DKT**, six decimals and 11,666,667 DKT at genesis. Part IX of the [draft Charter](CHARTER.md) still gives DUK as a working symbol. Resolve the name through governance before any listing. The planned home denom is `udukat`. The Neutron trial uses its own `factory/<token-contract>/udukat`. Matching symbols, address prefixes or decimals cannot identify a chain or asset. Trial units have no value or claim on future units.

| Order | Network | What must be demonstrated first |
| --- | --- | --- |
| 1 | **Cosmos** | A canonical home asset, independent operators, a dedicated escrow and finality policy. |
| 2 | **Ethereum** | On a test network, lock at home, mint exactly once, burn, release exactly once and account for delayed messages. |
| 3 | **BNB Chain** | A separately approved route, appropriate finality and independent caps. |
| 4 | **Solana** | The same controls for the Solana token program and its mint authority. |

## Keep the accounting honest

One unit outside requires one unit locked at home. The simple `bridgeBalanced` function checks outstanding copies. The [reconciliation exercise](../bridge/README.md) includes obligations waiting for mint or release. A paused route still owes its holders. Resolve unexpected reserves as carefully as missing ones.

Try [counting six fictional cards](../bridge/README.md#count-six-cards-once). Two have the same value in different states. Repeating one and omitting the other would leave even the per-route totals unchanged. A reviewer needs separate evidence that each transfer was counted once at the common cutoff.

A provider must support the canonical denom, verifiable escrow and burn events, retries without duplicate delivery, explicit destination identifiers, recovery from outages and a pause per route. Axelar ITS and IBC-based routes are research candidates only. Recheck current official support, finality, audits, operator powers and failure history before selecting any provider. Avoid two independently issued copies claiming the same supply.

## Who can decide

1. Publish a proposal for a single route, including the chain IDs, contracts, admin powers, fee policy, monitoring, emergency procedure and a low flow limit. An accounting threshold cannot guarantee a maximum loss.
2. Keep custody separate from game infrastructure. The founding bridge proposal calls for a 3-of-5 hardware-backed multisig held by different people. Record how it would answer to the timelock. A draft treasury example or a game login cannot confer that authority.
3. Rehearse a pause and restart with test units. Record the reason, lost or delayed messages, reconciliation at a common cutoff and the authority behind any restart. Stop on any uncertainty.
4. Require independent technical review, legal review and the [appropriate vote](../meta/analysis/DAO-REVIEW.md). No pool or sale is authorized here. PancakeSwap and other exchanges are historical ideas. Any liquidity proposal must resolve the [Charter](CHARTER.md) and [token policy](TOKENOMICS.md) first.

The game gives no coins for play. Children and teenagers have no wallet, trading or bridge flow. **Your crypto wallet, your funds, your fun.**

## Keep editions separate

The DAO book’s cw721 trial identifies a specific edition. Its fingerprint and consent process are independent of fungible DKT accounting. A wallet connection grants no permission to publish a profile or mint an edition. Follow [the book testnet procedure](TESTNET.md) for the separate trial. Never alter historical fingerprints to match a new route.

[Read the chain plan](CHAIN.md) · [Check public addresses](../tools/wallets/README.md) · [Return to the DAO](DAO.md)

R.P.T.P 🙏❤️
