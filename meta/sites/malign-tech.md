# malign.tech: Pip's workshop (teenagers)

*The 16 December 2026 review describes proposed changes. The 15 December assessment below stands pending live verification.*

**Readiness on 15 December: 7.5 / 10** (6 in the morning; the twelve station puzzles are built). Criteria for 10 are in [READINESS.md](../analysis/READINESS.md).

## Who it is for

Teenagers, 13 to 17. They are too young for the adults' game (crypto, DAO), but old enough for the real ideas: rules, patterns, prediction and open source.

## The pages

| Page | File | What it does |
| --- | --- | --- |
| **Pip's workshop** | `playground/teens.html`, `teens.js`, `life-toy.js` | A 16 by 16 board with *Play*, *One step*, *Random start*, *Clear* and a speed slider; generation and living-cell counters. *Make a prophecy*: draw or pick a pattern, say *Life goes on* or *It dies out*, and the page judges it on the device. The three rules, seven patterns to try, *Why it matters* (Conway, 1970; clocks and computers built inside Life), and *Look inside* (a link to the open-source code). **Twelve stations**, one for each stage of the roadmap, with its animal, its phase and the line of its Greek story, each a puzzle checked by the same rules (`stations.js`): a still life, a still life of six, a beat of three, a hopper, the dragon's teeth, a block that heals, a flyer, the horn of plenty, straight wings, a dawn that waits, a shape that comes home, and all the heroes together. A solved station gets a stamp until the page is closed. **When you turn 18** says the adults' game opens then, without linking to it. |
| **Pip needs help** | `playground/pip-help.js` | Lists the workshop, the garden, the idea box and the roadmap. |
| **Community** | `playground/community.html`, `teens-talk.html` | Local prompts for discussion away from the screen. Adult services remain closed. |

## The user journey

1. A teenager picks *Teenagers* on Mars.
2. They draw or pick a pattern, make a prophecy, and watch the rules decide; then they work through the stations' puzzles. Stamps and the score live only until the page closes.
3. *Look inside* opens `life-toy.js` on this site. Shop goes directly to `shop.malign.tech` for a local postcard.
4. At 18 they can play the adults' game; nothing carries over, by design.

## Current state

- The proposed workshop and idea box have no accounts, tracking, payments or postcard uploads. Caddy restricts files by host. A fragment cannot expose the adult catalogue or verify age.
- The prophecy is the heart of the adults' game, so teenagers learn the real thing.
- Twelve station puzzles give a path to follow, one per roadmap stage; every station accepts a right answer and refuses a wrong one with a reason (`playground/stations.js`, `test/places.test.js`). No timer, no streak, nothing kept.
- The pattern library is still seven patterns.
- English only: Pip's places have no translation system.
- The board works with the keyboard (arrows move, each square is a button with a name, `life-toy.js`); it has not been tried with a real screen reader.

**Built on 15 December, verified:** the twelve station puzzles, the season line, *opening soon* behind the Community page's guardian's question.

## What is left

| Step | Owner | Adds |
| --- | --- | --- |
| Point malign.tech and www at the VPS | Founder (owner-only: DNS) | Live |
| Puzzles judged on the device: the twelve stations | Coding agents (verified, 15 Dec) | Depth and learning; 6 to 7.5 |
| More puzzles ("make it live exactly 30 generations", "a glider that survives a collision") | Coding agents (proposed) | Depth; 7.5 to 8 |
| A pattern library with names and short histories (gliders, oscillators, spaceships) | Coding agents (proposed) | Curiosity and school use |
| A real screen-reader pass of the 16 by 16 board | Coding agents, a screen-reader user | EAA and inclusion |
| A translation system for Pip's places, then the workshop's words | Coding agents, then translators | Reach |
| A "how this page is built" walk-through linking to `life-toy.js` | Coding agents (proposed) | A path to contributing (with a grown-up under 13; GitHub is 13+) |

Hard limits that stay: no accounts, no leaderboard, no data sent, no crypto, no links to the adults' game from the teenagers' card.

R.P.T.P 🙏❤️
