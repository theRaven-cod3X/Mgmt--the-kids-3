# dukatd · the node program of the dukát chain

This is the program a validator runs. It uses the Cosmos SDK 0.55.2 and CometBFT 0.40.1 as ordinary dependencies, unchanged. Everything of ours is in `dukat/`, `mining/`, `envelope/` and `realm/`. It is ready for a private workshop with test coins. [The guide for the first validator](../../docs/FIRST-VALIDATOR.md) says what is still missing for a public chain.

| Folder | What is in it |
| --- | --- |
| `dukat/` | Our rules: licences, the stake cap, the validators' pay, training work, the replay of worlds |
| `mining/` | Games against Pip as transactions, worlds as NFTs, and the work of growing them ([the guide](../../docs/LIFE-MINING.md)), and the planet that all validators grow ([its rules](../../docs/PLANET.md)) |
| `daily/` | The world of the day: one board for everybody, with no transaction and no coins ([the guide](../../docs/WORLD-OF-THE-DAY.md)) |
| `ballot/` | The teller of secret ballots: it counts them with a proof and without a name ([the guide](../../docs/SECRET-BALLOTS.md)) |
| `puzzle/` | The puzzle of the day: miners search for a fair one, and players prove that they solved it without telling the answer ([the guide](../../docs/PUZZLE-OF-THE-DAY.md)) |
| `envelope/` | Payments that travel in worlds: which world carries one, what it earns, and what waits ([the guide](../../docs/PAYMENTS-IN-WORLDS.md)) |
| `realm/` | The big world: land and habitats out of the Game of Life, the replay of trips, lands and animals as NFTs ([the guide](../../docs/REALM.md)) |
| `app/` | How the modules fit together, the workshop's genesis and the Assembly's compiled contracts |
| `cmd/dukatd/` | The commands |
| `cmd/dukat-wallet/` | A second program, for a person's own computer: wallets in the terminal and a page for Keplr. [Its guide](../../docs/PRACTICE-WALLET.md) |
| `rehearse/` | One validator, then four, one that lies and one that stays away, a replaced signing key, then a signing device, a lost server and a wallet, as real processes on 127.0.0.1 |
| `proto/` | The messages. `generate.sh` turns them into the `.pb.go` file of each module |

## Where each rule lives

| Rule (the Charter, Part X) | In the program |
| --- | --- |
| Only the holder of a licence runs a validator | Checked inside staking, so no kind of transaction gets around it. No message can transfer a licence |
| The Assembly grants, confirms and takes back a licence | `MsgGrantLicence` and `MsgRevokeLicence`, accepted only from the Assembly's address |
| Without a licence no validator stays | It is jailed at the next block and cannot return until it has a licence again. Its stake is not touched. This waits while fewer than four licensed validators would remain, so licences that end on one day never stop the chain |
| Three jails in a year call for a recall | The chain counts them, sends the event `recall_due` and lists the operator in `query dukat licences`. The members decide |
| 1,000 dukáty of its own | The smallest self-bond a new validator may set |
| At most 10% commission, at most 99 validators | Checked when a validator joins; set in the genesis |
| No validator with a third of all stake, or twice an equal share | Checked on every new delegation once there are four validators. Leaving is never refused |
| The Founder's locked pools never stake | A list in the genesis. The workshop has no such pools |
| Signing two blocks: 5% and the licence | The SDK's evidence and slashing modules, then our revocation |
| Staying away: jail, and a part of the stake that grows | The SDK's slashing module, with a window of 25,000 blocks, about 14 hours. `dukat/ground.go` counts the rests of a year and takes 0.1% for the first, 1% for the second and 5% from the third on (the owner's choice of 26 December 2026) |
| All validators grow one planet | One generation in each block, a race for new ground, a warning for the first false drawing and 5% for each one after it ([rules](../../docs/PLANET.md)) |
| Below 1,000 dukáty through that penalty: 30 days to top up | Then the validator rests until it has them. This waits while fewer than four others would stay |
| 5% a year from the reserve, the rest stays owed | Paid every block to the validators that signed the block before, by their stake. A validator that was away earns nothing for that block, and its part stays in the reserve |
| Every transaction pays a base fee, and the chain burns it | `dukat/fee.go`. The price rises after a block more than half full and falls after an emptier one, by at most 12.5%. It starts at 0.001 dukát for a million gas and never falls below that. What a transaction offers on top is a tip and goes out with the validators' pay |
| Every payment travels in a world and pays a small fee for it | `envelope/`. It comes out of what the transaction offers above the base fee. Validators, Pip's purse and the world's owner share it, and the rest is burned |
| A new version of the program begins only after a vote on its checksum | `x/upgrade`, with the timelock as its only authority (`app/upgrades.go`) |
| The treasury secures the chain in equal parts | `MsgStakeTreasury`, only by vote. `MsgShareTreasuryStake` keeps the parts equal and brings the rewards home |
| Validators share more jobs by need | `MsgOfferJobs`, a daily question under seal and one sharing a day (see below). Paid from the contributor pool, with no penalty and no weight |
| Training work is paid from the contributor pool | The Assembly posts a task with `MsgPostTask`. Members hand in seals, the auditor opens the result, and whoever reached it gets an equal share if at least two did. Playing never pays |
| Every shared world is replayed | `MsgRecordWorld` runs [the keeper in tools/worldchain](../worldchain/README.md). A false world fails and is not kept |

