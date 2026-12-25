# Changes by vote: no code goes live without the DAO

The Assembly must approve every code change. This guide describes the server release process
and the checks that still need to be implemented on the chain.

## The road of a change

1. **A change is proposed.** Anyone writes it as a pull request; the proposal names it (the pull request, and later the
   exact commit). The proposal follows the Charter like any other: deliberation, then the vote
   (`proposalStage()` in `public/governance.js`).
2. **The Assembly votes.** One member, one vote. A change to how the game works is an *ordinary* decision; a change that
   touches the Charter's rules, loosens a rule that protects the members, or brings new code to the DAO's contracts or
   the chain is a *charter* change (two thirds, twice).
3. **The approval is written.** Use the [separate SSH keys and public Git identity](../deploy/HOSTINGER.md#only-signed-commits-go-live).
   Set `sha` to the full ID of the signed commit that the Assembly approved. Use the actual proposal ID
   in the tag name and file. The approval file stays outside Git. Its contents and tagger details become public.
   ```bash
   TZ=UTC git -c gpg.format=ssh -c user.signingkey="$HOME/.ssh/dao_approver.pub" \
     tag -s dao/P-2027-014 "${sha:?Set the approved release ID}" -F "$HOME/approval.txt"
   git push origin refs/tags/dao/P-2027-014
   ```
   with `approval.txt`:
   ```
   violent-night/approval/v1

   Proposal: P-2027-014
   Kind: ordinary
   Counted: 2027-06-02T18:00:00Z
   Result: adopted, 412 yes, 97 no, 30 abstain, of 2,104 members
   ```
   The tag's name is `dao/` and the proposal, letters, digits, dots, dashes and underscores, at most 64.
   `Kind` is `ordinary` or `charter`; nothing else can change the code. `Counted` is when the vote was counted, in UTC.
4. **The wait.** The Charter waits between counting a vote and carrying it out, so a mistake or a vote captured by
   fake members can still go to a review jury: **3 days** for an ordinary decision, **14** for a charter change
   (`executionDelayDays`). The server counts the wait from the later of two moments: `Counted`, and when it first saw
   the tag. So the tag is public on GitHub for the whole wait, and dating it back changes nothing.
5. **It goes live.** `game-deploy` (every 5 minutes) finds the approval, checks its signature against
   `/etc/game/dao_approvers`, waits out the time, then tests and deploys as always. Without a valid approval the commit
   simply waits: nothing goes on hold, nothing is changed, and the run is not a failure.

Both roles are required. Run `game-deploy --check-trust` to validate the two separate SSH key lists and `game-deploy --status` to inspect release state. A rollback must also have a valid authorized commit signature and an eligible signed DAO approval. Test independent recovery from trusted backups before enabling the new gate on an older installation.

## Who holds the approver key

- **Before the Charter takes effect (until 25 April 2027) and in the founding term (until 25 April 2030):** the Founder.
  The Charter permits use of the DAO's keys *only* to carry out what the Assembly decided (Part IV). The tag is the
  public record of doing so, with the proposal and the count in it, so every member can check it against the vote.
- **After the handover:** the DAO's own executor (a contract on the chain, or a multisig of different people that only
  carries out adopted proposals). The Founder's line is taken out of `dao_approvers`.
- The approver key is not the commit-signing key. Two different keys mean the person who writes code is not, by that
  alone, the person who approves it.

## What it does not stop (honest limits)

- **Root on the server.** The machine's administrator can always change files or the deploy script. The gate protects
  against a push, a stolen GitHub account, an agent's mistake and a merge with GitHub's button; not against root.
  That is why the Hostinger account and root's SSH keys are protected separately (deploy/HOSTINGER.md).
- **A thief of the approver key** can approve a change, but not hide it: it waits in public for days. Members who see
  an approval with no vote behind it ask for an emergency pause and a review.
- **Before the DAO is live.** With `OWNER_RELEASES=1` in the server's `deploy.conf`, a signed commit that still says
  `DAO_LIVE = false` goes live without a vote or a wait (deploy/HOSTINGER.md, "Owner releases"). It ends by itself
  with the first commit that sets `DAO_LIVE = true`.
- **Emergencies.** There is no way to skip the vote for a fix. What exists: for the contracts and the chain's program, a
  jury can find that new code cannot wait, and then one vote of seven days decides, still by two thirds; `game-deploy --rollback` (back to the
  release before, which was approved), and the Charter's emergency pause of the game's writes to the chain.
- **The analytics** (`GET /api/office/analytics`) read only; nothing in them changes code, contracts or data.

## On the chain (to build with the chain, docs/CHAIN.md)

The same approval rule must cover these contract operations.

- **Upload** of new contract code: `upload_access` = only the timelock contract (promise 11; `mayUploadContract()`).
- **Migrate** of an existing contract (charter change, or an urgent repair after a jury's yes): every DAO contract's wasm admin is the timelock contract, never a person's key.
- **Chain upgrades and settings** (`MsgSoftwareUpgrade`, `MsgUpdateParams`): the governance authority is the timelock,
  which refuses any value outside the Charter's bounds (`MONEY_BOUNDS`, `VOTE_BOUNDS`, `ENTRENCHED`) before it
  dispatches anything.
- **The timelock** carries out only adopted proposals, after `executionAt()`; in the founding term the Founder hands
  them over, and any member may 14 days after the count, so a lost key stops no decision. Every queued action is public for the whole wait.

Written by Claude for R.P.T.P 🙏❤️
