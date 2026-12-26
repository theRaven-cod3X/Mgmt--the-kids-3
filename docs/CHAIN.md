# The chain: our own validators and the three proofs

*A design for the beta. Nothing in this document runs on a chain yet. The rules are written and tested as a model in [`public/consensus.js`](../public/consensus.js), [`public/governance.js`](../public/governance.js) and [`public/economy.js`](../public/economy.js); [the Charter](CHARTER.md) says the same in plain words. The chain's own software (in Go) is still to be built, and it must follow the model.*

## In short

Yes, the project can run its own validators for the dukát. And the three ideas can work together, as long as each does its own job:

| Proof | The question it answers | How |
|---|---|---|
| **Stake** | Who loses something if they cheat? | Validators bond dukáty; the chain slashes a validator who lies. Standard Cosmos staking. |
| **NFT** | Who may be a validator at all? | A licence: a non-transferable NFT the Assembly grants by vote and can take back. |
| **Game** | What does the chain check, and who is a real member? | Every validator replays every shared game by the rules of Life. Operators and voters are members who really play. |

What the mix must **not** do is let playing games raise a validator's weight, or pay anyone for playing. A machine can play a million games, so a weight built on games can be faked. Weight rests on what can be taken away (stake) and on what the members gave (the licence).

## Not a fork: an app-chain

The chain is its own blockchain built **on** the Cosmos SDK, used as an ordinary dependency at a pinned version. Nothing in the SDK is changed, so the chain stays one to one with Cosmos: the same wallets (Keplr, Leap), the same addresses and signatures, the same connection to other chains (IBC). Everything that is ours lives in our own code.

