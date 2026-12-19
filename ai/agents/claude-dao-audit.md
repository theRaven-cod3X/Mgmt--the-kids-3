# Audit: the DAO, the dukát and its minting (Claude, 16 December 2026)

> Historical review. For the 19 December follow-up, see the [finding register](../../meta/analysis/DAO-REVIEW.md), [five-contract tests](../../contracts/README.md) and [signed release requirements](../../docs/CHANGES-BY-VOTE.md). The implementation and deployment gate have changed since this audit. Preserve the dated findings below.

Asked by the owner on 16 December 2026: scrutinise the security of the DAO and the token and minting contracts, build a
backend from which the admin or a viewer key can read analytical data, and make sure no change to contracts or code
happens without the DAO's approval. Findings first; nothing here is fixed without the owner's yes, one change per
commit. Claude is not a lawyer or a financial advisor.

## What exists to audit

**There are no deployed smart contracts.** No Solidity, CosmWasm, Move or Go chain code is in the repository, and
`docs/CHAIN.md` says so itself ("Not built yet: the chain's software, the contracts"). What exists, and what this audit
read line by line:

| Part | Files | What it is |
|---|---|---|
| Money model | `public/economy.js`, `docs/TOKENOMICS.md` | Genesis split, Founder vesting, spending rules, inflation bounds, bridge balance |
| Governance model | `public/governance.js`, `public/consensus.js`, `public/civic.js`, `docs/CHARTER.md`, `docs/CHAIN.md` | Votes, quorums, timelocks (execution delays), pause, validators, licences |
| Genesis "minting" | `tools/wallets/manifest.py`, `tools/wallets/wallets.py` | Writes `genesis-allocations.json`, the only place dukáty are created |
| Live chain code | `server/chain.js`, `server/cosmos/*.js`, `server/dao.js` | The server's operator key: day anchors, and DAO members written into a cw4-group through an authz grant |
| NFT minting | `server/office-api.js` (`/api/dao/book`), `server/office.js` (`book_mints`) | Signed requests for a DAO-book NFT; the owner mints them offline |
| Code changes | `deploy/game-deploy.sh` | Pull-based deploy; signed commits once `/etc/game/allowed_signers` exists |
| Admin reads | `server/office-api.js`, `server/server.js` (`/api/stats`) | Wallet sign-in back office (owner, funder, member), and an `ADMIN_TOKEN` header |

An earlier review, `meta/analysis/DAO-REVIEW.md` (15 December), covers the Charter's promise 9, MiCA, donations,
names and bridges; this audit does not repeat those. D4 restates its finding 2 because the fix belongs in the
contract design; D7 corrects its finding 4, which counts on the Founder's pools never being staked.

So most findings are about the **design the contracts must follow** and the **keys that hold power today**. They are
cheaper to fix now, in the spec, than after the contracts exist.

Baseline: `node --test` 381 tests, 378 pass, 3 skipped; type check 0 errors.

## Findings

### High

**D1. The member list's weight is not limited: a stolen server key can buy the vote.** `server/chain.js` writes
`update_members` into the cw4-group through the Founder's `ContractExecutionAuthorization`. The grant's
`AcceptedMessageKeysFilter` accepts the key `update_members` and nothing narrower: it cannot limit the `weight` or how
many addresses are added or removed. The server always sends weight 1, but whoever holds the operator key (it is a hot
file on the VPS) can add one address with weight 1,000,000, or remove real members, including those the DAO added on
the chain. Any voting contract that reads cw4 weights (cw3-flex-multisig, DAO DAO) then counts that weight. "One member,
one vote" rests on the server not being broken into. *Fix:* the voting contracts must count every member as 1 whatever
the weight, and the server should write through a small registrar contract that only accepts `add` with weight 1, a
daily ceiling, and never `remove` of members it did not add; the grant then names the registrar, not the cw4-group.

**D2. Contract admin (migrate) is not covered by "contracts by vote".** Charter promise 11 and `mayUploadContract()`
cover *uploading* code. In CosmWasm every contract also has an admin who can `migrate` it to any other stored code, or
change the admin. `docs/CHAIN.md` and the Charter say the Founder "holds the admin key of the DAO's contracts" in the
founding term. With it he, or a thief of that key, can swap the voting contract's code in one transaction, with no vote
and no delay. *Fix:* in the spec, every DAO contract's wasm admin is a timelock contract (below), never a person's
key; `upload_access` and `instantiate_default_permission` are `AnyOfAddresses[timelock]`.

