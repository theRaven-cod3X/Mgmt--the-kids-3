# One planet that all validators grow

**For adults with a wallet, on a practice chain with test coins.** The rules are in [`mining/planet.go`](../tools/dukat-chain/mining/planet.go), [`mining/race.go`](../tools/dukat-chain/mining/race.go) [`dukat/ground.go`](../tools/dukat-chain/dukat/ground.go) and [`realm/shared.go`](../tools/dukat-chain/realm/shared.go).

The planet is one board of Conway's Game of Life. Nobody owns it, and no player's computer grows it: the validators do, **one generation every five seconds**. After 16,000 generations it is 16,384 squares wide and ready to be played on. From then on it is solid ground and changes no more, and the next planet begins. That takes about 22 hours. A block comes about every two seconds, and the first one after a generation is due plays it.

A new version of the chain brings it, so the members vote on it first. The planet begins in the first block of that version.

## The timetable

| Generation | Width | To find for it: a drawing that lives | Tries, estimated |
|---:|---:|---:|---:|
| 0 | 1,024 | | |
| 3,200 | 2,048 | 18,000 generations | 790 |
| 6,400 | 4,096 | 20,000 | 2,700 |
| 9,600 | 8,192 | 22,000 | 9,000 |
| 12,800 | 16,384 | 24,000 | 30,000 |
| 16,000 | ready | | |

## The finished board makes the land

After 16,000 generations life lies evenly over the whole board. It has no sea and no shape of its own. So the chain draws the land from it, in the blocks right after the planet is ready:

- **Land and sea.** The hash of the finished board, together with the chain's name, gives the seed for the same map maker that draws every [world of the game](REALM.md). The chain takes the first seed that gives enough big continents. Nobody can choose it, because nobody knows the board before it is finished.
- **Who lives where.** Each land of 256 by 256 squares reads its own piece of the board. What is alive there and lasts are the places of its animals. A piece holds hundreds of them, so the chain keeps 28 to 52 for a land, about 40 on average. Animals in the sea are left out.

Every computer works out the same land. It is then a world of the game like the others, called "Shared planet 1" until it gets a name. Everybody can walk on the first one. A later one waits until a common planet comes to life on the [map of all planets](JOINED-MAP.md), takes that place, and is reached by ship.

## The weather over the lands

The finished board also makes the weather over the first planet's lands. The rule is in [`weather/weather.go`](../tools/dukat-chain/weather/weather.go). Every computer comes to the same, and nobody can choose it.

- **A day reads a stripe.** The piece of the board over a land has 64 stripes, 8 squares wide. Each day reads the next one. How full it is, against the whole piece, gives the weather: clear, sun, clouds, mist, rain, a storm, snow or frost.
- **A year has 28 days**, seven for each season. Snow and frost come in winter only.
- **The board is that of the newest planet that was finished when the day began.** Until the first one is finished, there is no weather.
- **Validators' computers with the job `weather`** work it out for all 4,096 lands once a day, and the chain compares their answers ([the jobs](../tools/dukat-chain/README.md#jobs-for-pips-model)).

The page tells it when you touch a land on the map. It is for looking at: it changes no harvest, no city and no coin.

## The next planet

The block after a planet is ready begins the next one, with the same timetable: the second is ready at 32,000, the third at 48,000, and so on. The finished ones stay as they are and can still be played on.

On the next planet the chain plants the worlds that are new, and those that have lived on since they were last planted. A world that has not changed is not planted again. If there is none at all, the planet still grows, from the ground that the chain draws and the validators find.

## Every generation is checked

The rules of Life leave no choice, so in a generation there is nothing to find. Every validator computes it, and the chain keeps the hash of the whole board. A computer that gets another board gets another block, stands alone and stops. Nobody has to accuse it.

## The race for new ground

When the board doubles, the old one stays as the top left quarter. The other three quarters are new ground, and that is worth a race.

1. The race opens when the stage begins. Its seed follows the block before, so nobody can look in advance.
2. Each validator's computer looks for a number. The number, the seed and the validator's own address make a drawing of 256 by 256 squares, which is played alone on 512 by 512. It has to be still developing after the generations in the table. The search takes a quarter of one processor.
3. Who has found one puts it into the next block that it proposes. The others play it as well, in less than a fifth of a second. The first true one wins. It lies in the bottom right quarter, and all other new ground follows from it.
4. The finder is paid from the contributor pool. A third of the pool's day is for new ground, and a find takes a quarter of that third: about a 4,380th of the year's pool. If more than four are found on one day, the later ones take what is left of two days' thirds. No new dukáty are made, and an empty pool pays nothing.
5. If nobody finds one in time, the chain draws the ground itself and pays nobody. The planet never waits.

