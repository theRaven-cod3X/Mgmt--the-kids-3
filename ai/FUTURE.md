# Prompts for the future

Ideas the owner has asked for or mentioned that are not built yet, written as prompts a future agent can pick up. Do them in the order of [REVIEW.md](REVIEW.md) unless the owner says otherwise. Each must keep [RULES.md](RULES.md).

1. **The intro of the intros and fingerprint consent.** The owner's first prompt to ChatGPT: [FIRST-PROMPT.md](FIRST-PROMPT.md).
2. **Translations, accessibility, security to 10/10.** [REVIEW.md](REVIEW.md).
3. **Google sign-in inside the Android app.** Google blocks sign-in in embedded web views; add a native sign-in plugin to the Tauri app and send the ID token to `POST /api/account/google`.
4. ~~**Gallery reports and removal** (DSA): a report button on games and public names, an admin removal endpoint, tests.~~ Built on 15 Dec (`public/reports.js`, `/api/reports`, `test/reports.test.js`). Still to come: the statement of reasons to the maker of a hidden world or nickname (DSA Art. 17; ask the owner how, since registered players leave no contact), and a small review page for the owner (today API-only).
5. ~~**Privacy notice details:** a contact or legal entity the owner chooses, never his personal name unless he says so (ask the owner), OpenAI, Cloudflare and Google named, OpenAI's DPA signed.~~ Done in the text on 15 Dec: R.P.T.P and privacy@gameoflife.digital (the owner's choice, `PRIVACY_CONTACT`), every processor named. Left for the owner: the mailbox, and OpenAI's DPA/SCCs before `OPENAI_API_KEY`.
6. **Beta on the Cosmos testnet** for at least three months: operator key, faucet, cw4-group contract, `CHAIN_*` settings, `MILESTONE = 'beta'`; then Gamma on the public chain; Omega: the DAO votes on what comes next.
7. **Other sign-in accounts** ("Gmail and other accounts"): only with the same rules as Google (two-step verification by the provider, no email stored).
8. **Messages between players** (the inbox today is only Pip ↔ player): moderated, opt-in, adults only first.
9. **Two people playing at once**, and picking a board by leaderboard name.
10. **The store and gifts** (coffee bean, coffee, latte; 20% trees / 80% founder): a separate site, 18+ only, after a legal and tax review. Minting a picture on Cosmos: same.
11. **The prize rules** (bronze → gold) and harder calls being worth more on the leaderboard.
12. **The children's site** for under-18s (Pip's own place): the address is not chosen yet (`CHILD_SITE_URL`).
13. **Playing without sight**: the language page promises it is coming.
14. **SvelteKit** (`sveltekit` branch, skeleton only): the owner once asked for SvelteKit + Vite and table libraries; main stays dependency-free unless he decides otherwise.
