# Garden · malign.me

The [garden](../../playground/kids.html) is for children under 13. It offers drawing, planting, local worlds and prepared talk prompts. Keep the site free of accounts, payments, chat inputs, visitor tracking and links to the adult game.

## Local worlds

[The garden rules](../../playground/world.js) grow the board from 8 to 128 cells per side. The [game comparison](../../test/garden-world.test.js) checks that the colors follow the shared Life rules.

Only **Keep this world** saves a board in browser storage. The [save helper](../../playground/garden-saves.js) keeps at most six worlds, removing the oldest when full. **Forget** removes a saved world. Other people using the same browser may see saved worlds. Never attach a player identity to them.

## Public routes

- The [talk corner](../../playground/kids-talk.html) works without a script or sign-in.
- The [idea box](malign-shop.md) lets a child save a postcard locally. Leave uploads disabled.
- The [book shelf](../../playground/pip-books.html) lists the approved downloads. Only `malign.me` and `www.malign.me` may serve the public `/books/` cache. Use the [library guide](../../tools/library/README.md) to verify each file against the [manifest](../../tools/library/published.json).

Run `node --test test/garden-world.test.js test/playground.test.js test/library.test.js`. Check blocked browser storage, the erase control and direct requests to account and catalogue paths on the youth hosts.
