# The Charter of the Game of Life DAO

*Draft for the beta. It takes effect on 25 April 2027, when the founding term begins on the testnet and the Assembly's first vote confirms it, and it carries over unchanged to the genesis of the new epoch (Part XIV).*

Every rule below is also written as code in [`public/governance.js`](../public/governance.js) and checked by [`test/governance.test.js`](../test/governance.test.js). The chain, the server and the browser count with the same rules. If this text and the code ever disagree, that is a bug, and the Assembly decides which one is right.

## Preamble

We play a game in which life depends on its neighbours. We want to decide together the same way: nobody above the others, everybody heard, every decision explained and open to everyone.

We take our ideas from Athens, where citizens decided together and juries were drawn by lot. We also take them from the European Union, where power is shared between institutions, rights come first and every decision must give its reasons. We look for what is true, what is false, and what is honestly in between, and we say which is which.

Long live Greece. Long live democracy. Long live the European Union. Long live the human race.

---

## Part I. Promises that no vote can change

These promises are **entrenched**. No vote, majority, Senate or Founder can change them.

1. **One member, one vote.** Every ballot weighs the same, however many coins, NFTs or years a member has. The Founder and the senators have one vote each, like everyone else.
2. **No veto.** Nobody can stop the Assembly from deciding: not the Senate, not the Founder, not anyone.
3. **One representative per seat.** Each field of human life has one seat in the Senate, held by one person. One person holds at most one seat.
4. **Three years.** Every Senate sits for exactly three years. Then the Assembly votes again.
5. **The right to leave.** Any member may leave at any time, with no reason given. A member who leaves keeps their NFTs.
6. **No personal data on the chain.** The chain holds proofs, numbers, pseudonymous addresses and votes. It never holds names, e-mails, faces or anything else that points to a person. Nothing about children is ever collected. These rules follow the GDPR and go further.
7. **Members are adults.** Only people of 18 and over can join. Children's voices are represented by the seat for Children and future generations.
8. **Democracy is free.** Voting, standing for election, endorsing, signing an initiative, sitting on a jury, appealing and leaving never cost a member anything. The treasury pays their fees.
9. **No coins for children, no sale, no pay for play.** The game never sells dukáty. Playing, winning or a world's rank never turn into dukáty. Children never receive any.
10. **No senator runs a validator.** Those who propose the DAO's decisions do not also keep its chain.
11. **Contracts by vote only.** New program code reaches the chain only by a vote of the Assembly, never by anyone who simply uploads it.

Some rules may change by vote, but only within fixed limits. A law can never pass with less than half of the votes. The Charter can never change with less than two thirds. An emergency pause can never last more than seven days without a vote. No vote can print more than 5% new dukáty a year, spend more than a quarter of the treasury in one year, make a new member wait more than 90 days to vote, or let the chain's validators fall below four. The code refuses anything outside these limits.

## Part II. The Assembly

The **Assembly** is every member of the DAO. It holds the vote: everything the DAO decides, it decides.

- **Membership.** A member is an adult with one account and one wallet. A person may hold only one membership. If a person is found holding more than one, a jury decides it, and the extra memberships end.
- **How a membership ends.** No vote ends a membership. It ends when the member leaves, when a jury finds that one person holds several, or when the game's server gives notice because the player's account is gone. The server may give notice only to members it added itself, and to at most 1% of the members a day. The member then has 7 days to say that they stay, and after that the server cannot end their membership again.
- **Members' initiative.** Members can put any question on the ballot themselves, without the Senate. They need the signatures of 1% of members, and at least 10. The Senate must then deliberate on it, and it goes to the vote like any other proposal.
- **Pseudonyms.** Members vote under their wallet address and may use a made-up name.
- **When a new member's vote starts (proof of game).** A new member votes once they have been a member for **30 days** and have shared games on **7 different days**. This makes a crowd of fake members slow and costly to build. The Assembly may change these numbers, but never above 90 days and 30 days of play.
- **Sleeping members.** A member who has neither voted nor played for a year is asleep. They keep every right and wake the moment they vote or play. While asleep they are not counted when a vote's turnout is measured, so a vote does not fail because of those who left without saying so.
- **Petitions.** Any member may send the Senate a petition. The Senate answers it in public within 30 days.
- **Languages.** Every proposal, opinion and result is published in every language the game speaks. A translation made by a machine is marked as one, and the original text decides.

