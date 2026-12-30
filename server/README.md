# server · the game server

Plain Node with no packages and no build step: `node server/server.js`. Everything that both the server and
the screens need (the rules of the game, the fixed lists) is in `packages/core`; the screens are in `public/`
and, as they move, in `apps/web`.

## Modules

The files stay where they are, because the release, the tests and the guides name them by path. Which module a
file belongs to is written in [`modules.json`](modules.json), and `test/server-modules.test.js` keeps it true:
a new file must be given a module, and a module may import only the modules it says it uses.

| Module | What it is for | May import |
| --- | --- | --- |
| `http` | Answering requests: the routes (`server.js`), the game's files (`static-files.js`), which site a request belongs to | accounts, books, chain, dao, office, pip, storage, worlds |
| `accounts` | Who a player is: sign-in, sessions, keys for secrets, erasing and exporting an account | chain, dao, office, pip, storage, worlds |
| `storage` | Where records are kept: SQLite, Firestore, numbered database changes, pages of stored games | accounts, dao, worlds |
| `worlds` | A world's file format, measured facts and preview | dao |
| `chain` | Daily records on a chain, the practice chain, wallets and signatures, the life chain and its computing | dao |
| `dao` | Membership, proofs and ledgers, ballots, the Chamber | accounts |
| `pip` | Pip's voice: ChatGPT calls and their checks, the library, questions for children | accounts, dao, office, storage |
| `office` | The back office: the purse for ChatGPT, costs, roles, totals | books, chain, dao, pip, storage |
| `books` | The book catalogue, shelves, reviews, book NFTs and the books for readers of 18 and over (`adult-books.js`) | chain, office |

The table repeats `modules.json` for reading; the file is what the test checks.

## Rules

- Only `http` knows about requests and replies. No other module imports the routes, and nothing imports
  `server.js`. A module hands `server.js` a function that makes its part (`createSignIn`, `createFiles`,
  `createOffice`), and `server.js` joins the parts.
- A new route goes into the module it belongs to, as such a function, and not into `server.js`, which is still
  far too long. `static-files.js` was the first part moved out of it this way.
- A new tie between two modules is a decision: add it to `modules.json` in the same change, or avoid it.

## Ties to loosen

These are true today and written down, not wanted:

- `office` and `pip` import each other: the purse (`office.js`) and the calls that spend from it (`openai.js`).
  The purse belongs in a module of its own that both use.
- `dao` and `accounts` import each other through `ballot-api.js` and `auth.js`.
- `storage` imports `accounts` for two summaries (`gaming-profile.js`, `device-summary.js`) that only shape
  records; they belong with `storage` or `worlds`.

## Unknown addresses

`static-files.js` answers an address with nothing behind it. Someone opening it in a browser gets
`public/not-found.html` with the status 404, when that page exists; a script, or a server without the page,
gets the short `Not found` as before. A page kept for adults looks exactly as missing on another site. The
page must load its files by whole addresses (`/styles.css`), because it is shown at any address.

On the live site Caddy answers first: for an address that looks like a page it replaces this 404 with the page from
`not-found/` (`render_lost` in `deploy/vps-setup.sh`). So `public/not-found.html` is only for running without Caddy.
