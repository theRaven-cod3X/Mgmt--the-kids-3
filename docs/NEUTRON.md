# The DAO and the dukát (DUKT) on Neutron's testnet

*Prepared on 16 December 2026 for the Founder's trial on Neutron's public testnet. Testnet coins are worth nothing,
and this document is not about a chain with value: the Charter's promise 9 and the EU's crypto-asset rules (MiCA)
come first (docs/TOKENOMICS.md, "What it still has to clear"). Claude is not a lawyer or a financial advisor.*

## First run · no network

Run `node scripts/dao-rehearsal.mjs` from the repository root. Expect two passing clock modes, five contracts, two synthetic founding voters and three vesting pools. Follow the [Rust reader test](../contracts/README.md) to independently replay the queries. Balances, block headers, code IDs and checksums are simulated. No installer, keys or remote calls are needed for the Node exercise.

[All testnet exercises](TESTNET.md) · [DAO roles](DAO.md) · [Review notes](../meta/analysis/DAO-REVIEW.md) · [Wallet checks](WALLETS.md)

## What it is

Five CosmWasm contracts in [`contracts/`](../contracts) carry the Charter's DAO and the dukát onto a real chain. They
follow the model in `public/` (the specification) line for line, and their tests use the model's numbers.

| Contract | What it holds and does | Where the rules come from |
|---|---|---|
| `dukat-token` | Makes the coin with Neutron's token factory (`factory/<contract>/udukat`, 6 decimals, symbol **DUKT**) and mints the genesis once: 80% to the timelock (the treasury), 20% to the vesting contract. Inflation is one number from 0% to 5%. | docs/TOKENOMICS.md, `public/economy.js` (`GENESIS`, `MONEY_BOUNDS`, `supplyAfter`) |
| `dukat-vesting` | The team's 20%, opened day by day by fixed dates: the seed (568,378.54267 dukáty) from 25 December 2026 to 25 April 2027, the rest to the handover on 25 April 2030. Made later, it has already opened the days that passed. Never staked. | TOKENOMICS "The lock", `PLAN`, `teamOpened`; audit D7 |
| `dao-members` | The member list: everyone weighs 1; the server's registrar key can only add, a few a day, and give seven days' notice to members it added, at most 1% of the list a day; no vote ends a membership; anyone may leave; a new member's vote counts after 30 days; the Founder may pause the registrar for 7 days in the founding term, and not again for 30. | Charter Parts I, II, XII; `governance.js` (`mayVote`, `pauseInForce`); audit D1, D9 |
| `dao-assembly` | Proposals and initiatives, 21 days of deliberation, 14 days of voting, one ballot per member, quorums 10% / 20%, majorities more than half / two thirds, a Charter change voted twice 30 days apart. The Founder proposes in the founding term; members' initiatives work from day one (10 endorsers, or 1%). | Charter Parts II, IV; `governance.js` (`RULES`, `VOTE_BOUNDS`, `tally`, `charterAdopted`, `initiativeThreshold`) |
| `dao-timelock` | Holds the treasury and every admin key. Takes adopted proposals from the Assembly only, and new code or a looser protective rule only by the Charter's majority, waits 3 days (14 for the Charter, 7 for any spend), checks the bounds again, and anyone may then carry it out. A fifth of the treasury a year at most; a spend over 5% needs the Charter's majority; migration only to code whose checksum the Assembly approved. | `public/timelock.js`, `economy.js` (`spendAllowed`, `spendKind`); audit D2, D3, D4 |

**How the decisions were found.** There is no conversation about Neutron itself in the repository. The DAO "as we
discussed" was taken from: the Charter (docs/CHARTER.md), the model `public/governance.js`, `public/timelock.js` and
`public/economy.js`, docs/TOKENOMICS.md, docs/CHAIN.md, and Claude's DAO audit (D1 to D10, which the owner approved on
16 December 2026). Where the testnet on Neutron differs from the plan for our own chain, it says so below.

## Where Neutron differs from our own chain (docs/CHAIN.md)

- **The dukát is not Neutron's staking coin.** Neutron's validators stake NTRN. So the Charter's inflation "to those
  who stake" has nobody to go to. The contract starts at 0% (the founding term's rate, 0% to 5% by vote) and makes no
  new dukáty until the Assembly names a recipient by vote. *The owner chose this on 16 December 2026.*
- **Validators and training work are modelled by a contract.** Neutron's own validators keep the blocks. The
  `dukat-rewards` contract tries our rules: licences granted by the timelock, a 1,000-dukát self-bond, 5% a year
  from the validators' reserve, at most 10% commission, equal weight from four operators, jail and a 5% slash, and
  training tasks paid only when two or more trainers agree (*the owner chose "treasury now, inflation later" on
  20 December 2026*, docs/REWARDS-PROPOSAL.md). It is made after the five contracts, see "The rewards contract" below.

