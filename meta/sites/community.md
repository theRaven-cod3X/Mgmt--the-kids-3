# The community home: forum and wiki

*Last updated: 15 December 2026, afternoon (after the ToPublish work). Paths in backticks are paths in theRaven-cod3X/mgmt--the-kids-3.*

**Readiness today: 3.5 / 10** (3 in the morning; *opening soon* on every Community page is built). Criteria for 10 are in [READINESS.md](../analysis/READINESS.md).

## Who it is for

Adults, 18 and over: players, contributors, translators, and later the DAO's members and senators. Anyone may read; joining needs an e-mail address and a self-declared promise of being 18 or older.

| Address | Software | What it is for |
| --- | --- | --- |
| forum.gameoflife.digital | **Discourse**, as its makers ship it, in Docker | Talk, questions, ideas, polls, flags |
| wiki.gameoflife.digital | **MediaWiki** 1.43 (long-term line), on PHP with SQLite | The Charter (one page per Part), the guide to the game written by players |

Both are styled like Pip's hand-drawn pages (`deploy/forum-theme/`, `deploy/wiki/Common.css`) without changing their code, so security updates apply as shipped.

Until they run, **GitHub** is the community: Issues (bug, translation and accessibility forms exist) and Discussions (Q&A, Ideas, Polls; forms exist, but Discussions is switched off: the owner said yes on 15 December, and only he can switch it on, under Settings, General, Features, Discussions).

## The pages that lead here

| Page | Where | Behaviour |
| --- | --- | --- |
| Community (adults' site) | `public/community.html` | Two cards. While `COMMUNITY_OPEN` is `false` (`public/config.js`) they say *opening soon* and link nowhere; then straight links to the forum and the wiki. |
| Community (Pip's places) | `playground/community.html` | Kids are told their places; adult doors open behind a guardian's question. While `OPEN` is `false` (`community.js`) the right answer says *opening soon*, with no link. |
| Community (Mars) | `crossroads/community.html` | The same, with *Back to Mars*. |
| *Pip's games*, in the game | `public/app.js` (`games`) | A community card for adult players only, when `COMMUNITY_OPEN` is true. |

## The user journey

1. An adult finds *Community* in a footer or on *Pip's games*.
2. They read the Charter on the wiki without an account.
3. To post, they join the forum (e-mail confirmation, 18+ tick box).
4. They ask, propose an idea, vote in a poll, or flag a post. Ideas with interest become polls (open at least 7 days, one person one vote), and winning ideas become issues (`GOVERNANCE.md`).
5. From the Beta, the DAO's own votes take over the binding decisions; the forum stays the place to talk.

## Current state

- **Filled on the first run (15 Dec, Claude):** the wiki gets the guide (Main Page, one page per section, Forum rooms; protected) and the members' *Players* pages (open); the forum gets a room per Senate seat with Pip's first post (marked AI), Charter/Proposals/Ideas/Help, and the group *DAO members*, filled only from the sign-in when the player ticks it. Erasing a game account anonymises the forum account. deploy/COMMUNITY.md, *Opening day, in order*.
- **Not running.** `deploy/community-setup.sh` and `deploy/COMMUNITY.md` exist; only their syntax and generated files were checked. Docker, Discourse, MediaWiki's installer, PHP-FPM and Caddy's reload have never run.
- **Needs from the owner:** a VPS with at least 4 GB of memory plus swap (8 GB is comfortable); DNS records for `forum` and `wiki`; an SMTP sending account with a signed data processing agreement; his own e-mail for the first administrator; the forum's legal settings (company or person name, place for disputes); a licence for the wiki's text (for example CC BY-SA 4.0).
- **No dead links: verified.** The owner chose on 15 December: hidden until it runs. `COMMUNITY_OPEN` (`public/config.js`) and `OPEN` (`crossroads/community.js`, `playground/community.js`) are `false`, so every Community page says *opening soon* (evidence: `test/community-pages.test.js`, `test/places.test.js`). Set all three to `true` once the forum and the wiki answer.
- **Law:** the forum keeps members' e-mail addresses, posts and network addresses (Discourse uses them against spam), and its inner web server writes an access log. The game's privacy notice already says the forum keeps e-mail and network addresses and names its e-mail provider; the forum and the wiki still need their own notice. Flags (forum) and `Wiki:Report` (wiki) must lead to a real person and a reasoned decision (DSA).
- **Moderation** is work nobody is assigned to yet.
- **Upkeep:** MediaWiki 1.43 gets security fixes until about December 2027.

## What is left

| Step | Owner | Priority |
| --- | --- | --- |
| Turn on GitHub Discussions (Q&A, Ideas, Polls) now, as the community until the forum runs | Founder (owner-only: Discussions switch) | Before launch |
| *Opening soon* on every Community page until the forum and wiki answer | Coding agents (verified, 15 Dec) | Before launch |
| Once both answer: `COMMUNITY_OPEN = true` in `public/config.js`, `OPEN = true` in both `community.js` | Founder, with a coding agent | Right after the first run |
| A VPS with 4 GB or more, DNS for forum and wiki, SMTP with DPA | Founder (owner-only: forum server, DNS) | Alpha 0.2 or 0.3 |
| First run of `community-setup.sh`, then check the wiki's CSP and the forum's theme step | Founder with a coding agent | Right after the server is ready |
| Legal settings, wiki licence, privacy notice for forum and wiki | Founder, text by coding agents | Before opening sign-ups |
| Two or three adult moderators, a written flag process with reasons | Founder, then the community | Before opening sign-ups |
| Move MediaWiki to the next long-term line | Coding agents | Before December 2027 |

RTPP 🙏❤️
