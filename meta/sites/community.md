# The community home: forum and wiki

## Review path · 19 December 2026

The public community guide explains how to turn an adult discussion into a proposal. A sample or poll does not authorize implementation. Keep the youth talk pages local, the adult preview clearly marked, and real services closed until independently verified. Before enabling any service, confirm that the larger adult view, keyboard return path, account erasure and rollback work.

[DAO review](../analysis/DAO-REVIEW.md) · [Hosting brief](../hosting/BRIEF.md) · [Analysis index](../README.md)

*The 16 December 2026 review describes proposed changes. The 15 December assessment below stands pending live verification.*

**Readiness on 15 December: 3.5 / 10** (3 in the morning; *opening soon* on every Community page is built). Criteria for 10 are in [READINESS.md](../analysis/READINESS.md).

## Who it is for

The forum and wiki are for adults aged 18 and over. The proposed sign-in uses an adult game account. Neither a URL fragment nor a guardian’s question verifies age.

| Address | Software | What it is for |
| --- | --- | --- |
| forum.gameoflife.digital | **Discourse**, as its makers ship it, in Docker | Talk, questions, ideas, polls, flags |
| wiki.gameoflife.digital | **MediaWiki** 1.43 (long-term line), on PHP with SQLite | The Charter (one page per Part), the guide to the game written by players |

Both are styled like Pip's hand-drawn pages (`deploy/forum-theme/`, `deploy/wiki/Common.css`) without changing their code, so security updates apply as shipped.

Until those services open, GitHub Issues provides forms for bugs, translations and accessibility. An administrator can enable Discussions for Q&A, Ideas and Polls under Settings → General → Features → Discussions.

## The pages that lead here

| Page | Where | Behaviour |
| --- | --- | --- |
| Community (adults' site) | `public/community.html` | Two cards. While `COMMUNITY_OPEN` is `false` (`public/config.js`) they say *opening soon* and link nowhere; then straight links to the forum and the wiki. |
| Community (Pip’s places) | `playground/community.html` | The garden and workshop offer local talk prompts. The guardian’s question currently ends at *opening soon*. Once enabled, the links lead to Mars for a separate choice. |
| Community (Mars) | `crossroads/community.html` | The same, with *Back to Mars*. |
| *Pip's games*, in the game | `public/app.js` (`games`) | A community card for adult players only, when `COMMUNITY_OPEN` is true. |

## Planned adult journey

1. An adult finds *Community* in a footer or on *Pip's games*.
2. They read the Charter on the wiki without an account.
3. To post, they choose an eligible account and approve sign-in. DAO membership is shared only on request.
4. They ask, propose an idea, vote in a poll, or flag a post. Ideas with interest become polls (open at least 7 days, one person one vote), and winning ideas become issues (`GOVERNANCE.md`).
5. From the Beta, the DAO's own votes take over the binding decisions; the forum stays the place to talk.

## Current state

- **Filled on the first run (15 Dec, Claude):** the wiki gets the guide (Main Page, one page per section, Forum rooms; protected) and the members' *Players* pages (open); the forum gets a room per Senate seat with Pip's first post (marked AI), Charter/Proposals/Ideas/Help, and the group *DAO members*, filled only from the sign-in when the player ticks it. Erasing a game account anonymises the forum account. deploy/COMMUNITY.md, *Opening day, in order*.
- **Live checks pending.** Public checks returned HTTP 503 for both services. Confirm the VPS configuration and sign-in flow before opening either service.
- **Opening requirements** include server capacity, DNS, approved mail delivery, legal settings and a wiki text licence. Keep administrative details outside the repository.
- **No dead links: verified.** The owner chose on 15 December: hidden until it runs. `COMMUNITY_OPEN` (`public/config.js`) and `OPEN` (`crossroads/community.js`, `playground/community.js`) are `false`, so every Community page says *opening soon* (evidence: `test/community-pages.test.js`, `test/places.test.js`). Set all three to `true` once the forum and the wiki answer.
- **Privacy review** must cover forum and wiki logs, retained account data, posts, moderation and erasure. Each service needs its own notice and a way to challenge decisions.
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

R.P.T.P 🙏❤️
