# Validator and contributor rewards · a proposal

*Written 20 December 2026. **The Founder chose option A the same day.** The Charter (Parts IX and X), `docs/TOKENOMICS.md`, `public/economy.js` and the contracts now follow it; `contracts/dukat-rewards` tries it on Neutron's testnet.*

## What was asked

Validators that check blocks (proof of stake) and do useful work such as training Pip's model (the "proof of work" part of proof of game) earn **5% a year, paid from the treasury**. When the treasury's share is spent, people who keep the project going must still be paid, so the project needs a lasting source: inflation, fees like Ethereum's, or both.

## The limits we must stay inside

- **Charter, Part I (no vote can change it after 25 April 2027):** no vote prints more than **5% new dukáty a year** or spends more than **a quarter of the treasury in one year**; playing never pays anyone; one member, one vote.
- **Charter, Part X:** validators bond dukáty, hold a licence NFT, keep at most 10% commission, no validator holds a third of all stake. The treasury's own staking rewards flow back to it.
- **Neutron's testnet** has its own validators and fee coin (NTRN). There we can only *model* our rewards in contracts; the real thing needs our own Cosmos SDK chain.

## The chosen design (option A)

### 1. Validators: 5% a year, the treasury first

- Every epoch (a day), each bonded dukát earns 5% a year, pro rata. The money comes first from the validators' share of fees, and the **Rewards Reserve** pays the rest.
- The Rewards Reserve is a slice of the treasury the Assembly moves there **once a year by vote**, at most **3% of the treasury per year** (the Charter's cap is 25%). The timelock enforces the cap; nothing is paid from the main treasury directly.
- Commission and fault rules stay as in Part X. The DAO's own delegation earns too, and that flows back to the treasury.

What it costs the treasury (9,333,333.6 DUKT since the plan of 22 December 2026; 5,950,000 when this was written):

| Bonded stake | 5% a year | Share of the treasury a year |
|---:|---:|---:|
| 500,000 DUKT | 25,000 DUKT | 0.27% |
| 1,000,000 DUKT | 50,000 DUKT | 0.54% |
| 2,000,000 DUKT | 100,000 DUKT | 1.07% |
| 3,000,000 DUKT | 150,000 DUKT | 1.61% |

At 3 million bonded the reserve could pay for about 62 years before anything else is needed, so the 3% cap is the real brake, not the size of the treasury.

### 2. Proof of game: useful work, never mining for its own sake

- **Block verification (the PoS part).** Validators replay every shared game by Life's rules before they accept a block (the keeper in `tools/worldchain`). It is part of validating, paid by the 5%.
- **Training work (the "PoW" part).** The DAO posts training tasks (data, code, expected checkpoint). At least two independent trainers run each task; an auditor checks that their results agree; only accepted work is paid, per task, from the **Contributor Pool**. Hash puzzles are not used: they burn power and prove nothing useful.
- Never paid: playing, winning, a world's rank, the number of games.

### 3. When the reserve runs low: a small tail of inflation

There are no blocks to "finish mining": the supply is fixed at genesis (11,666,667 DUKT). So the lasting source is **tail inflation**, the way Ethereum and Monero keep paying after their launch issuance.

- Inflation stays **0% during the founding term** (to 25 April 2030), while the reserve pays.
- After that, or earlier if the reserve holds less than two years of rewards, the Assembly sets one yearly rate in the Cosmos SDK's own `x/mint`, between **0% and 5%** (the Charter's cap). It stays one number (`inflation_min` = `inflation_max`), not the SDK's moving rate, as the DAO audit (D3) decided.
- `x/distribution`'s community tax sends **20% of new dukáty and fees to the Contributor Pool**; 80% goes to those who stake. The Assembly spends the pool by vote on contributors: trainers, auditors, translators, developers.

### 4. Fees like Ethereum's (EIP-1559)

- Our own chain uses `x/feemarket` from `cosmos/evm` (open source). Every transaction pays a **base fee in DUKT** that rises when blocks are full and falls when they are empty (at most ±12.5% a block), plus an optional **tip** to the validator.
- The **base fee is burned**. When the chain is busy, the burn can cancel some or all of the tail inflation.
- Children never pay fees: their pages send nothing (Rules).

### 5. The chain itself

Cosmos SDK + CometBFT, with `cosmos/evm` so that **MetaMask works natively** (an Ethereum-style address and the DUKT coin as an ERC-20 view), `x/staking` and `x/slashing` for proof of stake, CosmWasm for the DAO contracts we already have, and the replay check from `tools/worldchain`. Until then, on Neutron's testnet, MetaMask reaches Cosmos through Leap's MetaMask Snap (open source, installed by the wallet, no code in our pages).

## Other options

- **Option B: keep the Charter's 2% inflation to stakers from the start, and the treasury tops up to 5%.** Simpler and standard, but it dilutes everyone from day one, and the treasury pays less only while many dukáty are bonded.
- **Option C: a Bitcoin-style mining schedule (new dukáty per block, halving every few years, fees only at the end).** Familiar, but it adds a new pool to a supply that is fixed at genesis, needs hash puzzles or a mining stand-in, and leaves validators with fees only at the end, the problem we are trying to solve.

## Sources

- Cosmos EVM fee market (EIP-1559): https://docs.cosmos.network/evm/next/documentation/cosmos-sdk/modules/feemarket
- Leap's MetaMask Cosmos Snap: https://docs.leapwallet.io/cosmos/leap-metamask-snap/integrating-snaps/metamask-cosmos-snap

Claude is not a lawyer or a financial advisor; this is not advice. Rewards that can be sold are a crypto-asset offer under the EU's MiCA rules: see `docs/TOKENOMICS.md`.
