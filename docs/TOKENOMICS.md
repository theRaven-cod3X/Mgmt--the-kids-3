# The dukát's tokenomics

*A draft for the beta, from the Founder's decisions of 15 and 22 December 2026. Nothing in it runs on a chain yet, and the dukát is worth nothing. The Charter (Part IX), the page `public/tokenomics.html` and the model in `public/economy.js` (`PLAN`) carry the same numbers; `test/tokenomics.test.js` checks them.*

## The plan

Total supply at genesis: **11,666,667 dukáty**. One plan, in two stages:

| Stage | The project | The team |
|---|---:|---:|
| **The seed**, until 25 April 2027 | 65% of what opens: 1,055,560 | 35% of what opens: 568,379 |
| **The dukát**, from 25 April 2027 | 80% of the whole supply: 9,333,333.6 | 20% of the whole supply: 2,333,333.4 |

- **The seed** is provided by the team, for the team and for keeping the project going. It opens day by day from 25 December 2026, for 121 days. Its pace, about 4,697 dukáty a day, is what the earlier plan's locked 49% would open a day over the 1,217 days to 25 April 2030. The Founder confirmed the start and the pace on 22 December 2026.
- **The other 10,042,728 dukáty** are not open to anyone during the seed.
- **From 25 April 2027** the split of the whole supply is 80 / 20. The seed is counted inside the team's 20%, never on top of it, so 1,764,955 dukáty remain for the team. They open day by day over 1,096 days, about 1,610 a day, until 25 April 2030.
- **The team's share pays the running costs of the project.** The budget for those costs is not set yet.
- **The project's share is the treasury.** Only the Assembly spends it, by vote, and at most a fifth of it in one year.
- **It is on paper.** There is no coin. Nobody can spend a dukát before a real chain starts, and that day has no date.

**One set of numbers.** The contracts, the wallet kit, the genesis files and their rehearsals carry this same plan. `test/economy.test.js`, `test/wallets.test.js` and `test/dao-deploy.test.js` hold them together to the last micro-dukát.

## The numbers

Total supply at genesis: **11,666,667 dukáty** (11,666,667,000,000 micro-dukáty, `udukat`). It is the supply **at genesis**, not a cap. In the founding term no new dukáty are made: the treasury pays the validators (see *Rewards* below). From the handover the Assembly may set inflation, and no vote can set more than 5% (at most about 13.51 million after three years). `supplyAfter()` in `public/economy.js` counts it. The genesis fixes `x/mint` to one number (`inflation_min` = `inflation_max` = 0), not the SDK's moving rate; the base fee burned on every transaction can take the supply below 11,666,667.

| Pool | Share of all | Dukáty | What it is for |
|---|---:|---:|---|
| **Treasury** | 80% | 9,333,333.6 | The project's. Only the Assembly spends it, by vote. |
| **Team** | 20% | 2,333,333.4 | The running costs of the project. Locked, and opened day by day. |
| | **100%** | **11,666,667** | |

## The lock

The team's pool opens by the calendar above, whole days only (`teamOpened()` in `public/economy.js`, `contracts/dukat-vesting`). **The dates are fixed.** If the real chain starts later, the days that have passed by then are open at once: a start on 1 June 2028, for example, would find 1,217,354 dukáty already open. `wallets.py genesis --genesis-time` prints that amount as `openAtGenesis`, so everyone can see it before a launch. The Assembly and the reviewers should look at it then.

The pool is never staked: Cosmos vesting accounts could delegate even their locked coins, so the genesis marks it `"delegation": "refused"` and the chain's delegation check refuses it (`mayDelegate` in `public/consensus.js`). It gives nobody an extra vote: one member, one vote, however many dukáty anyone holds (Charter, Part I).

## The coin

![The dukát](../brand/dukat/dukat-256.png)

A gold ducat painted in the manner of Slovácko's folk ornament: a tulip from a heart, vines, rosettes and painted dots (`brand/dukat/`). Base unit `udukat`, 6 decimals, symbol **DUKT** (it was DKT until 22 December 2026, which another coin uses); its Cosmos chain-registry entry is `brand/dukat/assetlist.json`.

**First on Neutron's testnet.** Before our own chain, the dukát and the DAO are tried on Neutron's public testnet, where testnet coins are worth nothing: the coin is made by Neutron's token factory with the same genesis split, the treasury is held by the timelock contract from the first block, and the team's 20% by a vesting contract that never stakes (docs/NEUTRON.md, `contracts/`). Neutron's validators stake their own coin, so our validators are modelled by the `dukat-rewards` contract there, and inflation makes no new dukáty until the Assembly names who receives them.

