# DAO review · evidence and open decisions

**19 December 2026 · engineering review.** This register follows the finding numbers from `ai/agents/claude-dao-audit.md` in the game repository. The numbered table from 15 December below used a different list. Neither is an authorization to deploy, mint, trade or spend.

[Analysis index](../README.md) · [Community](../sites/community.md) · [Hosting](../hosting/README.md) · [Readiness](READINESS.md)

## Read this before relying on the trial

**The test results cover local code.** The five Neutron contracts can be instantiated in a Rust test environment. A separate reader checks their recorded replies. The bridge has an offline accounting example. This review has no observation of a live network, independent custody, a production service or a public bridge.

| Finding | Evidence in the game checkout | Next decision or test |
| --- | --- | --- |
| D1 · Equal votes | `dao-members` returns weight one. `test/chain.test.js` covers the legacy member writer. | Membership reviewers must test the actual registration path. Seven active days and sleeping-member turnout still require a chain design. |
| D2 · Contract admins | `dao-timelock` and `test/dao-deploy.test.js` check timelock authority and the initial migration list. | Confirm each code, creator, admin and approval at a single verified height before relying on a trial. |
| D3 · Bounds | Rust rules, `test/governance.test.js` and `test/timelock.test.js` cover limits and waits. | Cross-check the selected chain modules separately. A contract test cannot enforce independent validator settings. |
| D4 · Treasury | The allocation tool requires a holder for a final plan and refuses known Cosmos vault accounts from the input. The trial sends 51% to the timelock. | Verify the actual controller, voting constraints, recovery and legal basis. Address syntax cannot establish custody. A marked single-key draft cannot authorize launch. |
| D5 · Releases | `deploy/game-deploy.sh` checks separate release and DAO authorities and the public wait, including rollback. | A release steward must verify live trust files, backups, exact commit and release eligibility. Missing approval blocks the switch. |
| D6 · Registrar | `server/chain.js` checks the narrow legacy grant. The contract has a capped registrar. | Exercise the integration and revocation path before switching writers. Avoid running two writers. |
| D7 · Locked pools | The plan prohibits delegation. The three trial pools are held in a vesting contract. | Independent chain reviewers must establish the same protection on the actual staking chain. |
| D8 · Late starts | `dukat-vesting` starts at the later of founding and genesis in normal mode. Both clock fixtures exercise the reader. | Verify each recipient, amount, start, end and release independently. Calendar vesting and the minute rehearsal differ. |
| D9 · Electorate | The trial timelock administers membership. The Founder proposes during the founding window. | Reconcile the Charter’s founding admin language, registrar pause and post-handover authority. Senate elections and juries are still open. |
| D10 · Supply | The initial 11,666,667 DKT is split 51/49. The configured 2% rate has a 5% ceiling. The trial starts without an issuance recipient. | Publish actual supply evidence separately from policy. A projected value is never a balance. |
| D11 · Administrative access | The project still distinguishes restricted administration from role-based office access. | Decide how individual operators are authorized and revoked. Do not share an administrator credential. |
| D12 · Book requests | `server/book-nfts.js` now checks one generation per wallet and a daily cap. The separate edition queue needs its own review. | Check both flows, eligibility and bounded operating cost. Retain manual approval and historical fingerprints. |
| D13 · Directory access | `server/office-api.js` restricts the wallet directory to the owner. Viewer access is aggregate only. The session policy still uses eight hours. | Decide whether to shorten privileged sessions or require recent verification. Never export member lists to public notes. |

## Save evidence for a decision

Run from the game checkout. Each command is local. The Rust suite needs its locked development dependencies.

```sh
node scripts/dao-rehearsal.mjs
node scripts/check-bridge.mjs bridge/example.json
node --test test/dao-deploy.test.js test/governance.test.js test/timelock.test.js test/chain.test.js
node --test test/office.test.js test/book-nfts.test.js test/deploy.test.js
(cd contracts && cargo +1.81.0 test --locked)
```

