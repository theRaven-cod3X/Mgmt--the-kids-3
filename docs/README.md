# PIP the Bot LLM · Maintainer guide

If you want to draw a world, start at [How to play](../README.md). If you are reviewing the project, choose a question below. These notes cover adult operations. The garden and workshop stay separate from accounts, payments, wallets and live conversations.

## Follow one complete review

| Step | Question | Open next |
| --- | --- | --- |
| 01 · Wallets | Who controls this address? | [Compare a role, address, chain and proof](../tools/wallets/README.md). Check [custody](WALLETS.md) separately. |
| 02 · Testnet | What can we rehearse without value? | Start with the [local fixtures](TESTNET.md). On a practice chain, [make a wallet and vote](PRACTICE-WALLET.md) with test coins, in the terminal, in Keplr or in the [desktop app](DESKTOP-APP.md). Compare the [five contracts](../contracts/README.md) and [verify an unsigned plan](NEUTRON.md#verify-the-unsigned-files-offline) if the reviewed inputs are available. |
| 03 · Bridge | Is every obligation covered? | [Count six cards once](../bridge/README.md#count-six-cards-once) and check what a [paused route](BRIDGE.md) still owes. |
| 04 · DAO | Who decides? | Try the [caption proposal](DAO.md#a-worked-example). Compare the [Charter](CHARTER.md) with the [chain plan](CHAIN.md). |
| 05 · DAO review | What is still unproven? | Check the [review register](../meta/analysis/DAO-REVIEW.md) and [release approval](CHANGES-BY-VOTE.md). Which decision needs a human? |
| 06 · Community | Where does a question belong? | Follow the [music room example](https://github.com/theRaven-cod3X/The-forum/blob/main/COMMUNITY.md#from-the-music-room-to-a-useful-answer), [participation rules](../GOVERNANCE.md) and [operating guide](../deploy/COMMUNITY.md). |
| 07 · Pip’s local model | Can Pip learn a safe follow-up? | [Read the five prepared cards](PIP-LLM.md#what-a-reader-can-try). On a validator's computer, [a local model points at reviewed answers](PIP-NODE.md). Keep the experiment separate from [Pip’s public voice](PIP.md) and the [service](../deploy/PIP.md). |
| 08 · READMEs | How does the next reader find their way? | Start at [the game](../README.md#-grown-ups-corner), check the [analysis index](../meta/README.md) and [agent reviews](../ai/agents/README.md), then [return to Wallets](WALLETS.md). |

## Try a review without an account

Use the repository root, Node.js 22.13 or newer and Python 3 for the wallet self-test. All four commands work offline with public examples. Stop at a discrepancy and record the step, what you expected and what you saw.

```sh
python3 -I -B tools/wallets/wallets.py selftest
node scripts/dao-rehearsal.mjs
node scripts/bridge-rehearsal.mjs
node scripts/dao-proposal.mjs
```

1. Check that the wallet self-test passes. A real manifest still needs both readers, a separately approved fingerprint and independent evidence of who controls the treasury.
2. Compare the two clocks for the same five contracts. The exercise uses recorded responses.
3. Pause one bridge route in the example. Ten DUKT remain due. A shortfall of one base unit must also stop the route.
4. In the caption example, 12 yes, 8 no and 2 abstentions give 60% support. Compare that with the tie and low turnout. Take the fictional count to the [two clocks on the community worksheet](https://github.com/theRaven-cod3X/The-forum/blob/main/PROPOSALS.md#read-the-two-clocks).

For a wording change, check the [public answer sequence](PIP-LLM.md) before trying the lesson in an authorized research workspace. The public game works on its own. Keep lab results and draft media private. Finish by [checking which wallet claims need proof](../tools/wallets/README.md).

## Other ways in

- **Follow Pip’s story.** The [Raven site guide](../deploy/HOSTINGER.md#raven-project-map-and-author) lists each audience, its project map, the twelve stops and the author’s letter. Use only public copy on these sites.
- **Review a game result.** Start with [world measurements](../server/WORLD-MEASUREMENTS.md), then read [the manual](MANUAL.md) before publishing anything. A public result must never imply consent to share a profile.
- **Review a book.** Check [library provenance](../tools/library/README.md), then [the NFT edition checklist](../contracts/book-nft/README.md). A new edition cannot replace a historical fingerprint.
- **Review artwork.** Use the [Raven](../brand/raven/README.md), [wolf](../brand/wolf/README.md), [dukát](../brand/dukat/README.md) and [groš](../brand/gros/README.md) references. Preserve the existing dedications and attribution.
- **Review a release.** Start with [identity and privacy](IDENTITY.md), [security](../SECURITY.md), [trusted hosting](../deploy/HOSTINGER.md) and the [operating brief](../meta/hosting/BRIEF.md). A forum preview, a passing test or an unsigned transaction cannot authorize a release.

## What counts as evidence

Run the named checks on the same commit you are reviewing. Record the command, outcome, remaining uncertainty and next decision-maker. Label simulations clearly. Keep addresses, credentials and correspondence out of public notes. A new guide should have an incoming link from a related page and an obvious route back.

[Back to the game](../README.md) · [Contributing](../CONTRIBUTING.md) · [Roadmap](roadmap/ROADMAP.md)