## The wallets

Every pool has its own address, and the community's money never shares a key with the Founder's. Two seeds, made offline on the owner's own computer with `tools/wallets/wallets.py` (docs/WALLETS.md has the ceremony):

| Pool | Vault and account | Where | How it is held |
|---|---|---|---|
| Treasury, 80% | community, account 0 | at genesis: the timelock contract (or a multisig of different people), never one key | The timelock spends only what the Assembly adopted, after the wait (`public/timelock.js`). The community key is kept offline as a record and a fallback signer of the multisig, not as the holder. |
| Team, 20% | founder, account 1 | Cosmos, two steps: 25 December 2026 to 25 April 2027, then to 25 April 2030 | Offline. Locked, opened day by day. |
| Fundraiser | founder, account 0 | Cosmos, Ethereum, BNB Chain, Solana, Bitcoin, Tron | Donations to the Founder in each chain's own coin, never dukáty. Shown to adults on the game's Donate page. |

- **The server holds public addresses only.** `deploy/setup.py --wallets wallets-public.json` installs the public manifest as `/etc/game/wallets.json`; the game checks every proof of control at start and refuses the whole file if anything in it looks secret. Anyone can read it at `/api/dao/wallets` and check it with `node scripts/check-wallets.mjs`.
- **The keys never touch the server.** The words are written on paper (or steel), optionally split 2-of-3 into Shamir shares kept in three places, and checked by restoring the public manifest on the offline machine. The game's chain operator key, if the official Alpha anchors day fingerprints, is a separate hot key with fees only and a narrow grant: never a vault key.
- **What the chain learns.** The addresses and the statement each signed, which openly ties them to the DAO; never a name, and no extended public key, so no future address can be found from these.
- **Genesis.** `tools/wallets/wallets.py` writes `genesis-allocations.json` with these exact amounts in udukat, from the same numbers as `public/economy.js`.

## Rewards: treasury now, inflation later

The Founder's choice of 20 December 2026 (docs/REWARDS-PROPOSAL.md, option A):

