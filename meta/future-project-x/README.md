# Worries and future promises

The coordinator's list: every worry raised to the owner, and every promise made for later, in one place. Each line
names who it waits for. When one is settled, move it to *Settled* with the date; never delete it.
This file is in `meta/future-project-x/` in every repository of the project.

Last updated: 15 December 2026.

## Worries

### Launch (Alpha 0.1, 25 December 2026)
- **gameoflife.digital registration and DNS.** Not finished; the five domains (and `forum.`, `wiki.`) must point at the VPS. *Owner.*
- **The privacy notice names no contact.** The GDPR (Art. 13) asks for one before personal data is processed. It must also name the processors: Google (sign-in), Cloudflare (Turnstile), OpenAI (Pip's replies, with a data processing agreement and standard contractual clauses), the forum's e-mail provider; and say the forum keeps members' network addresses. *Owner.*
- **GitHub Discussions is off.** Pip's shop sends grown-ups to its Ideas corner. *Owner.*
- **Nothing has run on the real server yet.** The game's setup, and the forum and wiki setup, were tested only here, without Docker, Caddy or the internet. *Owner, with a coding agent, on the first run.*
- **Never tested for real:** a real phone, a real screen reader, Google sign-in and Turnstile switched on, OpenAI with a real key. *Owner and coding agents.*
- **The DSA report button** for public drawings and nicknames in the game's gallery is missing. *Coding agents.*
- **Accessibility (EAA):** keyboard and screen-reader play is weak. *Coding agents.*

### The community (forum.gameoflife.digital, wiki.gameoflife.digital)
- **Memory:** Discourse needs about 2 GB on top of the game; plan a VPS with at least 4 GB and a swap file. *Owner.*
- **E-mail:** Discourse cannot work without an SMTP account; sign the provider's data processing agreement. *Owner.*
- **First run risks:** the wiki's Content-Security-Policy may break its scripts; the forum's settings and theme step only warns if it fails. Check both on the first real run. *Coding agents.*
- **Dead links until the forum exists:** the community pages and the game's Community card link to the forum and wiki from the next deploy on. Run `deploy/community-setup.sh` right after, or set `COMMUNITY_OPEN = false` until then. *Owner.*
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

### Readings to confirm
- **The wolf:** "a wolf constructed from IPR" was read as a wolf drawn in the game's own cells, an original drawing that is his own IP. *Owner.*
- **"As much metadata as humanly possible"** was read as everything measurable about worlds and as little as possible about people, as EU law asks. *Owner.*
- **"beta 0-6"** was read as Beta 0.4 to 0.6, and "AO" as A0, the DAO's preparation. *Owner.*
- **The end dates of stages 09 and 10** (Beta to the end of 2028, Gamma in 2029) are proposals. *Owner.*

### Smaller
- **Translations:** about 200 sentences are English only (heroes, shop, playground, books, roadmap, help card, world facts, community); `node scripts/untranslated.mjs` lists the game's. *Translators.*
- **The slow-site browser check** of the crossroads needs a look by hand (its test browser closes); it passes that way. *Coding agents.*
- **The calendar** lists no Earth Monkey (2028) or Earth Rooster (2029) dates: no checked source yet. *Coding agents.*

## Future promises
- **25 April 2027:** the founding term begins, on the testnet.
- **26 December 2029 to 24 April 2030:** the readiness check of every promise of the Charter, and the first Senate election.
- **25 April 2030, the Year of the Metal Dog:** the handover. The control seat passes to the DAO; the Founder holds no key that governs anything; contributors are thanked; the next cycle gets its stage 01.
- **The books:** Gaia's book and Tayo's book get their text when the owner sends it; the 99 signed copies are signed by him only, offline.
- **The project's book** as one PDF, rebuilt from `docs/` whenever they change (asked, not built).
- **Sign-in with Facebook and X** when the owner registers those apps.
- **The Raven's next round** (`brand/raven/NOTES.md`).

## Settled
- 15 Dec 2026: the handover date (25 April 2030), the official Alpha's scope (day fingerprints only), the owners of stages 08–11 (the Founder and the coding agents), the community software (Discourse and MediaWiki, at forum. and wiki.gameoflife.digital).

RTPP 🙏❤️
