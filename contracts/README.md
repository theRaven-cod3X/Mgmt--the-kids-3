# The game's contracts (CosmWasm)

Contracts for the game's Cosmos chain and for the testnet before it ([docs/CHAIN.md](../docs/CHAIN.md),
[docs/TESTNET.md](../docs/TESTNET.md)). They are Rust, built to WebAssembly, and live apart from the game: the Node
server keeps no dependencies and no build step, and never holds a key for any of them.

| Contract | What it is | Who may change it |
|---|---|---|
| [`book-nft`](book-nft) | The book NFTs (cw721, on cw721-base 0.18): one per wallet, branches up to 33 generations, MetaMask holders claim theirs with one signature | Mints: the Founder's key (the minter), later the timelock. Code: the chain's wasm admin (the Founder's key, later the timelock) |
| `cw4-group` (not here) | The DAO's member list | Used as published by CosmWasm (cw-plus), never forked: store the release's own wasm and compare its checksum |

## What `book-nft` enforces on the chain

- **Only the minter mints.** The Founder's own key, offline. `node scripts/book-mint.mjs plan …` writes unsigned
  transactions from the back office's list; he signs them himself.
- **One per wallet.** A mint or a transfer to a Cosmos address that holds a book NFT is refused. A MetaMask wallet is
  minted to once, ever (by a hash of its address).
- **Branches.** `parent` must have been minted here (a burnt parent still counts); `generation` is worked out by the
  contract; 33 generations at most, as `BRANCH_DEPTH` in `server/office.js`.
- **MetaMask holders.** A Cosmos chain cannot send to a 0x address, so such an NFT is minted into the contract under
  SHA-256(`violent-night-book-nft/eth:v1:` + the 20 address bytes), not the address itself. The holder signs the text
  that the query `{"extension":{"msg":{"claim_text":{"token_id":…,"recipient":…}}}}` gives (MetaMask personal_sign),
  and anyone sends `{"claim":{"token_id","recipient","signature"}}`; the contract recovers the signer and moves the NFT.
  The text names the chain and the contract, so a signature works nowhere else. Until claimed, nobody can move or burn it.
- **Shapes.** Token ids are the game's 32 hex signs; `token_uri` is `https://` or `ipfs://`; book keys and editions are
  short slugs. Nothing about a person is in the NFT's data.
- **Upgrades.** `migrate` only to a newer version of this same contract, and only the chain's wasm admin can call it.

Honest limits: the hash of a 0x address can be matched by anyone who already knows that address (there are not that
many active ones); it keeps the address out of plain view, not secret. One per wallet also means a marketplace contract
can hold at most one book NFT at a time. **No outside audit yet**: needed before a chain with value (docs/BRIDGE.md).

## Build and test

```sh
cd contracts
cargo +1.81 test --locked                       # the contract's own tests
RUSTFLAGS='-C link-arg=-s' cargo +1.81 build --release --locked --lib --target wasm32-unknown-unknown
cosmwasm-check target/wasm32-unknown-unknown/release/book_nft.wasm   # cargo +1.81 install cosmwasm-check --version 1.5.11 --locked
sha256sum target/wasm32-unknown-unknown/release/book_nft.wasm
```

Rust 1.81 on purpose: from 1.82 the wasm target turns on features (reference types, bulk memory) that many chains'
CosmWasm still refuses. GitHub builds the same (Actions > Contracts > Run workflow) and shows the checksum. The
CosmWasm optimizer image (`cosmwasm/optimizer`) makes a smaller file and is the usual way for mainnet; either is fine
for the testnet, as long as the checksum on the chain is the one you built.
