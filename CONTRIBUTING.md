# Help shape the game

Welcome! 👋 This game belongs to everyone who plays it. You do not need to know how to code to help. Pick the path that fits you.

## 🧒 If you are young (or new to all of this)
- **Play, then tell us what you felt.** Was something confusing? Too easy? Lovely? Say it in **Discussions → Q&A**, in your own words.
- **Vote in the polls** (Discussions → Polls). Every vote counts the same.
- **Share a world you made** in Discussions → Show and tell (a screenshot of your mosaic).
- If you are under 13, ask a grown-up to post for you: GitHub accounts are for 13 and over.
- **Never post your real name, school, address, phone, photos or passwords.** Not even in a screenshot. Your nickname is enough.

## 🙂 If you like helping but do not code
- **Found a bug?** Open an issue with the *Something is broken* form. Say what you did, what you expected and what happened.
- **Have an idea?** Start in Discussions → Ideas. Ideas that many people like become a poll, and then an issue.
- **Speak a language?** The game speaks 35. None were written by native speakers. Open a *Translation fix* issue with the sentence and a better version. Missing sentences are listed by `node scripts/untranslated.mjs`.
- **Use a screen reader or a keyboard only?** Tell us where you get stuck: that is one of the most valuable reports we can get.

## 🤓 If you code
- No dependencies, no build step: `git clone`, then `npm start` (Node 22.13+), open <http://localhost:8080>. `npm test` must stay green.
- Read `docs/MANUAL.md` (sections 6 to 9) and `ai/ARCHITECTURE.md` for the map, and `ai/RULES.md` for the rules that never change (privacy, children, crypto, colours).
- Small pull requests, one thing each, with a test when you change rules, the API or anything about security. Change what is stored? Update docs/MANUAL.md section 5 in the same pull request: players are promised exactly what is written there.
- `public/nickname.js` and its test list rude words on purpose (the nickname filter); do not open them with small children.
- Look for `good first issue`, `help wanted`, `translation`, `accessibility`.
- Run the [publication checks](docs/IDENTITY.md) locally before sharing anything. Use a project-only identity, a GitHub no-reply address and UTC dates. Review the raw Markdown for hidden attribution, private comments and session links. Keep automated public PR creation off.
- Security problems go **privately** to the maintainers: see `SECURITY.md`. Never in a public issue.

## How decisions are made
Questions, polls and flagged issues: see [GOVERNANCE.md](GOVERNANCE.md).

## The licence
By contributing you agree that your work is offered under the project's **AI GPL** draft ([LICENSING.md](LICENSING.md)): anyone may use it under any OSI-approved open-source licence, and the AGPL-3.0 applies when none is named.

## Be kind
Everyone here follows the [Code of Conduct](CODE_OF_CONDUCT.md). Short version: be kind, be patient, keep kids safe.