Record the **reviewed commit**, command, outcome, scope, unresolved question and responsible role. Use totals or synthetic examples. Leave private operational evidence with the designated reviewers. A reviewer should be able to repeat the checks without accessing an account.

### Still a decision for people

- **Symbol.** The economy model, token policy and Neutron trial use `DKT`. The draft Charter still calls `DUK` a working symbol. Resolve that difference before any registry submission, and identify assets by network and denom throughout. Keep historical book editions unchanged.

- A no-sale promise and proposed exchange liquidity need qualified legal and governance review before any offer. No bridge or market is authorized.
- Confirm the difference between the draft founding text and the trial timelock. Resolve who may pause, resume and migrate, including independent recovery.
- Reconcile real voter eligibility, jury review, elections and emergency powers before calling the full DAO operational.
- Recheck domain isolation and data erasure before the forum and wiki open. Keep children and teenagers outside accounts and governance.

## Historical product review · 15 December 2026

The original findings below document the position on that date. Use the evidence table above for the engineering follow-up.

*15 December 2026, evening. For the owner and the coding agents. Severity: high (would hurt members or the project), medium, low.*

| # | Area | Finding | Severity | Done | Yours to decide |
|---|---|---|---|---|---|
| 1 | Charter, promise 9 | "The game never sells dukáty" (Part I, unchangeable once in force on 25 April 2027) against the plan to swap treasury dukáty on PancakeSwap. | High | Written down in docs/TOKENOMICS.md; the Charter keeps the promise, so swaps are not allowed. | Keep the promise, or rewrite it before 25 April 2027. |
| 2 | Custody of the treasury | In the founding term the treasury is one offline key: a single point of loss or theft. | High | Two vaults (community and founder) so they never share a key; offline generation; 2-of-3 Shamir paper shares; restore test; the server holds public addresses only and refuses secrets. | A multisig (for example 2-of-3 with two trusted members) as soon as the chain exists. |
| 3 | MiCA | Selling dukáty to the public in the EU needs a legal person and a white paper, or an exemption. Gifts that are truly free are outside. | High | Noted; nothing sells. | Legal advice before any value. |
| 4 | The Founder's 49% | Large allocation subject to public scrutiny. | Medium | Tokens vest continuously over the founding term and remain unstaked. The Founder has one vote. Every movement is public. | Whether to publish a yearly report of what grab, take and give paid for. |
| 5 | Donations | Fundraiser wallets on six chains may receive gifts subject to tax and anti-money-laundering obligations. | Medium | The Donate page is for adults. Gifts carry no promise in return and pay out no dukáty. | Seek tax advice for the recipient. |
| 6 | Privacy | Proofs of control tie the DAO's addresses to each other on purpose. | Low | No names, no extended public keys, one address per role, nothing about members on chain (Part I, promise 6). | Fund the fundraiser and vault addresses from accounts not in your name if pseudonymity matters. |
| 7 | The server's hot key | Anchoring day fingerprints needs a key on the server. | Low | Kept separate: fees only, a narrow authz grant, never a vault key. | None. |
| 8 | Bridges | PancakeSwap is on BNB Chain; the dukát is a Cosmos coin. A bridge is where coins are most often stolen. | Medium | Road chosen 15 Dec: Cosmos home, Osmosis first, then one bridge (Axelar ITS, to verify on a testnet) to Ethereum, BNB Chain and Solana; locked at home, daily limits, multisig keys (docs/BRIDGE.md). Not built. | Only after 1 and 3. |
| 9 | Names | DUK and the chain name `gameoflifedao` are placeholders. | Low | The registry entry is ready (`brand/dukat/assetlist.json`). | Check DUK for clashes; name the chain. |
| 10 | Children | The give pool and every grant go to adults with a wallet only; DAO membership is adults only. | Checked | Charter Parts I, II and IX; `public/economy.js` mayReceive. | None. |
| 11 | One member, one vote | Untouched by the tokenomics: dukáty, badges and honours never weigh in a vote. | Checked | Tests in test/governance.test.js and test/civic.test.js. | None. |

R.P.T.P 🙏❤️
