# malign.shop: Pip's shop

*The 16 December 2026 review describes proposed changes. The 15 December assessment below stands pending live verification.*

**Readiness on 15 December: 5 / 10** (unchanged: the sticker picker was built on 15 December, but every step on the shop's ladder waits for the owner). Criteria for 10 are in [READINESS.md](../analysis/READINESS.md).

## Who it is for

- **Kids and teenagers** draw and save ideas on their own device.
- **Grown-ups**, who see the books and what each print quality costs. Buying is not open.

The owner's words (14 December 2026): "kids can go also to the store but they are not asked for money, just the ideas."

## The pages

| Part | File | What it does |
| --- | --- | --- |
| **The door** | `playground/shop.html` | Four paths for kids, teens, adults and seniors. Adult paths require a separate choice on Mars. |
| **Youth idea boxes** | `playground/ideas.html`, `ideas.js` | Both `shop.malign.me` and `shop.malign.tech` offer a drawing, sticker and optional short message. The visitor can download a postcard locally. No accounts, payments, tracking or uploads. |
| **Adult catalogue** | `shop-adults/catalogue.html` | Only `shop.gameoflife.digital` serves the print guide and links to the adult books page. Buying is closed. |
| **Pip needs help** | `playground/pip-help.js` | Links youth visitors to their own idea box. |
| **Community** | `playground/community.html` | Local discussion prompts. Adult services remain closed. |

## The user journey

Children and teenagers can go straight from their own site to their idea box. They can show a saved postcard to a grown-up.

Adults select the bookshop through Mars. The choice is self-declared. A fragment cannot change a youth shop into a catalogue.

## Current state

- The proposed Caddy rules separate pages by host, including direct links and refreshes. The server refuses postcard uploads even with the legacy switch enabled.
- **Built on 15 December, verified:** the animal sticker on the kids' postcard, still with nothing to buy for kids and one green button at a time (`playground/shop.js`, `playground/animals.js`, `test/places.test.js`); the season line.
- The 15 December proposal to forward postcards to Discussions is superseded. Postcards stay on the device.
- The catalogue lists books and print qualities. Inclusion in the catalogue grants no access to private drafts.
- **Prices to confirm:** the owner set "the print quality decides the price", 0.50 EUR at the bottom and ten times per level. The names Bronze, Silver and Gold, and the reading of "5 million" as 5,000,000 USD **each** signed copy, are a coding agent's readings that he has not confirmed (`ai/HANDOVER.md`).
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
