# Larger text · seniors.gameoflife.digital

This is a reading and pacing choice for adults. The entry host forwards to the [game](gameoflife-digital.md) with `?slow=1`. The adult age check, PIN, account permissions and sharing choices remain the same.

## Continuity

[View links](../../public/views.js) carry the reading preference across supported pages. Keep the current room, section or book where possible. Never copy account details or arbitrary query fields into the destination. Downloads retain their original URLs.

The forum and guide previews work without JavaScript. Their normal and large-text responses use separate cache entries. Check the [service worker](../../public/sw.js) after changing either page.

## Verify

Run `node --test test/game-views.test.js test/adult-navigation.test.js test/offline-game.test.js`. Test narrow portrait and landscape screens, larger system text, reduced motion and keyboard operation. Follow a guide link to a forum room, then a patron and back. Try both reading modes offline after loading each online. Include a physical screen reader in acceptance testing.
