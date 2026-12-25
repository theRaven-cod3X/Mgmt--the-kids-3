# Full 2+1 review of the Dukát app (Claude, 25 Dec 2026)

**How this review reads the 2+1 standard:** every power, reward and rule needs a real counterweight, and a third voice, the player or member, must be able to decide between the two with enough to go on.

Asked by the owner: score every element of the app honestly, and say what each one needs for a 9 out of 10. This is a report. No game code changed. Any agent may pick up a finding: each entry stands alone and ends with **Done when**.

[Agents' notes](README.md) · [Shared handover](../HANDOVER.md) · [Rules](../RULES.md)

## Short answer

**The whole app is at 6.7 out of 10 today, and about 6.9 with the open drafts.** That is the plain average of 20 elements. It is well built underneath: chain rules, fees and key handling are the strongest parts. It loses points where a rule exists but does not yet bite, or where a player's choice does not matter.

The five that matter most:

1. **F1.** The button that proposes a new version of the chain always fails.
2. **F2.** The match against Pip has one winning recipe: three squares in a row on each board win 99 of 100 times.
3. **F3, F4.** Validators are paid for jobs on their own word. PR 336 fixes much of that, but compares nothing with one or two computers.
4. **F5.** After an upgrade no new computer can join, so the group of validators can only shrink.
5. **Four private findings** about voting and keys, see [Private findings](#private-findings).

A 9 cannot be reached by code alone. Nobody has yet watched adults play, no upgrade has gone through on four separate computers, and the chain has not run for months. I expect about 7.7 when all 25 findings are done. That is an estimate, not a promise.

## What was reviewed and run

`main` at `625d0006`, which is `7f99fc59` plus app 0.19.1 (PR 339, merged during the review). Open drafts: 336 at `adad5c82`, 328 at `2f93f249`, 338 at `be7644cf`, 305 at `f5d956ea`.

| Check, all on 25 Dec 2026 | Result |
| --- | --- |
| `go vet` and `go test ./...` in `tools/dukat-chain`, Go 1.26.12 | All pass. `dukat` and `envelope` have no test files of their own; the rehearsals in `app` cover them |
| `cargo test --locked` in `contracts` | All pass |
| `go test ./...` in `tools/dukat-net`, Go 1.27 | Passes |
| `npm test` and `vite build` in `apps/dukat` | 49 of 49, builds |
| PR 328 with 336: `go test ./app ./mining ./realm` | All pass |
| PR 305: contract tests | All pass, five of them for the lantern |
| The real app against a real one-validator chain, 16 rooms at 1280 x 800 and 390 x 844 | No console error, nothing wider than the screen |
| 6,000 matches against Pip through the chain's own `settle` | See F2 |
| `divide` of PR 336 with 1 to 12 computers | See F4 |

**Not covered.** No person played for this review. No real model ran: Pip's figures come from [PIP-NODE](../../docs/PIP-NODE.md). Nothing ran on several computers. I did not read the 35 language files, and only skimmed `realm/land.go`, the page's drawing code, and the rooms Juries, Common purse, Network, Invitations, Quests and Museum (I opened and photographed each). Scores marked * rest on that lighter look.

## Scores

"With drafts" is given where an open PR changes the score.

| Element | Today | With drafts | The two sides, and who decides | What a 9 needs |
| --- | --- | --- | --- | --- |
| Chain rules and supply | 8 | | Validators and the full check of every block; members vote on change | Months of running on separate computers, F5, F6 |
| Fees | 8.5 | | Part burned, part shared; the market sets the price | One look at real use, F7 |
| Keys and signing | 7.5 | | App asks, wallet process signs; the person reads and confirms | The private finding, an outside audit |
| Wallet pages | 7.5 | | Ease and warning; the person | F8 |
| Upgrades by vote | 6 | | Builder and voters; two votes, two thirds | F1, F5, a rehearsal on four computers |
| Validators' jobs and pay | 5.5 | 6.5 | Worker and watchdog; nobody yet settles a dispute | F3, F4 |
| My validator (room) | 7 | | Run it and leave it; the owner of the computer | F1, F9 |
| NFTs (worlds, lands, books) | 7 | | Making and trading; the owner | F10 |
| Voting, the Assembly | 7 | | For and against; the member | The private finding, F11, F12 |
| Senate | 7.5 | | Senate advises, Assembly decides; recall | First real election, F11 |
| Juries | 7.5* | 7.5* | Complaint and answer; a jury by lot | F13 |
| Create the block world (Pip, boards) | 5.5 | | Player and Pip; the board | F2, F14 |
| World of the day | 5 | | None yet: it is only shown | F15 |
| Shared planet and doubling boards | 5 | 6 | Search and check; the board | F16, F17 |
| The Block Worlds, own city | 5.8 | 6.8 | Stoic and Cynic advisers; the player as mayor | F18, F19 |
| Big world, Kocúrkovo, roles | 7* | | Rivalry by consent and helping; the player | F20 |
| Expeditions and zodiac | 6.5* | 7.5* | Risk and safety; the player | F21 |
| Pip and his model | 6.5 | | Model chooses, a second look doubts; the person picks | F22 |
| Desktop app as a whole | 7 | | Much to see and calm; the person | F23, F24 |
| Network, invitations, phone | 7* | | Open and guarded; the host | F25 |
| **Plain average** | **6.7** | **6.9** | | |

## What is already right, and should stay

- The keys never leave the wallet process. The app signs by draft number, and the text a person confirms is read back from the message itself. There is no export of keys.
- The local page checks Host and Origin, the content policy is strict, and the app's Tauri permissions are empty.
- A chain that meets an unknown version stops instead of guessing. State is deterministic, and all rehearsals agree.
- The stake cap and the floor of four licences keep one validator from growing without end.
- No game pays coins. Points are honour only.
- The six gaps of the earlier 2+1 review are closed on `main` (commit `426457cb`), and `guards.rs` proves each.
- The model never writes an answer. It picks a reviewed one, and a second look can take that back. In the 81-question exam: 51 right, none wrong.

## Findings

Order inside each group: most useful first. Severity: **high** breaks a promise of the app, **medium** weakens it, **low** is polish.

### Crypto: chain, upgrades, jobs, fees, wallets, NFTs

#### F1 · Proposing a new version always fails · high

- **Element:** Upgrades by vote, My validator. **Score:** 6
- **Evidence:** `apps/dukat/src/routes/node/+page.svelte:107-111` sends `kind: 'ordinary'` with an empty `summary`. New code needs the Charter's majority (`Action::is_code`, `contracts/dao-common/src/lib.rs:472`; `contracts/dao-timelock/src/lib.rs:191`), and the wallet refuses it before signing (`ordinary`, `cmd/dukat-wallet/intent.go:268`). Tried in the real app on a real chain: "Not done. New code for the DAO's contracts or for the chain is decided like a change to the Charter." The same draft as `charter` is accepted. The dialog also does not say that this takes two votes with two thirds.
- **Change:** send `charter`. Add a required field "What changes, and why". Say in the dialog: two votes, two thirds, and the date at which it could take effect.
- **Done when:** a test sends the exact object that the button makes to the wallet and the current contracts, and it is accepted; and the dialog names both votes.

#### F3 · Jobs are paid on the validator's own word · high

- **Element:** Validators' jobs and pay. **Score:** 5.5
- **Evidence:** on `main` a validator reports its own waiting requests and is paid for the job (`tools/dukat-chain/dukat/jobs.go`). Nothing compares an answer with another computer's. One pole, no counterweight.
- **Change:** bring in PR 336, with F4.
- **Done when:** on `main` no job is paid in full unless a second computer's answer agreed with it.

#### F4 · PR 336 compares nothing with one or two computers · high

- **Element:** Validators' jobs and pay (draft 336). **Score:** 6.5 with the draft
- **Evidence:** I ran `divide` (`dukat/jobs.go:394` on that branch) with every computer offering every job:

  | Computers | Answers for each question |
  | --- | --- |
  | 1 or 2 | One. It is paid without any comparison |
  | 3 to 9 | Two, the worker and one watchdog. If they differ, nobody knows who is wrong, and neither is paid |
  | 10 or 11 | Three for some questions |
  | 12 and more | Three for all six |

  If nobody offers `watch`, answers stay alone at any size. A watchdog must be right on up to six questions for the pay of one job. `reachedBy` counts a door as reachable when nobody else reported on it.
- **Change:** (a) pay a lone answer a small part, and show "not compared" in the app; (b) give a question its third answer before handing out rarer jobs; (c) pay the watchdog for each question it checked; (d) do not count a door that nobody else tried.
- **Done when:** tests cover 1, 2, 3, 6 and 12 computers with one wrong answer each. From four computers up the honest ones are paid and the wrong one is not. A lone answer never earns full pay.

#### F5 · After an upgrade no new computer can join · high

- **Element:** Upgrades by vote, chain rules. **Score:** 6
- **Evidence:** the app says so in the "Propose version" dialog: "Afterwards a new computer cannot join this chain yet." State snapshots are off (`cmd/dukatd/root.go:116`, `SnapshotInterval = 0`). The group of validators can only shrink after the first upgrade, against the promise of an open network.
- **Change:** turn on state snapshots, for example every 1,000 blocks with two kept, and let `join` start from one. The hash it trusts must come from two different validators or the invitation. As a second way, let `join` run the old version up to the upgrade block and then change over.
- **Done when:** a rehearsal founds a chain, upgrades it, then joins a fresh computer that reaches the head and signs a block. The sentence in the dialog is gone.

#### F6 · A shared chain has no way back from a lost computer · medium

- **Element:** Chain rules, My validator. **Score:** 8
- **Evidence:** backups exist, but restoring is refused on a shared chain, rightly, because a validator that signs twice is punished. What is left is nothing. `workshop carry` is the only export of state.
- **Change:** a written and rehearsed path: retire the lost validator, join a new computer (needs F5), and move the stake.
- **Done when:** the path is in `docs/` and a rehearsal walks it from "computer lost" to "signing again".

#### F7 · State only grows · medium

- **Element:** Fees, chain rules, shared planet. **Score:** 8.5
- **Evidence:** worlds, matches and lands stay in state for ever for a single small fee. `docs/PLANET.md` on PR 328 measures about 12 GB a year for each validator for planets alone, times four when four run on one laptop, blocks not included.
- **Change:** set a budget, for example 5 GB a year in all. Keep the last two planets whole and older ones as hash and picture. Show "disk used, and days left" in My validator.
- **Done when:** a run of 18,000 blocks, stretched to a year, stays in the budget, and the room warns 30 days before the disk is full.

#### F8 · A long page before a person feels safe with a wallet · low

- **Element:** Wallet pages. **Score:** 7.5
- **Evidence:** making a wallet (it asks for three of the words again), opening, sending and locking all work. But a first visitor meets words such as validator, licence and stake before the first own action.
- **Change:** three steps on the first evening: make a wallet, say in one tap where the paper with the words lies safe, and send a first coin to a practice member. Everything else opens after that.
- **Done when:** five adults who never had a wallet finish the three steps in ten minutes without help, and can say what happens if the words are lost.

#### F9 · My validator says too much at once · low

- **Element:** My validator. **Score:** 7
- **Evidence:** the room shows 537 words on a fresh validator. What to do now is in the middle.
- **Change:** one line on top with the state and the next step ("All is well. Nothing to do."), the rest folded.
- **Done when:** the first screen at 1280 x 800 holds the state, the next step and at most 120 words.

#### F10 · Finished worlds have little use · medium

- **Element:** NFTs. **Score:** 7
- **Evidence:** a world can be made, grown, shown and given away. After that it lies in the collection, and I found no place in the city or the big world that uses it. The limit of four lands (`LandsEach`, `realm/keeper.go`) is for each wallet, so several wallets hold more. No coin can be won, so this stays harmless, but a table of land owners would not be fair.
- **Change:** let one owned world be seen in the city, as a mosaic or a temple window, chosen by its owner. Count honours by member, not by wallet, wherever a table is shown.
- **Done when:** a world from the collection stands in its owner's city, and no table can be climbed with a second wallet.

### Voting: Assembly, Senate, juries

#### F11 · Ten practice members can outvote one person · medium

- **Element:** Voting, Senate. **Score:** 7
- **Evidence:** the practice members of a workshop chain follow fixed programs and outnumber the only real voter. That is documented and fine for learning, but the result page does not show it, so a person can take it for a real decision.
- **Change:** show "1 person, 10 practice members" beside every result. Let practice members abstain by default as soon as three people vote.
- **Done when:** each result shows both numbers, and with three people the practice members no longer decide.

#### F12 · The empty Assembly gives no first step · low

- **Element:** Voting. **Score:** 7
- **Evidence:** with no proposal the room says "There is nothing to decide now." It does not say how a proposal begins or what makes a good one.
- **Change:** two worked examples, one ordinary and one that changes the Charter, each with its waits on a time line, and "Write your own" below.
- **Done when:** a member can start a proposal from the empty room and knows its earliest date before signing.

#### F13 · A silent bearer leaves the lantern dark · medium

- **Element:** Juries (draft 305). **Score:** 7.5
- **Evidence:** one member drawn by lot writes the best case against a proposal, a true 2+1 idea. But `light` draws once and refuses a second draw (`contracts/dao-jury/src/lib.rs`, `LANTERNS.has`), so a silent bearer means no case against. Somebody has to light it by hand (`light_lantern` in the wallet). A first text may also come after the vote opened, when many have voted; only a change is refused then. The branch needs a rebase and a version of its own.
- **Change:** draw a second bearer when half of the deliberation has passed in silence. Let the validators' program light it. Show "written after the vote opened" on a late text.
- **Done when:** tests cover silence, the second draw and a late text, and no person has to start the lot.

### Games

#### F2 · One recipe beats Pip, and the prophecy is no question · high

- **Element:** Create the block world. **Score:** 5.5
- **Evidence:** 500 matches for each drawing through `settle` (`tools/dukat-chain/mining/match.go`), always with the prophecy "Life goes on":

  | Drawing, small board + big board | Player wins | Something still alive |
  | --- | --- | --- |
  | 3 + 3 squares, in a row | 99% | 99% |
  | 6 + 24, in a row | 98% | 100% |
  | 3 + 3, scattered | 7% | 97% |
  | 6 + 24, scattered | 21% | 100% |
  | 32 + 128, scattered | 68% | 100% |
  | 45 + 179, scattered | 95% | 100% |

  From 30 squares up life went on in every match, so "It dies out" is simply the wrong button. The player also gets up to 5 points for own squares that survive, and Pip gets none (`settle`; the same in `public/duel.js`).
- **Change:** ask a question that is open, such as "How many squares stand at the end?" with three ranges cut so that each is right 25 to 45% of the time. Give Pip the same survival points. With that second change alone the recipe of 3 + 3 fell from 99 to 35%, and 32 + 128 scattered from 68 to 53%. A straight 6 + 24 still won 70%, and a very full board 91%, so also ask for 12 squares or more and let at most half of each board be filled. This is a chain rule: it needs a vote, and `duel.js` must change with it.
- **Done when:** a test plays 500 matches with each of ten recipes, no recipe wins more than 65%, scattered drawings win 40 to 60%, and no answer to the prophecy is right more than half of the time.

#### F14 · Drawing on a phone is fiddly · medium

- **Element:** Create the block world. **Score:** 5.5
- **Evidence:** at 390 pixels wide the 256 squares of the big board are each under 24 pixels, so a finger covers several. "Draw for me" helps, but then it is not the player's drawing.
- **Change:** draw by dragging, zoom to a quarter, and offer patterns to place (block, blinker, glider). Add one undo.
- **Done when:** each touch target is at least 24 pixels, and a glider can be placed with two taps.

#### F15 · The world of the day can only be looked at · medium

- **Element:** World of the day. **Score:** 5
- **Evidence:** the `daily` module stores one world a day and by design has no way to a coin, wallet or vote (`tools/dukat-chain/daily/keeper.go`). That is a good guard. But there is nothing to do with it, so there is no second visit.
- **Change:** one free guess a day in the app, without any transaction: "What will it look like tomorrow?", three pictures, one true. Keep a streak on the device only. This also teaches the rules for F2.
- **Done when:** the guess works offline from the stored world, costs nothing, and leaves no trace on the chain.

#### F16 · The Planet room is empty, and high in the menu · medium

- **Element:** Shared planet, desktop app. **Score:** 5
- **Evidence:** on today's chain the room has nothing to show and stands third in the menu.
- **Change:** hide it until the chain has a planet, then let it appear with one line from Pip.
- **Done when:** a chain without a planet has no Planet room, and Ctrl+3 leads to a room with content.

#### F17 · PR 328 has never run at its real size and speed · high for that draft

- **Element:** Shared planet and doubling boards (draft 328). **Score:** 6 with the draft
- **Evidence:** the finished board is even noise by its own document. The land is drawn afterwards from a seed made from the board, so the growing itself shapes nothing a person can see. The 22 hours at real speed, the last three searches, and four separate computers were never tried. `plantWorlds` (`mining/planet.go:290`) reads every player's world within one block, so it gets slower with every player. The branch predates the world of the day.
- **Change:** rebuild it on `main`. Bound `plantWorlds` to a fixed number for each block. Let the density of life in each quarter decide height or water, so that people can see how life became land. Run the full length once on four computers.
- **Done when:** one planet finishes in real time on four computers with no missed block caused by it, a test with 10,000 worlds keeps each block under one second, and two different boards give lands whose link to the board a person can point at.

#### F18 · The city runs full, and Pip repeats himself · high

- **Element:** The Block Worlds, own city (draft 338). **Score:** 5.8 today, 6.8 with the draft
- **Evidence:** 60 days played by program on all four lands. After the temple, `nextStep` in `page/city-view.js` puts "Too many homes touch this one" before the council's wish, for up to 200 of 480 turns. Tools wear out as fast as two smithies make them (`WEAR` 0.05). Grain stores are full 38 to 66% of the time. From second 43 to 99 of the first visit there is nothing to do.
- **Change:** council wish first, then crowding. `WEAR` 0.025. Let a full store of grain feed a feast that costs grain and lifts the mood. Fill the empty minute with the first small choice between the Stoic and the Cynic.
- **Done when:** a player who only follows Pip fulfils at least three wishes by day 60 on every land, no store is full more than 40% of the time, and nobody waits longer than 20 seconds in the first five minutes.

#### F19 · No adult has been watched while playing · high

- **Element:** All games. **Score:** counts in each
- **Evidence:** every number here comes from programs. They show balance, not joy.
- **Change:** five to eight adults, 30 minutes each, nobody helping. Write down the first place where each one stops, and whether they open it again the next day.
- **Done when:** the notes, without names, are in `meta/analysis/`, and the three most frequent stops are fixed.

#### F20 · The big world lacks a common goal · medium

- **Element:** Big world, Kocúrkovo, roles. **Score:** 7
- **Evidence:** rivalry is by consent with equal stakes, a sound counterweight, and lending a hand exists. The player steers only the own figure and dog. But the two ways to play, against and with others, do not meet: I found no goal that needs several players of different roles, in the code of `realm` or in [REALM](../../docs/REALM.md).
- **Change:** one shared work each season in Kocúrkovo, such as a bridge, which needs at least three different roles. Each gives time or goods, never coins. Afterwards a name stone lists who helped.
- **Done when:** a rehearsal with three wallets in three roles finishes the work, and one wallet alone cannot.

#### F21 · "Play it safe" is always the best answer · medium

- **Element:** Expeditions and zodiac (draft 338). **Score:** 6.5 today, 7.5 with the draft
- **Evidence:** 400 companies for each of 30 combinations of goal, units and order, through the draft's own `journey.js`. "Play it safe" reached the goal every time and lost nothing. "Go on to the goal" also reached it every time, a day or two faster, and brought less home. Most trips cost more than they bring: the pass costs 538 and brings 460. So the third voice has nothing to decide. The stories are good and never cruel. The book of the sky (`page/sky.js`) is pretty, but nothing in play depends on it.
- **Change:** "Play it safe" leaves the last good behind after two waits, and "Go on" brings a third more when nothing goes wrong. `FOOD` from 5 to 3. Then let the season's sign tip the scale: under some the bold way pays more, under others the careful one, and the sky shows which before the choice. No sign may say anything about a real person.
- **Done when:** over a year of seasons neither choice is best in more than 60% of expeditions, a well chosen company brings more than it costs, and the text before the choice holds the hint.

### Pip, app and network

#### F22 · Pip knows more than he dares to say · medium

- **Element:** Pip and his model. **Score:** 6.5
- **Evidence:** in [the exam](../../docs/PIP-NODE.md#the-exam) the second look brought wrong answers from 13 to 0, and right ones from 67 to 51 of 81. The free voice failed two exams and rightly stays closed. Slovak and Czech texts wait for a native speaker. Several jobs in PR 336 rest on this model, and were never tried with it on more than one computer.
- **Change:** when the second look doubts, show two reviewed questions to tap, and count how often one of them fits. Collect, on the device only, questions that found no answer, and let the owner choose which to send in. Have a native speaker read the lessons.
- **Done when:** right answers plus right suggestions reach 70 of 81 with no wrong one, on the fresh questions too, and two computers with the real model agree on the jobs of PR 336.

#### F23 · Pip's bubble covers the page on a phone · medium

- **Element:** Desktop app, phone. **Score:** 7
- **Evidence:** at 390 pixels wide the backup reminder with its three stacked buttons covers text and buttons in every room. At 1280 it hides part of the text.
- **Change:** on small screens make it one line above the content that pushes the page down. After "Later" it rests for a week.
- **Done when:** in all rooms at 390 x 844 no button is covered, checked by a script.

#### F24 · Fourteen rooms in one list · medium

- **Element:** Desktop app. **Score:** 7
- **Evidence:** the last room, Invitations, is cut off at a height of 800 pixels. Quests holds 1,043 words. Somebody who came to play passes stake, juries and validator first.
- **Change:** three groups in the spirit of 2+1: Play, Decide, and My things. Only the group in use is open. Show rooms that need a vote or a validator once they apply.
- **Done when:** at 1280 x 800 every visible room fits without scrolling, and a new player sees six rooms or fewer.

#### F25 · One guest can hold up all the others · medium

- **Element:** Network, invitations, phone. **Score:** 7
- **Evidence:** all invited guests share 16 places at once (`tools/dukat-net/host.go:90`), and slow questions such as `tx_search` (`host.go:208`) are among them. There is no share for each guest. Guests are invited and can be removed, so this is about stability, not break-in.
- **Change:** at most four places for each guest, and two for searches in all. Show the host who is waiting.
- **Done when:** a test in which one guest asks 100 slow questions still answers another guest within two seconds.

## Private findings

Weak spots that are not fixed yet stay out of this public repository. The owner has them in full, with evidence and repairs:

- **P-V**, element Voting: two entries.
- **P-K**, element Keys and signing: two entries.

Ask the owner for the file before you work on the contracts or on the wallet's key handling. When the fix is on `main`, move the entry here.

## Suggested order

1. **App only, no vote:** F1, F16, F23, F24, F9, F12, F14, F15, F25, P-K.
2. **One upgrade by vote, tested together:** F3 with F4 and F2, F5 before it if possible, because that upgrade would otherwise close the door to new computers. P-V goes through the contracts' own change to the Charter.
3. **Drafts:** F18 and F21 in PR 338 before it merges. F13 in PR 305. F17 in PR 328, and its upgrade last, because it is the largest and the least tried.
4. **With people:** F19 and F8 as soon as F1, F2 and F18 are in. Then a new review.
