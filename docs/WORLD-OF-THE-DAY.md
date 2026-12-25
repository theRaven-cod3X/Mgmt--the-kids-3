# The world of the day

Each day the practice chain draws one new world of the Game of Life. It is the same for everybody. It costs nothing, belongs to nobody and has no part in coins, stake or votes.

## See it

```sh
dukat-wallet today                    # as it is now
dukat-wallet today --day 2026-12-31   # how an earlier day ended
```

The game page (`dukat-wallet page`) shows it too, and *Watch it from midnight* plays its life up to now.

## How it lives

- **The start.** The first block of a day, in UTC, makes a seed from the hash of that block and of everything the chain did before. So nobody can know the world the day before. The seed gives three drawings of 16 × 16, a red, a green and a blue one, on a board of 64 × 64 without edges.
- **The day.** It lives one generation a minute, 1,440 in all, by the game's own rule of colours. A chain that begins its day late, or takes this version at noon, shows the world at the minute it is.
- **The end.** The first block of the next day plays the whole life once, on every validator, and writes down how many squares of each colour are left, since when the world only repeated itself, and the fingerprint of the last board. That takes less than a tenth of a second.
- **A day without blocks** has no world.

In a trial of 150 seeds none died out. About one in five was still changing at midnight, and half of the others had settled by generation 519.

The validator that makes the first block could pick among a few seeds. Nothing depends on the world, so it gains nothing.

## How it comes to a chain

It is the version `world-of-the-day`, the first one a running chain can take by a vote ([steps](LAPTOP-CHAIN.md#when-the-program-changes)). **Let your other computers in before that vote:** after a new version a computer cannot follow the chain from its first block. A chain that begins with this program has the world from its first block.

A move to a new chain (`renew`) leaves the past days behind.

## For whoever changes it

The part is `tools/dukat-chain/daily`. It has no transaction, and its keeper gets no bank, stake or vote. The rules in `life.go` can never change for days that are over, because `dukat-wallet` works them out again and compares the fingerprint.
