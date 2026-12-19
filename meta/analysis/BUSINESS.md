# The business view

*Last updated: 15 December 2026. Paths in backticks are paths in theRaven-cod3X/mgmt--the-kids-3.*

**Read this first.** No market research was done for this file and no web sources were read. Statements about markets, competitors, prices and law are general knowledge and are marked *(general knowledge)* or *(estimate)*. No figure here is a measured statistic. The legal map is a checklist for a lawyer, not legal advice.

## 1. Value proposition per audience

| Audience | The job they want done | What the project offers | Why it is different |
| --- | --- | --- | --- |
| **Kids** (under 13) | Play something fun and safe for a few minutes | Pip's garden: plant seeds, watch them grow; the idea box | Keeps nothing, sends nothing, never asks for money, no accounts |
| **Parents and guardians** | Let a child play without worrying about data, ads or spending | The same, with plain "keeps nothing" notes and a guardian's question before adult places | Safety you can read in one sentence, checked by tests in public code |
| **Teenagers** (13 to 17) | Understand how simple rules make complex worlds; test themselves | Pip's workshop: the prophecy, patterns, a little history, the open code | The real idea of the adults' game, without crypto or sign-up |
| **Adults** | A short, clever game with a twist, and something to keep | One-minute rounds against Beep, mosaics, worlds that grow, teams, a playable gallery | Fair play anyone can check; no ads, no tracking, no pay-to-win |
| **Seniors** | A calm, thoughtful pastime, maybe shared with grandchildren | The adults' game, with gentler words for 65+ and *Bigger and slower* (`?slow=1`, built 15 Dec) | Patience is rewarded, not speed |
| **Crypto community** | A Cosmos project that is honest, verifiable and not a "play-to-earn" scheme | Day fingerprints on the Cosmos Hub (from 0.3), a DAO Charter as tested code, NFT worlds and the dukát later on a testnet | No sale of coins, no pay for play, MiCA advice before anything has value |
| **Contributors** (translators, coders, artists) | Help a friendly open project and be thanked | Issue and discussion forms, 34 languages to review, honours planned for the Beta | Zero dependencies, readable code, governance in the open |
| **Teachers** *(not yet addressed)* | Show emergence and rules in class without collecting pupils' data | Garden and workshop already fit | No accounts and no data, by design |

## 2. Positioning and alternatives

*All of this section is general knowledge, not research.*

**One-line positioning:** a Game of Life you play against an AI, where the board decides, anyone can check it was fair, and nothing about you is kept.

| Alternative people already use | What it offers | How this project compares |
| --- | --- | --- |
| Game of Life simulators (desktop programs such as Golly, web viewers, many small apps) | Powerful pattern exploration for enthusiasts | They are tools, not games: no opponent, no prophecy, no story. This project is a game first. |
| Casual mobile puzzle games (free with ads or in-app purchases) | Polished, endless levels | This project has no ads and no purchases, but far less content today. |
| Educational coding and maths sites | Lessons, often with accounts | The kids' and teens' sites need no account at all, but offer much less teaching material. |
| "Play-to-earn" crypto games | Tokens as rewards for playing | The opposite by design: no reward for playing, no sale of coins. |
| DAO tools in the Cosmos ecosystem (for example DAO DAO) | Ready-made voting contracts | This project's governance is written for itself (Charter, juries by lot, a Senate of fields), and is not built on a chain yet. |

Honest note: nobody here has checked whether another product already combines prediction, Conway's rules and verifiable fair play. A quick search by the owner before the launch posts is worth it.

## 3. Business model: the revenue lines that exist in the project

The project is **not** funded by ads, tracking, selling data, selling coins, or charging to play. These are the lines actually written in the code and docs:

| Line | Where | Who can use it | Status | Notes |
| --- | --- | --- | --- | --- |
| **Printed books** with their own QR code: Bronze 0.50 EUR, Silver 5 EUR, Gold 50 EUR | `public/tags.js`, `books.html`, `codes.html`, the shop's grown-ups' shelf | Adults | **Blocked**: no book text, buying not open, prices not confirmed | 0.50 EUR cannot cover printing a book; what each level is must be settled |
| **99 signed copies**, signed offline by the owner, at 5,000,000 USD each | `SIGNED_EDITION`, `scripts/sign-tags.mjs` | Adults | **Blocked**: no signing key yet, ledger to move, price is a reading to confirm | A symbolic collector's line rather than a plan to rely on; an NFT tie-in needs MiCA advice |
| **Hosting referral** (Hostinger) | `HOSTING_REFERRAL`, Donate page | Adults only, with disclosure and `rel="sponsored"` | **Paused** until a non-identifying referral code is approved | Rewards depend on the terms of the referral programme |
| **Donations**: "a latte" (money) through a store on its own site | `STORE_URL` (empty), Donate page | Adults only | **Coming soon** | 20% plants trees, 80% goes to the founder. Needs a payment provider, a tree partner and public reporting |
| **Crypto gift or minting a picture**: "a coffee" | Donate page | Adults only | **Not built**; only after MiCA advice | |
| **Non-money gifts**: "a coffee bean" (an idea, a game with someone, sharing the game) | Donate page, the shop's idea box | Everyone, including kids | **Ready** (ideas go to GitHub Issues today; Discussions is off) | The most valuable line at launch |

