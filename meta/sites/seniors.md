# Seniors: an audience without its own site

> **Record.** Since 23 December 2026 seniors are no longer an age of their own: the ages are kids, teens and adults. Saved players and old addresses carry on as adults. *Bigger and slower* stays in Settings for anyone. The rest of this page is from 15 December.

*Last updated: 15 December 2026, afternoon (after the ToPublish work). Paths in backticks are paths in theRaven-cod3X/mgmt--the-kids-3.*

**Readiness today: 6 / 10** (4 in the morning; slow play and large text are built as *Bigger and slower*). Criteria for 10 are in [READINESS.md](../analysis/READINESS.md).

## Who they are

The seniors’ path on Mars gives older adults more time to play. To make the game easier to use, test these options with older players.

- Offer large tap targets on phones and tablets.
- Use clear language, large text and a calm pace.
- Let visitors play without signing in or connecting a wallet.
- Make it easy to pause and resume a puzzle.

These are design proposals. User research is still needed.

## Where they go today

| Step | What happens | Fit for seniors |
| --- | --- | --- |
| Mars | A *Seniors* path, pale lilac, "With time to play". | Good: they are named and welcomed. |
| Landing | The path opens **gameoflife.digital/?slow=1**: *Bigger and slower* switches on and is kept on the device; the address forgets `?slow=1` once it is kept. | Better: bigger words, squares and buttons, worlds two and a half times slower, calm mode. Still no greeting of its own. |
| First visit | Credits, a spaceship, drifting sentences in many languages, then a language list. | Calm mode is on with *Bigger and slower*, so nothing moves by itself; still a lot to read. |
| Making a player | Ten questions, one a screen, with picture cards. Digits drawn with seven bars a square, typed twice for the PIN. | The pictures help. A four-digit PIN takes about 20 bar taps, and it is drawn twice: slow and fiddly for shaky hands. Check that a plain number pad is easy to reach. |
| Playing | Draw on small boards, wake them up, prophesy, watch. | The idea suits patient players. Small cells on an 8 by 8 board are fine; the bottom bar's labels are measured to fit. |
| Pip's words | The age group **65+** gets its own gentler lines (`public/pip-lines.js`), and the AI writes in a tone for the age group. | Good, already built. |
| Sharing | Only with a Google account. | A barrier for some; playing on the device needs nothing. |
| Help | Hold any button for a note; the **?** tour; the little book. | Good; the tour and the book are being translated (in progress, merged before the commit). |

## Current state

- **Bigger and slower: verified.** One switch in Settings, or the Seniors path's `?slow=1`: bigger words, squares and buttons, worlds two and a half times slower, calm mode, kept on the device (`public/app.js`, `public/styles.css` under `html.slow`; the path in `test/playground.test.js`). Checked in Chromium on a phone and a desktop size; no older person has tried it yet.
- Keyboard and screen-reader play of the rounds and questions is built (accessibility 7 / 10); no real screen reader has been tried.
- No greeting of its own, no simpler first visit, no plain number pad.

**In progress:** the translation pass of the tips, the tour and the little book, merged before the commit.

## What 10 / 10 looks like

| Step | Owner | Adds |
| --- | --- | --- |
| Slow play: a calmer speed for hints and the big board, chosen once and remembered on the device | Coding agents (verified, 15 Dec: *Bigger and slower*) | 4 to 5 |
| Larger text and bigger targets, one switch in the settings | Coding agents (verified, 15 Dec: the same switch) | 5 to 6 |
| A seniors' welcome: the Seniors path already opens the game with calm mode on (`?slow=1`); a short, calm greeting of its own is still to come (nothing about the person kept or sent) | Coding agents (greeting proposed) | 6 to 7 |
| A plain number pad beside the seven-bar digits, for the birth year and the PIN | Coding agents, pending approval to offer both input methods | 7 to 8 |
| Translations of the tips, the tour and the little book | Coding agents, then translators (next) | 8 to 9 |
| Tried by three to five older adults on their own tablets and phones, and fixed after | Founder (owner-only: people and devices), then coding agents | 9 to 10 |
| A one-page large-print guide to print and keep by the tablet | Coding agents (proposed) | Confidence away from the screen |

Hard limits that stay: no extra data about older players (only the age band they already give), no pressure to sign in, no crypto unless they choose it after the quiz.

R.P.T.P 🙏❤️
