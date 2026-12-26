# The puzzle of the day

**For adults with a wallet, on a practice chain with test coins.** Each day miners search for a small puzzle of the Game of Life. Two squares are missing from a board. Put back, the board settles into the shape in the picture after 24 steps, and there is exactly one way to do it.

The rules are in [`tools/dukat-chain/puzzle`](../tools/dukat-chain/puzzle/keeper.go), the page is `day-puzzle.html` of `dukat-wallet page`.

## Play

Press two empty squares inside the frame, then *Let it live*. That is free, needs no wallet and tells nothing to anybody. Try as often as you like.

If you want the chain to know that you solved it, your computer makes a **zero-knowledge proof**: it shows that you know the two squares, and not which ones. So nobody can copy the answer from the chain. It costs one groš (0.01 DUKT) and the network's fee, once for each puzzle. The chain counts how many you have solved. The count buys nothing, there are no streaks, and solving pays no coins.

A computer can work out the answer in a moment. The proof shows that somebody knows the answer, not that a person found it alone.

## Search

1. The first block of a day, in UTC, draws a number that nobody knew before, and one of three rare shapes.
2. A miner's computer tries numbers. Each one makes, together with the day's number and the miner's own address, a board of 8 by 8 squares inside 12 by 12, and says which two squares are missing.
3. A good one stands still after exactly 24 steps, in the shape of the day and away from the edge, and has exactly one answer. Finding one takes one processor from a few seconds to a few minutes.
4. The first one that reaches the chain is the puzzle. Every validator tries all answers, in a few thousandths of a second. Nobody can take the number of another miner, because the address is a part of it.

The app's miner does this by itself while no owner asks for a bigger board, if it may work for other people's worlds too. It needs at least 0.02 DUKT for fees.

Of each groš that a player pays, the finder gets six ninths, the validators two and the contributor pool one, as with a [growth fee](LIFE-MINING.md). No new dukáty are made. A find costs its finder about 0.0007 DUKT, and one player who proves a solution brings 0.0067. A finder cannot solve their own puzzle with the same wallet.

Yesterday's puzzle stays open until somebody has found today's. A day without a find has none.

## The proof

- **Library:** [gnark](https://github.com/Consensys/gnark) 0.16.5 by Consensys, Apache 2.0, with PLONK over BN254 and the public numbers of Aztec's Ignition ceremony. It is the same as for the [hidden walks](REALM.md#go-on-unseen). gnark's published audits are of older versions. Nothing of the cryptography is our own.
- **Our part** is the rule in `puzzle/circuit.go`: about 41,000 constraints, a third of a hidden walk's. No outsider has reviewed it. That has to happen before any real money.
- **For one player and one day.** The proof holds the chain, the player and the day, so it is worth nothing in another hand.
- A proof takes about three seconds to make and has 584 bytes. The first one takes longer, because the program works out its keys.

After a change of the rule: `go generate ./puzzle`. The three shapes and the way from a number to a board are part of the chain's rules.
