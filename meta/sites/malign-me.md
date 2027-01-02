# malign.me: Pip's garden (kids)

*The 16 December 2026 review describes proposed changes. The 15 December assessment below stands pending live verification.*

**Readiness on 15 December: 7 / 10 for safety, 7 / 10 for fun** (fun was 5 in the morning; the animal seeds and the sticker sheet are built). Criteria for 10 are in [READINESS.md](../analysis/READINESS.md).

## Who it is for

Children under 13, often with a parent beside them. Pip’s garden offers local play and links directly to the kids’ idea box at `shop.malign.me`.

## The pages

| Page | File | What it does |
| --- | --- | --- |
| **Front page** | `playground/garden-moved.html`, `garden-moved.js` | Opens *Pip's people*. Worlds and named planets kept here go to the garden's new address once, and an address that names the garden or a place in it opens the garden. |
| **Pip's people** (every age) | `crossroads/people.html`, `people.js` | What malign.me shows first, at `/makers/people.html`: the author's profile under the pseudonym R.P.T.P, the eight muses, and Pip's passport beside the pilot's own. Written by `scripts/heroes.mjs`. |
| **Pip’s garden**, now at `malign.tech/garden/` | `playground/kids.html`, `kids.js`, `world.js`, `garden-move.js` | Plant animal seeds, take turns, grow a board and collect stickers. A child can keep a world locally, forget it or save a world file. |
| **Books** | `playground/pip-books.html` | The proposed same-origin cache serves 204 approved PDFs (two books and four age books, each in 32 languages, in cat and in dog; each age sees its own book and those for younger readers: 3 to 5, 6 to 8, 9 to 12, 13 to 17, 18 to 24, grown-ups and kids at heart) checked against `tools/library/published.json`. The books for readers of 18 and over have no file and no link to one here: the page shows their covers marked 18+ and the way through Mars, and a signed-in adult reads them on gameoflife.digital/books.html#pip-18. Readers contact only the garden. Private drafts stay outside the cache. |
| **Pip needs help** | `playground/pip-help.js` | Pip in the corner, landed on Earth. Tapping him lists only Pip's own places: the garden, the idea box, the workshop. Always has *Not now*. |
| **Community** | `playground/community.html`, `kids-talk.html` | Discuss a prompt away from the screen. The guardian question leads to *opening soon*. |
| **The muses** (every age) | `crossroads/muses.html`, `muse-*.html` | Served at `/makers/` by `render_makers_pages` in `deploy/vps-setup.sh`. Who and what inspires the game. `/author` forwards to the author's letter on `raven.malign.me`. |
| **Navigation** | `playground/navigation.js` | Garden, workshop, kids’ idea box, books, talk corner and shared pages. |

## The user journey

1. A child (or a parent) picks *Kids* on Mars; Pip flies to the garden.
2. The child plants seeds, chooses *Wake it up* and watches the world grow.
3. Pip reacts: *Watch them grow!*, *The garden is empty now. Plant some more seeds!*
4. The map leads on to the workshop or the shop's idea box.

## Current state

**Safety (7):**
- World saves are optional and local (`playground/garden-saves.js`). No accounts, tracking, payments or postcard uploads. The proposed Caddy rules enforce `connect-src 'none'`.
- The rules are the game's own, tested square by square against `public/life.js`.
- No direct links to adult games or the catalogue. A guardian question cannot verify age.
- Not yet checked on a real phone or tablet, or with a real screen reader.

**Fun (7):**
- A small goal that finishes on the page: twelve animal seeds and a sticker sheet to fill, this year's animal first (`playground/animals.js`, `playground/kids.js`, `test/places.test.js`). Stickers belong to a world. No reward depends on coming back.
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

R.P.T.P 🙏❤️
