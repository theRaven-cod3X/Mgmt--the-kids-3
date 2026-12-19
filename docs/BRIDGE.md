# The dukát across chains: Cosmos first, then Ethereum, BNB Chain and Solana

The Founder's decision (15 December 2026): the dukát is born on our own Cosmos SDK chain, and later travels to
Ethereum, then BNB Chain, then Solana, in that order, so it can be swapped on PancakeSwap and other exchanges there.
This page is the plan. **Nothing of it is built yet**; the chain itself comes first (docs/CHAIN.md).

## In short

| Stage | Chain | How the dukát gets there | Where it can be swapped | The DAO book's NFT |
|---|---|---|---|---|
| 1 | **Our Cosmos SDK chain** (home) | Born here: `udukat`, 6 decimals, 11,666,667 DUK at genesis | Osmosis, over IBC (a DUK/USDC pool) | **Minted here**, as a CosmWasm cw721 NFT |
| 2 | **Ethereum** | One bridged copy: locked on Cosmos, the same amount made on Ethereum (ERC-20 `DUK`) | Uniswap | Can follow later, the same metadata |
| 3 | **BNB Chain** | The same bridged token, from the same bridge | **PancakeSwap** (a DUK/USDT or DUK/WBNB pool) | Can follow later |
| 4 | **Solana** | The same bridge, an SPL token | PancakeSwap on Solana, Raydium or Orca | Can follow later |

## The rules every bridge follows

1. **One home, one truth.** The dukát's supply lives on our Cosmos chain. A dukát on another chain exists only while one is locked at home for it. The check, run by anyone at any time: *dukáty locked at home ≥ all bridged dukáty together* (`bridgeBalanced` in `public/economy.js`, with its test).
2. **One bridge for all three outside chains.** Two different bridges to the same chain would make two different "DUK" tokens there, split the liquidity, and confuse people. The same token address on Ethereum and BNB Chain is a plus: people can check it once.
3. **Limits on every road.** Each bridge route has a daily limit (the bridge's own *flow limit*), set low at first. A stolen bridge then costs a day's limit, not the treasury.
4. **No key on the server.** The bridge's admin roles (who can change the token, pause it, set the limits) belong to the DAO's treasury multisig: 3 of 5 keys, on hardware wallets, held by different people. Never the VPS, never one person alone. Until the DAO's own module holds the treasury (the handover), the Founder holds one of the five, not all.
5. **A pause button.** The multisig can pause each route. Nothing is ever unpaused without a written reason.
6. **Kids and play stay out.** Bridging and swapping are for adults' wallets only. The game never asks a player to bridge or swap, and no reward in the game needs it.

## The bridge we start with

**Axelar's Interchain Token Service (ITS)**, for all three outside chains:
- It speaks IBC to Cosmos chains natively, and reaches Ethereum, BNB Chain and (since 3 June 2026) Solana, with one token on all of them. ([Solana live, June 2026](https://solanacompass.com/news/axelar-connects-solana-to-70-blockchains-on-mainnet); [Interchain Token Service](https://www.theblock.co/amp/post/240274/axelar-launches-interchain-token-service-aimed-to-boost-asset-interoperability))
- It has per-route flow limits and an operator role that a multisig can hold.

**To verify before stage 2**, on a testnet, with the bridge's own documentation of that day: that ITS registers a Cosmos-native coin (a `udukat` denom arriving over IBC) as the *canonical* token, locked at home and minted elsewhere, and that its Solana route carries Cosmos-born tokens too. If either is not so, the same plan holds with the other route below.

**The other road, to watch: IBC Eureka**, IBC's own connection to Ethereum, with light clients instead of a bridge's validators. It was paused on 10 December 2026 after a warning about the BN254 curve, while Cosmos Labs puts post-quantum cryptography first; it was expected back in about a month. ([pause](https://www.tokenpost.com/news/technology/72447); [post-quantum first](https://www.tokenpost.com/news/technology/73171); [how it works](https://docs.cosmos.network/skip-go/eureka/eureka-overview)) If it comes back and holds, it can carry the Ethereum route later. Wormhole's Gateway (a Cosmos chain of its own) is a third option. ([Gateway](https://wormhole.com/docs/learn/messaging/gateway))

## Swapping

- **Cosmos (stage 1):** a pool on **Osmosis**, reached over IBC. The DAO decides the pair and how much of the treasury goes in.
- **BNB Chain (stage 3): PancakeSwap.** No listing application is needed: "You just need to add liquidity to a liquidity pool". The treasury multisig on BNB Chain (a Safe) would hold the pool position. ([PancakeSwap: business questions](https://docs.pancake.xyz/welcome-to-pancake/contact-us/business-partnerships/commonly-asked-business-partnerships-questions))
- **Ethereum and Solana:** Uniswap, and PancakeSwap on Solana, Raydium or Orca, the same way.
- **Before any pool:** the treasury's dukáty in a pool are sold to whoever swaps. The Charter's promise 9 says the game never sells dukáty, and EU law (MiCA) applies to an offer to the public. Both must be settled first (docs/TOKENOMICS.md, "What it still has to clear"). Until then: no pool.

## The DAO book's NFT

Minted on our Cosmos chain as a **cw721** NFT (CosmWasm), from the list of wallets that asked for it on the books page
(`/api/office/mints`). A MetaMask (0x…) wallet that asked gets its NFT once the Ethereum route exists, or the holder
names a Cosmos address. The metadata is already public in the shape both cw721 and ERC-721 read
(`/api/dao/book/nft/<edition>`).

## The order of work

1. The chain (docs/CHAIN.md, the road): workshop, testnet from 25 April 2027, then the new epoch.
2. On the testnet: the cw721 contract, the book NFTs minted from the list, IBC to Osmosis's testnet.
3. The treasury multisig, on Cosmos and on each outside chain, before any bridge.
4. The ITS route to Ethereum on testnets (Sepolia), with flow limits; an outside security review; then mainnet.
5. BNB Chain, the same token; then, only if the Charter and MiCA allow it, a PancakeSwap pool.
6. Solana, the same way.

## Honest limits

- **Bridges are where coins get stolen.** The limits and the multisig shrink the damage; they do not remove it.
- **Liquidity costs money.** A pool needs both dukáty and the other coin (USDT, WBNB). Where that comes from is a DAO vote.
- **Not built:** the chain, the contracts, the multisig, the bridge, the pools. Each needs its own tests and an outside review before mainnet.

Signed for the founding: R.P.T.P 🙏❤️
