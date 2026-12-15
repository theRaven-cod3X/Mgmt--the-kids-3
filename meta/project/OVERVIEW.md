# The project as a whole

*Last updated: 15 December 2026. Written by a coding agent from the repository at commit `bb643ce`, plus the work other threads had in progress that day. Paths in backticks are paths in theRaven-cod3X/mgmt--the-kids-3.*

## In one paragraph

**Violent Night** is a small prediction game built on Conway's Game of Life. You draw two tiny patterns, you prophesy whether life on a shared board will go on or die out, and **Beep**, the game's AI, always bets the other way. Then the rules decide, and you keep a mosaic of the run. Around the game sit four small sites, a forum and a wiki (planned), and a DAO with its own Charter. The plan is to open on Christmas Day 2026 and to hand the whole project to its community on 25 April 2030.

Other names: *Silent Night X* is the title for Google Play. *Fangoria* appears only in the end credits. The owner signs as **RTPP**; his public account is *theRaven-cod3X* (the Raven).

## Why it exists

The owner's own words, as kept in `ai/OWNER.md` and `docs/MANUAL.md`:

- **Democracy and play.** The motto is *Long live democracy. Long live the play. Long live Cosmos.* Humans and machines guess side by side and are judged by the same board: "one small democracy between machines and people".
- **Fair play anyone can check.** The server decides every game, each shared game gets a fingerprint, and each day's fingerprints are joined into one published number. From the official Alpha that number goes onto the Cosmos Hub.
- **European values.** Privacy by design, no tracking, plain-language notices, and a DAO modelled on Athens and on the institutions of the European Union.
- **Kind to children.** The game itself is for adults, but children have their own places that keep nothing and send nothing.
- **A goal beyond the game.** Pip's heroes (an inventor in memory, a builder of rockets, two presidents, and the offices of the UN, the EU and the Czech President) are the people the game is made to reach. It is a dedication, not an endorsement.

## The story

| Character | Who they are | Where they appear |
| --- | --- | --- |
| **Pip** | A little white ghost with two antennae. He is alone on Mars, playing the Game of Life, and wants to fly to Earth. He gets nearly there but cannot land on his own, so he asks visitors for help. His ring changes colour: silver (waiting), team colour (playing), rainbow (you just won). | Every site. In the game he is *Pip the Bot*, who chats (an AI, and says so). |
| **Beep** | A square-eyed robot, the game's AI. Whatever you predict, Beep predicts the opposite. | The adults' game. |
| **Santa** | Brings Pip down to children who are too young for the game. | The game's page for under-18s. |
| **The two snakes** | The logo: a smooth green snake and a golden one made of squares, each biting the other's tail. | The game's top bar. |
| **The wolf** | RTPP's mark, drawn in the game's own cells. | Every footer. |
| **Mom, Dad and Bonnie the dog** | The family Pip finds when he flies in through a window. Only "Mom", "Dad" and the dog's name on her bowl are ever shown. | The game's first screen and the end credits. |

The journey from **Mars to Earth** is also the roadmap: twelve stations, one for each animal of the Chinese zodiac, each with a Greek myth beside it. Pip is at station 6, the Snake. Each site is a place where he can land, and playing is how a visitor "helps" him. Helping is never paid and never counted.

## The five domains, and the community home

All of them run on **one Hostinger VPS in the EU**. Caddy sorts visitors by name.

| Address | Name in the story | Who it is for | What it is | Keeps or sends data? | Folder |
| --- | --- | --- | --- | --- | --- |
| **malign.io** | Mars, the crossroads | Everyone | Pip on Mars and four flight paths: kids, teenagers, adults, seniors. Also *Pip's journey* (the roadmap) and a Community page. | No | `crossroads/` |
| **gameoflife.digital** | The Game of Life | Adults (18+), and seniors | The game itself, with its server: players, gallery, leaderboards, Pip the Bot, wallet and DAO, the books' home, the codes page, a Community page. | Only for players who sign in with Google and choose to share | `public/`, `server/` |
| **malign.me** | Pip's garden | Kids (under 13) | An 8 by 8 Game of Life toy with big buttons and four shapes. | No | `playground/kids.html` |
| **malign.tech** | Pip's workshop | Teenagers (13 to 17) | A 16 by 16 board, patterns, the rules, a little history, and the prophecy judged on the device. | No | `playground/teens.html` |
| **malign.shop** | Pip's shop | Kids and grown-ups | Kids bring an idea and make a postcard; they never pay. Grown-ups see the books and the print prices. Buying is not open. | No | `playground/shop.html` |
| **forum.** and **wiki.gameoflife.digital** | The community home | Adults (18+) | Discourse (talk, polls, flags) and MediaWiki (the Charter, the guide). Not running yet. | Yes: accounts, e-mail, posts, and the forum keeps members' network addresses | `deploy/` |