## Part III. The Senate

The **Senate** holds the deciding work. It proposes, deliberates, amends, explains and prepares the questions. **The Assembly votes on them.** The Senate cannot vote a proposal through and cannot stop one either.

### The seats

There is one seat for each field of human life, 27 in all. The European Commission likewise has one member for each of the 27 member states. Where a figure from Greek myth truly fits a field, it gives the seat a patron. The seat of Faiths and beliefs has none on purpose, because it stands for every faith and for none.

| | Seat | Patron |
|---:|---|---|
| 1 | Mathematics | |
| 2 | Physics and astronomy | Urania |
| 3 | Chemistry and materials | |
| 4 | Life sciences | |
| 5 | Earth, climate and environment | Gaia |
| 6 | Medicine and health | Asclepius |
| 7 | Computing and artificial intelligence | Talos |
| 8 | Engineering and technology | Hephaestus |
| 9 | Economics and work | Plutus |
| 10 | Law and justice | Themis |
| 11 | Politics and public service | Eunomia |
| 12 | Psychology and the mind | Psyche |
| 13 | Society and anthropology | |
| 14 | Education and teaching | |
| 15 | Philosophy and ethics | Athena |
| 16 | History and heritage | Clio |
| 17 | Languages and translation | Hermes |
| 18 | Faiths and beliefs | |
| 19 | Literature and poetry | Calliope |
| 20 | Visual arts | |
| 21 | Music | Euterpe |
| 22 | Stage, film and dance | Terpsichore |
| 23 | Architecture and design | |
| 24 | Games and sport | Nike |
| 25 | Food, farming and crafts | Demeter |
| 26 | Journalism and media | |
| 27 | Children and future generations | |

The seat for Children and future generations is held by an adult who speaks for those who cannot vote yet.

### Duties