## False answers and silence

- **The first false drawing** is a warning. It earns nothing, and the validator is out of that race.
- **Each one after it** costs 5% of the stake. The licence stays.
- **Below 1,000 dukáty** of its own through that penalty, the operator has 30 days to add what is missing. After that the validator rests until it has them, and keeps its licence. It does not have to rest while fewer than four others would stay at work.
- **Silence** costs a part of the stake, and more each time. A validator that misses more than 23,750 of the last 25,000 blocks rests until its operator brings it back, and loses 0.1% of its stake the first time in a year, 1% the second and 5% from the third on. Nobody comes back with less than 1,000 dukáty of their own, so the operator stakes what is missing first. Three times in a year put its recall to the vote.

The program checks its own drawing before it sends it. So an honest validator never sends a false one, unless its computer is broken or its program was changed.

## Everybody's worlds

Every world that was won against Pip and settled is planted, the biggest first. At the beginning the whole board is there for them, and at each doubling the quarters beside and below the old board. What finds no room waits for the next doubling. Each world is planted once on a planet, and `planted` says where. A world wider than 512 by 512 is planted with its first 512 by 512 squares, so that everybody finds room. Its owner keeps the NFT as it is. On the planet it is only a beginning: it meets its neighbours and changes with them.

## When a laptop is switched off

If all validators are on that laptop, there are no blocks, so the planet stands still. Nothing is lost, and the time adds to the 22 hours. If three of four go on, the planet goes on with them.

The chain writes the whole board down every 400 generations. A computer that starts again takes the last one, plays at most 400 generations, compares its hash with the chain's and goes on.

## Asking for it

| Command | Answer |
|---|---|
| `dukatd query mining planet [NUMBER]` | Generation, width, what is left, the race, who found which ground, and false drawings |
| `dukatd query mining planet-picture [NUMBER]` | The planet in 512 by 512 points |
| `dukatd query mining planet-piece X Y` | One land of 256 by 256 squares |
| `dukatd query mining planted` | Whose world lies where |

Without a number the answer is about the planet that grows now.

Events: `planet_began`, `world_planted`, `ground_found`, `false_ground`, `planet_grew`, `planet_ready`, and `planet_drawn` when the land is there.

## What was measured

On a cloud computer with four processors, 25 December 2026, when a block still came every five seconds:

- Four validators, one processor each, on a planet of 16,384 squares: a block every 5.0 to 5.3 seconds, also when it doubled. Each took about 0.1 seconds of processor time for a block and at most 700 MB of memory.
- All 16,000 generations with this timetable, one after another without waiting for blocks: about three minutes.
- Four validators on a much shorter timetable to the full width. One of them always sent false drawings and lost stake from the second one on. One was killed in the middle, and then all four were stopped. All ended with the same planet.
- Four validators with a planet and a player's board both 16,384 wide, each with a hard limit of 820 MB: all went on, one was killed and came back, and all four restarted. About 630 MB of that is really used; the rest is file pages that the system can drop.
- One chain in one process for 18,000 blocks, with its state on disk as a validator keeps it: a finished planet takes about 30 MB there, and up to 100 MB for a while during its last stage. The process never took more than 530 MB. With the usual caches it had passed 2.5 GB, so the program sets smaller ones.
- So planets without end take about 30 MB for each validator every 22 hours, or about 12 GB in a year. Four validators on one laptop take four times that. The blocks themselves come on top.
- The land of one full planet: eight continents, the biggest with 344 lands, and 40 animals in a land on average.
- The upgrade from the version before, with four validators: coins, stakes, worlds and licences stayed as they were.

With a block every two seconds, 26 December 2026, on the same kind of computer:

- Four validators and a planet of 16,384 squares: a block every 1.9 seconds, and 10 generations in 47 seconds.
- A game's board of 16,384 squares beside it, with its colours: at most 0.8 seconds of one processor for a block, or 0.3 seconds on four.
- An empty block takes about 2 to 2.5 KB on the disk, so a day of them about 100 MB. Estimated from 6,600 blocks of one validator and 170 of four.

Not tried: the real 22 hours, a real search for the last three steps, and four separate computers. The tries for those steps are estimates.