- **Validators earn 5% a year** on every bonded dukát, for the blocks that its validator signed. For a block it did not sign there is no pay, and that part stays in the reserve. During the founding term the **validators' reserve** pays it: the Assembly moves dukáty there from the treasury once a year, at most 3% of the treasury a year. At 3 million bonded, 5% costs at most 150,000 dukáty a year, 1.6% of the treasury. What the reserve cannot pay yet stays owed.
- **No inflation until the handover** (25 April 2030). Then, or earlier if the reserve holds less than two years of pay, the Assembly sets one yearly rate between 0% and 5%. A fifth of the new dukáty goes to the **contributor pool**; the rest to those who stake.
- **Fees like Ethereum's (EIP-1559).** On our own chain (`tools/dukat-chain`, on the Cosmos SDK), every transaction pays a base fee in DUKT that rises and falls with demand, at most 12.5% a block; the base fee is **burned** and a tip goes to the validator. A busy chain can burn more than inflation makes.
- **Training work** for Pip's model is paid per task from the contributor pool, only when at least two independent trainers reach the same result and the auditor accepts it. Never for playing.
- **Other jobs** (such as answering for Pip, watching over answers and keeping the chronicle) share two thirds of the contributor pool's budget for the day in equal parts, among those whose answer to the day's question agreed with more than half. Before any public chain every paid job needs a second computer ([Charter, Part X](CHARTER.md#part-x-the-validators-and-the-three-proofs)).
- **New ground for the planet** earns its finder a quarter of the other third of that budget, or what is left of it. What nobody earns can wait for later finders, up to two days' worth.
- **The contributor pool's budget for a day** is a 365th of what was free in the pool when the year began and of everything that has come in since. What is not paid stays in the pool, and what is promised for training work is kept aside first.
- **The fee for growing a world** comes from its owner and is shared in nine parts: six for the solver who found the bigger board, two for the validators by their stake, and one for the contributor pool.
- Staying away costs a validator 0.1%, 1% and then 5% of its stake within a year. A solver's false answer burns 5% of its stake, and three in 30 days mean a rest of 30 days.
- On Neutron's testnet, `contracts/dukat-rewards` holds the reserve, the bonds, the 5% and the tasks. That contract pays every bonded dukát and does not look at signed blocks.

## What does not change

- **One member, one vote.** Dukáty never buy a vote, a seat, a licence or a rank.
- **Children never receive any.** Gifts go only to adults with a wallet, and a gift asks for nothing in return, personal details included.
- **Not a reward for playing.** Playing, winning or a world's rank never turn into dukáty.
- **Inflation** is never above 5% a year, whatever the vote.

## What it still has to clear

These are open, and they are the Founder's to decide before the Charter takes effect on 25 April 2027. Claude is not a lawyer or a financial advisor; this is not advice.

1. **The Charter's promise 9: "the game never sells dukáty."** It is in Part I, which no vote can change once the Charter takes effect. Swapping the treasury's dukáty on an exchange such as PancakeSwap is a sale. Two honest ways: keep the promise and keep the treasury off exchanges (the dukát stays a coin for the DAO's own work), or rewrite the promise before 25 April 2027, for example to "the game never sells dukáty to children, and play never pays", and let only the Assembly's vote put treasury dukáty on an exchange. Today's Charter keeps the promise as it is, so the swaps are not allowed yet.
2. **The EU's crypto-asset rules (MiCA).** Offering a crypto-asset to the public in the EU needs a legal person as the offeror and a white paper notified to the national authority (in Czechia, the Czech National Bank), unless an exemption applies: fewer than 150 people in each member state, less than €1,000,000 in twelve months, or offered for free. Gifts that are truly free fall outside those rules; swaps for money do not, and promotion must follow MiCA's rules for marketing. Take legal advice before any dukát is worth anything, as Part IX already says.
3. **PancakeSwap is not on Cosmos.** The Founder chose the road (15 December 2026): the dukát is born on our Cosmos SDK chain and is swapped first on Osmosis; one bridge (Axelar's Interchain Token Service, to verify on a testnet) then carries it to Ethereum, BNB Chain, where PancakeSwap is, and Solana, in that order. Every dukát outside is locked at home, each route has a daily limit, and the bridge's keys belong to the treasury multisig, never the server. Bridges are a well-known place where coins are stolen. The plan is docs/BRIDGE.md; nothing of it is built.
4. **One person holds the key to the team's 20%.** Members will look at it, and the budget it pays for is not set yet. What speaks for it: it is locked, opened day by day, never staked, never votes, and every movement is public on the chain. A published budget, and a report of what was spent, would answer most of the questions.
5. **The 99 signed books.** The old genesis was one million dukáty for each of the 99 books; the new supply has no such link. The books stay the Founder's personal work, outside governance (Part IV).

## Sources

- [MiCA, Article 4: offers to the public of crypto-assets other than asset-referenced tokens or e-money tokens (ESMA)](https://www.esma.europa.eu/publications-and-data/interactive-single-rulebook/mica/article-4-offers-public-crypto-assets-other)

Signed for the founding: R.P.T.P 🙏❤️

## History: grab, take, give

*The first plan, from 15 December 2026, replaced by the plan above on 22 December. Nothing uses it any more.*

> "Prepare tokenomics (grab-take-give onomics) for dukát token: 20% grab, 60% take (project funding), 20% back to community… total supply is 11 666 667, the author locks 49%, out of which 20% is used for coffee and living server expenses… the rest is marketing, promotions, gifts, social media, etc."
>
> "The 51% goes to project treasury (swaps PancakeSwap etc.)."

| Pool | Share of all | Dukáty | What it is for |
|---|---:|---:|---|
| **Treasury** | 51% | 5,950,000.17 | The project's treasury. Only the Assembly spends it, by vote. |
| **Grab** | 9.8% | 1,143,333.366 | A fifth of the Founder's 49%: coffee, living and the servers. |
| **Take** | 29.4% | 3,430,000.098 | Three fifths of the Founder's 49%: the project's marketing, promotion and social media. |
| **Give** | 9.8% | 1,143,333.366 | A fifth of the Founder's 49%: gifts back to the community, to adults with a wallet only. |
| | **100%** | **11,666,667** | |

**How the words were read.** The Founder locks 49%. *Grab, take, give* (20%, 60%, 20%) divides his 49%: a fifth for living (the card he chose: "49% locked, a fifth for living"), three fifths for funding the project through promotion, and a fifth given back to the community as gifts. The other 51% is the project's treasury.
