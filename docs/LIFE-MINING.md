# Playing Pip and mining worlds

**For adults with a wallet, on a practice chain with test coins.** The game itself needs none of this: anyone can play it without a wallet. The children's and teenagers' pages never send a transaction.

A game against Pip can become an NFT. Its owner can then ask for a bigger board, and other people's computers look for one that lives long enough. All validators also grow [one shared planet](PLANET.md) from everybody's worlds. The rules are in [`tools/dukat-chain/mining`](../tools/dukat-chain/mining). Worlds also [carry the chain's payments](PAYMENTS-IN-WORLDS.md) and earn from it.

## 1. Play Pip

You draw on the 8 × 8 and the 16 × 16 board and say whether life goes on or dies out. That is one transaction. In the next block the chain gives Pip his squares, lets him make his own prophecy, runs the world for up to 24 generations and writes down who won. The points are the game's own: 10 for a right prophecy, 10 shared by the squares left, and up to 5 for how much of your life survived.

**Why it is still a contest.** Anyone can work out a game of Life in advance, so something has to be unknown when you guess. That is Pip's squares: they follow the hash of the block after yours. Pip's prophecy follows from the board alone, and the program that makes it never reads yours. He does see his own squares, and he looks only four generations ahead.

**When Pip wins.** Nothing is taken. The world is the player's NFT either way, it can grow either way, and no stake is touched. Only the result and both sides' points are written on it.

**What you win.** Points on the NFT, and no coins. They cannot be spent, staked or lost. Coins on a prophecy would be betting.

A finished 32 × 32 game that was played without Pip can become an NFT too (`mint`). Either way it costs the Charter's fee of 0.01 dukát, which is burned.

## 2. Ask for a bigger board

The owner opens the world and sets a fee aside. Up to 256 × 256 the new board is twice as wide. It has to be **still developing after 9 times as many generations** as the world has lived so far (3 × 3).

A world that lived for all 24 generations grows like this:

| Board | Generations | Tries it took in our test | One check | Fee |
|---|---:|---|---:|---:|
| 64 × 64 | 216 | 1: the first try always worked | 2 ms | 0.0006 dukát |
| 128 × 128 | 1,944 | about 2 | 3 ms | 0.0074 dukát |
| 256 × 256 | 17,496 | about 2,400 | 25 ms | 0.1482 dukát |

So the first two steps are quick and the third is real work. A world that lived for fewer generations is easier at every step.

### It lives on for ever

A world of 256 × 256 can also [open a planet](REALM.md#planets) of 16,384 × 16,384 squares in the big world. That is another search with its own fee, and changes nothing here.

After 256 × 256 a world gets one last wider board, 512 × 512, and then keeps that width. Its owner can ask for **round after round without end**. In each round a big hashed drawing joins one quarter of the board, another quarter each time, and nothing that lives there is taken away. The board then has to be still developing after so many **more** generations. They add up: the world's age only ever rises.

| Round | More generations | Tries, estimated | Search on three processors | Fee |
|---|---:|---:|---:|---:|
| 1: 512 × 512 | 18,000 | 2,500 | 1 minute | 0.74 dukát |
| 2 | 19,200 | 5,000 | 2 minutes | 1.54 dukát |
| 3 | 19,800 | 7,500 | 3 minutes | 2.36 dukát |
| 10 | 21,900 | 25,000 | 11 minutes | 8.43 dukát |
| 100 | 25,875 | 250,000 | 2 hours | 95 dukát |
| 1,000 | 29,943 | 2,500,000 | 19 hours | 1,053 dukát |

One check takes about 0.2 seconds in every round, and one more round adds about 300 bytes to the chain. After round 1,024 the rounds stay as hard and as dear as that one.

**Why not 9 times again.** We played 14,952 boards of 512 × 512 as they are in round 2. One in 19 was still developing after 10,000 generations, one in 200 after 14,000 and three of them after 18,000. About half of the rest settles every 1,200 generations. Nine times 17,496 generations is out of reach for any computer, and even twice as many would take tens of millions of tries. So a round asks for a number of generations that can be found, and each doubling of the number of rounds adds 1,200 to it, which about doubles the search. More solvers share that work.

The tries are estimates from those boards. Luck decides each one: a search can take several times longer, or end at once. In our test the first three rounds took 743, 2,179 and 1,909 tries. The checks and the searches were timed on one cloud computer with four processors.

The fee is 0.0001 dukát for every million cells the validators replay. On the widest board it is multiplied by the number of the round, because the search grows with it. The owner gets it back by closing the world before somebody solves it. Pip's purse pays a part of it, if the world has [carried payments](PAYMENTS-IN-WORLDS.md).

## 3. Solve it

- **Proof of stake.** A solver first puts at least 1 dukát behind the world. It comes back whenever they leave. A false answer burns 5% of it.
- **Proof of work.** The solver's computer tries numbers. Each number is hashed into a small and a big drawing, which join the old world on the new board as in the game. On the widest board one big drawing joins it. Most boards settle too early.
- **Proof of game.** Every validator replays the answer once by the rules of Life. A true one grows the NFT, and the solver gets the owner's fee. No new coins are made, and nobody can win another player's stake.

## What stops cheating

| Trick | Why it fails |
|---|---|
| Handing in blinkers, gliders and other shapes that repeat for ever | Every cell has to be more than part of a rhythm. Each is compared with itself 1 to 60 generations later and 1 to 10 board widths later. Comparing whole boards would not be enough: a test holds a board of six common shapes that takes 7,680 generations to come round |
| Drawing a clever board by hand | The drawings come out of a hash, so nobody chooses them |
| Copying somebody's answer while it is on its way | The solver's address is part of the hash. For anyone else the number gives another board |
| Making the validators work for nothing | The replay is paid before it starts, true or false, and has a fixed ceiling |

## Try it

**On a page, with Keplr.** Set up [the practice wallet](PRACTICE-WALLET.md), run `dukat-wallet page` and open <http://127.0.0.1:8119/game.html>. You draw, make your prophecy and watch the match. Below are your worlds and those that want to grow. *Grow it* on your own world needs one signature: it asks for the bigger board, stakes 1 dukát behind the world and starts looking on your computer. When the board is found, *Finish growing* makes the world grow, and the fee comes back to you as the solver. The search keeps its place in `search.json` in the wallet's folder, which holds no key. When you close the desktop app or `dukat-wallet` and open it again, it goes on from there by itself, and a found board waits until you sign it. The app and the page share one search. *Watch its life* plays a world's whole life again: the match, each wider board, then round after round. A long history takes a while the first time, because the program plays all of it. This program works it out from the history on the chain and shows it only if every hash agrees. Pause it to walk one generation at a time, with the next six beside it. The *heat map* shows who held each square longest, and for how much of the time it was alive: the player in the chosen colour, Pip in orange, other solvers in grey. On long boards it counts about 240 generations, evenly spaced. The chain keeps which cells live, not whose they are, so on bigger boards the colours follow from the game's own rule. Pip draws there too: the small drawing counts as his while the world gets wider, and the left half of the new drawing in every later round. The rest has the solver's colour, or yours if you solved it. This changes only the picture, not the search, the fee or the chain's rules. Your computer looks for an answer with half of the processors, behind everything else that runs,, checks it, and hands it in only when you approve it in Keplr.

**A world you already finished in the game.** On the website, open a finished world of your own and choose **Export world replay**. It needs an adult profile that answered the wallet questions. On the game page here press **Bring a finished world**, pick that file, look at the board and approve it in Keplr. The 32 × 32 board it began with becomes your NFT, and the bigger ones are kept as its history. The game's server never sends a world and holds no key for this chain: only you can, with your own wallet. **The drawings and your address then stay on the chain for good.** Erasing yourself in the game cannot take them back.

**In the terminal, with a [practice wallet](PRACTICE-WALLET.md).** Each command says what it does and what it costs, and waits for your `yes`.

```sh
dukat-wallet world play my-first blue lives           # draws for you; or add your own two drawings
dukat-wallet world bring my-first pip-world-replay.json
dukat-wallet world list                               # every world; the first letters of an ID are enough below
dukat-wallet world open my-first 3fa9                 # ask for a bigger board; then somebody has to look for it
dukat-wallet world join my-second 3fa9 1              # one dukát behind the world
dukat-wallet world mine my-second 3fa9                # looks for an answer and hands it in; the owner may do this too
dukat-wallet world leave my-second 3fa9               # takes the stake back
```

**In the terminal, with any other wallet.** `dukatd` holds no wallet key. Every command prints a transaction to sign with your own wallet, and `dukatd broadcast` sends it. ADDRESS is a public address.

```sh
dukatd world play ADDRESS SMALL BIG 3 lives     # 64 and 256 characters, 0 or 1; blue
dukatd query mining worlds                      # every world, and what its owner asks for
dukatd world open ADDRESS ID 1000000            # the most you agree to pay, in micro-dukáty
dukatd world join ADDRESS ID 1000000            # one dukát behind the world
dukatd world mine ADDRESS ID                    # looks for an answer with all processors but one
dukatd query mining world ID                    # its owner, its history and its board
```

`dukatd query mining rules` shows the numbers. The factor 9, the price, the fee, the smallest stake and the penalty are settings the Assembly's address may change within fixed bounds.

## Known limits

- **A new chain.** A chain that already runs does not have this part, or has the older rules that ended at 256 × 256. It has to start again from a new genesis, and its worlds, coins and stakes are then gone. Until then, keep the `dukatd` and the `dukat-wallet` that belong to it.
- **Moving.** `workshop carry` does not take these NFTs or stakes to a new chain yet. Take stakes back first.
- **Signing.** A match, a request for a bigger board, a stake and an answer have been signed in the finished Keplr extension (0.13.53, Chrome). The tests sign the same text with throwaway keys. Keplr does not know these messages, so the page hands them over as text it can show: a sentence in the memo, such as *Stake 1 DUKT behind world 89d262*, and every field by name. Amounts in the fields are in millionths. The sentence stays on the chain with the transaction. Leave Keplr's memo and fee as they are, or the page stops.
- **A page on your own computer only.** The website's game does not send these transactions. You carry a finished world over yourself, as a file. A match against Pip on the website cannot be saved that way yet.
- **The Assembly's vote.** The timelock contract has no action for these settings yet, so today they come from the genesis.
- **The last word on a block.** The validator who makes the next block could try several blocks to give Pip worse squares. With only points to win that is harmless. It would not be if coins ever depended on a match.
- **An owner who changes their mind.** The owner may close a world while somebody is still searching. That solver's work is then unpaid.
- **Rare slow spaceships.** A shape that takes more than ten board widths to come round would count as developing. A player would have to place one in the first game, and it would have to survive every hashed drawing after that. It could only cost the owner their own fee.
- **Same drawing, first come.** A finished game does not say who drew it, so whoever mints it first owns it.
- **Before real money.** Paying for computing and selling NFTs need legal advice (MiCA) and an outside review. Nobody outside the project has looked at this code.
