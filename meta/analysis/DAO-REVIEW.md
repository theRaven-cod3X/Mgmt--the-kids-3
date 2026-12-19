# DAO review · evidence and open decisions

**19 December 2026 · engineering review.** This register follows the finding numbers from `ai/agents/claude-dao-audit.md` in the game repository. The numbered table from 15 December below used a different list. Neither is an authorization to deploy, mint, trade or spend.

[Analysis index](../README.md) · [Community](../sites/community.md) · [Hosting](../hosting/README.md) · [Readiness](READINESS.md)

## Read this before relying on the trial

**The test results cover local code.** The five Neutron contracts can be instantiated in a Rust test environment. A separate reader checks their recorded replies. The bridge has an offline accounting example. This review has no observation of a live network, independent custody, a production service or a public bridge.

## Review register

The [historical audit](https://github.com/theRaven-cod3X/Mgmt--the-kids-3/blob/main/ai/agents/claude-dao-audit.md) records earlier conditions. The references below name parts of the [draft Charter](https://github.com/theRaven-cod3X/Mgmt--the-kids-3/blob/main/docs/CHARTER.md) or the separate operating rule. Each **check** refers to a command below. The roles in the last column are suggested reviewers. Listing a role grants no authority.

| Finding and affected rule | Evidence that can be repeated locally | What remains open and who should decide |
| --- | --- | --- |
| D1 · Equal votes · I.1, I.7, II, V | **Votes, chain, Rust.** The model checks maturity, seven distinct days, waking and equal weight. The trial returns weight one. | **Membership reviewers and Assembly.** Establish one adult per membership. Check the actual registration path and sleeping-member denominator. Trial maturity alone cannot show both. |
| D2 · Contract admins · I.11, IV, V | **Trial, Rust.** The plan names the timelock as admin on all five contracts. The migration test rejects an unapproved code change. | **Assembly and independent contract reviewer.** Compare the exact approved code, admin, creator and checksum at one verified height. Rehearse a successful approved migration and recovery before relying on it. |
| D3 · Bounds · V, IX, X, XIII | **Votes, economics, Rust.** Check quorum, majority, issuance, treasury and delay limits. | **Module reviewers and Assembly.** Verify that the selected network enforces the same bounds, including the independent validator set. A client rule cannot constrain a running chain. |
| D4 · Treasury · V, IX | **Economics, trial, Rust.** The allocation tool separates the final holder from listed roles. The trial assigns 51% to the timelock. | **Treasury reviewers and Assembly.** Independently verify the controller, voting constraints, recovery and legal basis. A different address or a marked draft cannot establish shared custody. |
| D5 · Releases · V and the release procedure | **Votes, release.** Compare the 3-day ordinary and 14-day Charter waits. The release clock starts at the later of the count and first verified observation of the signed approval. | **Release steward and independent approver.** Confirm the two trust lists, exact signed revision, eligible approval and restored backup for both rollout and rollback. A merge supplies none of these. |
| D6 · Registrar · I.1, I.5, II, XII | **Chain, Rust.** The legacy writer checks a narrow grant. The contract uses a capped registrar. | **Membership operators.** Exercise revocation, exit and cutover with a single writer. Evidence for one writer cannot establish the other’s permissions. |
| D7 · Locked pools · IX, X | **Economics, Rust.** The allocation plan forbids delegation. The trial holds three pools in a vesting contract. | **Validator and treasury reviewers.** Check actual staking and delegation restrictions on the intended independent chain. The Neutron trial cannot establish this. |
| D8 · Late starts · IV, IX, XIV | **Trial, economics, office, Rust.** Compare Grab, Take and Give separately. Normal trial vesting starts at the later of founding and instantiation. Whole contract days, a minute rehearsal and the office’s fixed calendar projection differ. | **Genesis reviewers.** Record actual start and end, rounding, recipients and claims. Never treat a model projection as a withdrawable balance. |
| D9 · Electorate · I, II, IV, V, XII | **Votes, Rust.** The trial uses timelock administration. The Founder proposes and relays adopted actions during the founding window. Member initiatives have a separate path. | **Assembly.** Reconcile the draft founding admin language, pauses, handover, juries and Senate elections. Do not silently give one person both approval and custody. |
| D10 · Supply · IX, X | **Trial, economics, Rust.** The 11,666,667 genesis supply is split 51/49. The configured 2% rate has a 5% ceiling. The trial starts without an issuance recipient. | **Assembly and treasury reviewers.** Resolve the working symbol below. Publish any actual supply observation with its network, denom and height. Neither a model nor a ticker identifies a live asset. |
| D11 · Administrative access · operating policy | **Office, operators.** Restricted administration is independent of wallet roles. Removing a role is different from ending one session. | **Service owner.** Decide how to authorize and revoke each operator and record accountability. Do not share administrator credentials. |
| D12 · Book requests · I.6–7 and edition policy | **Books.** New legacy DAO edition requests return HTTP 410. Old records remain available for owner settlement. The current book flow checks an adult affirmation, pass, signature and one retained generation per wallet. | **Edition custodian.** Verify settlement and cost controls across restarts. The default 500 requests per UTC day is an in-process cap. Preserve historical editions and require independent approval before any mint. |
| D13 · Directory access · I.6, II and office policy | **Office.** Owner-only directory and exports. The two-count summary contains no addresses. The full viewer report includes published DAO wallets and addresses whose holders opt into public badges. Self-service controls and sign-out are separate. | **Service owner and privacy reviewer.** Check visibility before and after withdrawal. Decide whether an eight-hour office session needs a shorter life or fresh verification. Earlier copies cannot be recalled by hiding a badge. |

## Save evidence for a decision

Run from the same game checkout with Node 22 or later. Each line is a separate local check. Use disposable fixtures. Record any skipped prerequisites. The contract suite requires the locked Rust dependencies. The release suite uses a temporary repository and a local stand-in for the service.

```sh
# Votes
node scripts/dao-proposal.mjs
node --test test/dao-proposal.test.js test/governance.test.js test/timelock.test.js
# Trial
node scripts/dao-rehearsal.mjs
node --test test/dao-plan.test.js test/dao-deploy.test.js
# Chain
node --test test/chain.test.js test/release.test.js
# Economics
node --test test/economy.test.js test/consensus.test.js test/wallets.test.js
node scripts/bridge-rehearsal.mjs
# Rust
(cd contracts && cargo +1.81.0 test --locked)
# Release
node --test test/deploy.test.js
# Office
node --test test/office-view.test.js test/analytics.test.js test/office.test.js test/storage.test.js
# Operators
node --test test/security.test.js test/reports.test.js
# Books
node --test test/book-nfts.test.js test/office.test.js
```

Record the **reviewed commit**, command, outcome, scope, unresolved question and responsible role. Use totals or synthetic examples. Leave private operational evidence with the designated reviewers. A reviewer should be able to repeat the checks without accessing an account. [Compare the two dates in the worked example](https://github.com/theRaven-cod3X/Mgmt--the-kids-3/blob/main/docs/DAO.md#two-dates-to-compare).

### Question for the community

**Draft for review · D5.** Suppose a fictional ordinary proposal was counted on 5 February and its valid approval first reached the server on 7 February. Which two UTC times should a reviewer publish so a reader can explain why a release must still wait on 8 February?

An answer should show the count and first verified observation, then explain the earliest possible time after both waits. Use invented dates and a link to the public rule. Keep identities, signatures, operational logs and visitor conversations out of the example. [Return to the community worksheet](https://github.com/theRaven-cod3X/The-forum/blob/main/PROPOSALS.md). This is an invitation to review the explanation, with no poll or vote created.

### Still a decision for people

- **Symbol · open before listing.** The economy model, token policy and Neutron trial use `DKT`. The draft Charter still calls `DUK` a working symbol. The [draft motion for DKT](#draft-motion-for-dkt) leaves the decision with the Assembly. Record a single approved symbol and edition before any registry submission. Check the approved spelling against the model, token metadata, documentation and any proposed route. Identify assets by network and denom throughout. Keep historical book editions unchanged.

- A no-sale promise and proposed exchange liquidity need qualified legal and governance review before any offer. No bridge or market is authorized.
- Confirm the difference between the draft founding text and the trial timelock. Resolve who may pause, resume and migrate, including independent recovery.
- Reconcile real voter eligibility, jury review, elections and emergency powers before calling the full DAO operational.
- Recheck domain isolation and data erasure before the forum and wiki open. Keep children and teenagers outside accounts and governance.

### Draft motion for DKT

**D10 · For discussion.** The Charter is a draft. This wording assumes it is first confirmed as written. No ballot has opened.

> In the **Units** line of [Part IX](../../docs/CHARTER.md#part-ix-the-dukát), replace only the working symbol `DUK` with `DKT` in the next approved edition. Keep the name **dukát** and six decimal places. One dukát remains 1,000,000 micro-dukáty (`udukat`).

**Why propose DKT?** [Edition `1866d0487f43`](../../public/dao/the-dao-book-1866d0487f43.pdf) says DUK on page 10 and DKT on page 17. DKT matches the [token policy](../../docs/TOKENOMICS.md#the-coin), [game model](../../public/economy.js) and [Neutron exercise](../../docs/NEUTRON.md). Keeping DUK would preserve the draft wording and require a separate review of those other labels. Neither choice changes balances, supply, voting power or custody.

**Check the symbol separately from the denomination.** Across 523 `assetlist.json` files in the [Cosmos registry snapshot](https://github.com/cosmos/chain-registry/tree/1272e2600e84517771b3b64b3e8e6b1599e1a8a8), none of 3,050 asset entries had `DKT` or `DUK` as its exact symbol after Unicode NFKC normalization, trimming and case folding. [TerraClassicDKK](https://github.com/cosmos/chain-registry/blob/1272e2600e84517771b3b64b3e8e6b1599e1a8a8/terra/assetlist.json#L5116-L5126) uses `dkt` as a display unit with symbol `DKTC`. Repeat the check before any registry request. A snapshot cannot establish global availability. Verify the network and full denomination, including the issuing contract in `factory/<contract>/udukat` for Neutron.

#### How the decision would work

Follow [Parts II, V and XIII](../../docs/CHARTER.md) and the [Assembly thresholds](../../docs/DAO.md#roles-and-thresholds). Publish the proposal, reasoned opinion and results in every game language, marking machine translations. The original governs. Keep review by lot available for Part I objections. These dates use the trial’s default voting periods.

| Fictional dates in 2031 at midnight UTC | What a reviewer would need |
| --- | --- |
| 1 to 22 January | Submission and up to 21 days for the Senate’s opinion. Voting opens even without an opinion. |
| 22 January to 5 February | First 14-day Assembly ballot. Record eligible awake members and yes, no and abstaining counts. |
| 5 February to 7 March | Allow the 30-day gap. A panel of 99 members drawn by lot studies the wording and publishes its advice. |
| 7 to 21 March | Second 14-day ballot on the same text. Check the electorate and both thresholds again. |
| 4 April | Earliest end of the 14-day Charter wait after a successful second count, subject to review. |

**Test each count.** Each ballot needs at least 20% turnout among eligible, awake members and at least two thirds yes among yes and no votes. With 200 members, 26 yes, 13 no and one abstention meet both thresholds exactly. Without that abstention, 39 of 200 take part and the vote fails. Both rounds must pass. If either fails, leave the draft and trial labels distinct and the listing on hold.

**After adoption and review.** Link the decision, both counts and panel advice to a new edition and publish its fingerprint. Retain every [previous edition](../../public/dao/editions.json). A [text-only decision](../../contracts/dao-assembly/src/lib.rs) has no action for the timelock. A release needs its own [signed approval](../../docs/CHANGES-BY-VOTE.md) and wait. This motion grants no permission to list, sell, mint or bridge an asset.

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
