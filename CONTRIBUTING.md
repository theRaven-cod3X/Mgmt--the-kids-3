# Help shape the game

Welcome! 👋 This game belongs to everyone who plays it. You do not need to know how to code to help. Pick the path that fits you.

## Garden and workshop

Under 18? Try a puzzle in the [garden or workshop](README.md#-pips-places-on-earth). Draw where you expected a button to be. See if someone beside you can find it. The talk corners have questions you can choose without typing. Leave names, photos and screenshots off the internet. There is no need to create an account or post for someone else.

## Adults

To practise, [follow the example in the music room](https://github.com/theRaven-cod3X/The-forum/blob/main/COMMUNITY.md#from-the-music-room-to-a-useful-answer). It starts with a caption someone missed. Try describing the problem in one sentence, using a fictional example. Keep any reports free of player names, account details and private conversations.

Use the following options where the GitHub features are available.

- **Found a bug?** Open an issue with the *Something is broken* form. Say what you did, what you expected and what happened.
- **Have an idea?** Start in Discussions → Ideas. Ideas that many people like become a poll, and then an issue.
- **Speak a language?** The game speaks 35. Open a *Translation fix* issue with the sentence and a better version. Missing sentences are listed by `node scripts/untranslated.mjs`.
- **Use a screen reader or a keyboard only?** Tell us where you get stuck: that is one of the most valuable reports we can get.

## 🤓 Adult developers
- The game runs directly on Node 22.13+ with no runtime dependencies. Run `npm start`, open <http://localhost:8080> and check `npm test`.
- For layout changes, use literal `tw:` utilities in the HTML and JavaScript. After changing classes, install the development packages with `npm install --no-package-lock`, run `npm run layout` and commit the updated stylesheets. `npm run layout -- --check` checks for drift. The checked-in CSS keeps offline play independent of Tailwind and preserves the existing typography and colours.
- Edit the shared adult navigation in `scripts/site-menu.mjs` and `scripts/site-menu.css`. Refresh the static pages with `node scripts/community-demo.mjs`, `node scripts/raven.mjs` and then `npm run layout`. Keep the `<!-- pip-sites -->` markers in the hand-written HTML. The younger Raven editions have separate links in `scripts/raven.mjs`.
- Read `docs/MANUAL.md` (sections 6 to 9) and `ai/ARCHITECTURE.md` for the map, and `ai/RULES.md` for the rules that never change (privacy, children, crypto, colours).
- Small pull requests, one thing each, with a test when you change rules, the API or anything about security. Change what is stored? Update docs/MANUAL.md section 5 in the same pull request: players are promised exactly what is written there.
- `public/nickname.js` and its test list rude words on purpose (the nickname filter); do not open them with small children.
- Look for `good first issue`, `help wanted`, `translation`, `accessibility`.
- Run the [publication checks](docs/IDENTITY.md) locally before sharing anything. Use a project-only identity, a GitHub no-reply address and UTC dates. Review the raw Markdown for hidden attribution, private comments and session links. Keep automated public PR creation off.
- Security problems go **privately** to the maintainers: see `SECURITY.md`. Never in a public issue.

## How decisions are made

[Follow the decision process](GOVERNANCE.md) · [Check the game rules](docs/README.md) · [Back to Pip](README.md#-help-pip)

## The licence
By contributing you agree that your work is offered under the project's **AI GPL** draft ([LICENSING.md](LICENSING.md)): anyone may use it under any OSI-approved open-source licence, and the AGPL-3.0 applies when none is named.

## Be kind
Everyone here follows the [Code of Conduct](CODE_OF_CONDUCT.md). Short version: be kind, be patient, keep kids safe.
