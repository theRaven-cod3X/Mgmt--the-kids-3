# The wolf: R.P.T.P's mark

A wolf's head, front on, drawn in square cells: the same cells the Game of Life is made of. Grey fur in three
shades, a white ruff and muzzle, amber eyes, and the night blue of Pip's sky behind it. It is the mark in the footer
of Pip's pages, next to the signature R.P.T.P 🙏❤️.

The drawing lives as rows of letters in [`scripts/wolf.mjs`](../../scripts/wolf.mjs): one letter a cell, the left
half and the middle drawn, the right half its mirror. The script writes the picture.

```
node scripts/wolf.mjs
```

It writes `brand/wolf/wolf.svg` and the same file into `crossroads/`, `playground/` and `public/` (each site serves
only its own folder). `test/roadmap.test.js` fails when a copy differs from what the script draws, when the two
halves stop matching, or when a page loses its wolf.

## Files

| File | What it is |
| --- | --- |
| `wolf.svg` | The mark, written by the script. Edit the rows in `scripts/wolf.mjs`, never this file. |
| `wolf-1024.png`, `wolf-512.png`, `wolf-192.png` | The same picture as images, for anywhere an SVG cannot go. |
| `wolf-preview.png` | The mark at 256, 128, 56, 32 and 16 pixels on Pip's daylight pages, the night sky, GitHub's dark page and white. |
| `concepts.png` | The last three drafts side by side. The one in the middle, with amber eyes and tufts in the ruff, was kept. |

## Where it is

The footers of the crossroads (malign.io) and Pip's journey (malign.io/roadmap.html), Pip's garden, workshop and shop,
the books and the codes; and the little icon of those pages' browser tabs.

## Why a wolf

The owner asked for a wolf as his mark. It stands beside Pip's journey too: the Greek god Apollo
was called *Lykeios*, the wolf's Apollo, and the wolf is kin to the Dog, the eleventh animal of the roadmap, the stage
that checks every promise.

## Origin

The drawing is original and was made for this project, cell by cell. It does not copy any team, brand, film, book
or game wolf.

R.P.T.P 🙏❤️