| Part | Where it comes from |
|---|---|
| Agreeing on blocks | CometBFT, unchanged |
| Accounts, coins, fees | The SDK's standard modules, unchanged |
| Staking, slashing, rewards, new coins | The SDK's standard modules, unchanged |
| Narrow permissions and paid fees (the server's grant; free voting) | The SDK's `authz` and `feegrant`, unchanged |
| Contracts | CosmWasm. New code is stored **only by a vote of the Assembly** |
| DAO members | A `cw4-group` contract, as today |
| Votes, juries, the Senate | Our contracts, following `public/governance.js` |
| Worlds, licences and honours (NFTs) | Our `cw721`-style contracts; a licence or an honour cannot be transferred |
| Replaying games (proof of game) | Our module, following `proveGame()` in `public/consensus.js` |
| Two small checks | Becoming a validator needs a valid licence; a delegation must not break the cap |

**The timelock holds every admin key.** One contract, modelled in [`public/timelock.js`](../public/timelock.js), is the wasm admin of every DAO contract (so nobody migrates one without a vote), the cw4 member list's admin, the only address allowed to store new code, and the chain's governance authority. It carries out only adopted proposals, after the Charter's wait, and refuses any setting outside the bounds no vote may move (inflation is one number, `inflation_min` = `inflation_max`, between 0% and 5%; never fewer than four validators; every member weighs 1). In the founding term the Founder is its only proposer; after the handover, the Assembly's contract. (Claude's DAO audit, D2, D3, D9.)

**Who may change the chain's settings.** On most Cosmos chains, coin holders vote with the weight of their coins. Here that is switched off: the authority that may change settings or upgrade the chain is the Assembly's own contract, one member one vote. In the founding term the Founder's key carries out what the Assembly decided, as the Charter says.

**Licences of the software we build on** (checked on 14 December 2026; check again before relying on them):

- From SDK v0.54 the group module moved to an enterprise folder under a licence that allows evaluation only; production use needs a paid licence. The SDK's own proof-of-authority module is sold the same way. This is why the DAO uses CosmWasm contracts and the standard staking modules. ([reading by another project](https://github.com/verana-labs/verana-node/issues/56), [SDK upgrade guide](https://docs.cosmos.network/sdk/latest/upgrade/upgrade))
- The SDK's NFT, circuit and crisis modules were moved to a folder that is still open source but no longer maintained. This is why worlds and licences are contracts, not the SDK's NFT module. (same sources)
- These two points come from another project's reading of the licence. Read the SDK's own licence files before the chain's software is started.

## A validator's life

1. **A member asks.** They must be an adult, have played long enough to vote (30 days as a member, games shared on 7 different days), and hold no seat in the Senate.
2. **The Assembly votes.** An adopted vote grants the licence. There are at least 4 and at most 99. Coins alone never buy one.
3. **The validator bonds** 1,000 dukáty of its own. What the Assembly delegates from the treasury to secure the chain goes to all validators in equal parts, so they start with equal weight.
4. **It keeps the chain.** For every block it replays the shared games in it and refuses a block with a false result.
5. **Members may delegate** their own dukáty. No validator may reach a third of all stake, nor more than twice an equal share.
6. **Faults.** Two different blocks signed at one height: 5% of the stake is taken and the licence is gone for good. Staying away: a thousandth of the stake is taken the first time in a year, a hundredth the second time and a twentieth each time after that, and the validator rests until its operator brings it back. Three long absences in a year: the Assembly votes on a recall. False ground for the planet: a warning, then 5% of the stake each time, with 30 days to come back to 1,000 dukáty. The licence stays.
7. **Every three years** the Assembly confirms each licence again, with the Senate's election.

## The numbers a validator set needs

A chain of this kind keeps running, and cannot be split, as long as fewer than a third of the stake is faulty.

| Validators | Failures survived |
|---:|---:|
| 1 to 3 | 0 |
| 4 to 6 | 1 |
| 7 to 9 | 2 |
| 10 | 3 |

So one node is a **workshop** (a devnet): fine for building, and it stops when that node stops. A **network** starts at four validators on four separate machines, run by different people.

## Proof of game, in detail

- **What is replayed.** The two drawings, and for a continued world the end of the world before it. The result (does life go on, after how many generations) must match what was claimed. `proveGame()` does exactly this, with the same code the game uses (`public/life.js`).
- **What it costs.** Count one cell-step per cell per generation, up to the board’s limit. A new classic game costs 24,576 cell-steps (1,024 cells for 24 generations). Doubling each side and the generation limit multiplies the cost by eight. The initial budget of 100,000,000 cell-steps fits 4,069 classic games or 63 of the biggest worlds. The two drawing previews are local hints and do not count toward this budget.
- **Growing a world.** On the practice chain a world's owner can pay a solver to grow it to a bigger board: the solver has a stake behind the world, searches, and every validator replays the answer. It adds no weight to any validator. [The rules and the measurements](LIFE-MINING.md).
- **Proof of game for people.** A new member's vote starts after 30 days and 7 different days of shared games. That is what makes a crowd of fake members slow and costly.

## Keys

- **A validator's signing key** signs blocks all day. On the testnet it may sit in a file, because nothing of value is behind it. Once the chain carries value it is kept on a separate signing device (a remote signer), never on a server that faces the internet.
- **The game server** holds no key that owns or governs anything. It has one narrow permission from the Founder, to update the member list, which he can take back (see [the manual](MANUAL.md)).
- **The Founder's keys** (the member contract's admin in the founding term, and the key that signs the 99 books) stay on his own machine.

## The road

1. **The workshop.** One node on the Founder's server, beside the game. For building and trying the chain's software.
2. **The testnet.** Four validators on separate machines. Pretend coins from a faucet. Membership, votes, juries, worlds and licences tried for real.
3. **The new epoch.** A fresh chain from a genesis file. Testnet worlds and their histories carry over one to one. The founding term's three years start.
4. **Other chains.** From the home chain, over IBC to Osmosis first; then one bridge to Ethereum, BNB Chain and Solana, in that order, with the dukát locked at home for every copy outside (docs/BRIDGE.md). The DAO book's NFTs are minted here, as CosmWasm cw721.

## Honest limits

- **On a testnet, stake protects nothing**, because the coins are worth nothing. There the licence does the protecting. And later too, the real root of trust is the Assembly: whoever could fake enough members could vote themselves licences. That is why a new member's vote starts late, why decisions wait before they are carried out, why a jury can review them, and why the treasury has a yearly ceiling.
- **Drawing lots needs randomness nobody can steer.** A single block's hash can be nudged by the validator who makes that block. The chain should mix several blocks from different validators, or use an outside public beacon. This is not designed yet.
- **Sealed ballots** (hidden while a vote is open, shown when it closes) stop people following the crowd, but a voter who never opens their ballot loses it. Better schemes exist and can come later.
- **Replaying big worlds is heavy.** If worlds grow beyond today's three sizes, the block budget will need another look.
- **The law.** Before the dukát is worth anything, the EU's crypto-asset rules (MiCA) apply. Paying validators and delegators is part of that question.
- **Not built yet:** the chain's software, the contracts, and the randomness. The model and its tests are the specification.

## Two things to watch

- **Contract uploads on the Cosmos Hub.** Cosmos Labs has drafted a Hub vote to end open contract uploads there, planned for 14 to 21 December 2026, because AI tools are finding bugs in the contract compiler faster. Existing contracts keep running; new code would need an allowlisted deployer or a vote. The game's earlier plan to put its contracts on the Hub itself depends on how that vote ends. Our own chain adopts the same caution from the first day: contracts by vote only. ([news report](https://cryptonews.net/news/altcoins/33864871/))
- **IBC Eureka is paused.** IBC's own road to Ethereum was paused on 10 December 2026 after a warning about the BN254 curve, while Cosmos Labs puts post-quantum cryptography first; it was expected back in about a month. Our first bridge does not depend on it (docs/BRIDGE.md). ([report](https://www.tokenpost.com/news/technology/73171))
- **Borrowing security from the Cosmos Hub.** The Hub can lend its validators to another chain (Interchain Security), which is the closest thing in Cosmos to a parachain. Its software still had a current release when checked on 14 December 2026. It is an option to weigh for the new epoch, next to our own validators, not a decision. ([releases](https://github.com/cosmos/interchain-security/releases))
