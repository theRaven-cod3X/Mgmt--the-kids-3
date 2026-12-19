# The DAO and the dukát: a review

*15 December 2026, evening. For the owner and the coding agents. Severity: high (would hurt members or the project), medium, low.*

| # | Area | Finding | Severity | Done | Yours to decide |
|---|---|---|---|---|---|
| 1 | Charter, promise 9 | "The game never sells dukáty" (Part I, unchangeable once in force on 25 April 2027) against the plan to swap treasury dukáty on PancakeSwap. | High | Written down in docs/TOKENOMICS.md; the Charter keeps the promise, so swaps are not allowed. | Keep the promise, or rewrite it before 25 April 2027. |
| 2 | Custody of the treasury | In the founding term the treasury is one offline key: a single point of loss or theft. | High | Two vaults (community and founder) so they never share a key; offline generation; 2-of-3 Shamir paper shares; restore test; the server holds public addresses only and refuses secrets. | A multisig (for example 2-of-3 with two trusted members) as soon as the chain exists. |
| 3 | MiCA | Selling dukáty to the public in the EU needs a legal person and a white paper, or an exemption. Gifts that are truly free are outside. | High | Noted; nothing sells. | Legal advice before any value. |
| 4 | The Founder's 49% | Large; buyers and members will judge it. | Medium | Locked as continuous vesting over the founding term, never staked (so it never weighs on the chain's security), no vote beyond his one, every movement public. | Whether to publish a yearly report of what grab, take and give paid for. |
| 5 | Donations | Fundraiser wallets on six chains receive gifts in their own coins: personal income for the Founder, with tax and anti-money-laundering questions in his country. | Medium | Adults only on the Donate page; no promise in return; never dukáty. | Tax advice. |
| 6 | Privacy | Proofs of control tie the DAO's addresses to each other on purpose. | Low | No names, no extended public keys, one address per role, nothing about members on chain (Part I, promise 6). | Fund the fundraiser and vault addresses from accounts not in your name if pseudonymity matters. |
| 7 | The server's hot key | Anchoring day fingerprints needs a key on the server. | Low | Kept separate: fees only, a narrow authz grant, never a vault key. | None. |
| 8 | Bridges | PancakeSwap is on BNB Chain; the dukát is a Cosmos coin. A bridge is where coins are most often stolen. | Medium | Road chosen 15 Dec: Cosmos home, Osmosis first, then one bridge (Axelar ITS, to verify on a testnet) to Ethereum, BNB Chain and Solana; locked at home, daily limits, multisig keys (docs/BRIDGE.md). Not built. | Only after 1 and 3. |
| 9 | Names | DUK and the chain name `gameoflifedao` are placeholders. | Low | The registry entry is ready (`brand/dukat/assetlist.json`). | Check DUK for clashes; name the chain. |
| 10 | Children | The give pool and every grant go to adults with a wallet only; DAO membership is adults only. | Checked | Charter Parts I, II and IX; `public/economy.js` mayReceive. | None. |
| 11 | One member, one vote | Untouched by the tokenomics: dukáty, badges and honours never weigh in a vote. | Checked | Tests in test/governance.test.js and test/civic.test.js. | None. |

R.P.T.P 🙏❤️
