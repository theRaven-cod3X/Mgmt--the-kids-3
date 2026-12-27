# The game's contracts (CosmWasm)

## Verify the plan against the contracts

[DAO guide](../docs/DAO.md) · [Testnet choices](../docs/TESTNET.md) · [Neutron trial](../docs/NEUTRON.md) · [Book NFT](book-nft/README.md)

From the repository root with Node 22+ and Rust 1.81.0, run

```sh
node scripts/dao-rehearsal.mjs
node --test test/dao-deploy.test.js
(cd contracts && cargo +1.81.0 test --locked)
```

The [reader test](dao-tests/tests/reader.rs) instantiates each Rust contract in a mock environment with the planner’s messages. It compares all recorded query replies for [regular days](dao-tests/fixtures/regular.json) and [minute days](dao-tests/fixtures/minute.json). The Node rehearsal checks the same inputs and response objects. The [founding-term tests](dao-tests/tests/founding_term.rs) separately exercise the contracts together.

Accounts, checksums, code IDs, block headers, bank balances and token-factory execution are simulated. Never copy a fixture into a transaction. If a contract response changes, review the wire format against the rules before updating **both** fixtures and rechecking the reader.

Contracts for the game's Cosmos chain and for the testnet before it ([docs/CHAIN.md](../docs/CHAIN.md),
[docs/TESTNET.md](../docs/TESTNET.md)). They are Rust, built to WebAssembly, and live apart from the game: the Node
server keeps no dependencies and no build step, and never holds a key for any of them.

| Contract | What it is | Who may change it |
|---|---|---|
| [`book-nft`](book-nft/) | The book NFTs (cw721, on cw721-base 0.18): one per wallet, branches up to 33 generations, MetaMask holders claim theirs with one signature | Mints: the Founder's key (the minter), later the timelock. Code: the chain's wasm admin (the Founder's key, later the timelock) |
| [`dukat-token`](dukat-token/) | The dukát (DUKT) on Neutron's token factory: the genesis split once (80% treasury, 20% team, locked), inflation 0% to 5% | Inflation and its recipient: the timelock, by vote. Code: the timelock, only to approved checksums |
| [`dukat-vesting`](dukat-vesting/) | The team's 20%, opened day by day: the seed from 25 December 2026 to 25 April 2027, the rest to 25 April 2030; never staked | Nobody: the pool's beneficiary only claims what has vested, or moves the pool to a new key of theirs |
| [`dukat-rewards`](dukat-rewards/) | Validators earn 5% a year from a reserve the treasury fills (at most `yearly_budget` paid a year); training tasks paid only when two or more trainers agree | The timelock: licences, rate (never above 5%), budget, jail, slash (at most 5%, a lie bans for good), tasks. Operators and members bond, unbond (21 days) and claim themselves |
| [`dukat-donations`](dukat-donations/) | Gifts to the project, shared in the same block: 80% to the treasury, 20% to the contract's owner. Until the treasury names the owner, once and by vote, that fifth waits in the contract. The giver gets nothing back. For a practice chain with test coins; it is in no genesis | Nobody changes the two parts, and it has no `migrate`. The treasury names the owner once; after that only the owner moves their share |
| [`dao-members`](dao-members/) | The member list (cw4 queries): weight 1 each, a registrar that can only add, the right to leave, 30 days before a vote counts | The timelock, by vote |
| [`dao-assembly`](dao-assembly/) | Proposals, initiatives, deliberation, ballots, the Charter's two votes | Its rules: the timelock, inside the bounds no vote moves |
| [`dao-timelock`](dao-timelock/) | The treasury and every admin key; carries out adopted proposals after the wait, inside the bounds | Itself, by vote |
| [`dao-jury`](dao-jury/) | Juries drawn by lot from public randomness: facts about worlds, review of proposals, memberships held twice. Jurors who answered are paid from its purse | Its rules, the jurors' pay (at most 10 dukáty for a case) and the kinds of facts: the timelock, inside the bounds. Nobody chooses a juror. The coins in it are only what a vote sent there |
| [`dao-senate`](dao-senate/) | The Senate's 27 seats: elections with sealed ballots that are opened [without a name](../docs/SECRET-BALLOTS.md), by-elections, opinions, petitions, papers, the pause of the game's writes | Its rules: the timelock, inside the bounds. It decides nothing itself |
| [`dao-civic`](dao-civic/) | Honours nobody can pass on, the second halves of field grants, the Games of Life | Its rules: the timelock, inside the bounds. The coins in it are only grants that a vote gave |
| [`dao-common`](dao-common/) | The Charter's numbers and bounds, the timelock's actions, every message (a library, not a contract) | |
| [`dao-tests`](dao-tests/) | They work together on a simulated chain: a whole founding-term story, and the juries | |

The DAO's contracts and the road to Neutron's testnet: [docs/NEUTRON.md](../docs/NEUTRON.md). They replace the plan to
use cw-plus's `cw4-group` as the member list: one that weighs everyone 1 by construction answers audit finding D1.

## What `book-nft` enforces on the chain

- **Only the minter mints.** The Founder's own key, offline. `node scripts/book-mint.mjs plan …` writes unsigned
  transactions from the back office's list; he signs them himself.
- **One per wallet.** A mint or a transfer to a Cosmos address that holds a book NFT is refused. A MetaMask wallet is
  minted to once, ever (by a hash of its address).
- **Branches.** `parent` must have been minted here (a burnt parent still counts); `generation` is worked out by the
  contract; 33 generations at most, as `BRANCH_DEPTH` in `server/office.js`.
- **MetaMask holders.** The mint transaction permanently publishes the full MetaMask address in `eth_owner`.
  The contract holds the NFT in escrow and uses SHA-256(`violent-night-book-nft/eth:v1:` + the 20 address bytes)
  for lookup and duplicate checks. Anyone with a known address can compute the same hash. The holder signs the text
  that the query `{"extension":{"msg":{"claim_text":{"token_id":…,"recipient":…}}}}` gives (MetaMask personal_sign),
  and anyone sends `{"claim":{"token_id","recipient","signature"}}`; the contract recovers the signer and moves the NFT.
  The text names the chain and the contract, so a signature works nowhere else. Until claimed, nobody can move or burn it.
- **Shapes.** Token ids are the game's 32 hex signs; `token_uri` is `https://` or `ipfs://`; book keys and editions are
  short slugs. The token links the book and its edition to the wallet in the public transaction history.
- **Upgrades.** `migrate` only to a newer version of this same contract, and only the chain's wasm admin can call it.

A claim links the MetaMask and Cosmos addresses publicly. A published `content_sha256` lets anyone verify an
identical file, even for an unpublished book. Follow the [offline edition checks](book-nft/README.md) before
publishing a new fingerprint.

One per wallet also means a marketplace contract can hold at most one book NFT at a time. **No outside audit yet**: needed before a chain with value (docs/BRIDGE.md).

## Build and test

The DAO's contracts need the chain capabilities `stargate` (the token factory) and `cosmwasm_1_2` (reading a code's
checksum before a migration); Neutron has both.

