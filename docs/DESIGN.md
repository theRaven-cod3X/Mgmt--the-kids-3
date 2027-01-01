# The look of Pip's sites

One page of rules for everything on malign.io, malign.me, malign.tech and malign.shop (`crossroads/` and `playground/`).
Read it before you add a page, a card or a colour. `test/design.test.js` and `test/map-lights.test.js` check the parts that a
machine can check. The adults' game (`public/`) and the Raven sites share the lands and the colours below, and keep their own
stepped corners.

## 1. Where things go

Every place stands on one of five shelves, in this order, in the menu (`crossroads/shell.js`) and on every island of Pip's map
(`crossroads/map.html`):

| Shelf | What belongs there |
| --- | --- |
| **Play** | Something to do now: games, the garden, the workshop, the quiz, the party |
| **Discover** | Places to go and things to read: Mars, the passport, the journey, the books, the shop, the classroom |
| **Community** | People: talk corners, the forum and the guide, the heroes, the muses |
| **Music** | Heart and Soul, the artists |
| **Raven** | The Raven's map, roadmap and the author's letter |

The menu also has *All of Pip's games* after Play, and *DAO* for adults.

- **A place stands on a page once.** If it also has a light or a stamp, the same card shows it.
- **A place has one name everywhere**: the title of its own page. The music page is *Heart and Soul*; *Music for SAUL* is the
  dedication inside it.
- **The first thing on a page is the thing to do.** Then what it is about, then where else to go, then the foot.
- **A new place** gets a shelf, a land and a sign. Add it to the map, and to the menu if it is a place of its own.
- Children's and teenagers' islands lead only to what is for them (`ai/RULES.md`).

## 2. A page, from top to bottom

1. The bar (from `shell.js`; never build another).
2. The title, in the middle, with the page's **land** right under it: `<h1>` and then `<div class="pl-land">`. One land for
   each place, set with `data-place` on `<body>`.
3. One or two lines that say what the page is for (`.lead`).
4. A long page is cut into views (`nav.vn-tabs`), two to five if possible.
5. The content, in cards.
6. The foot: the wolf and the signature, *Credits*, the ways back, and what the page keeps.

## 3. Colour: use the names, never the numbers

A page component uses only these names. Then day, night, Christmas and every age come by themselves.

| Name | For |
| --- | --- |
| `--pl-ground` | The page |
| `--pl-raise`, `--vn-tile` | A card or panel on the page |
| `--pl-well` | Something inside a card: a button, a field, a hollow |
| `--pl-word` | Words |
| `--pl-quiet` | Smaller, quieter words |
| `--pl-hue` | The place's own colour: small titles, links, signs |
| `--vn-sun` | `h2` titles |
| `--vn-border` | The thin line round a card |
| `--pl-go` with `--pl-deep` | The way on. **One green thing at a time** |
| `--pl-here` with `--pl-deep` | Where you are, what is chosen |
| `#A8324A` with white | Stop, leave, start again |

A written-out colour is right only inside a picture, a game board, or a sheet that is printed.

## 4. Shape

**What you press is round. What is a picture is made of squares.**

- Buttons, tabs, fields and small tiles: `border-radius: var(--vn-button)` (12 px, 17 px for kids).
- Cards, panels and windows: `border-radius: var(--vn-radius)` (17 px, 23 px for kids).
- A card's edge: `box-shadow: inset 0 0 0 1px var(--vn-border)`. No hard borders, no stepped corners.
- Lands, emblems, boards and animals are square pixels (`image-rendering: pixelated`). Never round them off.
- Inside a card, set `--pl-btn: var(--pl-well)`, or its buttons have the card's own colour and vanish.

## 5. Letters

| What | Letters | Size |
| --- | --- | --- |
| Pip's name in the bar, *Pip's Universe* on Mars, a scene of the story | Berkshire Swash | as the scene needs |
| Page title `h1` | `var(--vn-title)`, 850 | `clamp(2rem, 6vw, 3.4rem)` |
| `h2` | `var(--vn-title)`, 850 | `clamp(1.55rem, 2.5vw, 2.2rem)` |
| A shelf or small title `h3` | `var(--vn-title)`, 850 | 1.25rem |
| The name on a card | Nunito, 850 | 1.05 to 1.25rem |
| Text | Nunito | 1rem to 1.1rem, line height 1.5, at most 60 letters wide |
| The smallest words | Nunito | .9rem, only on a card or in the bar |

`--vn-title` is Nunito, and Fredoka for kids. Berkshire Swash is for the story, never for menus, cards or anything that has to be
read fast. Put the size in `rem`, so a reader's larger text works.

## 6. Space

Use 6, 10, 16, 24 and 40 px. Cards stand 10 px apart on a phone and 14 to 16 px on a computer; a new section starts 24 px
lower. A card has 12 to 20 px inside. Everything you press is at least 44 px high, and 52 px or more when it is the way on.

Picture cards stand two in a row on a phone and three on a computer. The last of an odd number lies on its side over the whole
row, so that no row has a hole.

## 7. Motion, and everybody

- A turn takes at most a quarter of a second, and nothing moves with *less motion* or *Bigger and slower*.
- Words have a contrast of at least 4.5 to 1 on their card, by day and by night.
- The keyboard's mark is 3 px in the colour of the words, inside the card's edge.
- A picture that says nothing new is `aria-hidden`. A colour never says something alone: add a tick, a word or a shape.
- Every sentence is in all the languages (`scripts/page-words/`). Try German and Finnish at 320 px, and Arabic.

## 8. Before you finish

1. `node scripts/lands.mjs`, `node scripts/themes.mjs`, `node scripts/passport-offline.mjs` after a change of styles.
   `playground/shell.css` is a copy of `crossroads/shell.css`.
2. Look at the page at 390 and 1280 px, by night and by day.
3. `node --test`.