Three things are left out on purpose. There is no `gov` module, because coins never vote. There is no `mint` module, so nothing can make new dukáty. There is no wallet command: `dukatd` cannot make, import or sign with a wallet key, and `broadcast` only sends what was signed elsewhere.

## Jobs for Pip's model

Every validator keeps the blocks. Its computer can do more, and `dukat/register.go` lists all of it in one place. A new job is a line there, a name in `app/versions.go`, a program that does it, and a vote. `dukatd query dukat jobs` or `dukat-wallet jobs` shows the day's list.

| Job | What the computer does | How the others can tell |
| --- | --- | --- |
| `answer` | Answers questions as Pip | The day's question to the model |
| `characters` | Speaks for the characters of the world game | The day's question to the model |
| `teach` | Teaches Pip's model in the background ([how](../pip-learn/README.md)) | The diary of a small lesson drawn for the day: how wrong the model still was after each of 32 steps, in coarse levels |
| `beep` | Chooses how Beep plays tomorrow's lantern games: one of four plans for each of the twelve starting animals (`mining/beep.go`), and what Beep does to the first planet (`dukat/event.go`). While a game goes on whose player closed the program, it also sends Pip's and Beep's decisions there | The twelve plans and the event, of which one may differ. The event counts only if more than half chose it |
| `watch` | Answers the day's question of every other job it takes | Its answers stand beside theirs |
| `chronicle` | Keeps every block since the first | The checksum of one old block |
| `worlds` | Serves the world game to members without a node | It goes on a made-up trip over the first planet, drawn from the day's number, by the rules that the chain uses. The answer is a checksum of every step (`cmd/dukat-wallet/tryout.go`). About a second of work |
| `gate` | Its node stands open, so other computers can connect to it | More than half of the others reached it. They knock before they report ([below](#who-knocks-at-a-door)) |
| `maps` | Looks at every square of the first planet and says where one can walk tomorrow, for [hidden ways](../../docs/REALM.md#go-on-unseen). About a minute of work when the sea has risen, else a moment | Two hashes of that map, and a look at eight lands that the day's number names |
| `proofs` | Makes the proofs of [hidden walks](../../docs/REALM.md#go-on-unseen) for players who pick this validator. It learns those walks. It is no job of the day: each player pays a groš once the chain accepts the proof | The chain checks every proof |
| `weather` | Reads the newest finished planet and works out the weather over its 4,096 lands by a fixed rule (`weather/weather.go`). A few seconds of work | The commonest weather in each of 64 regions, and the checksum of the weather over every land |
| `story` | Tells the day's news in reviewed sentences | The checksum of what happened, and which sentences the model chose |
| `post` | Carries letters between cities | More than half of the others reached it. **No program yet** |
| `train` | Trains Pip's model for a task of the Assembly | The same result from at least two (below) |

1. **An operator offers what it likes**, with `MsgOfferJobs`. No jobs ends the offer at once. Nothing is compulsory, and a weak laptop can stay a validator without any job.
2. **At the first block of a day (UTC) each one gets the job that comes first there** (`dukat/jobs.go`). Other jobs it offers can still be done in between. A validator that is jailed or out of the bonded set gets none.
   - An open training task first gets the trainers it lacks. Whoever trained for it yesterday goes on, then come those with the fewest training days. The auditor is never called, and the last computer that answers for Pip never leaves him. Any member can still train without being called.
   - Apart from the watchdogs, no job gets a second computer while another has none. The rest goes where requests waited longest for each computer. A job's wait is the middle report of those who had it yesterday, times their number. So with three or more of them, one who exaggerates changes nothing. With one or two, it can.
   - A watchdog comes only when somebody else has a job that it can check. If enough of them offer it, the second computer watches and the fourth does too. So two computers already compare, and from four on every question has three answers, and one wrong answer is outvoted. With two or three, two answers that differ leave nobody paid for that question, because nobody can tell which one is wrong.
3. **The same block draws a number, and the day's question follows from it** (`dukat/proof.go`). Before noon each computer hands in its answer under seal (`MsgSealAnswers`), after noon it opens it (`MsgOpenAnswers`). So nobody can copy. Two answers of a model may differ in 4 of 32 places, because two processors sometimes disagree about a close choice. So may two diaries of a lesson. For the news, one choice may differ, and for Beep one plan. `dukat-wallet news` shows what the storyteller counts: all blocks of the last full day by UTC, and in them only what went through. It names nobody. All other answers must be equal.
4. **Each computer reports once a day** how many seconds requests waited there, added up for each job, and whose doors it reached (`MsgReportWaiting`). Never what anybody asked.
5. **The next day the chain compares and pays.** Everyone who had a daily job, reported, answered like more than half and is still at work gets an equal share of the jobs' part of the pool's day. The pool has a budget for each year: a day is a 365th of what the pool held free when the year began and of all that came in since. Two thirds of a day are for these jobs and one third for the planet's new ground. A day that pays nobody leaves its part in the pool. What open tasks were promised is left out. The pool starts empty, and no new dukáty are made for this: the members fill it by vote, or anyone with `MsgFundPool`. A training task (`train`) is paid by the task.

**What the proof shows, and what not.** Nobody is punished for a different answer: it is not paid, and that is all, because a broken computer and a lazy one look the same from here. If only one computer had a job, there is nothing to compare, and it is paid (the Charter, Part X). Two who disagree are both unpaid. If most of them agree on a lie, it counts. The proof shows that a computer can do the job, not that it was kind to everybody who asked. What the computers agree on changes no coin, no land and no board. The map of `maps` decides over which ground a hidden walk can go.

**A computer that works by itself.** The operator's key should not lie open on it. `dukat-wallet offer WALLET answer watch chronicle --by-itself` makes a helper's key on this computer and names it in the offer. On the chain a helper may seal, open and report for this one validator, and nothing else. It holds no coins, because the treasury pays for these messages. Then `dukat-wallet work` does the day's part until it is stopped. The desktop app does both by itself: offering a job there makes the key, and the jobs are done while the app runs. Without a helper, `dukat-wallet report WALLET` sends a report by hand, but only `work` answers the day's question.

<a id="who-knocks-at-a-door"></a>**Who knocks at a door.** An offer of `gate` names the node: its ID and its address in the private network (`dukat/door.go`). `dukat-wallet` asks the node for both. What stands on a chain stays there, and a public address tells where somebody lives. So the chain takes only addresses in a Tailscale network, or `127.0.0.1` for a practice on one computer, and only while a job needs one. Before a computer reports, it looks at every node that has such a job that day. One it is connected to counts. At the others it knocks: it begins a connection as CometBFT's own nodes do, up to where the other side has proved with its key that it is that node, and goes (`cmd/dukat-wallet/knock.go`). This shows that the node could be reached twice that day, at noon and in the evening, not that it was open all day. Two validators cannot name the same node.

A chronicler needs a node that keeps every block (`min-retain-blocks = 0`, as it is by default).

If all seals of a training task are in but do not agree, nobody new is called. Another member can still hand one in, or the Assembly cancels the task. Offers do not move to a new chain; operators make them again.

**Not built yet:** the programs marked above, a service that does the jobs while the desktop app is not running, and the private connections on which a computer answers for others.

## Training work

A trainer works on their own computer and hands in a **seal**: the SHA-256 of `<task id>:<trainer's address>:<SHA-256 of the result>`. Nobody can read a result out of a seal, and a copied seal pays the copier nothing, because it holds another address. When the auditor accepts a result, its hash becomes public and anyone can check every seal. The model and the training data never touch the chain.

The contributor pool starts empty. New dukáty fill it only after the founding term, so until then someone has to send dukáty there with `MsgFundPool`, for example the treasury after a vote. Whether and how much is the Assembly's choice, and no amount is written into the program. `dukat-wallet fill-pool 100` proposes to move 100 DUKT from the treasury and takes that through its vote: about 43 minutes on a quick practice chain.

## Test it

Go 1.26.12 or newer, a C compiler and Node.js 22.13 or newer. The first run downloads the pinned modules.

```sh
go test ./app ./mining   # every rule, block by block
go test ./rehearse   # real processes; two to three minutes
# four nodes with a network each, a stranger and cut lines; needs root and Linux's ip command
sudo env "PATH=$PATH" "HOME=$HOME" DUKAT_MACHINES=1 go test -run Machines ./rehearse
```

## Build it

```sh
./build.sh dukatd
sha256sum dukatd     # must match dukatd.sha256
```

This is for Linux x86_64. The program holds a library in C and Rust that runs contracts, so `build.sh` downloads one exact C compiler (Zig) and one exact library, and checks both by SHA-256. The result is a single file with the same bytes on every machine. An ordinary `go build` works for trying things and gives other bytes. After any change to the code or its dependencies, write the new checksum to `dukatd.sha256`. The **Chain** workflow refuses a pull request where the two differ.

## Fees

`dukatd query dukat fee` shows what a million gas costs in the next block. A transaction pays for the gas it **asks for**, used or not, so ask for little more than it needs. One that offers less than the base fee is refused and costs nothing. A transaction that is let in and then fails has paid.

The floor is a number in the program: the price of an ordinary payment is then about 0.0001 dukát. The Charter names no floor, so the Assembly should confirm it before a public chain. Free voting does not depend on it: [the treasury pays for that](#democracy-is-free).

## A signing device

The Charter wants a validator's signing key on a separate device once the chain carries anything of value. The device needs only this program, a small Linux computer and a private line to the node, such as WireGuard. It calls the node, so it opens no port of its own.

```sh
# on the device
dukatd signer init --home ~/signer > device.json          # makes the key; device.json is its public half
# on the server, with device.json copied over
dukatd workshop identity NAME ADDRESS --signer device.json --signer-listen 10.0.0.2:26659
# on the device, with the address the server printed
dukatd signer run --home ~/signer --validator 12D3Koo...@10.0.0.2:26659 --chain-id dukat-workshop-1
```

- The two sides know each other's link key and speak to nobody else. The device signs for one chain only.
- The device keeps `data/priv_validator_state.json`, the record of what it signed last. That record is what stops it from signing two blocks at one height, which costs 5% and the licence. **Never run two devices with one key, and never move the key without its record.**
- If the device is away, this validator stops signing and the others go on. A node that starts without its device gives up after a few seconds, so let systemd start it again.
- The SDK writes a `config/priv_validator_key.json` into every home. A node with a device never signs with that file.

This is a key in a file on another computer. It keeps the key from whoever breaks into the server. It is not a hardware module, so whoever holds the device holds the key.

## A lost server

With a signing device, a server can burn down and nothing needed is gone. A new one gets the same `config.toml`, genesis and `node_key.json`, and takes a recent snapshot from the others instead of replaying every block. Its operator asks two other validators for a recent height and block hash and sets them under `[statesync]` in `config.toml`. The others must make snapshots (`snapshot-interval` in `app.toml`, off by default). Let them also keep more than two of them (`snapshot-keep-recent`): if one of the two is a block behind the other at that moment, the new server rejects the newest snapshot after 30 seconds and needs an older one that is still there. That can take a few minutes. `rehearse/device_test.go` does all of this.

## The Assembly

The program runs CosmWasm contracts (`wasmd` 0.80.0). Six from [contracts/](../../contracts/README.md) stand in the first block: the member list, the Assembly, its timelock, the juries, the Senate and the common life. The timelock is the chain's authority and holds the treasury, so a decision needs a proposal, a vote and the wait, and no person's key can skip them. In a workshop the validators' operators are the first members, and the first card is the Founder's.

- Code reaches the chain only through `MsgStoreContract`, and only if the Assembly approved its SHA-256. `x/wasm` itself lets nobody upload. Only the timelock may start or change a contract, again only from approved code.
- Contracts can send coins, call each other and ask whether this chain has a world. Only the timelock speaks to the chain itself. Messages to other chains, and staking from a contract, are refused.
- The compiled contracts are in `app/wasm`. `./contracts.sh` makes them again from the source, and the **Chain** workflow compares every byte.
- `workshop genesis --quick-days` makes one of the Charter's days last a minute, so a whole vote takes about 40 minutes. The contracts refuse that on any chain that is not a workshop. The licences' dates and the validators' pay keep real time.
- `workshop genesis --member ADDRESS` adds one more first member, who runs no validator, begins with 100 test dukáty and can vote at once. Repeat it for up to 50. So one person can try a vote with several wallets, and a member's initiative once ten of them endorse it. The coins come out of the treasury's part.

```sh
dukatd query wasm list-contract-by-code 2                                   # 1 members, 2 Assembly, 3 timelock, 4 juries, 5 Senate, 6 common life
dukatd query wasm contract-state smart ADDRESS '{"proposals":{}}'
```

`dukatd` cannot sign a proposal or a vote, because it holds no wallet key. `dukat-wallet` does both, in the terminal or with Keplr, and [its guide](../../docs/PRACTICE-WALLET.md) shows how.

## Juries

A member brings a case to the contract `dao-jury`, 25 members drawn by lot answer true, false or in between, and 15 of the 25 must agree. Anything else is contested. The jury has seven days from the draw: four to hand in sealed answers and three to open them. If everyone has sealed, the opening begins at once.

| A case | True | Contested |
|---|---|---|
| A fact about a world this chain has replayed | Written down, for good | Written down as contested |
| A proposal would break a promise of the Charter, claimed before its vote or while it waits afterwards. Everything about it stops until the verdict | It ends there | An ordinary proposal becomes a change to the Charter, with two votes. A vote that is over is set aside |
| One person holds several memberships | The extra ones end | Nothing happens |
| The work of a grant was done and published | The second half is paid | The second half is paid. Only a jury's no sends it back |
| What an honour was given for really happened | It stays | It stays. A jury's no strikes it |
| A mosaic in the Games keeps the rules | It stays | It stays. A jury's no takes it down |
| New code cannot wait for two votes | One vote of seven days, opened at once, by the Charter's quorum and two thirds. Then it waits three days | It is voted twice, as always |

- **The lot.** When a case opens, the contract names a round of the [League of Entropy's beacon](https://docs.drand.love/) at least ten minutes ahead. Nobody knows that number yet. Once it is out, anyone brings it to the chain, and the contract checks its signature. So neither a validator nor the person who opened the case can choose the jury.
- The member who opened the case, a proposal's author and the people a case is about never sit on its jury. Leaving the DAO after the number is out does not change who else is drawn.
- While fewer than 25 can sit, all of them do, but never fewer than nine. A workshop with quick days makes do with one.
- **The seal.** It is the SHA-256 of `case`, the case, the draw (1 or 2), the juror, the answer and 32 random bytes, each on its own line. A juror sends `{"seal":{"case":1,"hash":"..."}}` and later `{"open_answer":{"case":1,"answer":"true","salt":"..."}}`. An answer that stays closed does not count. A citizens' panel only advises, so it answers openly.
- **Silence.** A jury is heard when more than half of its seats answered. If not, closing the case draws a second jury, once. If that one is silent too, the case lapses and what it held goes on.
- **The lantern.** For each proposal `dao-jury` also draws one member who writes the best case against it, up to 2,000 letters. The moment deliberation began names the round, so anyone may bring it (`light`) and nobody can choose it. The proposer, and the Founder or the seated senators, are left out. The text (`against`) can change until the vote opens. Nothing waits for it. `{"lantern":{"proposal":1}}` asks for it.
- An appeal is a proposal with the action `set_verdict`. It goes on top, and the jury's verdict stays in the record.
- The Assembly sets the seats (9 to 501), the days (3 to 21), the share (55% to 90%) and the kinds of facts. The largest jury takes about a tenth of a block's gas.

```sh
dukatd query wasm contract-state smart JURY '{"cases":{}}'     # each case names its round
curl https://api.drand.sh/52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971/public/ROUND
```

The `signature` in the answer, turned from hex into base64, goes into `{"draw":{"case":1,"signature":"..."}}`. [`dukat-wallet jury draw`](../../docs/PRACTICE-WALLET.md#ask-a-jury) and its page do both steps.

**Pay for jury duty.** The Charter allows it and names no amount, so it is nothing until the Assembly votes one, up to 10 dukáty for a case.

- When a case closes with a verdict, every juror who answered is owed the amount that stood when the case was opened. What they answered does not matter. A juror who said nothing gets nothing, and so does a case that lapses.
- The pay comes out of the juries' own purse: the coins of the contract `dao-jury`. Only a spend voted by the Assembly fills it, so it waits seven days and stays under the treasury's yearly ceiling like any other spend.
- A juror takes the pay with `claim_pay`, and [the treasury pays the fee](#democracy-is-free). If the purse is short, they get what it holds and the rest stays owed.
- A citizens' panel is paid the same way, if any of its members answered.

```sh
dukat-wallet propose founder --title "Pay jurors 2 dukáty" --jury-pay 2
dukat-wallet propose founder --title "Fill the juries' purse" --fill-juries 200
dukat-wallet jury claim second
dukatd query wasm contract-state smart JURY '{"pay":{"addr":"dukat1..."}}'
```

**For the Assembly to confirm**, because the Charter does not say it: each proposal can be reviewed once before its vote and once after; the ten minutes; the smallest jury of nine; and the most a juror may be paid for a case, 10 dukáty.

**The citizens' panel.** Between the two votes on a change to the Charter, a member may call a panel: up to 99 members drawn by the same lot. Each says yes, no or in between, with a sentence. Their advice is published with the proposal and binds nobody.

## The Senate

`dao-senate` holds 27 seats, one for each field. It decides nothing: it proposes, says with reasons what it thinks of a proposal, suggests another wording, answers petitions and publishes papers. In the founding term the Founder does this in its place.

| Before the term ends | On a quick chain, from the first block | What happens |
|---|---|---|
| 120 days | minute 10 | Any member may stand for one seat. Ten others have to back them |
| 60 days | minute 70 | The vote opens, for 21 days. One paper approves any number of candidates for each seat |
| 39 days | minute 91 | Everyone opens their own ballot, within seven days |
| 32 days | minute 98 | A seat where nobody has more than half goes to a runoff between the first two: seven days, and seven more to open |
| 0 | minute 130 | The new Senate sits down |

- **A secret ballot.** A member hands in a seal, and opens the ballot after the vote with a zero-knowledge proof. Everybody can read what is on it, and nobody whose it is ([how that works](../../docs/SECRET-BALLOTS.md)). Until then nobody sees more than how many came in. **A ballot nobody opens does not count.** A recall is voted the same way, with 14 days.
- **An empty seat** with more than 180 days left gets a by-election, and a censured Senate is elected anew, both within 60 days. Nobody serves more than two terms in a row, and nobody who runs a validator can sit.
- **The pause.** Two thirds of the senators, or the Founder in the founding term, stop the game's writes for up to seven days, and not again for 30. Only the Assembly makes it longer. Votes, payments, staking and leaving always go on.
- `workshop genesis --founding-days N` gives a quick chain a longer founding term than 130 of its minutes, up to 1,300.

A chain in rehearsal with fewer than eleven members asks for the backing of all the others instead of ten. A member's initiative still needs ten there.

## The common life

`dao-civic` holds what the Charter's Part XI promises. Nothing in it adds weight to a vote, and no prize is a coin.

- **Honours.** Nine badges, for example for a juror whose jury gave its verdict, a senator's full term, or a validator's. A member takes an honour once the record shows what it is for. It cannot be sold or passed on. Its holder may give it back.
- **Grants.** Each year every field has the same budget: together 5% of what the treasury held when the year began. The Senate's programme for a field goes to the Assembly as one proposal. Half of a grant is paid at once, half after the work is published and a week has passed without a jury's no. Senators, and the Founder while they steer, get none.
- **The Games of Life** last 30 days in the middle of a term: the longest life, the world that most members grew together, and the best mosaic of 16 by 16 squares. While they are on, the Senate opens no new proposal.

## Democracy is free

The treasury pays the fee when a member votes, proposes, backs, sits on a jury or acts in the Senate. The transaction names the timelock as its fee granter, and the program (`app/free.go`) lets that pass only when every message goes to one of the six contracts and brings no coins, for a limited number a day. A founding or carried member needs no coin for this. A member who joined later needs an account first, so somebody has to have sent them a coin once.

## The treasury's stake

The Assembly may secure the chain with a part of the treasury (`MsgStakeTreasury`, the timelock's action `stake_treasury`). It votes on one amount for all validators together, and the chain gives each of them the same. The amount replaces the one before, so 0 takes everything back.

- Up to 5% of the treasury needs an ordinary vote, more needs the Charter's majority. Either way it waits seven days, like a spend. **The Charter says neither: both limits are for the Assembly to confirm.** How much to stake is written nowhere, so until a vote it is nothing.
- Anyone may send `MsgShareTreasuryStake`. It brings the parts back to equal after a validator joins or leaves, tops up what a punished validator lost, and sends the rewards home to the treasury. A validator in jail or without a licence gets nothing.
- What is taken back is free after 21 days. A validator who lies costs the treasury 5% of its part.
- The validators keep their usual commission, at most 10%, on the treasury's rewards.

`dukatd query dukat treasury-stake` shows what was decided and what is delegated now.

## A proposal on a copy of the chain

A node answers the question `/dukat/try` with what a proposal would change (`app/try.go`). It takes `{"proposal":1}`, or `{"kind":"ordinary","actions":[...]}` for one that is not sent yet. The node branches its latest state in memory. There the Assembly's address hands the actions to the timelock, the wait passes, and the timelock carries them out with the real contracts. The answer compares the treasury, the pools, the supply, the settings of the six contracts, the seats, the newest grants, and every person and validator that the actions name.

It does not run the blocks that would follow, so it shows no pay, no rewards and nothing that another proposal does meanwhile. An upgrade shows its plan, not the new program at work. It is a question to one node and no rule of the chain: nodes with and without it agree on every block.

`dukat-wallet try 1 --json` and the desktop program's `{"do":"try","with":{"proposal":1}}` give the same answer with a sentence for each change. An unsent proposal goes in `with.intent.proposal`.

## A new version of a running chain

A chain can go on with a newer `dukatd` and keep everything on it: coins, stake, votes, worlds and lands. It is the Cosmos SDK's own `x/upgrade`.

1. The members vote on the version's name and the SHA-256 of its program (the timelock's action `upgrade`). It takes two votes with two thirds each, like a contract's new code (the Charter, Part V). If it cannot wait, a jury can shorten that to one vote of seven days.
2. Once it is carried out, the chain names the block: about a day ahead, or a minute on a chain with quick days. `dukatd query upgrade plan` shows it.
3. At that block every node stops by itself, and the old program does not go past it. The new one does its first steps there. More than two thirds of the stake must run it before the next block.
4. If the new version fails at its first step, nothing it did is kept, and the old program still opens the same data. All validators together can then go on without it (`--unsafe-skip-upgrades BLOCK`).

On a laptop `deploy/dukat-upgrade.sh` does all of it, with `dukat-wallet new-version` for the votes and `dukat-laptop upgrade` for steps 3 and 4 ([guide](../../docs/LAPTOP-CHAIN.md#when-the-program-changes)).

**For whoever changes the chain's rules.** Every change to what a block does is a new version, also a small one:

- Add a line to `app/versions.go` with a new name, the stores of modules that are new, and what else has to change once. Never take a line out.
- The members may vote straight for a later version. Then the steps of all versions between run too, the oldest first, after the modules' own migrations. So a step may meet stored data that is newer than its own version.
- If a module's stored data changes shape, raise its `ConsensusVersion` and register a migration. The first block of the new version runs it.
- Changed contracts in `app/wasm` replace the old ones in the same block and keep what they have stored. Their `migrate` is the place to change that.
- Rehearse it: `rehearse/upgrade_test.go` takes four validators from one program to the next.
- Carry a chain of the program that runs today to this one: `OLD_SOURCE=<that commit>/tools/dukat-chain go test -run TestARunningChain ./rehearse`.

A chain that began before this existed, with `dukatd` 5c6d91ab or older, cannot do it. It needs the next section once.

## Moving to a new chain

`dukatd workshop carry` reads a **stopped** node and prints its worlds, with their whole history, its licences, with their dates and what each operator did, and its Assembly: the members with the moment each joined, the Founder, the rules they voted, the kinds of facts and every verdict of a jury. `workshop genesis --carry FILE` starts a new chain with them. Every world is replayed again before the first block, so a changed one stops the new chain. An operator whose licence was taken back or has run out, or who is not a member, cannot be one of its validators.

`workshop genesis --first-from FILE` takes only two things from the same file: the land of the first planet, and which accounts already have a world and a mined board. `deploy/dukat-fresh.sh` begins that way.

## What a validator needs before it earns

A validator signs blocks from the moment it joins. It earns from blocks and from [jobs](../../docs/PIP-NODE.md) only after its operator's own wallet has done two things once: recorded a world of its own, and mined one board (`dukat/took.go`). What it would have earned before stays in the reserve or the pool. Fees that others pay for transactions are shared by the SDK's own module and are not held back. A board that the app's separate wallet for automatic mining finds does not count, because that is another account. `dukatd query dukat took ADDRESS` shows what is done, and so does `dukat-wallet jobs`. Later chains know it too.

This holds on chains that begin with this program. `--ready-world` leaves it out, for rehearsals.

Coins, stake, open votes, open cases, approved code and open training tasks stay behind. The new chain needs a new ID.

## Known limits

- A workshop's first licences come from the genesis, not from a vote.
- In a network of exactly four, a recalled validator stays until a fifth licensed one works.
- Jurors' pay is the same for every kind of case, and a member with several wallets on one jury is paid for each. Members who bring many cases empty the purse sooner, but never the treasury: the purse holds only what a vote put there.
- A vote that fills the purse too generously cannot take the coins back. They stay there for later juries.
- What a juror says is public at once. So is a ballot on a proposal. Elections and recalls are secret, and an opened ballot has no name.
- If the beacon stops for good, no jury can be drawn until a vote moves `dao-jury` to new code. A case nobody draws within seven days lapses, and what it held goes on.
- If the whole chain stood still for more than ten minutes, a case in its very first block could name a round that is already out.
- Not on the chain: new dukáty after 2030, and the Charter's rule that a new voter has played on seven different days.
- A new computer cannot follow a chain from its first block once the chain has gone on with a newer version, because the first blocks belong to the older program. It can start from another node's recent snapshot ([A lost server](#a-lost-server)), and `dukat-laptop let-in` writes an invitation that brings a copy of the inviting node's blocks without its keys.
- An opened ballot has no name, but its time, an unusual paper or a very small vote can give somebody away ([what stays open](../../docs/SECRET-BALLOTS.md#what-stays-open)).
- If the beacon stops for good, a tie in an election or in the Games cannot be broken, and that seat stays empty.
- Stake is not counted as part of the treasury when the timelock works out its yearly limits, so while some is delegated those limits are lower.
- A transaction with a false world takes a place in a block as a refused transaction. The world itself is never recorded.
- The Assembly's ban of a solver (`MsgBanSolver`) has no action in the timelock contract yet, like the mining settings. Until it has one, only the pause after three false answers works on a running chain.
- A ban or a pause holds an address. A new wallet gets around it, at the price of a new stake.
- A stake that left a world waits seven days before it is paid out. Behind another world it can go at once.
- Tips go to all validators by stake, not to the one that made the block.
- The validators' two ninths of a growth fee go to all validators by stake, like tips, not by who played the board. A validator that is away for one block still gets its part of tips and fees, though not of the 5%.
- The rehearsals run on one computer, one of them with a separate network for each node. Four real machines still have to show the same.
- The validators on the cards are the whole network. Letting in a fifth node, or one that only watches, means changing `config.toml` on the others. On a laptop's chain `dukat-laptop let-in` does that ([guide](../../docs/DESKTOP-APP.md)).
- Nobody outside the project has reviewed this code.

## Known security flaws

The scan below reads Go code only. The library that runs contracts is compiled Rust from the CosmWasm project, and new versions of it have to be followed by hand.

`./known-flaws.sh` looks up everything the program can reach in Go's list of known flaws, and any flaw fails. It accepts one: `GO-2026-5932`, an unmaintained package with no fixed version, which the Cosmos SDK uses to write exported wallet keys as text. `dukatd` holds no wallet key, and `dukat-wallet` has no command that exports one. The exception covers that text format only, and goes when the SDK stops using it.