**Not revenue:** the dukát (never sold; treasury spent only by vote), honours (worth nothing), field grants (money going out of the DAO's treasury, later), the codes page (a tool; nothing can be bought on it).

## 4. Costs

*Every figure in this section is an estimate from general knowledge. Check real prices in the owner's accounts.*

| Cost line | What drives it | Rough range | Notes |
| --- | --- | --- | --- |
| **VPS** (Hostinger, EU data centre) | Memory: the game alone is light; Discourse needs about 2 GB more, so 4 GB or more with the forum | About 5 to 25 EUR a month | Promotional prices and renewals differ |
| **Domains** (gameoflife.digital, malign.io, .me, .tech, .shop) | Top-level domain and renewal price | About 150 to 300 EUR a year for all five | .io and some newer endings renew higher |
| **OpenAI** (Pip's words, Pip's chat, nickname checks) | Calls a day, model chosen | From almost nothing up to tens of EUR a day at the caps | Caps bound the worst case: 500 replies, 1,000 chat messages, 2,000 nickname checks a day by default; real use at launch is likely a small part of that. Without a key, built-in lines take over |
| **E-mail sending** (forum) | Number of members and notifications | 0 to about 15 EUR a month | Many providers have a free tier; a DPA is needed |
| **Google sign-in, Cloudflare Turnstile** | | Usually free at this scale | |
| **Cosmos fees** (official Alpha) | One small transaction a day | A little ATOM; small | The owner funds the operator wallet |
| **Legal advice** (privacy, trademarks, MiCA, consumer law) | One-off opinions | Hundreds to several thousand EUR | The largest early cost if taken; can be staged |
| **Printing** (books, postcards) | Print-on-demand or a local printer | Unknown until the format is chosen | Must be known before prices are final |
| **Time** | The owner's and coding agents' work | Not priced here | The real cost of the project |

## 5. Unit economics (rough, estimates)

- **Running cost:** roughly 20 to 80 EUR a month for server, domains, e-mail and modest AI use, or about 300 to 1,000 EUR a year, before legal advice and printing *(estimate)*.
- **Cost per game:** close to nothing. The server's work for a classic game is a fraction of a second; storage per shared game is a few kilobytes. Only an AI-written reply has a real price, and it is capped.
- **Donations needed to cover running costs:** after the 20% for trees, covering 600 EUR a year takes about 750 EUR in gifts (600 / 0.8) *(arithmetic on an estimate)*.
- **Books:** the margin per copy is unknown until the print cost is known. A 5 EUR printed book is likely sold at a loss *(general knowledge of print-on-demand prices)*; the 50 EUR level could carry a margin.
- **Referral:** income per sign-up depends on the programme's terms; do not plan on it.
- **Conclusion:** at launch the project is a low-cost hobby with a public good attached. It can cover its running costs with a modest number of adult donors or book buyers once a store exists. It is not a business that pays salaries, and nothing in its rules tries to make it one.

## 6. Go-to-market for the Christmas launch (privacy-friendly)

**The message:** *You draw a tiny world. You guess: will it live? Then the world decides.* A little ghost who needs help to land, no ads, no tracking.

**Channels: owned and earned only.**

| Channel | What to post | Owner |
| --- | --- | --- |
| The public GitHub repository | The kids' README already works as a front page; add topics (game-of-life, cosmos, privacy) | Founder |
| The theRaven-cod3X account on X (planned) | Short clips of a world running; the roadmap map; one post a day at most | Founder |
| Game of Life enthusiast communities *(general knowledge: long-running forums and wikis of patterns exist)* | A respectful "made a prediction game on Conway's rules" post with the open code | Founder |
| Cosmos community channels *(general knowledge)* | The fair-play design and the plan for day fingerprints on the Hub from 6 February | Founder |
| Czech and Slovak communities | The game's music calls Slovakia its soul and Czechia its heart, and both languages are already in the game | Founder |
| Friends and family first (23 and 24 December) | A quiet soft-open to catch problems before the announcement | Founder |
| Printed postcards with a QR code to malign.io | Christmas cards that carry the game; the invite page and codes page already draw QR codes on the device | Founder, agents |
| The heroes | One polite note per hero, through public channels only, no repeated messages | Founder |

**Calendar (proposed):**

| Date | Step |
| --- | --- |
| 16 to 20 December | Domain registration, DNS, server setup, keys (owner-only) |
| 21 to 22 December | Two real phones walk the release checklist; feature freeze on 22 December |
| 23 to 24 December | Soft-open to friends and family; fix only what is broken |
| 25 December | Announce Alpha 0.1 |
| 26 December to January | Listen; answer in Alpha 0.2 |
| 6 February 2027 | Lunar New Year: announce the official Alpha with the first day fingerprint on the Hub |

**What not to do:** no paid ads with tracking pixels, no giveaways with prizes tied to predictions (that drifts towards gambling), no messages aimed at children, no buying followers, no hype words.

## 7. KPIs that need no tracking of people

All of these come from data the project already publishes, or from public counts on other platforms. None needs cookies, analytics or a person's identity.

| KPI | Where it comes from | Note |
| --- | --- | --- |
| Shared worlds a day | The daily fingerprint ledger (`/api/ledger/:day`) | Public by design |
| Worlds grown (64 by 64, 128 by 128) | The gallery | |
| Games won against Beep, by team | The team race (`/api/world`) | Already shown in the game |
| Totals of "what matters most" | Opt-in answers, shown only once five players chose one | Already shown in the game |
| Ideas received | GitHub Discussions (Ideas) and Issues; later the forum | Turn Discussions on first |
| Forum members, wiki pages | Discourse and MediaWiki's own counts | From the forum's opening |
| Contributors | Merged pull requests, translation fixes | Public on GitHub |
| Languages complete | `node scripts/untranslated.mjs` shows zero missing for a language | |
| DAO members | The public, opt-in member list | |
| Days anchored on the Hub | The chain, from the official Alpha | Goal for 0.3: seven days in a row |
| Heroes reached | `PIP_FRIENDS` (*0 of 6*) | Set by hand, honestly |
| Uptime | An outside uptime check | Checks the site, not people |

**What stays unknown, by design:** games played only on a device are never reported. "Worlds played" therefore means shared worlds. A single anonymous count of all finished games would be possible, but it breaks today's promise in `docs/MANUAL.md` section 5. Recommendation: keep the promise.

## 8. Risks and mitigations

| Risk | Likelihood | Impact | Mitigation | Owner |
| --- | --- | --- | --- | --- |
| Launch slips because the domain, DNS or server is not ready | Medium | High | Do the owner-only steps by 20 December; keep a short checklist; launch the static sites first if the game server lags | Founder |
| The first real server run breaks something | Medium | Medium | Step-by-step guide with "What you should see"; a coding agent on hand; rollback built in | Founder, agents |
| Privacy notice incomplete at launch | Low (the text is done) | High | R.P.T.P, privacy@gameoflife.digital and every processor named (`PRIVACY_CONTACT`, the About page); the mailbox must exist and be read; OpenAI's DPA accepted before its key | Founder |
| Illegal or hurtful drawings or names in the gallery | Low at first | Medium | Report button and removal built (`public/reports.js`, `test/reports.test.js`); kind-nickname rules exist; the owner must answer, and the maker is not told why yet (Art. 17) | Agents, Founder |
| Children on the adults' site | Medium | Medium | Self-declared age, Santa's page, nothing about them sent; never market to children | Founder |
| Name clash with existing brands *(general knowledge)* | Medium | High | Trademark search before spending on print or app-store listings | Founder |
| Crypto features seen as an unregistered offer | Low today | High | Day fingerprints only in Alpha; MiCA advice before value; no sale of coins | Founder |
| Political reading of the heroes page | Medium | Medium | Keep the neutral wording and the "nobody named takes part" sentence; no likenesses; review after elections | Founder |
| GitHub account takeover deploys bad code | Low | High | Two-factor sign-in, a branch rule on `main`, no other writers | Founder |
| AI costs or abuse | Low | Low | Daily caps, per-visitor caps, built-in fallbacks | Agents |
| One maintainer burns out | Medium | High | Clear docs, coding-agent handovers, the community and DAO path to share the work | Founder |
| Low interest after launch | Medium | Medium | Seasonal moments (Christmas, Lunar New Year, the Games of Life), kids' and teens' challenges, translations to reach more people | Founder, agents |

## 9. Legal and regulatory map

*General knowledge, to be confirmed by a lawyer. Status is what the repository shows.*

| Law or rule | What it asks, in short | Where it touches the project | Status | Next step |
| --- | --- | --- | --- | --- |
| **GDPR** | Minimum data, a lawful purpose, clear information (Art. 13), erasure (Art. 17), contracts with processors (Art. 28), safe transfers outside the EU (Chapter V) | Shared games, Google sign-in, Turnstile, OpenAI, the forum's e-mail and network addresses | Minimisation and erasure built; the notice names R.P.T.P, privacy@gameoflife.digital and the processors (Hostinger, Google, Cloudflare, OpenAI with SCCs, the forum's e-mail provider) | The mailbox; OpenAI's DPA and the SMTP provider's DPA; a lawyer's look at the pseudonym |
| **GDPR Art. 8 and national ages of digital consent** | Under a national age (13 to 16; in Czechia 15 *(general knowledge)*), a parent consents for information society services | The adults' game | Game is 18+; nothing about younger players processed | Keep |
| **ePrivacy (cookie rule)** | Consent for storage that is not strictly needed | Browser storage | No cookies; storage only for what the player asked for | Keep |
| **Digital Services Act** | Notice and action for hosted content; clear terms; no deceptive design (Art. 25) on platforms; extra care for minors on platforms they use (Art. 28) | Gallery drawings, public nicknames, the forum, the wiki | Report button, receipts and hiding after three reporters built (Art. 16); forum flags and `Wiki:Report` exist but need a real person; "Games, not traps" rules written; the streak badge removed | The statement of reasons to the maker (Art. 17), a person who answers, terms of use |
| **European Accessibility Act** (applies from 28 June 2025 *(general knowledge)*) | Accessible products and services in scope; WCAG-based standards in practice; some exemptions for microenterprises providing services | E-books (the books), the shop once it sells, possibly the game | 7 / 10: keyboard and screen-reader play built, *Bigger and slower*; no real screen-reader pass | WCAG 2.1 AA as the target; check scope with a lawyer |
| **AI Act, Art. 50** | Tell people when they talk to an AI | Pip the Bot, Pip's AI-written replies | Done: the bot says it is a bot and that ChatGPT answers | Keep |
| **MiCA** (EU crypto-asset rules) | A white paper and duties for offering crypto-assets to the public; licences for crypto services; unique NFTs are mostly outside, large series may not be *(general knowledge)* | The dukát, NFT worlds, signed copies as NFTs, any crypto gift | Nothing of value exists; advice planned before | Advice before Beta 0.5 and 0.6; white paper in Gamma 0.8 |
| **Consumer law and VAT** | Clear prices, information before purchase, a 14-day withdrawal right for most distance sales, VAT rules for cross-border sales *(general knowledge)* | Books, the store, donations through a store | Not selling yet | Review before buying opens |
| **Czech Act 60/2000** (Olympic symbols) | Protects the Olympic words and symbols | The DAO's games | Avoided: *the Games of Life*, no torch, flame or rings | Keep |
| **Gambling rules** *(general knowledge)* | Stakes plus chance plus a prize can make a game gambling | Predictions | No stakes, no prizes of value, honours only | Keep: never attach a prize of value to a prediction |
| **Children's protection** (EU Charter of Fundamental Rights Art. 24; GDPR Art. 8; DSA Art. 28) | Children's best interests; no profiling of minors | Kids' and teens' sites, the shop's idea box | Nothing kept or sent (tested); no money asked; guardian's question before adult places | Keep; real-device checks |
| **Advertising disclosure** | Say when a link earns money | The Hostinger referral | Disabled in `public/config.js` | Verify the adult-only disclosure and `rel="sponsored"` before activation |
| **Copyright and licences** | Respect others' licences | Wikipedia links (linked, not copied), Discourse and MediaWiki (used as shipped), the AI GPL draft | Done for links; AI GPL unreviewed | Lawyer's view on the AI GPL |
| **Trademarks** *(general knowledge)* | Check for names protected for similar goods | PIP the Bot LLM, Fangoria, the Game of Life, dukát and DUK | Not searched | Search before print and app-store listing |
| **App store rules** (Google Play) | Data safety form, age rating, content rules | *PIP the Bot LLM* | The Android label is set in `src-tauri/tauri.conf.json`. The store listing needs separate verification. | Check the title in Play Console and keep the existing application ID |

R.P.T.P 🙏❤️
