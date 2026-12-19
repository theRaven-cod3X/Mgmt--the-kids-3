# Violet Night DAO chamber

Open `/dao.html#account` on the adult game origin. The [domain guide](DAO-DOMAINS.md) covers the optional DAO, Senate and community aliases, routing, DNS, certificates and rollback. Keep the existing community, forum and wiki settings separate. The game and Community page both link to the chamber.

## What the visitor can do

1. Confirm this visit is for an adult. This is self-declaration. No age or birthday is saved. The six rooms are Overview, Assembly, Senate, Motions, Imperátor and My desk. Refresh and page exit discard the session from the interface.
2. Browse as a guest or use **Sign in**. MetaMask signs a short-lived sign-in message. Firebase opens the existing adult sign-in window. Sign-in can create a game account. Use the same provider on future visits. Using two providers creates separate accounts.
3. **Join the community** to follow Senate seats privately. My desk links back to each selected seat and shows an agenda for your role. Leaving the community clears the list. This does not enroll anyone in forum or wiki accounts.
4. **Join the DAO** requires a separate Cosmos Hub wallet signature through Keplr or Leap. This publishes the wallet address and generated alias through the existing membership service. The existing member sync runs if configured. Leaving requires another signature from that wallet. Public motions, votes and opinions remain visible under the alias. Do not join a real registry for a practice exercise.
5. The voting check requires a single verified wallet link, at least 30 days of membership and 7 different UTC days of authenticated shared play after joining. Ambiguous links, missing proofs or expired sessions prevent voting. The server checks standing again on each action. An account login alone confers no seat, vote, administrator session or access to funds.

## Private configuration

- Keep the existing stable `ACCOUNT_SECRET` (at least 32 characters) and the canonical `OFFICE_DOMAIN` of `gameoflife.digital`. Never rotate them to fix a login issue. The election database checks the configuration fingerprint. Mismatches lock the desk.
- Follow [FIREBASE.md](FIREBASE.md) for the adult Firebase web app in `pip-the-bot-dbd88`. Keep Firebase disabled when the configured app and verifier are unavailable. The desk uses the existing game server, including its selected SQLite or Firestore store. No new browser Firestore grants are required.
- To bind the author, first sign in on the intended adult account. In **My desk → Account setup → Show**, obtain that sign-in's private setup code. An authorized administrator independently checks ownership, then privately installs the exact code as `DAO_AUTHOR_BINDING` in the protected service environment. Never send the code in chat or store it in Git, logs or URLs. A public alias, a wallet address or a visitor-supplied claim cannot appoint anyone. Leave the setting absent until verified.
- Keep `DAO_REHEARSAL` absent in production. Only setting it to `1` on an isolated test instance allows practice elections and motions on the server calendar. Community preferences and signed DAO join and leave are real writes even with rehearsals disabled. Use fresh private test databases, a synthetic auth provider and no chain sync for QA. Never reuse rehearsal data for real tallies.
- The server keeps preferences, motions and rehearsal elections in the local office SQLite database with no public SQL access. Back it up consistently with the game store and preserve the matching service configuration through the existing private administrator workflow. Use one game process for a rehearsal. No cross-store distributed locking is provided.

## Proposed election rules for review

The draft [Charter](../docs/CHARTER.md) is unchanged. The calendar uses 25 April 2027 at 00:00 UTC as its model start. This is independent of testnet activation and ratification. The three-year founding stewardship ends on 25 April 2030. The Assembly elects representatives for 27 fields, with ten endorsements, approval voting, runoffs, term limits and vacancy elections. An unresolved tie leaves the result undecided pending an independently verifiable public draw.

**Imperátor** is a proposed separate office. RTPP serves the first four-year term through the handover on 25 April 2031. There is no additional vote, veto, spending power, signer role or contract key. Members may stand starting 90 days before handover. From 60 to 30 days before handover, eligible members each select one candidate. Up to three candidates with support advance. During the final 30 days each eligible sitting senator has one final ballot. A unique leader with support takes the next four-year term. A vacancy never extends the incumbent's term by default.

Practice motions offer four reviewed topics and structured reasons. Members can initiate and sign, with a threshold of 1% and a minimum of 10 signatures. During the founding term the verified founder may sponsor directly. Subsequently seated senators may sponsor, publish a position and reason or declare a conflict. After 21 days the Assembly gets 14 days to vote, including abstentions. Signatures, opinions and open ballots use one verified wallet per action. Election ballots are sealed and authenticated under a server-held key. The server can decrypt them. Counts are released at closure.

**Before any binding use** the Assembly must decide whether to adopt the proposed office and the proposed timetable, threshold, finalist and succession rules. Review validator exclusions, member uniqueness, recusal rules, an auditable public draw, election custody and retention. Ordinary motion quorum here uses a snapshot of registered profiles, which can include sleeping and ineligible members. The prototype cannot enact policy, amend the Charter, remove officials by recall, operate the treasury, sign releases or execute on-chain transactions. There is no switch for binding ballots.

## Verification

Run the following checks on a reviewed branch. The optional browser check uses a locally installed Playwright and Chromium without adding runtime dependencies.

```sh
node --test test/chamber-*.test.js test/dao-standing.test.js test/dao-domains.test.js
npx tsc -p .
node scripts/untranslated.mjs
node scripts/check-chamber.cjs
```

Before release verify the actual browser extensions, the approved Firebase provider and canonical domain, the senior redirects, youth host rejection, network failures, logout and accessibility with a screen reader. Verify backup restoration, the approved book migration and the signed DAO release gate against the exact release commit. Keep production unchanged until those checks pass.
