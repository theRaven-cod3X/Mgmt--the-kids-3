# Testnet setup · choose one exercise

**For adult operators.** All three starting points below run locally from the game repository with Node 22 or later. Each uses disposable data. They need no account, faucet, wallet or network endpoint.

| Goal | Start here | What a pass establishes |
| --- | --- | --- |
| Review the five DAO contracts | `node scripts/dao-rehearsal.mjs` | The two clock modes match the recorded Rust smart-query results, including the three vesting pools. |
| Check a proposed bridge | `node scripts/check-bridge.mjs bridge/example.json` | The fictional escrow reconciles to ten DKT. [Inspect the arithmetic](../bridge/README.md). |
| Check book records | `node --test test/book-chain.test.js test/dao-book.test.js` | The local checks for a chain response and historical editions work. No NFT was minted. |

## What to do next

- **Governance.** Use the [Neutron checklist](NEUTRON.md) for the five-contract trial on `pion-1`. Run the [Rust contract tests](../contracts/README.md) independently. Verify the actual network through its operator before planning anything online.
- **Books.** The steps below concern a separate cw721 contract. Use a test-only signer and fictional, consented test material. Keep the public catalogue and all [historical edition fingerprints](../contracts/book-nft/README.md) intact.
- **Independent validators.** The [chain plan](CHAIN.md) requires its own setup, independent machines and evidence. Neither of the other trials demonstrates a functioning validator network.

Keep the test and public identities separate. Use the [wallet checks](WALLETS.md) and [review record](../meta/analysis/DAO-REVIEW.md). Do not fund, publish, activate a service or represent a rehearsal as a release. [Back to the project guide](README.md).

## Minting the book NFTs on a Cosmos testnet

*The road from the back office's list to book NFTs on a testnet. Nothing here has value: testnet coins come from a
faucet. The game's own chain and its testnet come later (docs/CHAIN.md, "The road"); this is the first, small step:
the contract exercised on a test network, with a dedicated test-only key, before anything depends on it.*

**Who does what.** The Founder does every step that needs a key, on his own machine. The game server holds no key
for the contract: it keeps the list, shows each NFT's record and checks the chain before it says "minted".
Nothing here needs a private key, a seed phrase or a password in the repository, a chat or the server.

## 0. Choose the testnet

Choose a public Cosmos testnet with CosmWasm that allows open code uploads and uses Cosmos coin type 118.
Check the chain's current documentation for the following.

- that uploads are open to anyone (some chains allow only listed addresses, or a vote; the Cosmos Hub was voting on
  this in December 2026, docs/CHAIN.md);
- the chain id, a REST (LCD) address over https, the fee coin and a faucet;
- that its CosmWasm runs contracts built for 1.x (cosmwasm-check passes for `cosmwasm_1_4`; nearly every chain does).

Neutron's and Juno's testnets have been such chains. Write down: `CHAIN_ID`, `REST` (https://…), `RPC`, `DENOM`,
`PREFIX` and the chain's CLI (`neutrond`, `junod`, or `wasmd` with `--node`).

## 1. The Founder's key and coins

Create a fresh, testnet-only `founder` key on a dedicated device with the chain's CLI or a hardware wallet
(`--ledger`). It serves as the test contract's minter and wasm admin. Keep recovery words offline.
Reusing a key across `cosmos1…` and `neutron1…` prefixes exposes the same account bytes. Never reuse
personal MetaMask, mainnet, DAO or operator keys. Keep the `OFFICE_OWNER_WALLETS` key solely for signing
back-office challenges and never fund it.

Use the testnet faucet for test fees. Use a separate test key for any operator. A public faucet request,
exchange withdrawal or even a tiny fee transfer can link a wallet to a person. If founder or operator
funds trace back to a personal KYC account, assume the link is permanent. Review
[wallet privacy](WALLETS.md#privacy) before any funding.

## 2. Build the contract and know its checksum

```sh
cd contracts && cargo +1.81 test --locked
RUSTFLAGS='-C link-arg=-s' cargo +1.81 build --release --locked --lib --target wasm32-unknown-unknown
sha256sum target/wasm32-unknown-unknown/release/book_nft.wasm
```

Or on GitHub: Actions > Contracts > Run workflow; the run shows the checksum and offers the file.

## 3. Store and instantiate (the Founder's key)

```sh
$CLI tx wasm store book_nft.wasm --from founder --chain-id $CHAIN_ID --node $RPC --gas auto --gas-adjustment 1.4 --fees …
$CLI query wasm code-info <code id> --node $RPC         # its data_hash must be the checksum from step 2
node scripts/book-mint.mjs instantiate --minter <founder address> > init.json
$CLI tx wasm instantiate <code id> "$(cat init.json)" --label "Game of Life books" --admin <founder address> \
  --from founder --chain-id $CHAIN_ID --node $RPC --gas auto --gas-adjustment 1.4 --fees …
```

`--admin` is the Founder's address: only he can migrate the code, and later he hands it to the timelock
(`$CLI tx wasm set-contract-admin`). The minter is handed on with the contract's own `update_ownership` (the new key
must accept it).

## 4. Tell the game

In `/etc/game/game.env`, then restart the game:

```sh
BOOK_NFT_CONTRACT=cw721:<chain id>:<contract address>
BOOK_NFT_REST_URL=https://<the testnet's REST address>
```

The game refuses to start if `BOOK_NFT_CONTRACT` is in another shape or has no REST address, so a typo shows at once.

## 5. Mint, in batches, offline

**Use synthetic wallets and books only on a testnet.** Broadcasting publishes each full wallet address,
book choice and any file fingerprint. A claim links the Cosmos recipient to the MetaMask address.
Keep real requests out of test batches. See the [book privacy checks](../contracts/book-nft/README.md).

1. In a separate test back office, download the synthetic list with `GET /api/office/mints` (all of them: a branch needs to know its parent was
   minted) and save it as `mints.json` on his machine.
2. `node scripts/book-mint.mjs plan --mints mints.json --contract <address> --chain-id $CHAIN_ID --minter <founder address> --denom $DENOM`
   writes `mint-batches/mint-001.json`, … : unsigned, originals first, at most 20 NFTs each. A branch whose parent is
   not minted yet waits for the next round. These files hold wallet addresses: they stay on his machine.
3. For each file, in order: `$CLI tx sign mint-batches/mint-001.json --from founder --chain-id $CHAIN_ID --node $RPC > signed.json`
   then `$CLI tx broadcast signed.json --node $RPC`. Wait for it to be in a block before the next file.
4. Mark each NFT minted: `POST /api/office/mints` with `token` and `tx`. The server asks the chain first and answers 409
   if the transaction is unknown, failed, or the contract does not have the token.

## 6. MetaMask holders claim theirs

Book NFTs asked for with MetaMask wait in the contract. The holder chooses a Cosmos address of their own (Keplr or
Leap), asks the contract for the text to sign (`claim_text`), signs it in MetaMask, and anyone sends the `claim`
message. A page for this on the books page is the next piece of work (not built yet); until then it is a CLI step.

## Before mainnet

- An outside audit of `contracts/book-nft`.
- The minter and the wasm admin move from the Founder's key to the timelock (docs/CHAIN.md, "The timelock").
- docs/BRIDGE.md and MiCA: NFTs are not the dukát, but a chain with value needs the owner's legal advice first.