- **Every senator has one vote in the Assembly**, like every member.
- **Deliberation.** Every proposal goes to the Senate first, for up to **21 days**. The Senate publishes an **opinion with its reasons** (for, against, or amended with the proposer's consent). The opinion is shown next to the ballot.
- **No pocket veto.** When the 21 days are over, the vote opens, whether or not the Senate has published an opinion.
- **The Lantern.** For every proposal, one member drawn by lot writes the best case against it. The proposer and those who give the official opinion are not drawn. The text is shown beside the opinion. The member can change it until the vote opens. It stops nothing: if nobody writes, the vote opens all the same.
- **State of the DAO.** In the last year of every term, the Senate puts the **continuation** of the DAO to the vote: how it goes on, and what changes for the next three years.
- **Report.** At the end of the term, the Senate publishes a report. The Assembly votes on it (**discharge**), as the European Parliament does for the Commission's budget. A refused discharge is a public judgement, and voters remember it at the next election.
- **Conflicts of interest.** A senator declares any interest in a proposal and stays out of the Senate's deliberation on it.

## Part IV. The Founder

The Founder started the game. In this Charter he wears no crown: **no veto, and one vote**.

- **The founding term (the first three years).** The Founder steers in the Senate's place. He proposes, deliberates and publishes the opinions. He holds the admin key of the DAO's contracts, and he may use it only to carry out what the Assembly decided, or for an emergency pause (Part XII). Members' initiatives work from the first day.
- **The handover.** At the end of the founding term, the first elected Senate takes its seats. On the same day the admin key passes to the DAO's own contract, governed by this Charter, and never back to a person. The Founder keeps an **honorary chair**: a voice in the Senate, and one vote in the Assembly like everyone. After the founding term he may also stand for a seat in an election, like any member.
- **The 99 signed books.** The 99 signed books are the Founder's personal work, signed with his own key on his own machine. They are outside governance. The DAO cannot sign in his name, and his signature gives him no power in the DAO.

## Part V. How the DAO decides

| What is decided | Who must take part | Needed to pass |
|---|---|---|
| Ordinary decisions, rules within their limits, new kinds of facts about worlds, continuation, discharge | 10% of members | More than half of yes against no |
| A change to the Charter, or ending the DAO | 20% of members, **in two votes at least 30 days apart** | Two thirds of yes against no, in both votes |
| Loosening a rule that protects the members, new code for the DAO's contracts or the chain, or adding more than 50 members at once | 20% of members, **in two votes at least 30 days apart** | Two thirds of yes against no, in both votes |
| Recall of a senator, or censure of the whole Senate | 20% of members | Two thirds of yes against no |

- **Who is counted.** Turnout is measured against the members who may vote and are awake (Part II).
- **The steps.** A proposal is submitted, the Senate deliberates for up to 21 days, and then the vote is open for 14 days.
- **Stricter and looser.** A rule that protects the members is, for example, how many must take part, how long a vote or a wait lasts, how much may be spent, or how big a jury is. Making such a rule stricter is an ordinary decision. Making it looser is decided like a change to the Charter.
- **Urgent repairs.** If a fault in the code cannot wait, any member may ask a jury to say so. If the jury agrees, the new code is decided in one vote, which opens at once and stays open for 7 days. It still needs 20% of members and two thirds of yes, and it is carried out 3 days after the count.
- **The rules of the day.** A proposal is counted by the rules that were in force when its deliberation began. A later change never turns a lost vote into a won one.
- **Counting.** Abstaining counts towards the members who took part, not towards the majority. A tie is not a majority.
- **Review by lot.** Any member may claim that a proposal would break a promise of Part I. A **jury of 25 members drawn by lot** decides; not the Senate, and not the Founder. True means the proposal does not go to the vote. Contested means it may go to the vote, but only as a change to the Charter. False means it goes to the vote as proposed.
- **How a jury answers.** Jurors hand in their answers sealed and open them together at the end of the jury's time. An answer that is not opened does not count. A jury is heard only if more than half of its members answered. If it is not, a second jury is drawn once. If that one is silent too, there is no verdict, and everything goes on as if nobody had asked.
- **Secret ballots, open results.** Elections, recalls and censures use secret ballots. Each vote is sealed while the vote is open. When it closes, the votes are opened and counted without names. Everybody can check that only members voted, and each only once, but not who voted for whom. All other votes, every proposal, every opinion and every result are public, for good.
- **Reasons.** Every proposal and every Senate opinion states its reasons, in plain words.
- **A wait before acting.** An adopted decision is carried out 3 days after the count, a change to the Charter 14 days after, and a spend from the treasury 7 days after. In that time a review by lot can still be called. A recall takes effect at once. In the founding term the Founder hands an adopted decision over to be carried out. If he has not done so 14 days after the count, any member whose vote counts may, so a lost key stops no decision.
- **The citizens' panel.** Between the two votes on a change to the Charter, **99 members drawn by lot** study it and publish what they recommend, as the European Union's citizens' panels do. They advise, and the Assembly decides.

## Part VI. Elections

- **When.** The election for the next Senate happens within the old term. Nominations open **120 days** before the term ends and close 60 days before. Voting lasts 21 days, then any runoffs 7 days. The new Senate takes its seats the day the old term ends. The first election falls within the Founder's founding term.
- **Who may stand.** Any adult member may stand, for one seat, with the endorsement of **10 members**. A candidate may stand under a pseudonym and is judged by what they say and do. Nobody may serve more than **two terms in a row**.
- **How the Assembly votes.** Every member may vote in every seat's election. A ballot approves any number of candidates for that seat (approval voting). A candidate approved on **more than half** of the ballots, and ahead of everyone, wins. Otherwise the two with most approvals meet in a **runoff**.
- **Ties** are drawn by lot. The lot uses public randomness that nobody knew in advance, so anyone can redo the draw and check it.
- **Empty seats.** A seat nobody stands for stays empty. A seat that falls empty with more than 180 days of the term left gets a by-election; otherwise it waits for the next Senate.

## Part VII. Holding the Senate to account

- **Recall.** The Assembly can recall a single senator by a two-thirds vote. The seat then follows the rule for empty seats.
- **Censure.** The Assembly can censure the whole Senate by a two-thirds vote, as the European Parliament can censure the Commission. A new Senate is then elected within 60 days and serves the rest of the term. The three-year rhythm never shifts.
- **Openness.** Senators deliberate in public. The Senate publishes its agenda, its opinions and each senator's position on them.

## Part VIII. Worlds and their facts

- **Every shared world is one NFT.** A board is minted once, when its first game is shared. A game that is never shared stays on the player's device and is never minted: privacy comes first.
- **A world grows.** Each time a world is played on, its NFT gains a revision. It never becomes a new token. Every revision points to the one before it, so the world's whole life can be checked and nobody can reorder it. A world only grows: more generations than before.
- **The kinds of facts.** The Assembly decides which kinds of facts a world can carry. The Founder proposes the first kinds at genesis (*Pattern*, *Myth* and *Epoch*), and the Assembly's first vote confirms or changes them. Each new kind is a proposal like any other.
- **The facts themselves.** Any member may propose a fact about a world, for example the myth it recalls. A **jury of 25 members drawn by lot** decides it within 7 days: **true** with at least 60% of the jury, **false** with at least 60%, and otherwise **contested**. Contested is an honest answer, not a failure. Silence is not an answer: a jury that is not heard gives no verdict (Part V). Any member may take a verdict to the whole Assembly with a members' initiative. The new verdict is added on top, and the old one stays in the record. Facts are never erased.
- **Rank.** The longer a world lives and the more of its facts are found true, the higher its rank. **A rank is an honour, not money.** It pays nothing and promises nothing.
- **What a fact may never contain:** anything personal, anything about a real private person, anything against the law.

## Part IX. The dukát

The DAO has its own coin, the **dukát** (plural *dukáty*), named after the old gold coins of Central Europe. Its motto: *Counted twice, spent once.*

- **What it is for.** It pays the chain's fees, it secures the chain (validators stake it), and it fills the **treasury**, which belongs to all members.
- **What it is not.** It is not a reward for playing, and nobody promises it will be worth anything. The game never sells it. In the beta it lives on a testnet and is worth nothing at all.
- **Units.** One dukát is a million micro-dukáty (`udukat`), the unit the chain counts in. Short name: DUKT, checked once more against other coins before the first block.
- **The supply.** 11,666,667 dukáty at genesis. The plan has two stages (docs/TOKENOMICS.md):

| Stage | The project | The team | What it means |
|---|---:|---:|---|
| The seed, until 25 April 2027 | 65% | 35% | Of what opens in this stage, not of the whole supply. The team's part opens day by day from 25 December 2026: 568,379 dukáty in all, with 1,055,560 set aside for the project beside them. |
| The dukát, from 25 April 2027 | 80% | 20% | Of the whole supply: 9,333,333.6 dukáty for the project and 2,333,333.4 for the team. The seed is counted inside the team's 20%. |

- **The project's share** is the treasury. It belongs to all members, and only the Assembly spends it, by vote. Part of it may be delegated to the validators to secure the chain.
- **The team's share** pays the running costs of the project. The budget for those costs is not set yet. After the seed, the rest of the share is **locked** and opens day by day until 25 April 2030. Nothing is the team's before its day. The share is never staked, and it gives nobody a vote beyond their one (Part I).
- **On paper until there is a chain.** No dukát exists yet. The dates above say what would be open, and nobody can spend anything before the real chain starts.

- **New dukáty.** None during the founding term: then the treasury pays the validators (Part X). From the handover, or earlier if the validators' reserve holds less than two years of their pay, the Assembly sets one yearly rate by an ordinary vote, between 0% and **5%**, never above. A fifth of the new dukáty goes to the **contributor pool**; the rest to those who stake.
- **Fees.** Every transaction on our own chain pays a base fee in dukáty that rises when blocks are full and falls when they are empty, and the base fee is burned, as on Ethereum. A tip, if any, goes to the validator. The kids' and teenagers' pages never send a transaction, so they never pay one.
- **Spending the treasury.** Nobody spends it without a vote. A spend of up to 5% of the treasury is an ordinary decision. A bigger one is decided like a change to the Charter: two thirds, twice, at least 30 days apart.
- **The yearly ceiling.** Everything spent in one year stays under a **fifth** of what the treasury held when the year began. Even a captured vote could not empty the treasury: it would take years, and the members would see it coming.
- **Minting a world's NFT** costs a small fee (0.01 dukát to start), which the Assembly sets between nothing and 10 dukáty. The treasury may pay it for players.
- **Who may receive dukáty.** Only adults with a wallet: as grants voted by the Assembly, as pay for jury duty, as pay for keeping the chain running as a validator (Part X), as pay for checked training work and the other jobs for Pip's model and new ground for the planet from the contributor pool (Part X), as a share of an owner's fee for growing their world (Part X), as a share of the carrying fee when their world carries a payment (Part X), as payment for the project's running costs from the team's share, or as a gift the Assembly votes. A gift is free: it never asks for anything in return, personal details included.
- **The law.** Before dukáty are worth anything on a public chain, the DAO publishes what the EU's crypto-asset rules (MiCA) require and takes legal advice. Until then they stay on the testnet.

## Part X. The validators and the three proofs

The chain is kept by **validators**: computers, run by members, that agree on every block. In Athens a small group of councillors stayed awake in turns, day and night, so the city was never unattended. The validators do the same for the chain.

Three proofs keep them honest. Each answers a different question, and none can do another's job.

| Proof | The question | The answer |
|---|---|---|
| **Proof of stake** | Who loses something if they cheat? | Validators bond dukáty. The chain takes some away from a validator who lies. |
| **Proof of NFT** | Who may be a validator at all? | Only the holder of a **licence**: an NFT the Assembly grants by vote. It cannot be bought, sold or passed on. |
| **Proof of game** | What does the chain check, and who is a real member? | Every validator replays every shared game by the rules of Life before the chain accepts it. And a validator's operator, like every voter, is a member who really plays. |

- **Becoming a validator.** A member asks the Assembly for a licence, and the Assembly votes. The member must be an adult, must have played long enough to vote, must hold no seat in the Senate, and must bond 1,000 dukáty of their own. Coins alone never buy a place.
- **How many.** At least **4**, the fewest that survive one failure, and at most 99. A licence lasts to the end of the Senate's term, and then the Assembly confirms it again.
- **Equal weight.** What the Assembly delegates from the treasury to secure the chain goes to the validators in equal parts. Members may delegate their own dukáty too. No validator may hold a third of all stake or more, nor more than twice an equal share. A delegation that would break this is refused.
- **Faults.** Signing two different blocks is lying: 5% of the validator's stake is taken and the licence is gone for good. Staying away costs a part of the stake, and more each time: a thousandth for the first long absence in a year, a hundredth for the second, and a twentieth for each one after it. The validator rests until its operator brings it back, and nobody comes back with less than 1,000 dukáty of their own. Three long absences in one year put its recall to the vote. A drawing for a planet's new ground that the chain proves false earns nothing the first time and costs 5% of the stake every time after that. The licence stays. Whoever falls below 1,000 dukáty of their own through this penalty has 30 days to add what is missing. After that the validator rests until they have, and keeps its licence.
- **Pay.** Every bonded dukát earns **5% a year**, never more, for the blocks that its validator signed. During the founding term it comes from the **validators' reserve**: dukáty the Assembly moves there from the treasury once a year, at most 3% of the treasury a year, inside the yearly ceiling. For a block that its validator did not sign, a bonded dukát earns nothing, and that pay stays in the reserve. Later, new dukáty and tips pay first and the reserve the rest. What the reserve cannot pay yet stays owed. A validator keeps at most 10% of its delegators' rewards. The rewards on the DAO's own delegation flow back to the treasury.
- **Training work.** The useful work of proof of game. The Assembly posts a training task for Pip's model, with its reward, an auditor and how many independent trainers (at least two) must reach the same result. Only a result they agree on is paid, in equal shares, from the contributor pool. No hash puzzles: work that helps nobody is not paid.
- **Other jobs.** Every validator keeps the blocks and grows the planet. Its computer may also take other jobs: answer for Pip, teach Pip's model, play the game's characters, watch over the answers of others, keep the full chronicle, serve the game, let new computers in, make the day's weather, tell the day's news and carry letters. Once a day a fixed rule shares these jobs by need. Each day the chain asks a question that only a working computer can answer, and compares the answers. Those who had a job the day before, reported it and agreed with more than half share the jobs' part of the contributor pool's budget for the day in equal parts. No new dukáty are made for it, and nobody is punished for a different answer. If only one computer had a job, it is paid without a comparison. Before any public chain, every paid job needs a second computer.
- **New ground for the planet.** All validators grow one shared planet, a generation in each block. When it doubles, the first validator to find a drawing that lives long enough gives it its new ground, and the others check it. The finder gets a quarter of what the contributor pool's budget has for new ground in a day, or what is left of it. What nobody earns can wait for later finders, up to two days' worth. No new dukáty are made for it.
- **The pool's budget for the year.** The contributor pool pays the other jobs and the planet's new ground from a budget for each year. One day's part is a 365th of what was free in the pool when the year began and of everything that has come in since. Two thirds of it are for the jobs and one third is for new ground. What is not paid stays in the pool. What is promised for training work is kept aside first.
- **Growing a world.** A world's owner may set a fee aside for a bigger board. When the chain has checked and accepted a solver's answer, it shares that fee in nine parts: six for the solver, two for the validators by their stake, and one for the contributor pool. No new dukáty are made for it.
- **Solvers.** Whoever looks for a bigger board puts at least 1 dukát behind the world. A false answer burns 5% of it. Three false answers within 30 days put a solver to rest for 30 days, and only the Assembly bans an address for good, by vote. A stake that leaves a world comes back seven days later, or goes behind another world at once. No single validator punishes anybody: the chain's rules do, when all validators agree.
- **Carrying payments.** Every payment on the chain travels in a world and pays a small carrying fee for it. The validators, Pip's purse and the world's owner share that fee, and the rest is burned. The Assembly sets the fee and the shares. No new dukáty are made for it, and who won a game never matters.
- **Planets.** A world that has grown far enough may open a planet in the big world, and the member who opens it is its founder. The founder has its name, its first land and a place in its story, and gets no coins for it. Of the fee for the planet and for each new NFT on it, half is burned and half goes to Pip's purse. The founder cannot sell or change the planet and has no say in its game. Before a public chain does this, the DAO takes legal advice (Part IX).
- **What proof of game never does.** Playing never raises a validator's weight and never pays anyone. A machine can play a million games; weight must rest on what can be taken away and on what the Assembly gave.
- **Big worlds.** Replaying a bigger world costs more work (8 times more for each level), so fewer of them fit in one block. The Assembly sets how much work a block may hold.
- **The first node.** The Founder's server runs the first validator, because someone has to start the chain. One node alone is a workshop, not a network. The public testnet starts when four validators run on four separate machines.
- **Keys.** Once the chain carries anything of value, a validator's signing key is kept on a separate signing device, never on a server that faces the internet.

## Part XI. Honours, grants and the Games

### Honours

An honour is a badge for service. It rests on something the record shows really happened.

| Honour | Given for |
|---|---|
| The pebble | Sitting on a jury that gave its verdict. Athenians voted with pebbles. |
| The panel | Serving on a citizens' panel that published its advice. |
| The seat | Serving a full term in the Senate. |
| The watch | Keeping the chain as a validator for a full term without a lie. |
| The bridge | A translation taken into the game. |
| The work | A grant's work delivered and published for everyone. |
| The starting line | Taking part in the Games of Life. |
| The olive wreath | Winning an event of the Games of Life. |
| The first stone | Founding the game. There is one. |

- **What an honour is not.** It cannot be sold or passed on. It is worth no dukáty. It adds nothing to a member's vote or to a world's rank: one member, one vote, whatever a member has done.
- **Saying no.** A member may always refuse an honour.
- **Taking one back.** Only when a jury finds that what it was given for never happened.

### Field grants

- **An equal budget for every field.** Each year, every seat of the Senate has the same budget for work in its field. All 27 together are **5%** of the treasury as it stood when the year began, inside the treasury's yearly ceiling. The Assembly may change this share, between nothing and 10%.
- **Who proposes.** The senator of the field proposes its programme: a list of grants. In the founding term the Founder does, and the members always can, by an initiative. The Assembly votes on each field's programme.
- **What a grant pays for.** Work that serves everyone: a translation, a lesson, a study, a piece of music, a tool. The result is published for everyone to use. A grant never pays for playing.
- **Who may not receive one.** No senator while in office, and not the Founder while he steers. Grants go to adults with a wallet.
- **Limits.** One grant takes at most a quarter of its field's yearly budget, and a programme holds one grant per person.
- **Two halves.** Half is paid when the vote is carried out, and half when the work is published. If a jury finds the work was not done, the second half is not paid.
- **What is left.** What a field does not use stays in the treasury.

### The Games of Life

Once in every term the members meet to compete. The Games open at the **middle of the term** and last **30 days**, far from the elections.

| Event | How it is decided |
|---|---|
| The long life | The classic game whose world takes the most generations to settle. Fewer starting cells win a tie. Tools are welcome: finding such a world is the art. |
| The shared world | The world grown by the most different members during the Games. Everyone who grew it wins together. |
| The mosaic | The mosaic most members approve of. Each member may enter one and approve any number of others. Approving your own counts for nothing. |

- **Entering.** Members enter with games shared while the Games are on. One entry per member counts in each event: their best.
- **Proof of game.** The chain replays every entry. A false result counts for nothing.
- **The prize.** An olive wreath, as winners of the ancient Greek games were crowned: an honour, and nothing else. No dukáty, no rank, no extra vote. Everyone who takes part receives the starting line.
- **The truce.** While the Games are on, the Senate opens no new proposal, so the Assembly can play. Nothing else waits: members' initiatives, votes under way, elections, recalls, emergencies and leaving go on.
- **Fair entries.** A jury drawn by lot may strike a mosaic that breaks the rules of Part VIII.
- **New events.** The Assembly may add an event by an ordinary vote.
- **The name.** These are the Games of Life. They use none of the names or symbols that the law protects for other games.

## Part XII. Emergencies

- **Who may pause, and for how long.** Two thirds of the seated senators (in the founding term, the Founder) may pause the game's writes to the chain, to stop an attack or a serious bug. The pause ends by itself after **7 days**. After a pause has ended, only the Assembly can pause again for the next 30 days. There is one pause for the whole DAO, not one for each contract.
- **Longer pauses.** Only the Assembly can ratify a pause, for at most 30 days at a time, and then it must vote again.
- **What a pause never covers:** voting, counting, elections, lifting the pause, and a member's right to leave.

## Part XIII. Changing the Charter, going on, and ending

- **Changing the Charter.** Two thirds of the Assembly, in two votes at least 30 days apart. Part I cannot be changed at all. New code for the DAO's contracts or for the chain needs the same majority, except for an urgent repair (Part V).
- **Going on.** Every three years the Senate puts the DAO's continuation to the vote (Part III).
- **Ending.** Ending the DAO takes the same majority as changing the Charter. If it ends, every NFT stays with its holder, the code stays open for everyone, and anything the DAO holds goes where the last vote decides, for the common good.

## Part XIV. The road there

- **The workshop.** The Founder's server runs the first node alone, to build and try the chain.
- **Beta: a testnet.** Four validators on separate machines, membership as it already works today, and the founding term's rules tried out using pretend coins.
- **The founding term.** It begins on **25 April 2027**, during the Beta on the testnet. Its three years end on **25 April 2030**, the day of the handover (Part IV).
- **Testnet worlds.** Shared worlds are minted on the testnet, and the Assembly votes on kinds of facts and on facts.
- **The new epoch.** A fresh chain starts from a genesis file. Every testnet world and its whole history carry over one to one, and so does the founding term: it is not restarted at the new epoch, and its three years still end on 25 April 2030. The first rules of this Charter are written into the genesis file.

## Where these ideas come from

| Here | Where it comes from |
|---|---|
| The Assembly votes on everything | The Athenian assembly; the European Parliament, elected by citizens |
| One seat for each field | The European Commission, one member for each member state |
| The Senate proposes and explains; the Assembly decides | The Commission proposes; Parliament and Council decide |
| Members' initiative | The European Citizens' Initiative |
| Juries drawn by lot | The courts of Athens; the Court of Justice keeps everyone to the treaties |
| Entrenched promises | The Charter of Fundamental Rights |
| Reasons for every decision | The EU's duty to state reasons |
| Recall, censure, discharge | Parliament's motion of censure and discharge of the Commission |
| The right to leave | Article 50 of the Treaty on European Union |
| Two votes for a change to the Charter | Treaty changes, which every member state must ratify |
| Big spends decided like the Charter | The EU's long-term budget, which every member state must agree to |
| Juries, not the whole Assembly, decide facts | Subsidiarity: deciding at the smallest level that works |
| No senator runs a validator | The EU's rule that a member of the Commission holds no other office |
| Petitions | The right to petition the European Parliament |
| The citizens' panel | The European citizens' panels, drawn by lot |
| Every language the game speaks | The EU's rule that its laws are published in all official languages |
| The yearly spending ceiling | The ceilings of the EU's long-term budget |
| Validators who keep watch in turns | The councillors on duty in Athens, day and night |
| Honours that carry no power | The wreaths of the Greek games: glory, and no office |
| An equal budget for every field | The EU's programmes for research, culture and education |
| The truce | The truce the Greek cities kept during their games |

---

*Signed for the founding: R.P.T.P 🙏❤️*