## The rewards contract

Made after the five, by the same creator, with the timelock as its wasm admin, so only a vote can migrate it:

    neutrond tx wasm instantiate <dukat_rewards code id> \
      '{"timelock":"<dao_timelock>","denom":"factory/<dukat_token>/udukat","members":"<dao_members>","yearly_budget":"150000000000","rehearsal":false}' \
      --label dukat-rewards --admin <dao_timelock> --from <creator> --chain-id pion-1 --generate-only > rewards-tx.json

Sign `rewards-tx.json` offline like the genesis transaction. Then add `"dukat_rewards": "<address>"` to
`addresses.json`: the back office's contracts panel shows its reserve, bonded stake and runway. Everything after that is
an Assembly proposal carried out by the timelock as an `execute` action on the contract: `fund` (with the dukáty, a
spend inside the yearly ceiling), `grant_licence`, `set_apr` (never above 5%), `set_yearly_budget`, `jail`, `slash`,
`post_task`. Operators and members bond, unbond (21 days), claim and submit work from their own wallets.
- **Contracts by vote.** On our chain only the Assembly may store code. On Neutron the network sets upload rights.
  A separate DAO vote controls which code checksums its contracts may migrate to.
- **The token factory's admin powers.** The coin's admin (the `dukat-token` contract itself) could in principle burn
  from anyone or force a transfer. The contract has no message that does either, and its code changes only by vote.

## Operator checklist for an authorized trial

Stop after the offline exercise unless a trial and its inputs have independent approval. Keep operator files outside Git. Use separate test accounts, never a funded vault, office login or player wallet.

### 0. Confirm the network

**20 December 2026 · offline rehearsal only.** Public sources disagree on the software to use.

