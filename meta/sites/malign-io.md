# malign.io: the crossroads (Mars)

*Last updated: 15 December 2026, afternoon (after the ToPublish work). Paths in backticks are paths in theRaven-cod3X/mgmt--the-kids-3.*

**Readiness today: 8.5 / 10** (8 in the morning; the season line and *opening soon* are built). Criteria for 10 are in [READINESS.md](../analysis/READINESS.md).

## Who it is for

Everyone, of any age, who arrives without knowing where to go. It is the signpost between the sites and the public face of the roadmap. It keeps nothing and sends nothing: no cookies, no storage, no network call of its own.

## The pages

| Page | File | What it does |
| --- | --- | --- |
| **Mars** (the crossroads) | `crossroads/index.html`, `crossroads.js` | A night sky. Pip sits alone on Mars playing a tiny 6 by 6 Game of Life. Four dotted flight paths lead to Earth: **Kids** (under 13) to malign.me, **Teenagers** (13 to 17) to malign.tech, **Young adults** (18 to 24) and **Adults** (25 and over) to gameoflife.digital. Choosing a path flies Pip nearly all the way (86%); he asks for help and the place opens. Each path is a real link, so it works with the keyboard, in a new tab and without scripts. On a small phone (320 by 568) the words and paths get smaller, and a phone held sideways puts the paths in one row. |
| **Pip’s rooftop** | `crossroads/rooftop.html`, `rooftop.css` | The young adults’ own page, 18 to 24: the games, six first times that Pip talks about, their shelf of books, and the community. They are adults, so they may use everything Adults use; this page only gathers it for them. No coins, no question about age, nothing kept. |
| **Pip's journey** (the roadmap) | `crossroads/roadmap.html`, `journey.js`, made from `roadmap.js` | The roadmap drawn as a map from Mars to Earth with twelve stations. Then **For kids**: Pip, the parade of the twelve animals with Pip at his station, a link to the garden, and *Which animal comes next?* (`next-animal.js`: three animals in the zodiac's order and three to choose from; no score, no timer; no money or chain words). Then **For grown-ups**: where we are, the next three actions, what blocks the way, a card per stage (goal, owner, window, test for done, evidence), the versions, the calendar, and the Founder's decisions. A *Help Pip land* button. |
| **Community** | `crossroads/community.html`, `community.js` | Explains the forum and the guide (wiki) are for adults. The doors open only after a guardian's question in words (for example *What is seven times eight?*). The answer is checked on the page and forgotten. While `OPEN` is `false` (until the forum runs), the right answer says *opening soon*, with no link. |

Footer on Mars: *Pip's journey*, *Community*, *Pip's shop*, *The code* (GitHub), and R.P.T.P's wolf.

## The user journey

1. A visitor lands on Mars from a link, a post or a QR code.
2. They read three short lines and pick a path. Pip flies; the chosen route lights up.
3. Nearly at Earth, Pip asks for help, and the visitor's place opens after a moment (or at once with less motion).
4. Coming back with the browser's Back button puts Pip on Mars again.
5. Curious grown-ups follow *Pip's journey* to see the plan, or *Community* to find the forum and wiki.

## Current state

- Built and tested (`test/playground.test.js` checks the four paths and their targets; `test/roadmap.test.js` checks the roadmap and the copies of the help card).
- The roadmap page and documents are generated from one file, and a test fails when they differ.
- English only: Pip's places have no translation system.
- Seniors had a path of their own until 23 December 2026. Their old addresses (`#seniors`, `#view-seniors`) open the same page for adults.
- The Community doors say *opening soon* until the forum and the wiki run (`test/places.test.js`).
- The season line is on Mars, the journey and Community (`crossroads/season.js`, `test/season.test.js`, `test/places.test.js`).
- Not live: the domain must point at the VPS (owner).
- The slow-site browser check needs a look by hand (its test browser closes).

**Built on 15 December, verified:** the season line (*The Year of the Fire Horse. Pip is at station 6 of 12, the Snake.*), the same file on every site; *opening soon* on Community; *For kids* and *Which animal comes next?* on the journey (`crossroads/next-animal.js`, `test/places.test.js`); the Seniors path to `?slow=1`; the small-phone and sideways layouts (`crossroads/crossroads.css`, looked at in a browser only). The roadmap's blockers now name the privacy mailbox and GitHub Discussions.

## What is left

| Step | Owner | Adds |
| --- | --- | --- |
| Point malign.io and www at the VPS; check HTTPS | Founder (owner-only: DNS) | The site exists for the public |
| Season line on Mars, the journey and Community | Coding agents (verified, 15 Dec) | The calendar felt on every page |
| *Opening soon* on Community until the forum answers | Coding agents (verified, 15 Dec) | No dead ends |
| A translation system for Pip's places, then Mars, the journey and Community in the 34 game languages | Coding agents, then translators | Reaches non-English visitors |
| Move the roadmap's statuses only with evidence after launch (07 Horse to in progress, then verified) | Founder and coding agents | The map stays honest |

R.P.T.P 🙏❤️
