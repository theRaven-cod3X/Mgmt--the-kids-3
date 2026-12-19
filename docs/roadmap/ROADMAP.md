# 🛸 Pip’s journey: the roadmap

> Written from [`crossroads/roadmap.js`](../../crossroads/roadmap.js) by `node scripts/roadmap.mjs`. Change that file and run the script; do not edit this page by hand. `test/roadmap.test.js` fails when the two differ.

Pip is flying from Mars to Earth, and he is not there yet. On the way there are twelve stations, one for each animal of the [Chinese zodiac](https://en.wikipedia.org/wiki/Chinese_zodiac), and beside each animal walks a story from Greek myth. The game itself is built on [Conway’s Game of Life](https://en.wikipedia.org/wiki/Conway%27s_Game_of_Life). The animals make the journey easy to follow. The work behind them is serious, and every stage names the files that show where it stands. The same journey, drawn: [malign.io/roadmap.html](https://malign.io/roadmap.html).

Four dates were set by the Founder: **Alpha 0.1 goes live on Christmas Day 2026**, **the official Alpha comes to the main Cosmos chain after the [Lunar New Year](https://en.wikipedia.org/wiki/Lunar_New_Year) of 2027**, **the founding term begins on 25 April 2027**, and **the handover to the DAO is on 25 April 2030**, in the Year of the Metal Dog. Building the community takes about three years, so the whole journey, stage 01 to stage 12, ends by the handover. The other dates follow the milestones, not the stars.

## Where we are

The preparation, A0. Stage 06 is finishing: the review is done, and the last fixes go in before the feature freeze on 22 December. Alpha 0.1 opens stage 07 on Christmas Day. The founding term begins on 25 April 2027, and the whole journey ends with the handover on 25 April 2030.

Station 6 of 12. 5 stages verified.

| Stage | Animal | Greek story | Phase | Status |
|---|---|---|---|---|
| 01 | 🐀 [Rat](https://en.wikipedia.org/wiki/Rat_(zodiac)) | [The riddle of the Sphinx](https://en.wikipedia.org/wiki/Sphinx) | A0 | verified |
| 02 | 🐂 [Ox](https://en.wikipedia.org/wiki/Ox_(zodiac)) | [Jason yokes the bronze bulls](https://en.wikipedia.org/wiki/Jason) | A0 | verified |
| 03 | 🐅 [Tiger](https://en.wikipedia.org/wiki/Tiger_(zodiac)) | [Heracles and the Nemean lion](https://en.wikipedia.org/wiki/Nemean_lion) | A0 | verified |
| 04 | 🐇 [Rabbit](https://en.wikipedia.org/wiki/Rabbit_(zodiac)) | [Ariadne’s thread](https://en.wikipedia.org/wiki/Ariadne) | A0 | verified |
| 05 | 🐉 [Dragon](https://en.wikipedia.org/wiki/Dragon_(zodiac)) | [Cadmus sows the dragon’s teeth](https://en.wikipedia.org/wiki/Cadmus) | A0 | verified |
| 06 | 🐍 [Snake](https://en.wikipedia.org/wiki/Snake_(zodiac)) | [The staff of Asclepius](https://en.wikipedia.org/wiki/Rod_of_Asclepius) | A0 | **in progress** |
| 07 | 🐎 [Horse](https://en.wikipedia.org/wiki/Horse_(zodiac)) | [The first flight of Pegasus](https://en.wikipedia.org/wiki/Pegasus) | Alpha 0.1, 0.2 | blocked |
| 08 | 🐐 [Goat](https://en.wikipedia.org/wiki/Goat_(zodiac)) | [Amalthea’s horn of plenty](https://en.wikipedia.org/wiki/Amalthea) | Alpha 0.3 | proposed |
| 09 | 🐒 [Monkey](https://en.wikipedia.org/wiki/Monkey_(zodiac)) | [The workshop of Daedalus](https://en.wikipedia.org/wiki/Daedalus) | Beta 0.4, 0.5, 0.6 | proposed |
| 10 | 🐓 [Rooster](https://en.wikipedia.org/wiki/Rooster_(zodiac)) | [Eos opens the gates of dawn](https://en.wikipedia.org/wiki/Eos) | Gamma 0.7, 0.8 | proposed |
| 11 | 🐕 [Dog](https://en.wikipedia.org/wiki/Dog_(zodiac)) | [Argos waits for Odysseus](https://en.wikipedia.org/wiki/Argos_(dog)) | Gamma 0.9 | proposed |
| 12 | 🐖 [Pig](https://en.wikipedia.org/wiki/Pig_(zodiac)) | [The Calydonian hunt](https://en.wikipedia.org/wiki/Calydonian_boar) | Omega 1.0 | proposed |

### What the statuses mean

- **verified**: Done, and the files named as evidence show it.
- **in progress**: Being worked on now.
- **blocked**: Ready to start, but waiting for something outside the code.
- **proposed**: Planned. Its owner, dates or scope may still change.
- *provisional*: a date or an owner nobody has confirmed yet.

## The next three actions

1. **The Founder**, by 20 December 2026 *(provisional)*: Finish the registration of gameoflife.digital, and point all five domains at the VPS: an A record for each name and its www.
2. **The Founder, with the coding agent**, by 22 December 2026 *(provisional)*: Run the one setup command on the VPS, put the sign-in, bot-check and Pip the Bot keys in /etc/game/game.env, and walk the release checklist on two real phones.
3. **The Founder**, by 22 December 2026 *(provisional)*: Create the privacy@gameoflife.digital mailbox that the privacy notice names, and turn on GitHub Discussions with an Ideas category (Settings, General, Features, Discussions): Pip’s shop and the pilot’s feedback both point there.

## What blocks the way

- The registration of gameoflife.digital is not finished. Blocks stage 07. Owner: The Founder.
- The VPS is not set up yet, so no site is live. Blocks stage 07. Owner: The Founder.
- The privacy notice names R.P.T.P and privacy@gameoflife.digital, as the GDPR asks (Article 13), but the mailbox does not exist yet. The owner must create it before launch. Blocks stage 07. Owner: The Founder.
- GitHub Discussions is off, so the ideas corner that Pip’s shop sends grown-ups to does not exist yet. The owner must switch it on (Settings, General, Features, Discussions); the coding session could not. Blocks stage 07. Owner: The Founder.

## Decisions only the Founder can make

No open decisions. The Founder settled the last four on 15 December 2026: the dates of the founding term and the handover, what the official Alpha includes, who owns the stages, and that every stage ends by the handover.

## The versions

The letters of the [Greek alphabet](https://en.wikipedia.org/wiki/Greek_alphabet) name the road ahead: Alpha, Beta, Gamma, Omega. The versions run inside them.

| Version | Phase | Stage | What | When |
|---|---|---|---|---|
| A0 | A0 | 01 to 06 | The preparation: stages 01 to 06 | 12 to 22 December 2026 |
| 0.1 | Alpha | 07 🐎 Horse | Alpha 0.1: the five sites go live | 25 December 2026 |
| 0.2 | Alpha | 07 🐎 Horse | Alpha 0.2: what the first players asked for | January 2027 *(provisional)* |
| 0.3 | Alpha | 08 🐐 Goat | Alpha 0.3, the official Alpha: day fingerprints on the main Cosmos chain | From 6 February 2027, after the Lunar New Year *(provisional)* |
| 0.4 | Beta | 09 🐒 Monkey | Beta 0.4: the DAO’s members and votes on a testnet | From 25 April 2027, when the founding term begins *(provisional)* |
| 0.5 | Beta | 09 🐒 Monkey | Beta 0.5: worlds as growing NFTs, and juries | After 0.4, in 2027 or 2028 *(provisional)* |
| 0.6 | Beta | 09 🐒 Monkey | Beta 0.6: the dukát and four validators | In 2028; the Beta ends by 31 December 2028 *(provisional)* |
| 0.7 | Gamma | 10 🐓 Rooster | Gamma 0.7: the new epoch rehearsed in public | From January 2029 *(provisional)* |
| 0.8 | Gamma | 10 🐓 Rooster | Gamma 0.8: legal advice, an audit, every language | By 25 December 2029 *(provisional)* |
| 0.9 | Gamma | 11 🐕 Dog | Gamma 0.9: the readiness check and the first Senate election | 26 December 2029 to 24 April 2030, the founding term’s last 120 days |
| 1.0 | Omega | 12 🐖 Pig | Omega 1.0: the handover | 25 April 2030, in the Year of the Metal Dog |

## Why these animals and myths

Each stage has an animal and a story, chosen because they say what the stage is for.

| Stage | Animal | Greek story | Why they fit |
|---|---|---|---|
| 01 | 🐀 [Rat](https://en.wikipedia.org/wiki/Rat_(zodiac)) | [The riddle of the Sphinx](https://en.wikipedia.org/wiki/Sphinx) | The Rat comes first in the zodiac by being quick and clever, and the Sphinx stops travellers with a riddle: the first stage is about seeing the problem clearly before anyone builds. |
| 02 | 🐂 [Ox](https://en.wikipedia.org/wiki/Ox_(zodiac)) | [Jason yokes the bronze bulls](https://en.wikipedia.org/wiki/Jason) | The Ox, and the water buffalo in Vietnam, stand for strength and patience, and Jason had to yoke the bulls and plough the field before anything else: a foundation is ploughed, not wished for. |
| 03 | 🐅 [Tiger](https://en.wikipedia.org/wiki/Tiger_(zodiac)) | [Heracles and the Nemean lion](https://en.wikipedia.org/wiki/Nemean_lion) | The Tiger stands for courage, and the Nemean lion was the first and hardest of the labours of Heracles: face the scariest promise first. |
| 04 | 🐇 [Rabbit](https://en.wikipedia.org/wiki/Rabbit_(zodiac)) | [Ariadne’s thread](https://en.wikipedia.org/wiki/Ariadne) | The Rabbit, and the cat in Vietnam, are light on their feet and gentle, and Ariadne’s thread led Theseus out of the maze: make the way in easy for everyone. |
| 05 | 🐉 [Dragon](https://en.wikipedia.org/wiki/Dragon_(zodiac)) | [Cadmus sows the dragon’s teeth](https://en.wikipedia.org/wiki/Cadmus) | The Dragon stands for power and for making things happen, and from the dragon’s teeth that Cadmus sowed, warriors stood up: the first real version grows from what was planted. |
| 06 | 🐍 [Snake](https://en.wikipedia.org/wiki/Snake_(zodiac)) | [The staff of Asclepius](https://en.wikipedia.org/wiki/Rod_of_Asclepius) | The Snake sheds its old skin, and the snake on the staff of Asclepius still stands for healing: review, mend, and drop what no longer fits. |
| 07 | 🐎 [Horse](https://en.wikipedia.org/wiki/Horse_(zodiac)) | [The first flight of Pegasus](https://en.wikipedia.org/wiki/Pegasus) | The Horse loves to run free, and Pegasus was the horse with wings: the first real flight, with real riders on board. |
| 08 | 🐐 [Goat](https://en.wikipedia.org/wiki/Goat_(zodiac)) | [Amalthea’s horn of plenty](https://en.wikipedia.org/wiki/Amalthea) | The Goat is gentle and at home in a herd, and Amalthea was the goat who fed the young Zeus, whose horn became the horn of plenty: share the work, and there is enough for everyone. |
| 09 | 🐒 [Monkey](https://en.wikipedia.org/wiki/Monkey_(zodiac)) | [The workshop of Daedalus](https://en.wikipedia.org/wiki/Daedalus) | The Monkey is curious and full of tricks, and Daedalus built the labyrinth and the wings: invent freely, but test the wings before anyone flies near the sun. |
| 10 | 🐓 [Rooster](https://en.wikipedia.org/wiki/Rooster_(zodiac)) | [Eos opens the gates of dawn](https://en.wikipedia.org/wiki/Eos) | The Rooster crows at sunrise, and Eos is the goddess of the dawn: announce the day only when it has really come. |
| 11 | 🐕 [Dog](https://en.wikipedia.org/wiki/Dog_(zodiac)) | [Argos waits for Odysseus](https://en.wikipedia.org/wiki/Argos_(dog)) | The Dog stands for loyalty, and Argos waited twenty years for Odysseus and knew him at once: trust is a promise kept for a long time, then checked. |
| 12 | 🐖 [Pig](https://en.wikipedia.org/wiki/Pig_(zodiac)) | [The Calydonian hunt](https://en.wikipedia.org/wiki/Calydonian_boar) | The Pig, and the wild boar in Japan, close the twelve and stand for plenty and generosity, and the hunt for the Calydonian boar brought heroes from all over Greece together: close the cycle together, and share the honour. |

The links to Wikipedia explain the symbols. Its articles are shared under CC BY-SA; this page links to them and copies none of their text.

## The twelve stages

### 01. 🐀 Rat: Identify the opportunity and define the problem

*[The riddle of the Sphinx](https://en.wikipedia.org/wiki/Sphinx).* Name the problem before you try to solve it.

**Why the Rat:** The Rat comes first in the zodiac by being quick and clever, and the Sphinx stops travellers with a riddle: the first stage is about seeing the problem clearly before anyone builds.

- **Phase:** A0, the preparation
- **Status:** verified
- **Goal:** Say in one sentence what the game is: draw two patterns, prophesy whether life goes on, and let Conway’s rules decide.
- **Deliverable:** The idea, written for players (README.md) and in full (docs/MANUAL.md).
- **Owner:** The Founder
- **Depends on:** nothing: it is the first
- **Window:** 12 December 2026
- **Done when:** A stranger can read the first screen of the README and say what the game is.
- **Evidence:** [`README.md`](../../README.md), [`docs/MANUAL.md`](../../docs/MANUAL.md), [`ai/CONVERSATION.md`](../../ai/CONVERSATION.md)

### 02. 🐂 Ox: Build the foundation and set up ownership

*[Jason yokes the bronze bulls](https://en.wikipedia.org/wiki/Jason).* Plough the field first, and agree who holds the yoke.

**Why the Ox:** The Ox, and the water buffalo in Vietnam, stand for strength and patience, and Jason had to yoke the bulls and plough the field before anything else: a foundation is ploughed, not wished for.

- **Phase:** A0, the preparation
- **Status:** verified
- **Goal:** A foundation that needs nobody’s permission: no dependencies, one server, open code, and written rules for who decides what.
- **Deliverable:** The server and its storage, the setup of one VPS for five domains, GOVERNANCE.md, LICENSING.md and the Charter.
- **Owner:** The Founder
- **Depends on:** 01 🐀 Rat
- **Window:** 12 to 14 December 2026
- **Done when:** The whole game runs from a fresh copy of the code with one command, and every role (player, member, senator, Founder) is written down.
- **Evidence:** [`package.json`](../../package.json), [`server/server.js`](../../server/server.js), [`deploy/vps-setup.sh`](../../deploy/vps-setup.sh), [`GOVERNANCE.md`](../../GOVERNANCE.md), [`LICENSING.md`](../../LICENSING.md), [`docs/CHARTER.md`](../../docs/CHARTER.md)
- **Carried to stage 07, not done:** Create the privacy@gameoflife.digital mailbox and read it: the privacy notice already names R.P.T.P and that address. Owner: The Founder.

### 03. 🐅 Tiger: Test the riskiest assumption

*[Heracles and the Nemean lion](https://en.wikipedia.org/wiki/Nemean_lion).* Face the hardest test first.

**Why the Tiger:** The Tiger stands for courage, and the Nemean lion was the first and hardest of the labours of Heracles: face the scariest promise first.

- **Phase:** A0, the preparation
- **Status:** verified
- **Goal:** Prove the riskiest promise: every game is decided fairly, by the server, and anyone can check it afterwards.
- **Deliverable:** Games decided on the server, a fingerprint for each one, a daily Merkle ledger, and tests that try to cheat.
- **Owner:** The coding agent
- **Depends on:** 02 🐂 Ox
- **Window:** 13 to 14 December 2026
- **Done when:** A game cannot be won by sending a made-up result, and the tests show it.
- **Evidence:** [`server/server.js`](../../server/server.js), [`server/dao.js`](../../server/dao.js), [`test/server.test.js`](../../test/server.test.js), [`test/release.test.js`](../../test/release.test.js)

### 04. 🐇 Rabbit: Listen to users and remove friction

*[Ariadne’s thread](https://en.wikipedia.org/wiki/Ariadne).* Make the way through easy to follow.

**Why the Rabbit:** The Rabbit, and the cat in Vietnam, are light on their feet and gentle, and Ariadne’s thread led Theseus out of the maze: make the way in easy for everyone.

- **Phase:** A0, the preparation
- **Status:** verified
- **Goal:** Make the way into a game easy: questions with pictures, four squares for a PIN, and every button explaining itself.
- **Deliverable:** The redesigned way in, the handbook of every button, a path for the keyboard alone, and calm mode.
- **Owner:** The coding agent
- **Depends on:** 03 🐅 Tiger
- **Window:** 13 to 14 December 2026
- **Done when:** Every request the Founder made about the way in is done and written down in the conversation log.
- **Evidence:** [`ai/CONVERSATION.md`](../../ai/CONVERSATION.md), [`public/handbook.js`](../../public/handbook.js), [`docs/HANDBOOK.md`](../../docs/HANDBOOK.md)
- **Carried to stage 07, not done:** Hear real players, not only the Founder: their first words after a game. Owner: The Founder and the coding agent.

### 05. 🐉 Dragon: Build the first convincing version

*[Cadmus sows the dragon’s teeth](https://en.wikipedia.org/wiki/Cadmus).* From what was sown, the first version stands up.

**Why the Dragon:** The Dragon stands for power and for making things happen, and from the dragon’s teeth that Cadmus sowed, warriors stood up: the first real version grows from what was planted.

- **Phase:** A0, the preparation
- **Status:** verified
- **Goal:** A whole game worth showing: play against Beep, grow worlds, the gallery, Pip the Bot, and the small sites around it.
- **Deliverable:** The game for gameoflife.digital, the crossroads for malign.io, Pip’s garden, workshop and shop, the codes and the books’ page.
- **Owner:** The coding agent
- **Depends on:** 04 🐇 Rabbit
- **Window:** 12 to 14 December 2026
- **Done when:** A whole game can be played on a phone, from the first screen to the shared result, with no help.
- **Evidence:** [`public/app.js`](../../public/app.js), [`crossroads/index.html`](../../crossroads/index.html), [`playground/kids.html`](../../playground/kids.html), [`playground/teens.html`](../../playground/teens.html), [`playground/shop.html`](../../playground/shop.html), [`public/books.html`](../../public/books.html)

### 06. 🐍 Snake: Review what is not working and simplify

*[The staff of Asclepius](https://en.wikipedia.org/wiki/Rod_of_Asclepius).* Heal what hurts, and shed the skin that no longer fits.

**Why the Snake:** The Snake sheds its old skin, and the snake on the staff of Asclepius still stands for healing: review, mend, and drop what no longer fits.

- **Phase:** A0, the preparation
- **Status:** in progress (Pip is here)
- **Goal:** Get ready for strangers: an outside review of the server with every finding fixed and tested, strict types, and adults only.
- **Deliverable:** The security review and its fixes, strict TypeScript over all the code, the release hardening, and the feature freeze.
- **Owner:** The coding agent
- **Depends on:** 05 🐉 Dragon
- **Window:** 14 to 22 December 2026; the feature freeze on 22 December *(provisional)*
- **Done when:** No security item marked “before launch” is open, the type check shows 0 errors, and every test passes.
- **Evidence:** [`ai/SECURITY.md`](../../ai/SECURITY.md), [`test/release.test.js`](../../test/release.test.js), [`tsconfig.json`](../../tsconfig.json)
- **Carried to stage 08, not done:** Move the signed-books ledger to a folder only root can write, and add it to the backups (security item 12). Needed before the first signed book, not before the launch. Owner: The coding agent.

### 07. 🐎 Horse: Run a pilot and gather feedback

*[The first flight of Pegasus](https://en.wikipedia.org/wiki/Pegasus).* Take off for real, and learn from the wind.

**Why the Horse:** The Horse loves to run free, and Pegasus was the horse with wings: the first real flight, with real riders on board.

- **Phase:** Alpha, versions 0.1 and 0.2
- **Status:** blocked
- **Goal:** Go live on Christmas Day: the five sites open to everyone, and the first real players heard.
- **Deliverable:** Alpha 0.1 live on 25 December 2026. Alpha 0.2 in January 2027, with what the first players asked for.
- **Owner:** The Founder (domains, server, keys) and the coding agents (fixes)
- **Depends on:** 06 🐍 Snake
- **Waits for:** the registration of gameoflife.digital; the five domains pointing at the VPS; the VPS set up with its one command; the sign-in, bot-check and Pip the Bot keys on the server; the privacy@gameoflife.digital mailbox that the privacy notice names; GitHub Discussions with an Ideas category
- **Window:** Alpha 0.1 on 25 December 2026; Alpha 0.2 in January 2027 (proposed); to the end of the Year of the Fire Horse, 5 February 2027
- **Done when:** The five domains open over HTTPS, a game is played and shared from a phone on mobile data, and the first players’ feedback is written down and answered in 0.2.
- **Evidence:** [`deploy/HOSTINGER.md`](../../deploy/HOSTINGER.md), [`ai/HANDOVER.md`](../../ai/HANDOVER.md)

### 08. 🐐 Goat: Refine the work with contributors

*[Amalthea’s horn of plenty](https://en.wikipedia.org/wiki/Amalthea).* Many hands, and more than enough for everyone.

**Why the Goat:** The Goat is gentle and at home in a herd, and Amalthea was the goat who fed the young Zeus, whose horn became the horn of plenty: share the work, and there is enough for everyone.

- **Phase:** Alpha, version 0.3
- **Status:** proposed
- **Goal:** The official Alpha: the first step onto the main Cosmos chain, and the first contributors.
- **Deliverable:** Alpha 0.3, after the Lunar New Year: each day’s fingerprint written on the Cosmos Hub, and nothing more. The Founder decided this on 15 December 2026: the official Alpha includes the day fingerprints only, and creates nothing of value. Contributors are invited to translate, vote in polls and bring ideas.
- **Owner:** The Founder and the coding agents
- **Depends on:** 07 🐎 Horse
- **Waits for:** a little ATOM in the operator’s wallet to pay the fees; a written check that writing fingerprints creates nothing of value
- **Window:** From the Lunar New Year on 6 February 2027, the start of the Year of the Fire Goat, to 24 April 2027 *(provisional)*
- **Done when:** Seven days in a row are written on the main chain and anyone can check them against the ledger, and the first outside contribution is merged.
- **Evidence:** [`server/chain.js`](../../server/chain.js), [`docs/CHAIN.md`](../../docs/CHAIN.md)

### 09. 🐒 Monkey: Experiment and solve the remaining problems

*[The workshop of Daedalus](https://en.wikipedia.org/wiki/Daedalus).* Invent, test the wings, and keep away from the sun.

**Why the Monkey:** The Monkey is curious and full of tricks, and Daedalus built the labyrinth and the wings: invent freely, but test the wings before anyone flies near the sun.

- **Phase:** Beta, versions 0.4, 0.5 and 0.6
- **Status:** proposed
- **Goal:** The Beta: everything the Charter describes, tried on a testnet with pretend coins for at least three months.
- **Deliverable:** 0.4: the DAO’s members and votes, and the founding term begins on 25 April 2027. 0.5: worlds as growing NFTs, and juries for their facts. 0.6: the dukát and four validators on the project’s own test chain.
- **Owner:** The Founder and the coding agents
- **Depends on:** 08 🐐 Goat
- **Waits for:** four members willing to run validators on separate machines; public randomness for drawing lots that no validator can steer
- **Window:** From 25 April 2027, when the founding term begins, to the end of 2028: at least three months, and the time the community needs to grow *(provisional)*
- **Done when:** Three months on the testnet with no lost vote, no wrong count and no unfixed security finding.
- **Evidence:** [`docs/CHARTER.md`](../../docs/CHARTER.md), [`docs/CHAIN.md`](../../docs/CHAIN.md), [`public/governance.js`](../../public/governance.js), [`public/consensus.js`](../../public/consensus.js), [`public/economy.js`](../../public/economy.js)

### 10. 🐓 Rooster: Prepare the documentation and the release

*[Eos opens the gates of dawn](https://en.wikipedia.org/wiki/Eos).* Announce the day only when it is ready.

**Why the Rooster:** The Rooster crows at sunrise, and Eos is the goddess of the dawn: announce the day only when it has really come.

- **Phase:** Gamma, versions 0.7 and 0.8
- **Status:** proposed
- **Goal:** The Gamma: careful testing in public, with the papers the law asks for.
- **Deliverable:** 0.7: the new epoch’s genesis rehearsed in public; the new epoch carries the founding term over and does not restart it. 0.8: legal advice and, before anything has value, the white paper that MiCA asks for; an outside audit of the contracts; the manuals in every language.
- **Owner:** The Founder and the coding agents
- **Depends on:** 09 🐒 Monkey
- **Waits for:** legal advice on MiCA; an outside audit
- **Window:** From January 2029 to 25 December 2029 *(provisional)*
- **Done when:** A lawyer has signed off, the audit has nothing open, and every page exists in all 35 languages.
- **Evidence:** [`docs/CHAIN.md`](../../docs/CHAIN.md), [`ai/RULES.md`](../../ai/RULES.md)

### 11. 🐕 Dog: Check trust, safety and readiness

*[Argos waits for Odysseus](https://en.wikipedia.org/wiki/Argos_(dog)).* Loyalty is a promise kept for a long time.

**Why the Dog:** The Dog stands for loyalty, and Argos waited twenty years for Odysseus and knew him at once: trust is a promise kept for a long time, then checked.

- **Phase:** Gamma, version 0.9
- **Status:** proposed
- **Goal:** The formal readiness check: every promise of the Charter tested in public, and the first Senate elected.
- **Deliverable:** A public report on each promise in Part I of the Charter, an independent safety review, and the first Senate election in the founding term’s last 120 days, voted by the Assembly.
- **Owner:** The Founder and the coding agents
- **Depends on:** 10 🐓 Rooster
- **Waits for:** enough members to stand for the Senate’s seats
- **Window:** The founding term’s last 120 days, 26 December 2029 to 24 April 2030: nominations open on 26 December 2029, and the vote and any runoffs end by 24 March 2030
- **Done when:** Every promise in Part I has a public check that passes, and each of the 27 seats has had its election (a seat nobody stands for stays empty, as the Charter says).
- **Evidence:** [`docs/CHARTER.md`](../../docs/CHARTER.md), [`public/governance.js`](../../public/governance.js)

### 12. 🐖 Pig: Close the cycle, thank the contributors, and give the next cycle a starting point

*[The Calydonian hunt](https://en.wikipedia.org/wiki/Calydonian_boar).* All the heroes together, and the honour shared.

**Why the Pig:** The Pig, and the wild boar in Japan, close the twelve and stand for plenty and generosity, and the hunt for the Calydonian boar brought heroes from all over Greece together: close the cycle together, and share the honour.

- **Phase:** Omega, version 1.0
- **Status:** proposed
- **Goal:** The Omega: the founding term ends, the control seat passes to the DAO, and everyone who helped is thanked.
- **Deliverable:** The admin key handed to the DAO’s own contract, the elected Senate seated, honours for contributors, and the next cycle’s stage 01 written down with an owner. The final goal it hands on: Pip’s own voice. Pip the chatbot speaks through ChatGPT for now; the next cycle trains an open model of his own on the DAO’s hosting nodes, if the Assembly decides so.
- **Owner:** The Founder, then the Senate
- **Depends on:** 11 🐕 Dog
- **Window:** 25 April 2030, the end of the founding term, in the Year of the Metal Dog
- **Done when:** The Founder holds no key that governs anything, every open item is carried into the next cycle with an owner and a next step, and the next cycle has its stage 01.
- **Evidence:** [`docs/CHARTER.md`](../../docs/CHARTER.md), [`public/governance.js`](../../public/governance.js)
- **Carried to the next cycle’s stage 01, not done:** Pip’s own voice: an open language model of his own, trained on the DAO’s hosting nodes, decided by the Assembly. The final goal of Pip the chatbot. Owner: The Founder, then the Senate.

## Labels never move the work

The animals are labels. Stage IDs 01 to 12 never change, and a stage can show the animal of another tradition without anything else changing. The presets, Chinese (the default), Vietnamese and Japanese, are described in [ZODIAC_PRESETS.md](ZODIAC_PRESETS.md).

## The calendar, for reference

Cultural reference points, not deadlines and not predictions. The zodiac year changes at the [Lunar New Year](https://en.wikipedia.org/wiki/Lunar_New_Year), not on 1 January, and the animals with their elements make a [sixty-year cycle](https://en.wikipedia.org/wiki/Sexagenary_cycle).

| Year | From | To | Why it is here |
|---|---|---|---|
| Fire Horse | 17 February 2026 | 5 February 2027 | Alpha 0.1 goes live in its last weeks, and opens stage 07, the Horse. |
| Fire Goat | 6 February 2027 |  | The official Alpha opens stage 08, the Goat: the stage of working with others. The founding term begins in this year, on 25 April 2027. |
| Metal Dog | 3 February 2030 | 22 January 2031 | The handover is planned in this year, on 25 April 2030: the founding term ends, and so does the whole journey, stage 01 to stage 12. |
| Metal Pig | 23 January 2031 |  | The last of the twelve animals: the twelve-year round that began with the Metal Rat in 2020 closes with it. |
| Fire Dog | 2066 |  | The same animal and the same element come back only every 60 years. |

## Sources

- [Hong Kong Observatory: Gregorian-Lunar calendar conversion table of 2027 (Ding-wei, year of the Goat)](https://www.hko.gov.hk/en/gts/time/calendar/text/files/T2027e.txt)
- [The Met: Celebrating the Year of the Dog](https://www.metmuseum.org/exhibitions/listings/2018/year-of-dog)
- [V&A: The lunar zodiac](https://www.vam.ac.uk/articles/the-lunar-zodiac)
- [Kyoto National Museum: Boars Galore, celebrating the Year of the Wild Boar](https://www.kyohaku.go.jp/old/eng/project/inosisi_2018.html)
- [USC Digital Folklore Archives: Wear red during your zodiac year](https://folklore.usc.edu/wear-red-during-your-zodiac-year/)

R.P.T.P 🙏❤️
