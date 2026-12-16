# The DAO and the dukát (DKT) on Neutron's testnet

*Prepared on 16 December 2026 for the Founder's trial on Neutron's public testnet. Testnet coins are worth nothing,
and this document is not about a chain with value: the Charter's promise 9 and the EU's crypto-asset rules (MiCA)
come first (docs/TOKENOMICS.md, "What it still has to clear"). Claude is not a lawyer or a financial advisor.*

## What it is

Five CosmWasm contracts in [`contracts/`](../contracts) carry the Charter's DAO and the dukát onto a real chain. They
follow the model in `public/` (the specification) line for line, and their tests use the model's numbers.

| Contract | What it holds and does | Where the rules come from |
|---|---|---|
| `dukat-token` | Makes the coin with Neutron's token factory (`factory/<contract>/udukat`, 6 decimals, symbol **DKT**) and mints the genesis once: 51% to the timelock (the treasury), 49% to the vesting contract. Inflation is one number from 0% to 5%. | docs/TOKENOMICS.md, `public/economy.js` (`GENESIS`, `MONEY_BOUNDS`, `supplyAfter`) |
| `dukat-vesting` | The Founder's three pools (grab 9.8%, take 29.4%, give 9.8%), released day by day from 25 April 2027 (or the day it is made, if later) to the handover on 25 April 2030. Never staked. | TOKENOMICS "The lock", `founderVested`, `vestingStart`; audit D7, D8 |
| `dao-members` | The member list: everyone weighs 1; the server's registrar key can only add, a few a day, and remove only whom it added; anyone may leave; a new member's vote counts after 30 days; the Founder may pause the registrar for 7 days in the founding term. | Charter Parts I, II, XII; `governance.js` (`mayVote`, `pauseInForce`); audit D1, D9 |
| `dao-assembly` | Proposals and initiatives, 21 days of deliberation, 14 days of voting, one ballot per member, quorums 10% / 20%, majorities more than half / two thirds, a Charter change voted twice 30 days apart. The Founder proposes in the founding term; members' initiatives work from day one (10 endorsers, or 1%). | Charter Parts II, IV; `governance.js` (`RULES`, `VOTE_BOUNDS`, `tally`, `charterAdopted`, `initiativeThreshold`) |
| `dao-timelock` | Holds the treasury and every admin key. Takes adopted proposals from the Assembly only, waits 3 days (14 for the Charter, 7 for any spend), checks the bounds again, and anyone may then carry it out. A fifth of the treasury a year at most; a spend over 5% needs the Charter's majority; migration only to code whose checksum the Assembly approved. | `public/timelock.js`, `economy.js` (`spendAllowed`, `spendKind`); audit D2, D3, D4 |

**How the decisions were found.** There is no conversation about Neutron itself in the repository. The DAO "as we
discussed" was taken from: the Charter (docs/CHARTER.md), the model `public/governance.js`, `public/timelock.js` and
`public/economy.js`, docs/TOKENOMICS.md, docs/CHAIN.md, and Claude's DAO audit (D1 to D10, which the owner approved on
16 December 2026). Where the testnet on Neutron differs from the plan for our own chain, it says so below.

## Where Neutron differs from our own chain (docs/CHAIN.md)

- **The dukát is not Neutron's staking coin.** Neutron's validators stake NTRN. So the Charter's inflation "to those
  who stake" has nobody to go to. The contract keeps the 2% setting (0% to 5%) but makes no new dukáty until the
  Assembly names a recipient by vote. *The owner decides this (a question is open in the project).*
- **No validators, licences or proof of game.** Those belong to our own chain. Here the DAO tries its governance and
  its money: membership, votes, the timelock, the treasury, the lock.
- **Contracts by vote.** On our chain only the Assembly may store code. On Neutron anyone with coins can store code;
  what the DAO controls is that its own contracts migrate only to code it approved by checksum.
- **The token factory's admin powers.** The coin's admin (the `dukat-token` contract itself) could in principle burn
  from anyone or force a transfer. The contract has no message that does either, and its code changes only by vote.

## The road, step by step

Every step that needs a key is the Founder's, on his own machine. Nothing here needs a private key, a seed phrase or a
password in the repository, a chat or the server.

### 0. On the day, check Neutron's testnet

In Neutron's own documentation: the chain id (`pion-1` in 2026; it may change), an RPC and a REST address over https,
the fee coin (`untrn`) and the faucet. Then:

```sh
neutrond query tokenfactory params --node $RPC   # denom_creation_fee: the coins to send with the coin's contract
neutrond query wasm params --node $RPC           # code_upload_access: must allow your address (on the testnet: everybody)
```

### 1. Addresses

- `founder`: the Founder's key (a Ledger works: `--ledger`). It creates the contracts, proposes in the founding term
  and hands adopted proposals to the timelock. It is **not** an admin of anything.
