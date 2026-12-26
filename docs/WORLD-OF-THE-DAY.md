# The world of the day

Each day the practice chain draws one new world of the Game of Life. It is the same for everybody. It costs nothing, belongs to nobody and has no part in coins, stake or votes.

## See it

```sh
dukat-wallet today                    # as it is now
dukat-wallet today --day 2026-12-31   # how an earlier day ended
```

The game page (`dukat-wallet page`) shows it too, under *More*, and so does the desktop app, in the room *Planet*. *Watch it from midnight* plays its life up to now.

## Pick a colour

Which colour will have the most squares at midnight? You can pick red, green or blue until noon UTC, and change your mind until then. The page gives both times on your own clock. After midnight it tells you how the day ended. Colours that are level are both right.

It needs no wallet. Your pick stays on your device, in the browser's or the app's own store, for 30 days with a pick. Nothing is signed or sent. There are no coins, no points and no streak.

The earlier you pick, the harder it is. In a trial of 600 seeds the colour that led at the start also led at midnight in 32% of them, after one hour in 53%, after six hours in 80%, and at noon in 91%. Nearly half of the worlds only repeat themselves by noon.

## How it lives

- **The start.** The first block of a day, in UTC, makes a seed from the hash of that block and of everything the chain did before. So nobody can know the world the day before. The seed gives three drawings of 16 × 16, a red, a green and a blue one, on a board of 64 × 64 without edges.
- **The day.** It lives one generation a minute, 1,440 in all, by the game's own rule of colours. A chain that begins its day late, or takes this version at noon, shows the world at the minute it is.
- **The end.** The first block of the next day plays the whole life once, on every validator, and writes down how many squares of each colour are left, since when the world only repeated itself, and the fingerprint of the last board. That takes less than a tenth of a second.
- **A day without blocks** has no world.

In a trial of 150 seeds none died out. About one in five was still changing at midnight, and half of the others had settled by generation 519.

The validator that makes the first block could pick among a few seeds. Nothing depends on the world, so it gains nothing.

## How it comes to a chain

It is the version `world-of-the-day`, the first one a running chain can take by a vote. `bash deploy/dukat-upgrade.sh` [leads through it](LAPTOP-CHAIN.md#when-the-program-changes): two votes with two thirds of the votes each time. A chain that begins with this program has the world from its first block.

A move to a new chain (`renew`) leaves the past days behind.

## For whoever changes it

The part is `tools/dukat-chain/daily`. It has no transaction, and its keeper gets no bank, stake or vote. The rules in `life.go` can never change for days that are over, because `dukat-wallet` works them out again and compares the fingerprint.