**D3. The bounds "no vote can move" exist only in JavaScript.** `MONEY_BOUNDS`, `VOTE_BOUNDS` and `ENTRENCHED` refuse an
inflation over 5%, a yearly spend over a quarter, and so on, in `public/*.js`. On a Cosmos chain the governance
authority sends `MsgUpdateParams` straight to `x/mint`, `x/staking`, `x/distribution` and `MsgSoftwareUpgrade` to
`x/upgrade`; the standard modules accept any value. The Charter's sentence "the code refuses anything outside these
limits" is not true for the chain unless the Assembly's contract checks every message against the bounds before it
dispatches it. Also: `x/mint` by default has a *moving* inflation (between `inflation_min` and `inflation_max`, aimed at
67% bonded), not a fixed 2%; genesis must set both to 0.02. *Fix:* write the bounds check into the Assembly/timelock
contract's spec, with the JS functions as its test vectors; set mint params at genesis.

**D4. 51% of all dukáty under one offline key.** The treasury is "community, account 0" of one seed, offline for the
founding term, "a multisig once the chain exists". The chain exists from genesis, so the treasury starts on a single
key. Whoever has those 12/24 words (or two of three Shamir shares) can move 5.95 million dukáty without a vote.
`docs/BRIDGE.md` already asks for a 3-of-5 multisig for the bridge. *Fix:* at genesis put the treasury in the timelock
contract (or at least a 3-of-5 multisig of different people), so a spend is a public proposal with a delay.

**D5. Today any push to `main` goes live, signed or not.** `deploy/game-deploy.sh` checks signatures only once
`/etc/game/allowed_signers` exists, and the memory of PR #1 says it was not made yet. Even with it, the gate is "the
owner signed the tip", not "the DAO approved this change". *Fix:* the approval gate built in this branch (see below).

### Medium

**D6. The server never checks what grant it was given.** The manual tells the Founder to grant a narrow
`ContractExecutionAuthorization`, but `server/chain.js` only checks who the cw4 admin is. If he grants a
`GenericAuthorization` for `MsgExecuteContract` by mistake (one flag in `wasmd tx authz grant`), a stolen operator key
can call every contract on his behalf, `update_admin` included. *Fix:* at each sync, read
`/cosmos/authz/v1beta1/grants?granter=…&grantee=…` and refuse to write unless the only grant is a
`ContractExecutionAuthorization` for this contract with `AcceptedMessageKeysFilter ["update_members"]`, shown at `/api/chain`.

**D7. The Founder's locked pools can be staked.** TOKENOMICS says they are "never staked". Cosmos vesting accounts may
delegate even their unvested coins. 49% of the supply delegated to one validator would break the "no validator near a
third" rule from day one. *Fix:* the custom delegation check in CHAIN.md ("a delegation must not break the cap") also
refuses delegations from the three Founder pool addresses, or the pools are held by a vesting contract instead of
vesting accounts.

**D8. Vesting starts on a fixed date, not at genesis.** `manifest.py` writes continuous vesting from 25 April 2027 to
25 April 2030. The genesis of the new epoch comes after the testnet. If it is in, say, 2028, a third or more of the
Founder's 49% is already vested at block 1, an instant unlock of millions of dukáty. `founderVested()` in the model
counts from genesis instead, so model and genesis disagree. *Fix:* decide which is meant and make both say it.

**D9. The Founder as cw4 admin can change the electorate.** In the founding term the Founder's key is the cw4 admin
and can add or remove anyone directly, outside the grant. The Charter limits him to "carry out what the Assembly
decided", but nothing on the chain enforces it, and nothing delays it. *Fix:* the cw4 admin is the timelock, with the
Founder as its only proposer during the founding term: every admin act is public for the delay before it runs.

**D10. "Total supply 11,666,667" grows.** With 2% inflation the supply is about 12.38 million after three years, and up
to 5% a year is allowed. TOKENOMICS says so lower down, but the headline number reads as a cap. *Fix:* say "at genesis"
wherever the number is shown, or set a hard maximum supply in the spec (and in `x/mint` params).

### Low

