# One planet that all validators grow

**For adults with a wallet, on a practice chain with test coins.** The rules are in [`mining/planet.go`](../tools/dukat-chain/mining/planet.go), [`mining/race.go`](../tools/dukat-chain/mining/race.go) and [`dukat/ground.go`](../tools/dukat-chain/dukat/ground.go).

The planet is one board of Conway's Game of Life. Nobody owns it, and no player's computer grows it: the validators do, **one generation in each block**. After 16,000 generations it is 16,384 squares wide and ready to be played on. From then on it is solid ground and changes no more. With a block about every five seconds that takes about 22 hours.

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

The next planet would be due at 32,000. That is only a number so far: nothing begins by itself.

## Every generation is checked

The rules of Life leave no choice, so in a generation there is nothing to find. Every validator computes it, and the chain keeps the hash of the whole board. A computer that gets another board gets another block, stands alone and stops. Nobody has to accuse it.

## The race for new ground

When the board doubles, the old one stays as the top left quarter. The other three quarters are new ground, and that is worth a race.

1. The race opens when the stage begins. Its seed follows the block before, so nobody can look in advance.
2. Each validator's computer looks for a number. The number, the seed and the validator's own address make a drawing of 256 by 256 squares, which is played alone on 512 by 512. It has to be still developing after the generations in the table. The search takes a quarter of one processor.
3. Who has found one puts it into the next block that it proposes. The others play it as well, in less than a fifth of a second. The first true one wins. It lies in the bottom right quarter, and all other new ground follows from it.
4. The finder gets a hundredth of what is free in the contributor pool. No new dukáty are made, and an empty pool pays nothing.
5. If nobody finds one in time, the chain draws the ground itself and pays nobody. The planet never waits.

## False answers and silence

- **The first false drawing** is a warning. It earns nothing, and the validator is out of that race.
- **Each one after it** costs 5% of the stake. The licence stays.
- **Below 1,000 dukáty** of its own through that penalty, the operator has 30 days to add what is missing. After that the validator rests until it has them, and keeps its licence. It does not have to rest while fewer than four others would stay at work.
- **Silence** costs no stake. A validator that misses more than 9,500 of the last 10,000 blocks rests until its operator brings it back. Three times in a year put its recall to the vote.

The program checks its own drawing before it sends it. So an honest validator never sends a false one, unless its computer is broken or its program was changed.

## Everybody's worlds

Every world that was won against Pip and settled is planted, the biggest first. At the beginning the whole board is there for them, and at each doubling the quarters beside and below the old board. What finds no room waits for the next doubling. Each world is planted once, and `planted` says where. Its owner keeps the NFT as it is. On the planet it is only a beginning: it meets its neighbours and changes with them.

## When a laptop is switched off

If all validators are on that laptop, there are no blocks, so the planet stands still. Nothing is lost, and the time adds to the 22 hours. If three of four go on, the planet goes on with them.

The chain writes the whole board down every 400 generations. A computer that starts again takes the last one, plays at most 400 generations, compares its hash with the chain's and goes on.

## Asking for it

| Command | Answer |
|---|---|
| `dukatd query mining planet` | Generation, width, what is left, the race, who found which ground, and false drawings |
| `dukatd query mining planet-picture` | The planet in 512 by 512 points |
| `dukatd query mining planet-piece X Y` | One land of 256 by 256 squares |
| `dukatd query mining planted` | Whose world lies where |

Events: `planet_began`, `world_planted`, `ground_found`, `false_ground`, `planet_grew`, `planet_ready`.

## What was measured

On a cloud computer with four processors, 25 December 2026:

- Four validators, one processor each, on a planet of 16,384 squares: a block every 5.0 to 5.3 seconds, also when it doubled. Each took about 0.1 seconds of processor time for a block and at most 700 MB of memory.
- All 16,000 generations with this timetable, one after another without waiting for blocks: about three minutes.
- Four validators on a much shorter timetable to the full width. One of them always sent false drawings and lost stake from the second one on. One was killed in the middle, and then all four were stopped. All ended with the same planet.
- The upgrade from the version before, with four validators: coins, stakes, worlds and licences stayed as they were.

Not tried: the real 22 hours, a real search for the last three steps, and four separate computers. The tries for those steps are estimates.
