# Crossroads · malign.io

The [landing page](../../crossroads/index.html) lets visitors choose a destination. The rocket flight, music and activities are optional. A visitor can go straight to a place without completing a game.

| Choice | Destination |
| --- | --- |
| Under 13 | [Garden](malign-me.md) |
| Ages 13–17 | [Workshop](malign-tech.md) |
| Adults 18+ | [Prediction game](gameoflife-digital.md) |
| Seniors 18+ | [Larger text](seniors.md) |

## Links and return paths

- `www.malign.io` shares the entrance. The four age aliases under `malign.io` and `malign.shop` select the appropriate destination for recognized paths.
- The [map](../../crossroads/map.html), [journey](../../crossroads/roadmap.html), music and dedication pages preserve the intended view. Treat every fragment as a display preference. Require an adult choice and the game’s own age check before adult play.
- Keep prepared activities local. Sound starts only after a visitor chooses it. Preserve a clear exit and a usable reduced-motion route.
- The [hero gallery](../../crossroads/heroes.html), muses and DAO patrons serve different purposes. A dedication implies no endorsement.

## Verify

Run `node --test test/shell.test.js test/domain-routes.test.js test/hero-navigation.test.js`. Check a direct arrival, refresh, Back, a new tab and the skip path with [the flight checks](../../scripts/check-flight.cjs). Confirm that shortcuts discard unrelated query fields.
