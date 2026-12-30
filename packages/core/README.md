# packages/core · what the server and the screens share

The rules of the game and its fixed lists, in one place with one name: `pip-core/life`,
`pip-core/config` and so on. The server decides every game with this code and the screens draw with
the same code, so the two can never disagree.

| Part | What it holds |
| --- | --- |
| `life` | The Game of Life: boards, a generation, sizes and limits |
| `traits` | A world's measured facts |
| `config` | Languages, age bands, sites and other fixed lists |
| `bech32` | Reading and writing public addresses |
| `handle` | Player handles and tags |
| `economy` | The dukát's numbers, in whole micro-dukáty |
| `governance` | The Charter's rules as code |
| `consensus` | Validators and what they check |
| `reports` | Report reasons and limits |
| `world-rules` | The lantern game's boards and rounds |
| `world-seed` | The lantern game's codes, ground and lanterns |

## Rules for this package

- No packages, no build step, nothing from Node and nothing from the browser: plain JavaScript that
  runs the same on both sides. `test/core.test.js` checks this for every part and everything it imports.
- A part is added here when both the server and a screen need it, never before.

## Where the files are

Each part here passes on the file of the same name in `public/`, because the plain pages still load
those files by their address. When the last plain page that uses a file has moved to `apps/web`, the
file itself moves here and nothing that imports `pip-core/...` changes.

`apps/web` uses the package through `"pip-core": "file:../../packages/core"`. The server keeps its
`../public/...` imports for now and changes to `pip-core` when `server/` is grouped into modules.