- The three pool addresses (grab, take, give): the founder vault's accounts 1, 2 and 3 (docs/WALLETS.md). They are
  `cosmos1…` addresses there; on Neutron the same key has the same bytes with the prefix `neutron1…`
  (`withPrefix()` in `public/bech32.js`, or `neutrond keys show … --bech acc`).
- Optional: a registrar address for the game server (a new hot key with fees only, never a vault key).

### 2. Build, and know the checksums

```sh
cd contracts && cargo +1.81 test --locked
for p in dao-timelock dao-members dao-assembly dukat-vesting dukat-token; do
  RUSTFLAGS='-C link-arg=-s' cargo +1.81 build --release --locked --lib -p $p --target wasm32-unknown-unknown
done
cosmwasm-check target/wasm32-unknown-unknown/release/{dao_timelock,dao_members,dao_assembly,dukat_vesting,dukat_token}.wasm
sha256sum target/wasm32-unknown-unknown/release/*.wasm
```

Or on GitHub: Actions > Contracts > Run workflow, which shows every checksum.

### 3. Store the five codes

```sh
for f in dao_timelock dao_members dao_assembly dukat_vesting dukat_token; do
  neutrond tx wasm store $f.wasm --from founder --chain-id $CHAIN_ID --node $RPC --gas auto --gas-adjustment 1.4 --fees 50000untrn -y
done
neutrond query wasm code-info <code id> --node $RPC    # its checksum must be the one from step 2
```

Write `codes.json` with each code id and checksum:

```json
{ "dao_timelock": { "code_id": 101, "checksum": "<64 hex>" }, "dao_members": { … }, "dao_assembly": { … },
  "dukat_vesting": { … }, "dukat_token": { … } }
```

### 4. Plan the genesis: one transaction for all five

```sh
node scripts/dao-deploy.mjs plan --creator <founder neutron1…> --chain-id $CHAIN_ID --codes codes.json \
  --grab <neutron1…> --take <neutron1…> --give <neutron1…> --creation-fee <amount>untrn --rehearsal
```

It prints the five addresses before anything exists (each is made with `MsgInstantiateContract2`, whose address
depends only on the code, the creator and a salt), so every contract names the others and the timelock is every
contract's wasm admin from its first block. It writes `dao-deploy/addresses.json` and the unsigned
`dao-deploy/genesis-tx.json` (`dao-deploy/` is in `.gitignore`).

**Rehearsal.** With `--rehearsal`, a Charter "day" lasts one minute: deliberation 21 minutes, voting 14, the wait 3
(a spend 7), the lock 1,096 minutes. The whole road of a vote fits into an afternoon. The contracts refuse rehearsal
on `neutron-1`. Leave it out to try the Charter's real calendar.

### 5. Sign and send

```sh
neutrond tx sign dao-deploy/genesis-tx.json --from founder --chain-id $CHAIN_ID --node $RPC > dao-deploy/signed.json
neutrond tx broadcast dao-deploy/signed.json --node $RPC
node scripts/dao-deploy.mjs check --rest $REST --addresses dao-deploy/addresses.json
```

One transaction makes all five or none. `check` asks the chain that every contract has the code you built, the
timelock as its admin, the right partners, and that the treasury holds 51% and the vesting contract 49%.

### 6. Try a vote

```sh
A=<assembly>; T=<timelock>
neutrond tx wasm execute $A '{"propose":{"kind":"ordinary","title":"A first grant","summary":"Try the road.","link":null,
  "actions":[{"spend":{"to":"<neutron1…>","amount":{"denom":"factory/<token>/udukat","amount":"1000000"}}}]}}' --from founder …
# after the deliberation:
neutrond tx wasm execute $A '{"vote":{"id":1,"choice":"yes"}}' --from <each member> …
# after the vote closes, the Founder hands it over (founding term):
neutrond tx wasm execute $A '{"queue":{"id":1}}' --from founder …
neutrond query wasm contract-state smart $T '{"list":{}}'          # ready_at: when it may run
neutrond tx wasm execute $T '{"execute":{"id":1}}' --from <anyone> …
```

New members come by a vote (`{"update_members":{"add":["neutron1…"],"remove":[]}}` as an action) or through the
registrar. The Founder's pools: `{"claim":{"pool":"take"}}` on the vesting contract, from that pool's address.

## Not built yet, honestly

- **No outside audit.** Needed before anything of value (docs/BRIDGE.md).
- **The game server still writes members the old way** (`server/chain.js`, a cw4-group through an authz grant). The
  registrar here replaces that grant: pointing the server at `register` / `unregister` is the next step.
- **Not on the chain:** the seven days of shared games before a vote counts (only the 30 days of membership are), the
  sleeping members (a year without voting or playing), the Senate, juries, reviews by lot, recalls' effects, and the
  cancellation of a queued decision by a jury. The model has them; the contracts follow when they are designed.
- **Inflation's recipient** on Neutron (above).