Details for each site are in [the sites folder](../sites/). The Seniors audience has its own file, [seniors.md](../sites/seniors.md), because it has no site of its own yet.

## How the sites connect

```
                          malign.io  (Mars: the crossroads)
                         /     |          |           \
              Kids (<13)  Teens (13-17)  Adults (18+)  Seniors
                  |            |            \           /
             malign.me    malign.tech     gameoflife.digital
            Pip's garden  Pip's workshop   the Game of Life
                  \            |            /    |       \
                   +--- malign.shop ---+   books.html  codes.html
                        Pip's shop         (grown-ups)  (grown-ups, not linked from the game)
                                                 |
                                       forum. and wiki.gameoflife.digital
                                       (adults; not running yet)
```

Rules that shape the links:

- **Kids' pages never link to the adults' game**, and never to the roadmap. Their *Pip needs help* card lists only Pip's own places (garden, idea box, workshop).
- **Every site has a Community page.** On the kids', teenagers' and crossroads sites, the doors to the forum and wiki open only after a guardian's question (a multiplication in words). A question is not age verification; it keeps small children out, not determined ones.
- **The game reaches the community only for adult players**, from *Pip's games*.
- **The shop's grown-ups' shelf links to the books' home** on gameoflife.digital; the kids' shelf does not.
- **Nothing tracks a visitor across sites.** The links are plain links.

## The DAO and its Charter

The DAO is the community's future government. Its constitution is `docs/CHARTER.md`, and the same rules are code in `public/governance.js`, `public/economy.js`, `public/consensus.js` and `public/civic.js`, each with tests. **None of it runs on a chain yet.** It is the specification the chain's software must follow.

| Part | In short |
| --- | --- |
| Promises no vote can change (Part I) | One member, one vote. No veto for anyone. No personal data on the chain. Members are adults. Democracy is free. No coins for children, no sale, no pay for play. No senator runs a validator. New contracts only by vote. |
| The Assembly | Every member. It votes on everything. Members can put a question on the ballot with 1% of signatures (at least 10). A new member votes after 30 days and 7 days of shared games. |
| The Senate | 27 seats, one per field of human life, elected every three years. It proposes and explains; it cannot pass or block anything. |
| The Founder | Steers in the Senate's place during the founding term (25 April 2027 to 25 April 2030), with no veto and one vote. On the last day the admin key passes to the DAO's own contract. He keeps an honorary chair. |
| Worlds and facts | Every shared world can become one NFT that grows. Juries of 25 members drawn by lot decide facts about worlds: true, false or contested. A world's rank is an honour, never money. |
| The dukát | The DAO's coin (working symbol DUK). 99 million at genesis: 70% treasury, 20% security, 10% founder (released over the founding term). New coins 2% a year, never above 5%. Never sold, never paid for play, never given to children. Testnet only until legal advice on MiCA. |
| Validators | Three proofs with separate jobs: stake (what can be lost), a licence NFT granted by vote (who may), and replaying every game (what is checked). At least 4, at most 99. |
| Honours, grants, the Games of Life | Nine honours that carry no power and no money. An equal grant budget for each of the 27 fields. *The Games of Life* once a term, with an olive wreath and nothing else. Not called "Olympic": Czech law protects those words (Act 60/2000). |

Day-to-day decisions today follow `GOVERNANCE.md`: questions, polls and issues on GitHub, with maintainers deciding in Alpha and Beta.

## The roadmap: Pip's journey

One file, `crossroads/roadmap.js`, writes `docs/roadmap/ROADMAP.md`, `docs/roadmap/ZODIAC_PRESETS.md` and malign.io/roadmap.html. The animals are labels and cultural reference points, not predictions. Stage numbers 01 to 12 never change.

| Phase | Versions | Stages | When | What it means |
| --- | --- | --- | --- | --- |
| **A0**, the preparation | A0 | 01 Rat to 06 Snake | 12 to 22 December 2026 | Problem, foundation, fair-play proof, easy way in, first full version, review and fixes. Stages 01 to 05 verified; 06 in progress. Feature freeze on 22 December (provisional). |
| **Alpha** | 0.1, 0.2 | 07 Horse | 0.1 on **25 December 2026**; 0.2 in January 2027 (provisional) | The five sites go live; the first real players are heard and answered. Blocked today by owner-only steps (domain, server, privacy contact, Discussions). |
| **Official Alpha** | 0.3 | 08 Goat | From **6 February 2027**, after the Lunar New Year (provisional) | Each day's fingerprint written on the Cosmos Hub, and nothing of value created. First outside contributors. |
| **Beta** | 0.4 to 0.6 | 09 Monkey | From **25 April 2027** (the founding term begins) to the end of 2028 (provisional) | On a testnet with pretend coins: members and votes (0.4), worlds as growing NFTs and juries (0.5), the dukát and four validators (0.6). |
| **Gamma** | 0.7 to 0.9 | 10 Rooster, 11 Dog | 2029 to 24 April 2030 (0.9 dates fixed by the Charter) | New epoch rehearsed in public, MiCA advice and white paper, an outside audit, every language (0.7, 0.8); the readiness check of every promise and the first Senate election (0.9). |
| **Omega** | 1.0 | 12 Pig | **25 April 2030**, the Year of the Metal Dog | The handover: the Founder holds no governing key; contributors are thanked; the next cycle gets its stage 01. |