On our own chain ([tools/dukat-chain](../tools/dukat-chain/README.md#the-assembly)) six of them run: the members, the
Assembly, the timelock, the juries, the Senate and the common life. There the coin, the validators and training pay are part of the chain itself, so `dukat-token`,
`dukat-vesting` and `dukat-rewards` are not used, and the timelock has seven more actions: grant a licence, take one back
(only by a recall), fill the validators' reserve (at most 3% of the treasury a year) or the contributor pool, post a
training task, cancel one, stake a part of the treasury with the validators, and go on with a new version of the
chain's program, named by its checksum. On any other chain it refuses them.
The juries bring three more: their rules, the kinds of facts, and the Assembly's own verdict after an appeal. The plan for
Neutron starts no jury contract, and there the timelock refuses these three. The Senate and the common life run only on
our own chain too, and so do the actions that belong to them: recall a senator, censure the Senate, extend or end a
pause, give a field's grants, give the translators' honour, and change their rules.


```sh
cd contracts
cargo +1.81 test --locked                       # the contract's own tests
for p in book-nft dao-timelock dao-members dao-assembly dao-jury dao-senate dao-civic dukat-vesting dukat-token dukat-rewards; do   # one at a time: each its own features
  RUSTFLAGS='-C link-arg=-s' cargo +1.81 build --release --locked --lib -p $p --target wasm32-unknown-unknown
done
cosmwasm-check target/wasm32-unknown-unknown/release/*.wasm   # cargo +1.81 install cosmwasm-check --version 1.5.11 --locked
sha256sum target/wasm32-unknown-unknown/release/*.wasm
```

Rust 1.81 on purpose: from 1.82 the wasm target turns on features (reference types, bulk memory) that many chains'
CosmWasm still refuses. GitHub builds the same (Actions > Contracts > Run workflow) and shows the checksum. The
CosmWasm optimizer image (`cosmwasm/optimizer`) makes a smaller file and is the usual way for mainnet; either is fine
for the testnet, as long as the checksum on the chain is the one you built.
