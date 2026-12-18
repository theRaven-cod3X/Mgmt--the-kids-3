# Adult game · gameoflife.digital

The game and its www alias serve adults aged 18 and over. The [senior entrance](seniors.md) opens the same game with different presentation settings.

## Player journey

- The [age check](../../public/gate.js) uses a year locally and asks whether the visitor has reached 13 or 18 when the year alone is ambiguous. Route younger visitors to the garden or workshop. Discard the year. Only a coarse adult band belongs in a profile.
- Offer unsaved [practice](../../public/practice.js) before unlocking a profile. Show saved profiles only after the visitor chooses a player. Require the existing PIN. Check locking on Home, switching, reload and departure.
- Draw a starting board and predict the outcome. The [game rules](../../public/life.js) determine what happens. Keep results local until an eligible adult chooses **Share** and reviews the outgoing details.
- A [private gaming profile](../../deploy/FIREBASE.md#private-gaming-profile) summarizes eligible shared results. Local players, verified sign-ins and wallet proofs have separate roles. A self-declared age, fragment or parent guidance cannot authorize an account.

## Optional services

Prepared [Pip questions](../../docs/PIP.md) stay free. New model answers require a signed-in adult, a linked testnet wallet and a confirmed daily grant. A [world preview](../../server/world-preview.js) is a proposal for a specific world and carries no proof of minting. Never publish account records, raw measurements or private answers.

Run `node --test test/adult-access.test.js test/adult-surface.test.js test/share-review.test.js test/gaming-profile.test.js`. Exercise [shared devices](../../scripts/check-shared-device.cjs) and [sharing](../../scripts/check-sharing.cjs) separately.
