# Payments that travel in worlds

**For adults with a wallet, on a practice chain with test coins.** Every payment on the dukát chain travels in a world of the Game of Life. A world that carries payments earns a small fee for its owner, for the validators and for Pip's purse. The code is in [`tools/dukat-chain/envelope`](../tools/dukat-chain/envelope). How a world begins and grows is in [Playing Pip and mining worlds](LIFE-MINING.md).

## The rules

1. **One generation carries one payment.** Only generations that every validator has checked count: those of the first game, those of each solved board, and those the validators play on afterwards.
2. **The chain picks the world by a fixed rule.** Nobody can choose or guess. Worlds of the right size take turns. If none has room, a bigger one helps out. If there is none either, the fee waits for a world that can grow. Otherwise the payment goes to the *common world*, which nobody owns.
3. **Coins always arrive at once.** Only the fee can wait.
4. **Bigger payments need bigger worlds.**

| Payment | Smallest board | Carrying fee |
|---|---:|---:|
| up to 10 dukáty | 32 × 32 | 0.0001 dukát |
| up to 100 | 64 × 64 | 0.0002 |
| up to 1,000 | 128 × 128 | 0.0004 |
| more | 256 × 256 or wider | 0.0008 |

The carrying fee comes on top of the network's fee for the computing, which is still burned. It is a part of the fee your wallet shows, so a payment never takes more than you signed.

## Who gets the carrying fee

Validators get 30%. Pip's purse gets 20%. The owner's part follows how many payments the world has carried, one for each generation:

| The world has carried | The owner gets |
|---|---:|
| fewer than 24 | 20% |
| 24 to 239 | 30% |
| 240 to 2,183 | 40% |
| 2,184 or more | 50% |

What is left is burned. In the common world the owner's part is burned too. No new dukáty are made, and who won the match does not matter.

**Pip's purse** is an account without a key. It takes no plain transfers. It only helps a world to grow, and never with more than that world's payments have brought it.

## A world's life

- **It lives on.** When its checked generations are used up, the validators play its board on, some at a time, as long as something new still happens there.
- **It rests.** When its life settles, it carries nothing more. Up to three fees for each payment it has carried may wait, but never more than the next board has room for.
- **Growing wakes it.** A solved board brings all its generations as new room, and the waiting fees are paid out. From 1,024 × 1,024 on, each step brings 2,000 generations. A payment changes nothing on such a board: it uses up a generation the chain has played. When a board as wide as a planet has used up its own, it carries nothing more.
- **Fees wait for up to 30 days.** Then they go to the common world.

While somebody is asked to solve a bigger board, the world stands still, so the question cannot change.

## Growing by itself

The owner can ask for a bigger board by hand at any time, or let the world do it. It then asks as soon as **the owner's part of the waiting fees covers what growing costs**. Pip's purse gives its part, and the owner's deposit pays the rest. Half of what the world earns refills the deposit until the next growth is covered.

- The owner sees how many fees wait, what they would bring, and what growing costs.
- Without enough in the deposit nothing happens, and the page says so.
- Pausing gives the unused deposit back at once. A request that is open already goes on.
- Whoever gives the world away first gets what it has earned and its deposit.
- Somebody's computer still has to find the board. The chain cannot do that by itself.

## Try it

On the game page of `dukat-wallet page`, each of your worlds shows what it carries. In the terminal:

```sh
dukat-wallet world list my-first             # what your worlds carry, and what waits
dukat-wallet world auto my-first 3fa9 0.5    # let it grow by itself, with half a dukát as its deposit
dukat-wallet world pause my-first 3fa9       # stop that, and take the unused deposit back
dukat-wallet world collect my-first 3fa9     # take what it has earned
dukatd query envelope world ID               # the same for any world
dukatd query envelope totals                 # Pip's purse, and all payments so far
dukatd query envelope rules                  # the numbers above
```

## What is not a payment

Taking part in decisions stays free: coins to or from the Assembly's four contracts are not carried. Neither are stakes, rewards, fees and everything else between an account and the chain itself. Transfers to several people count once for each. So do those that somebody makes for you with your permission, and those a contract makes.

## Known limits

- **A new chain.** A chain that already runs does not have this part. It has to start again from a new genesis.
- **Few payments, little income.** In a simulation with about 200 worlds, 16% of them were in profit at 1,000 payments a day and 97% at 10,000. These are results of a model, not a promise.
- **Very many payments.** On the widest board each round costs more than the one before. In the same simulation with 300,000 payments a day, the waiting fees no longer covered that. Worlds stopped growing by themselves, and 40% to 51% of the payments went to the common world.
- **Fewer payments in a block.** Finding a world adds 20,000 gas to a payment, about a fifth more than an ordinary one takes.
- **Keplr's own Send button.** The wallet page works out the right fee. In Keplr itself, "low" covers payments up to 10 dukáty, "average" up to 1,000 and "high" any amount. A fee that is too small is refused before anything is paid.
- **Moving.** `workshop carry` does not take earnings, deposits or waiting fees to a new chain yet. Collect and pause first.
- **The Assembly's vote.** The timelock contract has no action for these numbers yet, so today they come from the genesis.
- **The Charter.** Part X names the carrying fee and who shares it since 25 December 2026. The numbers above are the practice chain's, and the Assembly sets them.
- **Before real money.** An NFT that brings income needs legal advice (MiCA and securities law) and an outside review. Nobody outside the project has looked at this code.
