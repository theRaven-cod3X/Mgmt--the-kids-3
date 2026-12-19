# Handover, 19 December 2026: PIP the Bot LLM, the R.P.T.P signature and the author-privacy cleanup

Written by Claude for the next coding agent. Read it before you touch names, credits, `ai/` or git history.
Original branch: `claude/project-thread-lau5jx`. Keep automated public pull requests off.

## Follow-up verification

The rewritten branches have approved author and committer addresses and UTC offsets. Commit messages
still contain session links, including the five original handover commits. These require private
review before publication. No link was opened. See [publication review](../docs/IDENTITY.md).
The follow-up corrects the missing reserved aliases, updates the screenshots and book recovery source,
and reconciles the separate deployment, Android, forum, publication and date privacy controls. It keeps
the existing guides, art and approved technical identifiers. The cache family is unchanged. The version
advances to v23 so installed clients can load the new gallery verification module.

## What the owner asked

1. A final review so that nothing about the author leaks from the public repository.
2. The author's signature is **R.P.T.P** (it was `RTPP`).
3. The app and the project are called **PIP the Bot LLM** (they were *Violet Night*, spelled *Violent Night* in
   places, and *Silent Night X* on Google Play and in the Android app).
4. Then, by choice on a decision card: **rewrite the public history in place** (not a fresh repository).

## What changed on the branch (5 commits on top of the rewritten `main`)

| Commit | What it does |
| --- | --- |
| Sign as R.P.T.P everywhere the author's signature appears | `RTPP` became `R.P.T.P` in about 130 files: `CREDITS` and `PRIVACY_CONTACT` in `public/config.js`, the opening and end credits (`public/film.js`, `crossroads/shell.js`, `playground/shell.js`), the heroes, muses and patrons pages and their generators (`scripts/heroes.mjs`, `scripts/community-demo.mjs`, `scripts/roadmap.mjs`, `scripts/handbook.mjs`), the forum and wiki footers (`deploy/community-setup.sh`, `deploy/wiki/`), `server/pip-persona.js`, `src-tauri/Cargo.toml`, docs and tests. The Charter and tokenomics are signed with it, so the DAO book has a new edition, `1866d0487f43` (`public/dao/`). `public/nickname.js` also blocks `r.p.t.p`, `rptp`, `pip the bot llm`, `pipthebotllm` (the old names stay blocked too). |
| Call the game PIP the Bot LLM in every page, the app and the docs | Every visible *Violet Night*, *VIOLET NIGHT*, *Violent Night* and *Silent Night X* now reads *PIP the Bot LLM* (or *PIP THE BOT LLM* where the old one was in capitals): titles, menus, the manifest, `STORE_TITLE`, the Android `productName` and window title, the README, `docs/MANUAL.md`, `meta/`, `ai/`, the issue templates and the 35 languages in `public/i18n.js`. The manual's "wink at *Silent Night*" became a line about Pip the Bot and the LLM. `test/shell.test.js` now checks that the old names stay retired. |
| Keep the agents' notes from describing the author | `ai/OWNER.md`, `ai/CONVERSATION.md` and `ai/FIRST-PROMPT.md` were a profile of the author (region and time zone, family, voice habits, other accounts, hundreds of verbatim messages). Now they say only how to work with the owner. `ai/HANDOVER.md` lost the family line; the briefs, roadmap evidence (`crossroads/roadmap.js`, `docs/roadmap/ROADMAP.md`) and `meta/` no longer point at the log. `AGENTS.md`: commit with `TZ=UTC`, never copy the owner's messages in. A new test in `test/no-secrets.test.js` keeps profile words (time zone, voice habits, family) out of `ai/`. |
| Bring back the neutral owner notes after the history cleanup | The history rewrite removed those three files from older commits, and this puts the neutral versions back. |
| Hand over the rename and the privacy cleanup (this file) | This file, a few leftovers found in the self-review (below) and the pointers to this file. |

Checks on the branch: `node --test` 664 tests, 658 pass, 6 skipped (missing programs), 0 fail; `npx tsc -p .` clean;
`node scripts/untranslated.mjs` 0 waiting.

### Kept on purpose (do not "finish" the rename here)

These are machine names. Changing them breaks what is already signed, hashed, stored or installed:

- Hash and signature labels: `violent-night/game/v1|v2`, `violent-night/ledger/v1`, `violent-night/dao/v1`,
  `violent-night-book-nft/...`, `violent-night-book-pass:v1:`, `violent-night-tag`, `violent-night-analytics/v1`,
  `violent-night-meta/v1`, `violet-night/world-measurements/v1`, `violet-night-gaming-profile/v1`, the book NFT
  contract name `violent-night:book-nft` and its claim prefix (`contracts/book-nft`).
- Cache names (`public/sw.js` `violet-night-v21`, `scripts/check-offline.cjs`), the npm package name, the crate and
  library names (`violent-night`, `violent_night_lib`, used by `.github/workflows/android.yml`).