**D11. `ADMIN_TOKEN` is a shared bearer secret** in a header, compared in constant time, 24+ characters. It is fine for
the owner's own scripts, but it cannot be told apart per person, revoked per person, or logged per person, and it has to
live in a password manager. Wallet sign-in (already in the back office) has none of these problems. The analytics
backend below uses wallet roles, and keeps `ADMIN_TOKEN` only for the existing `/api/stats` and report review.

**D12. Book-NFT requests are capped per day, not per wallet over time.** One request per wallet per edition, 500 new
wallets a day by default; fresh wallets cost nothing, so a script can still fill the owner's minting queue with up to
500 a day for ever, and he pays each mint's fee. Acceptable while he mints by hand and can skip; worth a "member or
funder only" option later.

**D13. `/api/office/wallets` gives the owner every member's address with all tags.** That is the owner's job and is
said in the privacy notice, but it means a stolen owner session lists every member wallet. Sessions last 8 hours and
are kept as hashes, which is good. A shorter session for the owner (1 hour) would narrow the window.

### Information

- **I1. Randomness for juries and lots** (`byLot` with a seed) is not designed for the chain yet; CHAIN.md says so.
- **I2. The bridge** has no code; its plan (3-of-5 multisig, daily limits, lock-at-home) is sound. `bridgeBalanced()`
  should become an invariant checked every block, not a report.
- **I3. Root on the VPS** can replace the trusted files or the script itself. No gate in the deploy script can stop
  the machine's own administrator. The approval gate protects against a push, a stolen GitHub account and a careless
  merge, not against root.
- **I4. Emergency pause.** The SDK's circuit module is unmaintained (CHAIN.md). The pause must be a contract function
  with its 7-day end written into it, so a pause can never be left on.

## What this branch builds (asked for, so not waiting on the findings)

1. **The analytics backend**, read-only: `server/analytics.js`, served under `/api/office/analytics`, for the owner's
   wallet and for new **viewer** wallets (`OFFICE_VIEWER_WALLETS`). Counts only; any count under `minGroup` (5) is
   shown as "fewer than 5"; no wallet address of a member who did not choose to show their badges; no network address,
   nickname, account or player number. Nothing new is stored.
2. **Changes by vote** for the code: `deploy/game-deploy.sh` gets an approval gate. When `/etc/game/dao_approvers`
   exists, a commit goes live only if an **approval tag** (`dao/<proposal>`) signed by an approver key names it, and
   the timelock for the proposal's kind (3 days ordinary, 14 days charter, the Charter's numbers) has passed since the
   vote was counted. In the founding term the approver key is the Founder's, used only to record what the Assembly
   decided; at the handover it becomes the DAO's own executor. `docs/CHANGES-BY-VOTE.md` explains it.

## Status (16 December 2026)

The approved D1–D10 implementation is recorded below. D6 and D1 shared a commit. The genesis part of D3 shipped with D10.

| Finding | What was done |
|---|---|
| D1 | `server/chain.js` stops writing and says so when any member weighs other than 1; the timelock refuses `update_members` with another weight. A registrar contract stays a task for the chain's software. |
| D2 | `public/timelock.js`: a contract's admin is only ever the timelock; migrate only to code stored by vote. |
| D3 | `public/timelock.js` checks the bounds before dispatching; the genesis fixes `x/mint` to one 2% rate. |
| D4 | `wallets.py genesis` needs `--treasury-holder` (timelock or multisig); a single-key treasury is a marked draft. |
| D5 | The approval gate in `deploy/game-deploy.sh` (docs/CHANGES-BY-VOTE.md). On once the owner makes `/etc/game/dao_approvers`. |
| D6 | `server/chain.js` reads its grants and refuses anything wider than `update_members` on the one contract. |
| D7 | Genesis marks the Founder's pools `delegation: refused`; `mayDelegate` refuses them. |
| D8 | Vesting starts at the founding term or the genesis, whichever is later (`--genesis-time`, `vestingStart()`). |
| D9 | The timelock is the cw4 admin; the Founder is its only proposer in the founding term. |
| D10 | "At genesis" everywhere; `supplyAfter()`; the 5% ceiling stated. |

D11 to D13 (low) are not fixed: the owner approved D1 to D10.

Signed for the review: Claude, for R.P.T.P 🙏❤️
