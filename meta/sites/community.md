# Community and discussion

## Public pages

| Audience | Starting point | Available experience |
| --- | --- | --- |
| Children | [Garden talk corner](../../playground/kids-talk.html) | Prepared questions without a text field |
| Teenagers | [Workshop talk corner](../../playground/teens-talk.html) | Prepared questions for local discussion |
| Adults | [Community](../../public/community.html) | [Forum preview](../../public/forum.html), [guide preview](../../public/wiki.html) and [patrons](../../public/patrons.html) |

The forum and guide previews use static HTML without scripts or posting. The [generator](../../scripts/community-demo.mjs) fills the field rooms, guide tables and patron pages. Run it after updating those sources. A guardian question on a shared page grants no account or posting rights.

## Separate services

`forum.gameoflife.digital` and `wiki.gameoflife.digital` require their own installation, TLS, routing and upstream checks. Keep live links disabled until the [community deployment checks](../../deploy/COMMUNITY.md) pass. Test adult sign-in, moderation, reports, erasure, logs and backup retention independently of the game. A working preview cannot establish live service health.

Check `COMMUNITY_OPEN` in [game configuration](../../public/config.js) and the matching switches in [crossroads](../../crossroads/community.js) and [playground](../../playground/community.js). Youth talk links must keep their local destinations. Run `node --test test/community-pages.test.js test/forum-wiki.test.js test/game-views.test.js`.
