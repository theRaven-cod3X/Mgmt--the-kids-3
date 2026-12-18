# Product journeys

Each destination offers a useful first activity without asking a visitor to register. Treat the following as acceptance scenarios for the [site guides](../README.md).

| Starting point | First useful action | Safe way back |
| --- | --- | --- |
| [Crossroads](../sites/malign-io.md) | Choose a destination or fly the rocket | Skip the flight or choose another route |
| [Garden](../sites/malign-me.md) | Plant a pattern and watch it grow | Start over or forget a saved board |
| [Workshop](../sites/malign-tech.md) | Test a pattern and explain a change | Return to the station list |
| [Adult game](../sites/gameoflife-digital.md) | After the local age check, play an unsaved round | Home locks the prior profile |
| [Senior entrance](../sites/seniors.md) | Read and play at a calmer pace | Return from a reading page with large text intact |
| [Shop](../sites/malign-shop.md) | Draw a postcard on a youth host or browse the adult catalogue | Return to the relevant site |
| [Community](../sites/community.md) | Read a local discussion prompt or adult preview | Choose a related topic without signing in |

## Product checks

- A choice should be reversible. Test skipping and replaying the presentation, switching players and cancelling a share.
- Show the current page and the next available action. Check keyboard focus, large text, narrow screens and reduced motion. Keep sound optional.
- Use the twelve [roadmap stages](../../docs/roadmap/ROADMAP.md) consistently in the garden, workshop and sticker book. A world earns a sticker through what happened on its board. Avoid daily pressure or rankings of people.
- Test success with synthetic journeys and voluntary feedback. Exclude visitor identifiers, session replay and device fingerprinting.

Run [arrival](../../scripts/check-arrival.cjs), [scene games](../../scripts/check-scene-games.cjs) and [sharing](../../scripts/check-sharing.cjs) in a local browser test environment. See [release readiness](READINESS.md) for the separate operational checks.