- The Android package id `digital.gameoflife.violentnight` (cannot change after the first Play upload).
- The Firebase web app names `VIOLET NIGHT` and `PIP-THE-BOT` (`scripts/firebase-web.mjs`, `deploy/FIREBASE.md`,
  `public/firebase-access.js`, `test/firebase-web.test.js`) and the wallet grant text in `public/pip-proof.js`:
  they must match the real Firebase console. If the owner renames the Firebase app, change these together.
- Older DAO book editions in `public/dao/` keep the old name and signature: an edition never changes.
- The server's wallet messages (`server/dao.js`, `server/office-api.js`, `server/sign-in.js`) now say
  *PIP the Bot LLM*; they are built by the server alone, so nothing already signed depends on them.

## The history rewrite (done 19 Dec, owner's choice)

- Backup first: a full bundle of the repository as it was, in the owner's private project folder
  (`private/history-backup-2026-12-19/before-rewrite.bundle`). It still holds the leaks: the owner deletes it.
- `git filter-repo` over every branch: the owner's personal e-mail on 11 GitHub-button merge commits became the
  account's `users.noreply.github.com` address; the Hostinger referral code (it carried a first name) became
  `REMOVED` in every commit; `ai/OWNER.md`, `ai/CONVERSATION.md`, `ai/FIRST-PROMPT.md` were removed from every
  commit (their originals are kept privately); the family sentence in old `ai/HANDOVER.md` versions was neutralised;
  every author and committer date was set to `+0000` (same instant, time zone dropped).
- All 46 branches were force-pushed with `--force-with-lease` against the backed-up tips, so nobody's newer push
  was overwritten. Deleting the 22 already-merged branches was blocked by the agent's safety mode, so they were
  force-pushed clean instead; the owner may delete them on GitHub's Branches page.
- PR bodies 1-6, 8, 9, 14-20 were edited to remove the hidden attribution comment, the "Requested by" line and
  claude.ai session and project links. The "Generated by Claude Code" footers stay.
- Verified after: every branch on GitHub equals the rewritten one; across all branches only `codex@openai.com`,
  `noreply@anthropic.com`, `noreply@github.com` and the owner's noreply address appear, all dates `+0000`; no
  personal e-mail, referral code or name in any tree; no PR body carries attribution or session links.

## Open: what only the owner can do

1. **GitHub Support:** ask them to purge cached views and `refs/pull/*` for the rewritten repository. Each pull
   request keeps its old commits (with the old e-mail) under `refs/pull/N/head`, and old commit URLs keep working
   until GitHub garbage-collects. Edit history of PR bodies: delete old revisions in each PR's "edited" menu.
2. **GitHub e-mail privacy:** Settings → Emails → *Keep my email addresses private* and *Block command line pushes
   that expose my email*. Without it the next merge-button merge writes the personal e-mail again.
3. **Server.** Keep deployment paused. A force retry can switch production. Use the full
   [recovery procedure](../deploy/HOSTINGER.md#recovery-after-a-history-rewrite) after verified backup,
   library restore, release signature and separate DAO approval for the new commit. Old approvals cannot transfer.
4. **Fresh clones.** Never merge or rebase a clone from before the rewrite. A fetch alone can retain old
   Git objects. Keep the recovery copy separate and private until rollback is verified.
5. **Google Play:** change the listing's title to PIP the Bot LLM in the Play Console (the code only changes the app
   label).
6. **The pre-rewrite backup** in the private folder: delete it when satisfied.

## Open: found in the self-review, not fixed (owner's call)

- **Owner decisions.** Keep the approved dedications, art and existing historical editions. Ask before
  changing any of them. Preserve the legal notices until qualified review. Avoid adding biographical clues.
- **External services.** Account identities, legal disclosures, domains, app listings, certificates, IP
  retention and wallet separation require an operator check. Follow [the checklist](../docs/IDENTITY.md).
- **Pull requests.** Keep automatic publication off. Check raw text for private attribution, comments,
  reviewer information and session links. Never copy a private conversation into this repository.

## Self-review: leftovers found and fixed in the last commit

- `public/i18n.js`: the German *Die Violet-Night-DAO* (a translated old name) now reads *Die DAO von PIP the Bot LLM*.
  Checked every other language: each sentence with the name carries *PIP the Bot LLM* unchanged.
- `ai/LOVABLE-INSTRUCTIONS.md`: the capitalised *VIOLENT NIGHT* in the design-studio prompt.
- `server/pip-handbook.js`: Pip's offline handbook now also recognises questions that name *pip the bot llm*
  (the old name still works).

## How to check quickly

Run from a fresh checkout. The history check counts existing links without printing matches. The branch check separately flags earlier guides still present on other tips, including the reviewed main.
Treat exit 1 as a review finding and exit 2 as incomplete. Do not print raw commit metadata.

```sh
node --test
npm run typecheck
node scripts/untranslated.mjs --check
node scripts/publication-check.mjs --branches
node scripts/publication-check.mjs --history
```