## Principles

| Principle | What it means in practice | Where it is written |
| --- | --- | --- |
| EU democracy | One member, one vote; no veto; reasons for every decision; juries by lot; citizens' panels; petitions. | `docs/CHARTER.md`, `GOVERNANCE.md` |
| Privacy | Players live on the device with a 4-digit PIN. The server keeps games only for Google-signed-in players who choose to share. No tracking cookies, no analytics, no fingerprinting, no fonts or scripts from other companies except the bot check and Google sign-in where switched on. EU storage only. Nothing personal on a chain. As much data as possible about worlds, as little as possible about people. | `ai/RULES.md`, `docs/MANUAL.md` section 5 |
| Kids safe | The game is 18+. Under-18s get Santa's page and nothing about them leaves the device. Kids' sites keep and send nothing (a test checks). Kids are never asked for money. | `ai/RULES.md`, `test/playground.test.js` |
| No pay-to-play | No sale of coins, no reward for playing, no loot, no streaks, no timers that pressure, no rewards for coming back. Badges belong to worlds, never to people. | Charter Part I, `ai/RULES.md` ("Games, not traps") |
| Honest crypto | Adults only, after a four-question quiz. Only public addresses are read; no keys are ever held. *Your crypto wallet, your funds, your fun.* | `public/app.js` (`wallet`), `ai/RULES.md` |
| Open source | The code is public under the owner's *AI GPL* draft (any OSI-approved licence, AGPL-3.0 by default). Not yet reviewed by a lawyer. | `LICENSING.md` |
| Simple and owned | Zero runtime dependencies, no build step, one server. No private key ever on the server. | `ai/README.md` |
| Neutral and fair | Beep never sees a board before the prophecy. The server decides every game. Nothing is said about the heroes beyond name and office. | `ai/RULES.md` |

## Architecture in one picture

```
  Browser (phone or computer)               Android app (Tauri, not built yet)
  installable web app, works offline        carries public/ inside, calls the same API
             |                                            |
             +--------------------+-----------------------+
                                  | HTTPS
                     +------------v-------------+
                     |  Caddy on one EU VPS     |  certificates, security headers,
                     |  (no access log)         |  sorts visitors by domain name
                     +--+------+------+------+--+
                        |      |      |      |
     static files only  |      |      |      |  forum. / wiki.  (planned)
     malign.io ---------+      |      |      +--- Discourse in Docker, MediaWiki on PHP
     malign.me/.tech/.shop ----+      |           (SMTP e-mail provider needed)
     (keep and send nothing)          |
                                      | gameoflife.digital
                     +----------------v-----------------+
                     |  Node server on 127.0.0.1        |  zero dependencies
                     |  server/server.js: the API       |  decides every game, rate limits,
                     |  auth.js, nickname.js, pip.js    |  daily caps on AI calls
                     |  dao.js: fingerprints, ledger    |
                     +---+-----------+-----------+------+
                         |           |           |
              storage/   |    optional services  |   chain.js + cosmos/
              SQLite (default)   Google sign-in   |   anchors closed days on
              or Firestore       Cloudflare       |   a Cosmos chain (off in Alpha 0.1;
              (EU location only) Turnstile        |   Hub from 0.3; testnet in Beta)
                                 OpenAI (Pip)     |
                                                  v
                                   Founder's own machine: signs the 99 books
                                   and holds the DAO admin key (never the server)

  Deploys: the server pulls main every few minutes, runs the tests as a user with no rights,
  backs up the database, switches, checks health three times, and rolls back if needed.
```

## Where to read more

| For | Read |
| --- | --- |
| Kids | `README.md` |
| Grown-ups and players | `docs/MANUAL.md`, `docs/HANDBOOK.md` |
| The DAO | `docs/CHARTER.md`, `docs/CHAIN.md` |
| The roadmap | `docs/roadmap/ROADMAP.md` |
| Running the server | `deploy/HOSTINGER.md`, `deploy/COMMUNITY.md` |
| Coding agents | `ai/README.md`, then `ai/RULES.md` and `ai/HANDOVER.md` |
| Open worries and promises | [future-project-x/README.md](../future-project-x/README.md) |
| This analysis | [SWOT](../analysis/SWOT.md), [gaps](../analysis/GAP.md), [business](../analysis/BUSINESS.md), [product](../analysis/PRODUCT.md), [readiness](../analysis/READINESS.md) |

RTPP 🙏❤️