- The [Cosmos registry](https://github.com/cosmos/chain-registry/blob/b2dcfe1b0f98d7c46047fa17d22535662e61e0fc/testnets/neutrontestnet/chain.json) lists `pion-1` as `live` with fee token `untrn` and version `v4.2.2-testnet`. Its old genesis link returned 404 during this review.
- The [5 May upgrade guide](https://github.com/neutron-org/cosmos-testnets/blob/cdd3339f36f18299a99ce598f598d2b4824a9958/interchain-security/pion-1/v11.0.0_upgrade.md#L79) names [a retracted release](https://github.com/neutron-org/neutron/releases/tag/v11.0.0-testnet). The [6 May replacement](https://github.com/neutron-org/neutron/releases/tag/v11.0.1-testnet) concerned height 49,831,000. The [archive notice](https://github.com/neutron-org/neutron/blob/9195772be6266b309739e09bfd28780c411b5e96/README.md) points to Solva. Its [7 December release](https://github.com/solva-solutions/neutron/releases/tag/v11.5.0) gives no current Pion assignment.
- The [historical genesis with CCV](https://github.com/cosmos/testnets/blob/e358332024f72ee9d6cace7d338ef5a40d74836f/interchain-security/pion-1/pion-1-genesis-with-ccv.json.gz) matched the [published check](https://github.com/neutron-org/cosmos-testnets/blob/cdd3339f36f18299a99ce598f598d2b4824a9958/interchain-security/pion-1/README.md#L19-L27). It records `pion-1` starting at height 1,912,979 on 29 June 2023. Decompress and pipe through `jq -S -c -M '.'` including the final newline before SHA-256. The resulting digest was `2cbb264125915270e5f2fccf3c8ef9578f432c4a5ba7c9b0c536ba80922678be`. The compressed archive and pre-CCV file have different digests. This historical match cannot establish that the chain is running today.

Keep a dated record outside Git. For each item, have a second operator check a separate source and mark **confirmed**, **unknown** or **conflict**. Until every item is confirmed, limit network work to authorized read-only checks. Keep the exercise local and unsigned. Recheck after a network reset, software change or fee change.

| Before preparing a network trial | What to compare on the day |
| --- | --- |
| Chain and software | Current operator notice, chain ID, genesis fingerprint, supported release and reviewed CLI version. Compare the block ID at a common recent height through independent providers. |
| Queries | Working HTTPS RPC and REST services, advancing heights and a REST provider that serves the exact height requested. Two names for the same provider count once. |
| Permissions | Whether the trial account can upload and instantiate all five builds, including `MsgInstantiateContract2`. Check Wasm capabilities, token factory support and the current upload policy. |
| Fees | Accepted fee token, gas estimate and price, and a separate token creation fee decision. Record an explicit zero if creation is free. Missing information cannot justify omitting a fee. |

Verify the current chain ID, independent HTTPS RPC and REST endpoints, gas policy, upload rights and creation fee in Neutron’s documentation. The planner accepts **pion-1** and **untrn** only. This records the intended trial. It makes no claim that an endpoint or faucet is running. Stop and review the configuration if either identifier has changed. A prefix cannot establish network identity.

For an authorized read-only check, the operator can use `neutrond query tokenfactory params` and `neutrond query wasm params` against their approved source. Record missing replies as unknown.

#### Collect one observer's block evidence

Each observer can collect their block and transport fields from an operator-reviewed
RPC and REST pair. Pick the same two recent UTC-day heights for both observers,
with at least one whole second between the recorded block times. Use public HTTPS
endpoints without credentials. Set `SLOT` to a new private file outside Git.

```sh
(umask 077 && set -C && node scripts/dao-network-observe.mjs \
  --rpc "$RPC" --rest "$REST" --first "$FIRST_HEIGHT" --second "$SECOND_HEIGHT" > "$SLOT")
```

The helper reads a fixed-height RPC commit and REST block at each height. It
checks the returned chain, heights, block IDs and times and emits one slot.
Endpoint URLs and raw replies stay out of the slot. The helper leaves source
independence, release, genesis, builds, permissions and fees for the operators.
Keep a slot only after exit 0. Check the underlying sources before copying the
observations into the comparison.

#### Compare two observations offline

Two independent observers should record their findings separately. Once both have reviewed the local builds in step 2, transcribe the public facts into slots `A` and `B`. Use a new private file outside Git for `REPORT`. Keep source references separately. Leave out names, addresses, URLs, credentials and raw replies.

```sh
(umask 077 && set -C && node scripts/dao-network-review.mjs template > "$REPORT")
# Complete both slots privately before comparing them.
node scripts/dao-network-review.mjs compare < "$REPORT"
# After step 2, also check the five files in the local build directory.
dir="$(cd contracts && cd "${CARGO_TARGET_DIR:-target}/wasm32-unknown-unknown/release" && pwd)" || exit 1
node scripts/dao-network-review.mjs compare --wasm-dir "$dir" < "$REPORT"
```

Keep the template keys and use strings for every value. Leave gaps as `unknown` and record contradictions as `conflict`. Both stop the review.

| Fields in each slot | What to enter |
| --- | --- |
| Sources | Assign distinct current operator notices `S1` and `S2` to `noticeSource`. Assign provider labels `P1` to `P4` consistently across both slots. One provider may serve both protocols for one observer. The two observers must use separate upstreams. Two copies of one notice count once. |
| Chain and software | Record both chain IDs and the normalized with-CCV digest. Use exact `vX.Y.Z` release and CLI tags, including any `-testnet` or `-rcN` suffix. Mark `operatorSupport`, `rpcHttps` and `restHttps` as `confirmed` only with current evidence. |
| Blocks | Choose the same two increasing heights for both observers. For each, enter the RPC height, block ID and block time plus the height and block ID actually returned by REST. Use lowercase hex for all hashes. Use UTC to whole seconds such as `YYYY-MM-DDTHH:MM:SSZ`. The blocks must advance in time, precede or coincide with `observedAt` and fall on the same UTC day as the comparison. |
| Builds and permissions | Enter each local Wasm SHA-256 under its contract name. Use `confirmed` for `wasm`, `tokenFactory`, `upload` and `instantiate2` only if capabilities and the trial account’s permissions cover all five builds. |
| Fees | Enter `untrn`, whole gas units, the exact decimal price per unit and the separate creation fee in whole `untrn` without a suffix. Use `"0"` only for confirmed free creation. Use identical decimal notation. |

The [comparison](../scripts/dao-network-review.mjs) accepts up to 8 KiB of JSON. Exit 1 lists unresolved categories. Exit 2 means invalid input or unreadable files. Exit 0 means the observations agree. With `--wasm-dir` it also compares each named local build to both observations. This optional check reads regular Wasm files up to 16 MiB each and leaves them unchanged. Run `cosmwasm-check` separately. The comparison cannot authenticate the sources, verify their independence, query the network, approve a trial or change the planner. Stop for human review after any reset or mismatch.

### 1. Assign roles

Use five separate test accounts if a registrar is needed. The creator, Grab, Take, Give and optional registrar must be distinct Neutron accounts. Initial voters must be unique and separate from registrar and pool accounts. The creator is the sole initial voter by default. Supply an explicit reviewed list to rehearse wider participation. A vote by a single test account cannot authorize the project.

### 2. Build the artifacts

Install the matching WebAssembly target and a reviewed `cosmwasm-check` in the development environment. Build in a clean checkout. Use absolute paths without spaces for this shell example. Remap both source roots because stripping symbols can leave an operator’s local paths in Wasm error messages. Run in a second clean directory with the same locked sources, toolchain and flags. Compare all five files byte for byte before sharing any build. A change to compiler flags or optimization requires new checksums and a fresh review.

```sh
(
  set -eu
  cd contracts
  cargo_root="$(cd "${CARGO_HOME:-$HOME/.cargo}" && pwd -P)"
  export RUSTFLAGS="-C link-arg=-s --remap-path-prefix=$cargo_root=/cargo --remap-path-prefix=$(pwd -P)=/contracts"
  for p in dao-timelock dao-members dao-assembly dukat-vesting dukat-token; do
    cargo +1.81.0 build --release --locked --lib -p "$p" --target wasm32-unknown-unknown
  done
  dir="${CARGO_TARGET_DIR:-target}/wasm32-unknown-unknown/release"
  for f in dao_timelock dao_members dao_assembly dukat_vesting dukat_token; do
    cosmwasm-check "$dir/$f.wasm"
    sha256sum "$dir/$f.wasm"
  done
)
```

### 3. Check all five codes

Storing code is a separate operator action. Compare every on-chain code checksum with the exact artifact reviewed for upload. Keep a private JSON object in `CODES` with keys `dao_timelock`, `dao_members`, `dao_assembly`, `dukat_vesting` and `dukat_token`. Each value has a positive integer `code_id` and a 64-character lowercase hexadecimal `checksum`. Do not copy fixture hashes. Stop on any duplicate or discrepancy.

### 4. Prepare an unsigned plan

Set the named shell variables locally. `CODES` points to the reviewed JSON file. `PLAN` must name a **new** directory with an existing private parent. `CREATION_FEE` is an independently checked positive amount with the `untrn` suffix. Omit the option if the network explicitly requires no creation fee. Supply the verified gas, gas price and voter list. Keep key material out of arguments.

```sh
node scripts/dao-deploy.mjs plan --chain-id pion-1 --codes "$CODES" \
  --creator "$CREATOR" --team "$TEAM" \
  --gas "$GAS" --gas-price "$GAS_PRICE" --creation-fee "$CREATION_FEE" \
  --initial "$VOTERS" --rehearsal --out "$PLAN"
```

`VOTERS` is a comma-separated list of public test addresses. Optional `--registrar` and `--daily-cap` configure the trial registrar. The rehearsal clock turns a day into 60 seconds. Vesting spans 1,217 of those days from the moment it is made. The calendar clock uses 86,400 seconds. Only the Assembly’s test handover can be shortened with `--founding-until`. The membership contract keeps the fixed handover. Omitting `--rehearsal` still selects the test network.

Confirm both files exist. The output directory and two files are private on Linux. An error may leave an incomplete directory. Inspect it privately and choose a new destination. Older address files lack required fields. Rebuild them from reviewed inputs.

- `addresses.json` records the intended network, plan, beneficiaries and predicted contract addresses.
- `genesis-tx.json` has five unsigned messages. Inspect the sender, every payload, treasury and vesting roles, token metadata, admin, funds and gas separately. Each contract’s wasm admin must be the timelock. Only the token contract receives the approved creation fee.

#### Read the five messages in order

Compare each [planner message](../scripts/dao-deploy.mjs) with the separately reviewed inputs. Use the same clock in all five. For each row, check the exact build checksum, code ID, sender, salt and predicted address before checking the links below. The operator should retain the result for each row privately.

| Order | Contract | Check before signing is considered |
| --- | --- | --- |
| 1 | `dao_timelock` | Names the intended Assembly, membership, token and vesting contracts. The timelock is its own Wasm admin. |
| 2 | `dao_members` | Names the creator as Founder. Voters are distinct and separate from the team's address and any registrar. Verify the registrar choice and daily limit. |
| 3 | `dao_assembly` | Uses the same Founder, membership and timelock. A shortened handover applies only to the rehearsal Assembly. |
| 4 | `dukat_vesting` | Points to the token. Match the team pool to its beneficiary. |
| 5 | `dukat_token` | Points to the timelock and vesting contract. Check the symbol, metadata and any creation fee. The asset is identified by the network and full `factory/<contract>/udukat` denom. |

The [three-of-five example](../tools/wallets/README.md#rehearse-a-time-lock-with-three-of-five-signers) is a separate proposal. These five contracts do **not** require those confirmations. A favourable tally in a fictional example cannot authorize a prohibited action. The [Rust trial](../contracts/dao-tests/tests/founding_term.rs) can reject an over-budget proposal before voting even starts.

#### Verify the unsigned files offline

A second reviewer should start from the independently reviewed code list, build directory, public trial accounts and fee decision. Never fill them in from the two files being checked. From the repository root, set `WASM_DIR` to the directory printed or inspected in step 2. With the default Cargo target it is `contracts/target/wasm32-unknown-unknown/release`. Use the same reviewed options as in step 4, including every optional setting. Omit `--rehearsal` for a calendar plan.

```sh
node scripts/dao-deploy.mjs verify-plan --chain-id pion-1 --codes "$CODES" \
  --creator "$CREATOR" --team "$TEAM" \
  --gas "$GAS" --gas-price "$GAS_PRICE" --creation-fee "$CREATION_FEE" \
  --initial "$VOTERS" --rehearsal --out "$PLAN" --wasm-dir "$WASM_DIR" \
  --network-review "$REPORT"
```

This reads the SHA-256 of each named `.wasm` file and rebuilds both unsigned files in memory for a byte-for-byte comparison, including the final newline. Supply regular files for verification. Use plain decimal integers and exactly `code_id` and `checksum` per code. No files are repaired or written. Exit 0 means the supplied inputs agree, 1 means a difference, and 2 means the review could not run with these inputs. Stop on either failure. Check the original decision and artifact, then prepare a fresh pair in a new directory if appropriate.

With `--network-review`, the observations must match the same local builds and the exact
denomination, gas, decimal gas price and creation fee supplied to the verifier. For gas, the
unsigned files store the gas limit and rounded fee. Two prices can produce the same fee, so the
review checks the supplied price itself. If creation is explicitly reviewed as free,
record `"0"` in both observations and omit `--creation-fee`. For an unsigned local rehearsal without
current network observations, omit `--network-review`. That run checks only the plan and the files.

Both commands share the planner. Check operator choices, Wasm compatibility, code IDs and authority
to sign independently. Keep the independent payload review, `cosmwasm-check` and
[the two-clock comparison](TESTNET.md#what-the-two-clocks-tell-you).

### 5. Compare the initial state

An authorized operator separately reviews, signs and broadcasts the exact trial transaction with the correct account, sequence and chain. To sign on an air-gapped machine, use `tools/offline/neutron-sign.sh` with `node scripts/neutron-account.mjs` for the account and sequence ([tools/offline/README.md](../tools/offline/README.md), step 4). Do not rely on the addresses file to authenticate the transaction or the network. The five instantiations form one transaction. Check the execution result through a second operator before proceeding.

Use the read-only check immediately after successful creation and **before** grants, claims, membership changes, migrations or votes change state.

```sh
node scripts/dao-deploy.mjs check --rest "$REST" --addresses "$PLAN/addresses.json"
```

The reader requires credential-free HTTPS, matching node and block network IDs, and a REST provider that returns the requested `x-cosmos-block-height` on every state query. It refuses redirects, missing evidence and mixed heights. It rebuilds the plan and verifies the creator, predicted addresses, code IDs and checksums, timelock admins and contract links, initial voters and weights, registration policy, governance thresholds, issuance, balances, three beneficiaries, individual vesting clocks and unclaimed amounts.

Exit 0 establishes agreement with the **initial** state reported by one endpoint. Exit 1 means a discrepancy or incomplete network evidence. Exit 2 means invocation or input failure. Independent review still needs the actual code build, metadata, transaction fee and historical receipts. A later legitimate spend will change the balances. Do not repeat deployment to make a later state match this check.

### 6. Try a vote only on the approved trial

These are abbreviated message examples. Confirm proposal and queue IDs, funded test accounts and current block times independently. The [local contract tests](../contracts/README.md) cover the flow without a broadcast.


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
registrar. The team's pool: `{"claim":{"pool":"team"}}` on the vesting contract, from that pool's address.

## Not built yet, honestly

- **No outside audit.** Needed before anything of value (docs/BRIDGE.md).
- **The game server still writes members the old way** (`server/chain.js`, a cw4-group through an authz grant). The
  registrar here replaces that grant: pointing the server at `register` / `unregister` is the next step.
- **Not on the chain:** the seven days of shared games before a vote counts (only the 30 days of membership are), the
  sleeping members (a year without voting or playing), the Senate and recalls' effects. The model has
  them; the contracts follow when they are designed. Juries and reviews by lot are built (`dao-jury`) and run on
  [our own chain](../tools/dukat-chain/README.md#juries); this plan does not start them on Neutron.
