# malign.me: Pip's garden (kids)

*Last updated: 15 December 2026, afternoon (after the ToPublish work). Paths in backticks are paths in theRaven-cod3X/mgmt--the-kids-3.*

**Readiness today: 7 / 10 for safety, 7 / 10 for fun** (fun was 5 in the morning; the animal seeds and the sticker sheet are built). Criteria for 10 are in [READINESS.md](../analysis/READINESS.md).

## Who it is for

Children under 13, often with a parent beside them. It is the place for kids in the story: Pip's garden on Earth. It never links to the adults' game or the roadmap.

## The pages

| Page | File | What it does |
| --- | --- | --- |
| **Pip's garden** | `playground/kids.html`, `kids.js`, `life-toy.js`, `animals.js` | An 8 by 8 board. Tap squares to plant seeds, press *Play* and watch them grow by the rules of Life. Four big buttons: *Play*, *One step*, *Surprise me*, *Start again*. **Animal seeds:** the twelve animals of the zodiac drawn in cells, this year's animal first and starred; plant one and watch what the rules make of it. **The garden's stickers:** every animal that grows puts its sticker on the sheet, and all twelve make *What a garden!*; the sheet lasts until the page is closed, and the page says so. **Save a picture of my garden** draws the board and the sheet on the device. The rules in three short lines, the season line, and Pip saying what he sees, only when something changes (so a screen reader is not flooded). |
| **Pip needs help** | `playground/pip-help.js` | Pip in the corner, nearly on Earth. Tapping him lists only Pip's own places: the garden, the idea box, the workshop. Always has *Not now*. |
| **Community** | `playground/community.html` | Kids are told the garden, workshop and idea box are theirs; the grown-ups' doors (forum and wiki) open only after a guardian's question. |
| **The map of Pip's places** | (footer of each page) | Mars, Garden, Workshop, Shop, Community. |

## The user journey

1. A child (or a parent) picks *Kids* on Mars; Pip flies to the garden.
2. The child plants an animal seed or taps squares, presses *Play*, watches, presses *Surprise me*; a grown animal's sticker lands on the sheet.
3. Pip reacts: *Watch them grow!*, *The garden is empty now. Plant some more seeds!*
4. The map leads on to the workshop or the shop's idea box.

## Current state

**Safety (7):**
- Keeps nothing and sends nothing: no storage, no cookies, no forms, no network calls, nothing loaded from elsewhere. The server also forbids sending (`connect-src 'none'`). `test/playground.test.js` checks it.
- The rules are the game's own, tested square by square against `public/life.js`.
- Never links to the adults' game. The Community page's adult doors sit behind a guardian's question; that is a speed bump for small children, not age verification.
- Not yet checked on a real phone or tablet, or with a real screen reader.

**Fun (7):**
- A small goal that finishes on the page: twelve animal seeds and a sticker sheet to fill, this year's animal first (`playground/animals.js`, `playground/kids.js`, `test/places.test.js`). Nothing is counted or kept, and nothing asks the child to come back.
- Something to take away: a picture of the garden and its stickers, made on the device.
- The season line: a seasonal touch on every page.
- English only, which shuts out most children in Europe; Pip's places have no translation system yet.
- No sound.

**Built on 15 December, verified:** the animal seeds, the garden's sticker sheet, the picture of the garden, the season line, *opening soon* behind the Community page's guardian's question.

## What is left

| Step | Owner | Adds |
| --- | --- | --- |
| Point malign.me and www at the VPS | Founder (owner-only: DNS) | Live |
| Zodiac stickers and small goals that finish on the page and are forgotten | Coding agents (verified, 15 Dec) | A reason to play a little longer; fun 5 to 7 |
| A translation system for Pip's places, then the garden in the 34 game languages, in very simple words | Coding agents, then native speakers | Reaches children who do not read English; fun 7 to 8 |
| A paper version: print-and-play quests (the README already has some) | Coding agents (proposed) | Play away from the screen, as the README promises |
| Optional soft sound on a tap, off by default | Coding agents (proposed) | Feel for small hands |
| Try it on a real tablet with a child and a parent | Founder (owner-only: devices and people) | Evidence, not guesses |

Hard limits that stay: no streaks, no rewards for coming back, no counting, no accounts, nothing sent.

RTPP 🙏❤️
