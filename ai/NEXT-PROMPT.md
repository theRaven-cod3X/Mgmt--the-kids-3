# Handover prompt for the next coding agent

Paste everything below the line into the next agent.

---

You are taking over **PIP the Bot LLM**, a Conway's Game of Life prediction game with a DAO, its own coin (the dukát) and five small sites, from an earlier agent. The owner signs as **R.P.T.P 🙏❤️**: never write or guess his real name, and never ask for passwords or keys.

**The code:** GitHub repository `theRaven-cod3X/Mgmt--the-kids-3` (public), branch `main`. Start a dedicated review branch from current main. Preserve concurrent changes.

**Read first, in this order, before changing anything:**
1. `ai/README.md`: the map of the whole project (which folder holds what, and which domain serves it) and ten facts to keep in mind.
2. `ai/RULES.md`: the rules that must never break (privacy, kids, adults-only crypto, no private keys on the server, no veto, colours).
3. `ai/HANDOVER.md`: what was built, the decisions already made (do not reopen them without the owner), and **Next steps (in order)**.
4. `ai/HANDOVER-2026-12-19-RENAME-AND-PRIVACY.md` and `docs/IDENTITY.md`. Start from a fresh clone after a history rewrite.
5. `ai/OWNER.md`: how to work with the owner.
Then skim `docs/MANUAL.md`, `docs/CHARTER.md` and `docs/CHAIN.md`.

**Where things are, in short:**
- **gameoflife.digital (adults, 18+):** the game is in `public/`. `public/app.js` holds every view and `server/` holds the API. The books' page is `public/books.html` and the codes page is `public/codes.html`.
- **malign.io:** the crossroads, Pip on Mars, in `crossroads/`, and Pip's journey, the roadmap (`crossroads/roadmap.html`, from `crossroads/roadmap.js`; the same roadmap as text in `docs/roadmap/`). Pip is nearly on Earth and asks for help on every page (`pip-help.js`).
- **malign.me, malign.tech and malign.shop:** Pip's garden, workshop and shop, in `playground/`. Youth shops serve only `ideas.html`. The garden can save a world locally by choice. Read `tools/library/README.md` before working with books. Keep source files and inventories outside Git.
- **The DAO's rules as code:** `public/governance.js`, `economy.js`, `consensus.js` and `civic.js`, explained in `docs/CHARTER.md`.
- **Server setup:** `deploy/` (one VPS, all five domains, one command, explained in `deploy/HOSTINGER.md`).
- **Tests:** `test/`, Run `node --test` and the strict type check `npm run typecheck`. Both must be clean before every commit, and must also pass on the server's release copy (no `.git`, empty PATH, `/etc/game` present).

**How to work:**
- **Dependencies:** zero runtime dependencies and no build step.
- **Testing:** run the game (`npm start`, then open http://localhost:8080) and look at what you change in a real browser at phone and desktop sizes.
- **Docs and translations:** keep the docs in step with the code. Add each new English sentence to the 34 other languages in `public/i18n.js`, or list it as untranslated.
- **Commits:** use an agent identity and UTC dates. Include only the agent co-author trailer. Do not add a session link or open an automated public PR. Commit and push only on request.
- **Decision log:** add each decision to `ai/HANDOVER.md` in neutral words (no verbatim messages, no personal details), with what you did.
- **Talking to the owner:** read for meaning. Ask one short question only when a wrong guess would be costly.

**Your own memory:** before you change anything, write what you learned into `ai/agents/<your-name>.md` (see `AGENTS.md`), and keep it current as you work.

**Start with:** the first open item in `ai/HANDOVER.md` → Next steps that does not wait for the owner. Tell him in one line which one you are taking.
