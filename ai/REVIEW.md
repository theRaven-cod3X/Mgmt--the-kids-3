# The ChatGPT review: from 7/10 to 10/10

**Today: 7 / 10.** The goal of the next review is **10 / 10 within the current scope**: finish and harden what exists. **No new features**, no new pages, no new dependencies, no change to the rules in [RULES.md](RULES.md).

Work in this order. Do not start a later area until the earlier one meets its "10 means" list.

Before the review steps, do the owner's first prompt: [FIRST-PROMPT.md](FIRST-PROMPT.md).

## 1. Translations (6 → 10)
10 means:
- Every visible string goes through `t()` (or `plain()` for legal text) and has an entry in all 34 languages in `public/i18n.js`. Today English remains in: the help tour (`runTour` in `app.js`), button tips (`HUD_TIPS`), the little book (`public/book.js`, rendered with `plain()`), Pip's own chat answers and inbox notes (`public/pip-chat.js`, `pipNotes()`), Pip the Bot's look descriptions (`pipLook()`), and longer sentences for teams, growing worlds and the chain, and the new PIN, bot-check and Google sign-in screens (`human()`, `pin()`, `unlock()`, `googleOption()` in `app.js`).
- A script or test lists any key missing in any language and fails on it (keys are the English sentences; placeholders like `{n}` must survive). The listing half exists: `node scripts/untranslated.mjs` (on 15 Dec 332 sentences were waiting; they are being translated into all 34 languages and merged before the commit); `node scripts/untranslated.mjs cs` shows one language. `scripts/` is not shipped, so it adds nothing to the game.
- Placeholders, plurals and right-to-left text (ar, he, fa, ur) render correctly; nothing overflows the footer arrows or buttons in long languages (de, fi, hu).
- Translations marked for native-speaker review where unsure; never machine-translate legal text without saying so.

## 2. Accessibility (7 → 10)
On 15 Dec keyboard play of every board, the polite live region and *Bigger and slower* were built (score 5 → 7); what is left is a real screen-reader pass, contrast and targets.

10 means WCAG 2.1 AA, which the European Accessibility Act expects:
- The game is playable by keyboard alone: small DOM boards (8×8, 16×16) get arrow-key movement and Space to toggle, like the big canvas boards (`zoomboard.js`); focus moves sensibly after every action and never gets lost on re-render.
- Screen readers: the board announces changes (generation, living cells, the result); every button has a name; the chat list is a live region; dialogs (settings, chat, tour) trap and return focus.
- Contrast ≥ 4.5:1 for text in day and night themes (check the orange arrow label, chips, small text); touch targets ≥ 44×44 px; `prefers-reduced-motion` respected everywhere (rainbow Pip, background soup, intro).
- Fix the docs/MANUAL.md "Known gaps" lines about accessibility once done.

## 3. Security (7 → 10)
10 means every open item in [SECURITY.md](SECURITY.md) is closed or written down as an accepted risk by the owner:
- Store a hash of the player tag for erasure, not the raw tag; keep the raw tag on the device only.
- Shared games: drop the unproven wallet address or require a signature.
- A per-visitor daily limit for Pip the Bot's chat.
- ~~A report button for gallery games and public names, and an admin removal endpoint (DSA), with tests.~~ Done on 15 Dec (`test/reports.test.js`); the statement of reasons to the maker (Art. 17) is still open.
- Run the security tests and add a test for each fix.

## Then the rest (to bring every area to 10)
- **Privacy and EU law:** the privacy-notice contact is in (15 Dec: R.P.T.P and privacy@gameoflife.digital, the owner's choice; never his personal name), with every processor named. Left: the owner creates the mailbox and accepts OpenAI's DPA/SCCs before setting the key; the DSA statement of reasons (Art. 17).
- **Backend and blockchain:** first real runs (Firebase project, Cosmos testnet, OpenAI) with the owner's keys; fix what they show.
- **Mobile and app:** run `.github/workflows/android.yml`, fix the build, add signing secrets with the owner.
- **UX:** tidy what testing with real players reveals; keep the green / orange / red language.

## How to report back
Update the scorecard in [HANDOVER.md](HANDOVER.md) with a one-line reason per area, keep `npm test` green, and say plainly what was not tested.
