# malign.shop: Pip's shop

*The 16 December 2026 review describes proposed changes. The 15 December assessment below stands pending live verification.*

**Readiness on 15 December: 5 / 10** (unchanged: the sticker picker was built on 15 December, but every step on the shop's ladder waits for the owner). Criteria for 10 are in [READINESS.md](../analysis/READINESS.md).

## Who it is for

- **Kids and teenagers** draw and save ideas on their own device.
- **Grown-ups**, who see the books and what each print quality costs. Buying is not open.

The youth shops offer idea boxes only. Children and teenagers never see payment requests.

## The pages

| Part | File | What it does |
| --- | --- | --- |
| **The door** | `playground/shop.html` | Three paths for kids, teens and adults. The adults’ path requires a separate choice on Mars. |
| **Youth idea boxes** | `playground/ideas.html`, `ideas.js` | Both `shop.malign.me` and `shop.malign.tech` offer a drawing, sticker and optional short message. The visitor can download a postcard locally. No accounts, payments, tracking or uploads. |
| **Adult catalogue** | `shop-adults/catalogue.html` | Only `shop.gameoflife.digital` serves the print guide and links to the adult books page. Buying is closed. |
| **Pip needs help** | `playground/pip-help.js` | Links youth visitors to their own idea box. |
| **Community** | `playground/community.html` | Local discussion prompts. Adult services remain closed. |

## Covers and reading (21 December)

- `playground/book-covers.webp` holds the real first page of 35 books (*The Little Book of Pip* in 32 languages, cat and dog, and the English *Pip for Cats and Dogs*), taken from the revised PDFs listed in `tools/library/published.json` and `server/adult-books.json`. It is one shared file on every playground host. `.cover-EN`, `.cover-SK`, …, `.cover-CAT`, `.cover-DOG` and `.cover-PETS` in `playground.css` pick a cover.
- The youth idea boxes open with two cards: draw an idea (this year's animal sticker) and read Pip's little book (free, on malign.me). No prices, no adult links.
- The door (`shop.html`) is the free bookshop (2 January 2027): six books, one language picker and *Get PDF*, then the three paths. The PDFs stay on malign.me. The books for readers of 18 and over are reached through Mars.
- The adult catalogue has a third view, *Give something*. It is closed until `GIVING_URL` has an address: the founder chooses the payment service, after the legal and tax review.
- The adult catalogue shows every title as a cover on its shelf. *How to read* filters them: a free PDF, after a sign-in (18 and over), inside another book, or with an access code on the books page. The chosen title opens in a card beside the shelves; on a phone it slides in as a whole screen with Back and Next. Only the Little Book of Pip and the DAO book have real covers; the others show their title over a pattern of living cells grown from the title's key.
- These pages wear the Raven look (`rv` on `<body>`): one bar with the same places in the same order (Mars, Play, Shop, Books, Music, More), Berkshire Swash titles (`playground/berkshire.woff2`, SIL OFL, on the server's file list), and a sky of gliders over stepped hills. Colours come from the `--rv-*` names in `shell.css`; night, cream (daybreak) and Christmas set only those names.

## The user journey

Children and teenagers can go straight from their own site to their idea box. They can show a saved postcard to a grown-up.

Adults select the bookshop through Mars. The choice is self-declared. A fragment cannot change a youth shop into a catalogue.

## Current state

- The proposed Caddy rules separate pages by host, including direct links and refreshes. The server refuses postcard uploads even with the legacy switch enabled.
- **Built on 15 December, verified:** the animal sticker on the kids' postcard, still with nothing to buy for kids and one green button at a time (`playground/shop.js`, `playground/animals.js`, `test/places.test.js`); the season line.
- The 15 December proposal to forward postcards to Discussions is superseded. Postcards stay on the device.
- The catalogue lists books and print qualities. Inclusion in the catalogue grants no access to private drafts.
- **Prices to confirm.** The proposed print tiers start at 0.50 EUR and increase tenfold per level. The Founder still needs to confirm the names Bronze, Silver and Gold and the proposed 5,000,000 USD per signed copy (`ai/HANDOVER.md`).
- **Price versus cost:** a printed book at 0.50 EUR cannot cover printing and postage. The levels may describe something other than a full print (a card, a sticker, a digital copy); this needs the owner's answer before anything is sold.
- English only.

## What is left

| Step | Owner | Adds |
| --- | --- | --- |
| Point malign.shop and www at the VPS | Founder (owner-only: DNS) | Live |
| Check both youth shop hosts and direct catalogue paths on the deployed server | Hosting team | Confirm isolation before release |
| Confirm titles, rights and public editions before listing new downloads | Founder | Only approved books are offered |
| Confirm the price ladder, the level names, what each level is, and the signed-copy price | Founder | Trustworthy prices |
| Legal and tax review before any sale (consumer law, VAT, withdrawal rights, invoices) | Founder with an adviser | Selling becomes possible |
| An adults-only buying flow on its own site, after the review | Coding agents (proposed, post-launch) | Revenue |
| Translate the shop | Coding agents, then translators | Reach |

Hard limits that stay: kids never see a price or a money word; nothing a child writes is sent by the page; the shop's catalogue always matches the game's.

R.P.T.P 🙏❤️
