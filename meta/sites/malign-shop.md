# malign.shop: Pip's shop

*Last updated: 15 December 2026, afternoon (after the ToPublish work). Paths in backticks are paths in theRaven-cod3X/mgmt--the-kids-3.*

**Readiness today: 5 / 10** (unchanged: the sticker picker was built on 15 December, but every step on the shop's ladder waits for the owner). Criteria for 10 are in [READINESS.md](../analysis/READINESS.md).

## Who it is for

- **Kids**, who are never asked for money. They bring ideas.
- **Grown-ups**, who see the books and what each print quality costs. Buying is not open.

The owner's words (14 December 2026): "kids can go also to the store but they are not asked for money, just the ideas."

## The pages

| Part | File | What it does |
| --- | --- | --- |
| **The door** | `playground/shop.html` | *Hello! Who is visiting today?* Two buttons: *I'm a kid*, *I'm a grown-up*. |
| **Pip's idea box** (kids' shelf) | `shop.js` | Pick what the idea is about (a new game, something for Pip, making the world kinder, a story for a book), pick an animal sticker of the zodiac (this year's first), draw it on 8 by 8 squares, add up to 140 characters (with a reminder not to write a name, school or address), and make a postcard with the sticker on it, a little crooked like a real one. The postcard is saved on the device to show a grown-up. One green button at a time. No price, no money word, nothing to buy. |
| **The books** (grown-ups' shelf) | `shop.js` | Links to *Gaia's book* and *Tayo's book* on gameoflife.digital/books.html, the print qualities (Bronze 0.50 EUR, Silver 5 EUR, Gold 50 EUR, each ten times the one before), the 99 signed copies at 5,000,000 USD each, *Buying is not open yet*, and where a grown-up can send a child's postcard (the Ideas corner of GitHub Discussions). |
| **Pip needs help** | `pip-help.js` | The kids' list (garden, idea box, workshop). |
| **Community** | `playground/community.html` | Guardian's question before the adult doors. |

## The user journey

**A kid:** picks *I'm a kid*, chooses a kind of idea and a sticker, draws it, writes a few words, makes the postcard, saves it, shows a grown-up.

**A grown-up:** picks *I'm a grown-up*, reads about the books and prices, follows a book to gameoflife.digital, and, if a child brings a postcard, posts it in the Ideas corner without anything that identifies the child.

## Current state

- Built and tested; keeps nothing and sends nothing. A test keeps the catalogue and prices the same as the game's.
- **Built on 15 December, verified:** the animal sticker on the kids' postcard, still with nothing to buy for kids and one green button at a time (`playground/shop.js`, `playground/animals.js`, `test/places.test.js`); the season line.
- **Dead end for ideas:** GitHub Discussions is switched off, so the Ideas corner the shop sends grown-ups to does not exist yet (owner switch).
- **Nothing to buy:** buying is not open, and the books have no text yet (owner to send). The books' cards say the text comes soon.
- **Prices to confirm:** the owner set "the print quality decides the price", 0.50 EUR at the bottom and ten times per level. The names Bronze, Silver and Gold, and the reading of "5 million" as 5,000,000 USD **each** signed copy, are a coding agent's readings that he has not confirmed (`ai/HANDOVER.md`).
- **Price versus cost:** a printed book at 0.50 EUR cannot cover printing and postage. The levels may describe something other than a full print (a card, a sticker, a digital copy); this needs the owner's answer before anything is sold.
- English only.

## What is left

| Step | Owner | Adds |
| --- | --- | --- |
| Point malign.shop and www at the VPS | Founder (owner-only: DNS) | Live |
| Turn on GitHub Discussions with an Ideas category | Founder (owner-only: Discussions switch) | The idea box has a real destination |
| Send the books' text (PDF or link) and confirm their titles | Founder | Something real behind the shelf |
| Confirm the price ladder, the level names, what each level is, and the signed-copy price | Founder | Trustworthy prices |
| Legal and tax review before any sale (consumer law, VAT, withdrawal rights, invoices) | Founder with an adviser | Selling becomes possible |
| An adults-only buying flow on its own site, after the review | Coding agents (proposed, post-launch) | Revenue |
| Translate the shop | Coding agents, then translators | Reach |

Hard limits that stay: kids never see a price or a money word; nothing a child writes is sent by the page; the shop's catalogue always matches the game's.

RTPP 🙏❤️
