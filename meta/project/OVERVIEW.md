# VIOLET NIGHT

Pip the Bot introduces Conway’s Game of Life through a garden, a workshop and an adult prediction game. Each site has its own entry point. The game also runs as an installed web app and in the Silent Night X Android wrapper.

## How a visit works

1. The [crossroads](../sites/malign-io.md) offers four destinations. A direct visit to a destination must work without a prior visit to the crossroads.
2. The [garden](../sites/malign-me.md) and [workshop](../sites/malign-tech.md) run local activities. Their shop pages make postcards on the device. Their talk corners have prepared questions.
3. The [game](../sites/gameoflife-digital.md) checks age before practice or play. An adult can try a round, unlock a local profile or create one. [Larger text](../sites/seniors.md) keeps the same eligibility rules.
4. Sharing a result, linking a wallet and joining the DAO are separate choices. The [community](../sites/community.md) pages include read-only previews.

## Source map

| Concern | Implementation | Check |
| --- | --- | --- |
| Domain and age routing | [Setup](../../deploy/setup.py) and the shared navigation in `crossroads/` and `playground/` | [Redirect matrix](../../test/domain-routes.test.js) |
| Game rules | [Life](../../public/life.js) and [server](../../server/server.js) | [Game rules](../../test/life.test.js) |
| Access | [Local age decision](../../public/gate.js), [origin](../../server/adult-origin.js) and [declaration checks](../../server/adult-access.js) | [Account boundaries](../../test/adult-access.test.js) |
| Private progress | [Local store](../../public/store.js) and [gaming profile](../../server/gaming-profile.js) | [Shared devices](../../scripts/check-shared-device.cjs) |
| Public results | [Review before sharing](../../public/share.js) and [reports](../../public/reports.js) | [Disclosure checks](../../test/share-review.test.js) |
| Governance | [Charter](../../docs/CHARTER.md) and [voting rules](../../public/governance.js) | [DAO review](../analysis/DAO-REVIEW.md) |

## Data boundaries

SQLite is the default game store. The optional [Firestore setup](../../deploy/FIREBASE.md) uses server-side access. Keep the game database, Pip’s reviewed FAQ records and the private book library separate. The [library process](../../tools/library/README.md) selects the public PDF cache by fingerprint.

The web game uses native modules and Node built-ins. It needs no runtime npm packages or web build step. Android packaging and contract compilation have separate workflows. See the [manual](../../docs/MANUAL.md), [roadmap](../../docs/roadmap/ROADMAP.md) and [release checks](../analysis/READINESS.md).
