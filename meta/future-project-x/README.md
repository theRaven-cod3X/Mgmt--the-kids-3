# Worries and future promises

The coordinator's list: every worry raised to the owner, and every promise made for later, in one place. Each line
names who it waits for. When one is settled, move it to *Settled* with the date; never delete it.
This file is in `meta/future-project-x/` in every repository of the project.

Last updated: 15 December 2026, evening (after the dukát's wallets and the screens).

## Worries

### Launch (Alpha 0.1, 25 December 2026)
- **Privacy mailbox:** the notice names R.P.T.P and privacy@gameoflife.digital; create the mailbox at Hostinger before launch and read it. A lawyer should confirm a pseudonym (R.P.T.P) is enough as the controller's name. *Owner.*
- **GitHub Discussions is off.** Pip's shop sends grown-ups to its Ideas corner. The owner said yes on 15 Dec, but this session cannot change repository settings: Settings, General, Features, Discussions. *Owner.*
- **`ADMIN_TOKEN`:** the owner's review of reports (`/api/reports`) and `/api/stats` stay off without an `ADMIN_TOKEN` of 24 characters or more in `/etc/game/game.env` (the setup script makes one; keep it). Without it, reports wait unseen and anything three people reported stays hidden. *Owner.*
- **OpenAI's DPA and SCCs:** the privacy notice says the transfer to OpenAI (US) rests on its data processing terms with the EU's standard contractual clauses. Accept them before setting `OPENAI_API_KEY`. *Owner.*
- **The Firestore index:** if the server uses Firestore (`STORAGE=firestore`), deploy `firebase/firestore.indexes.json`; the owner's list of reports needs the new index. SQLite needs nothing. *Owner.*
- **Nothing has run on the real server yet.** The game's setup, and the forum and wiki setup, were tested only here, without Docker, Caddy or the internet. *Owner, with a coding agent, on the first run.*
- **Never tested for real:** a real phone, a real screen reader, Google sign-in and Turnstile switched on, OpenAI with a real key. *Owner and coding agents.*

### The community (forum.gameoflife.digital, wiki.gameoflife.digital)
- **Memory:** Discourse needs about 2 GB on top of the game; plan a VPS with at least 4 GB and a swap file. *Owner.*
- **E-mail:** Discourse cannot work without an SMTP account; sign the provider's data processing agreement. *Owner.*
- **First run risks:** the wiki's Content-Security-Policy may break its scripts; the forum's settings and theme step only warns if it fails. Check both on the first real run. *Coding agents.*
- **Opening the community:** every Community page says *opening soon* until the forum runs. After `deploy/community-setup.sh` has run and both answer, set `COMMUNITY_OPEN = true` in `public/config.js` and `OPEN = true` in `crossroads/community.js` and `playground/community.js`. *Owner, with a coding agent.*
- **Kids' sites now have a Community page** (owner, 15 Dec). Its doors to the adults' forum and wiki sit behind a guardian's question. A question is not age verification: a determined child can pass it. The forum asks every member to confirm 18+, and anyone can read. *Owner to keep or change.*
- **Legal settings of the forum:** company name, place for disputes, the licence for wiki text. *Owner.*
- **The forum's and the wiki's hand-drawn look** was checked only on sample pages: the theme step has never run on a real Discourse, some class names may have changed, and the forum can show two green buttons at once. A wrong selector only means a plainer page. *Coding agents, on the first run.*
- **MediaWiki 1.43** gets security fixes until about December 2027: move to the next long-term line before then. *Coding agents.*

### The chain, the DAO and money
- **MiCA:** legal advice before the dukát, any NFT or anything else has value. The official Alpha writes day fingerprints only. *Owner.*
- **A little ATOM** in the operator's wallet for the official Alpha's fees. *Owner.*
- **The Cosmos Hub's vote on contract uploads** affects contracts later, not the day fingerprints. *Watch.*
- **Randomness for lots** (juries, ties) that no validator can steer is not designed yet. *Coding agents, before Beta.*
- **The signed-books ledger** must move to a folder only root can write, with backups, before the first signed book (security item 12). *Coding agents.*
- **His signing key** is not made yet: `scripts/sign-tags.mjs new-key` on his own machine, never the server. *Owner.*
- **The Charter's opening line** now says it takes effect on 25 April 2027 on the testnet and carries over to the new epoch. The Assembly's first vote must confirm it. *Owner, then the Assembly.*
- **"Games of Life", not "Olympiad":** the Olympic words and symbols are protected by Czech law (Act 60/2000). A lawyer can say if more is possible. *Owner.*

### Found in the business review (15 Dec)
- **Names to check with a lawyer:** "PIP the Bot LLM" is also a 2022 film, and "The Game of Life" is a well-known board game brand. A trademark search before marketing. *Owner.*
- **Print prices:** 0.50 EUR cannot cover a printed book; say what each print level is (a code, a print, a book). The 5,000,000 "each" for a signed copy is still an unconfirmed reading. *Owner.*
- **Drawn digits take time:** clicking out a PIN is about 20 taps, twice when choosing it; seniors may find it slow. Typing still works with a keyboard; a plain number pad in slow play is possible if wanted. *Owner to decide.*

### Found in the ToPublish work (15 Dec)
- **The DSA's statement of reasons (Art. 17) is not built.** When reports hide a world or a nickname, or the owner removes it, its maker is not told why: registered players have no contact the game keeps, so it needs a note in the game. *Coding agents, after asking the owner.*
- **One person reporting on three different days counts as three.** The reporters' codes change at midnight so that nobody can be followed, which also means the same person on another day looks new. Three such reports hide an item until the owner looks. *Owner (reviews), watch.*
- **Hiding a nickname hides it for any player using the same name.** Nicknames are compared however they are spaced or capitalised, so a hidden or removed name is hidden for everyone who uses it, and is not approved again while it stays so. *Coding agents to weigh; owner to decide.*
- **The review of reports is API-only.** The owner lists and decides with two calls and his token (`docs/MANUAL.md`, Reports); there is no admin page. *Coding agents (proposed).*
- **Pip's places are English only.** The crossroads, the garden, the workshop, the shop and their Community pages have no translation system. *Coding agents.*
- **Translations are machine-quality.** Every game sentence is translated into all 34 languages by AI; every language wants a native speaker's review. *Translators; the owner finds them.*
- **Nobody has played with a real screen reader** or tried *Bigger and slower* as an older person. *Owner (people), coding agents.*

### Found in the evening's work (15 Dec): money, accounts, the dukát
- **The dukát's tokenomics against the Charter.** The 51% treasury is meant for swaps on PancakeSwap and similar, but promise 9 of Part I says the game never sells dukáty, and Part I cannot change once the Charter takes effect (25 April 2027). Keep the promise, or rewrite it before that day. docs/TOKENOMICS.md. *Owner.*
- **MiCA for the dukát:** an offer to the public needs a legal person and a white paper (or an exemption: under 150 people per country, under €1,000,000 in a year, or free). The gifts from *give* can be free; swaps cannot. *Owner, with a lawyer.*
- **The dukát across chains (road chosen 15 Dec):** Cosmos home and Osmosis first; then one bridge (Axelar's Interchain Token Service) to Ethereum, BNB Chain (PancakeSwap) and Solana, in that order (docs/BRIDGE.md). To verify on a testnet: that ITS takes a Cosmos-born coin as its canonical token, and its Solana route. IBC Eureka, IBC's own road to Ethereum, is paused since 10 Dec 2026. Bridges are where coins get stolen: daily limits and a 3-of-5 multisig, never a key on the server. No pool before promise 9 and MiCA are settled. Not built. *Owner, coding agents.*
- **49% for the Founder** is large; it is locked, released daily, never votes and is public on the chain, but buyers and members will judge it. *Owner.*
- **"$20" and "30 euros":** read as $20 for Pip's voice plus $10 for the guardian, $30 in all, which stays under €30 because OpenAI bills in dollars. *Owner to confirm.*
- **The model's price must be known.** `server/office.js` has OpenAI's prices of 15 Dec 2026; a model without a price is never called, and a price that changes must be updated (`OPENAI_PRICES`). Also set a monthly budget in OpenAI's settings as a second fence. *Owner.*
- **Kids' postcards are built but closed.** The garden's page, a grown-up's yes, the Caddy route and the CSP for it are still to do, and a lawyer should say what the owner must do if the moderation ever flags sexual content involving a minor (nothing of it is kept). *Owner, coding agents.*
- **The forum's and wiki's sign-in through the game is tested against itself only.** The wiki needs two extensions installed by hand (Composer); the forum's other voice needs the pip user, an API key and a webhook made in the forum. deploy/COMMUNITY.md. *Owner.*
- **Name-and-password accounts have no second factor,** and the recovery code is the only way back (no e-mail kept, on purpose). *Owner to accept.*
- **The back office and the sign-in page are English only.** *Coding agents.*
- **33 generations:** games are now decided at generation 33 (66 and 132 for grown worlds, which still double). Games saved before were decided at 600 and replay differently; there are none in production yet. *Owner to confirm the doubling.*
- **Pip's 13 built-in chat lines were never translated** before today (the translation check did not see that file); now they are, by machine. *Translators.*

### Found in the dukát's wallets and the one-step setup (15 Dec, evening)
- **The treasury is one key** until a multisig or the chain's own DAO module holds it: 51% of the supply behind one set of 24 words. The words on paper and the Shamir shares in three places lower the risk of losing it, not of someone taking it. meta/analysis/DAO-REVIEW.md, finding 2. *Owner.*
- **The fundraiser takes coins on six chains,** so donations arrive where the DAO has no rules yet: what is received, from whom, and how it is taxed in the Czech Republic is for an accountant; anonymous gifts above the AML limits may have to be refused. *Owner, with an accountant.*
- **No real chain has seen these wallets.** The addresses and proofs are checked against published test vectors and two separate implementations (Python, Node), but nothing has been sent or signed on a live network. Send a small amount first on each chain and spend it back. *Owner.*
- **Bitcoin and Tron addresses carry no proof of control** (no message signing standard used here); they are listed, marked as such. *Owner to accept.*
- **The wallet tool's offline check** tries to reach a few well-known addresses and refuses if one answers; a network that is up but blocks those (a firewall, a hotel login page) still passes. Pull the cable and switch the radio off by hand. *Owner.*
- **`deploy/setup.py` has never run on a real server,** only as dry runs and stand-ins. Run `--dry-run` first. *Owner.*
- **The DAO review's eleven findings** (meta/analysis/DAO-REVIEW.md) are open: promise 9 against swaps, MiCA, custody, the 49%, donations, privacy, the chain operator's hot key, bridges, the coin's names, children, one member one vote. *Owner.*

- **The Android app has never run on a phone,** and the one built is signed with a throwaway key. *Owner.*

- **The owner's e-mail in old commits (15 Dec, fixed in part).** Commits made on GitHub's website carried his personal address. The-forum and the-home were rewritten and force-pushed with the no-reply address. Old commits stay readable by their exact address until GitHub removes them: ask GitHub Support to purge `74ec584` (Mgmt--the-kids-3), `abdbd98` (The-forum) and the-home's old first commit. In GitHub, Settings → Emails: "Keep my email addresses private" and "Block command line pushes that expose my email". `test/no-secrets.test.js` now stops keys, wallet words and personal addresses in files. *Owner.*

- **The DAO book's NFTs are reserved, not minted (15 Dec).** A connected wallet signs and gets its place in the list; nothing is minted until the DAO's chain or an NFT contract runs, and the owner (or the chain) mints the list then. The chain is decided: our Cosmos SDK chain, as cw721 (15 Dec). MiCA and the NFT's terms want a lawyer's look. *Owner.*
- **Gaia's book and Tayo's book have no text yet:** their cards say it comes soon. *Owner sends the text.*

### Readings to confirm
- **"Each gender group should have its own domain"** was read as each *age* group (kids, teenagers, adults, seniors), as the rest of the message was about ages. Nothing is split by gender. *Owner.*
- **No subdomain has been tried on a real DNS zone yet:** one `*` A record per domain in Hostinger, then `--age-subdomains` (deploy/HOSTINGER.md). *Owner.*
- **"Slovácko would make":** read as a folk painting of the Slovácko region on a gold ducat: a red tulip from a heart, blue rosettes, green tendrils, the motto *counted twice, spent once*. *Owner.*
- **"Fundraiser wallet for each major chain":** read as the Founder's own vault, account 0, on Cosmos, Ethereum, BNB Chain, Solana, Bitcoin and Tron; grab, take and give are Cosmos only. *Owner.*
- **The wolf:** "a wolf constructed from IPR" was read as a wolf drawn in the game's own cells, an original drawing that is his own IP. *Owner.*
- **"As much metadata as humanly possible"** was read as everything measurable about worlds and as little as possible about people, as EU law asks. *Owner.*
- **"beta 0-6"** was read as Beta 0.4 to 0.6, and "AO" as A0, the DAO's preparation. *Owner.*
- **The end dates of stages 09 and 10** (Beta to the end of 2028, Gamma in 2029) are proposals. *Owner.*

### Smaller
- **Pip's replies cost twice:** every reply is drafted and then reviewed by a second ChatGPT call, so the same daily caps give about half as many replies, and an answer can take up to 8 seconds longer. `OPENAI_MODEL` (or `PIP_REVIEW_MODEL`) must support Structured Outputs, or every answer becomes Pip's fixed safe line. *Owner, when choosing the model.*
- **The slow-site browser check** of the crossroads needs a look by hand (its test browser closes); it passes that way. *Coding agents.*
- **The calendar** lists no Earth Monkey (2028) or Earth Rooster (2029) dates: no checked source yet. *Coding agents.*

## Future promises
- **The final goal: Pip’s own voice.** Pip the chatbot speaks through ChatGPT for now, with every reply checked twice. The last item of the roadmap hands the next cycle an open model of Pip’s own, trained on the DAO’s hosting nodes, if the Assembly decides so.
- **25 April 2027:** the founding term begins, on the testnet.
- **26 December 2029 to 24 April 2030:** the readiness check of every promise of the Charter, and the first Senate election.
- **25 April 2030, the Year of the Metal Dog:** the handover. The control seat passes to the DAO; the Founder holds no key that governs anything; contributors are thanked; the next cycle gets its stage 01.
- **The books:** Gaia's book and Tayo's book get their text when the owner sends it; the 99 signed copies are signed by him only, offline.
- **The DAO's book changes through the DAO:** once the Senate's 27 seats are filled, the Senate prepares each new edition and the Assembly votes on it; every edition is announced on the DAO page (built: `scripts/dao-book.mjs`).
- **Badges on the chain:** a member's tags become NFT badges only by their own choice; the Assembly decides which of them become honours (Part XI).
- **Pip's other voice in the forum,** once the forum runs: the view the discussion has not heard yet, never a vote.
- **Sign-in with Facebook and X** when the owner registers those apps.
- **The Raven's next round** (`brand/raven/NOTES.md`).

## Settled
- 15 Dec 2026, evening: **live on the VPS.** DNS for all five domains and their subdomains, HTTPS everywhere, the first release deployed after its tests passed on the server (Ubuntu 26.04); every site answers 200. Secrets, wallets, the forum's e-mail and the app are still to come.
- 15 Dec 2026: the handover date (25 April 2030), the official Alpha's scope (day fingerprints only), the owners of stages 08–11 (the Founder and the coding agents), the community software (Discourse and MediaWiki, at forum. and wiki.gameoflife.digital).
- 15 Dec 2026: **the privacy contact is named.** The owner chose R.P.T.P and privacy@gameoflife.digital; the notice names them (`PRIVACY_CONTACT`) with the processors, how long things are kept and the rights. The mailbox itself is still a worry above.
- 15 Dec 2026: **the community is hidden until it runs** (the owner's choice): `COMMUNITY_OPEN` and `OPEN` are `false`, and every Community page says *opening soon*, so no link is dead.
- 15 Dec 2026: **the seniors' path** leads to `gameoflife.digital/?slow=1`, which turns on *Bigger and slower* (large text and targets, slower worlds, calm mode), kept on the device.
- 15 Dec 2026: **the streak badge is removed.** The ×N beside the score on the result screen broke the "no streaks" rule (`ai/RULES.md`); it is gone, with its style.
- 15 Dec 2026: **the DSA report button is built** (Art. 16): worlds and nicknames, receipts, hiding after three different reporters, the owner's decision with reasons. What is left is a worry above.
- 15 Dec 2026: **keyboard and screen-reader play is built** for the rounds and the questions (the EAA). A real screen-reader pass is still a worry above.
- 15 Dec 2026: **money for ChatGPT:** $20 a month for Pip's voice, $10 for the guardian, never over; when it is spent, Pip says so in his own funny words (the owner's words: "please give me back my voice").
- 15 Dec 2026: **kids send things they made, no faces; films without sound** (the owner's choice). **Funders see money and usage only**; the owner sees everything. **The DAO book is on the DAO page for everyone.**
- 15 Dec 2026: **the dukát:** 11,666,667; treasury 51%; the Founder's 49% locked, grab 20%, take 60%, give 20%.
- 15 Dec 2026: **a game is decided after 33 generations.** **One account** for the game, the forum and the wiki (Google, MetaMask, or a name and a password).
- 15 Dec 2026: **under-18s get a door** to Pip's garden (under 13) or the workshop (13 to 17) from Santa's page.

R.P.T.P 🙏❤️
