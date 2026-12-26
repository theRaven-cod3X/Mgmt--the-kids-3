# The practice chain on your own Linux computer

This runs the dukát workshop chain with one validator on a Linux laptop or PC, in the background, so that you can practise with wallets. **Test coins only.** They are worth nothing, and nobody outside your computer can see the chain or join it, until you [let another computer in](DESKTOP-APP.md#join-somebodys-chain-as-a-validator). For the project's server there is [another guide](FIRST-VALIDATOR.md).

**Mining makes no new DUKT.** All the coins of this chain are there from its first block, and nothing in the program can make more. Two kinds of work are paid, both with coins that exist already:

- **Signing blocks.** A validator puts down a stake and runs `dukatd`, which this guide installs. The pay comes from a reserve set aside for validators.
- **Growing a world of the Game of Life.** `dukat-wallet world mine` searches for a bigger board. Whoever finds one gets the fee that the world's owner set aside for it. The search needs a stake of at least 1 DUKT behind the world, and a false answer costs 5% of that stake. [How it works](LIFE-MINING.md).
- **The world of the day.** `dukat-wallet today` shows one world that the chain grows for everybody, a new one each day. It comes to a running chain with the version `world-of-the-day`. [How it lives](WORLD-OF-THE-DAY.md).

**Rather a window than commands?** The [desktop app](DESKTOP-APP.md) does all of this, needs nothing built, and works with the chain from this guide.

**Pip beside the chain.** A validator's computer can also run [Pip with a small local model](PIP-NODE.md).

## What you need

- Linux on x86_64 with systemd, 20 GB of free disk and 2 GB of free memory. No administrator password.
- [Go](https://go.dev/dl/) 1.26.12 or newer. Unpacked into `~/.local/opt/go`, it needs no installation.
- One **public** address that starts with `cosmos1`. In Keplr, create a new wallet with a new recovery phrase, used for test coins only, and copy its address. Another account in a wallet you already have would share its phrase. No step here asks for recovery words. If anything ever does, stop.

## Set it up

From the repository:

```sh
bash deploy/dukat-laptop.sh check
bash deploy/dukat-laptop.sh build
```

`build` compares the program with the checksum of the tested one, and throws it away if they differ. Then make the validator, with your own address in place of `cosmos1...`, and start it:

```sh
dukat-laptop install "Laptop validator" cosmos1...
dukat-laptop start
```

If your terminal does not know `dukat-laptop`, open a new one, or use `~/.local/bin/dukat-laptop`.

### More wallets that vote

On a new chain only the validator's owner is a member and can vote. If the program knows how, name more wallets when the chain begins. Each has 100 test dukáty and one vote:

```sh
MEMBERS="cosmos1... cosmos1..." dukat-laptop install "Laptop validator" cosmos1...
```

`bash deploy/test-wallets.sh` makes three such wallets in the terminal. You see their secret words, and only their public addresses go to `dukat-members.txt` in your folder for downloads. In the desktop app, *Begin one* offers your other wallets to tick.

No second person at hand? [Ten practice members](PRACTICE-WALLET.md#practise-with-ten-made-up-members) can vote beside you.

An older program cannot do this. Then the command says so and makes nothing. With `renew`, the wallets in `MEMBERS` must already be members of the old chain, and get test dukáty on the new one.

## Use it

| Command | What it does |
| --- | --- |
| `dukat-laptop status` | Is it running, which block, how much memory and disk |
| `dukat-laptop logs` | The last 30 lines of the log. Only warnings are written, so it can be empty. A normal stop leaves three `ERR` lines about closed connections and `leveldb: closed` |
| `dukat-laptop stop`, `start` | Stops it, or goes on from the same block |
| `dukat-laptop backup` | Stops for a moment and writes the whole chain, with the key that signs blocks, to a private file |
| `dukat-laptop restore FILE` | Puts a backup in the place of a stopped chain |
| `dukat-laptop query ...` | Asks the chain, for example `dukat-laptop query bank balances dukat1...` |
| `dukat-laptop carry FILE` | Writes a stopped chain's worlds and licences to a file, to begin a new chain with |
| `dukat-laptop keep-version` | Goes on without a new version that turned out to be broken |
| `dukat-laptop aside` | Stops this chain for good and puts it away, to join or begin another |
| `dukat-laptop open 127.0.0.1` | Lets [validators in containers on this computer](MACHINES.md) in, and no other computer. `dukat-machines.sh` does it for you |
| `dukat-laptop open`, `card`, `let-in`, `accept`, `close` | One chain [on several computers](DESKTOP-APP.md#join-somebodys-chain-as-a-validator) of one private network |
| `dukat-laptop next-key`, `swap-key` | Another key to sign blocks with |
| `dukat-laptop remove` | Takes the service and the program away. The chain, its key and the backups stay |

After a crash the chain starts again by itself. It starts when you log in and stops when you log out. While the laptop sleeps, the chain sleeps too, and then goes on. [A short check](#check-restart-logout-and-sleep) shows that this works on your laptop.

## Check restart, logout and sleep

Nobody has tried these on a real laptop yet. Do it once, when it suits you. Before each one, run `dukat-laptop status` and write down the block. After it, wait half a minute and run `dukat-laptop status` again.

| Try | It works if |
| --- | --- |
| Close the lid for five minutes, then open it | `The chain is running.` and the block is higher |
| Log out and in again | The same |
| Restart the laptop and log in | The same |

If it says `The chain is not running.`, run `dukat-laptop logs`, then `dukat-laptop start`. Nothing is lost: it goes on from the last block.

## For wallets

| Setting | Value |
| --- | --- |
| Chain ID | `dukat-workshop-laptop-1`, and the next number for every new chain |
| RPC | `http://127.0.0.1:26657` |
| Address prefix | `dukat` (validators: `dukatvaloper`) |
| Coin | `udukat`, shown as DUKT with 6 decimals |

An address that starts with `cosmos1` and one that starts with `dukat1` can name the same key. The validator's owner begins with test coins to spend, beside the 1,000 dukáty of the stake. `dukatd` itself holds no wallet and cannot sign a payment. Its REST address stays off. Keplr reads balances through one, so a wallet program has to answer it.

## Where everything is

| What | Where |
| --- | --- |
| The service | `dukat-laptop.service`, a service of your own user |
| The chain, with the key that signs blocks | `~/.local/share/dukat-laptop/chain` |
| Old chains, after `dukat-fresh.sh` or `renew` | `~/.local/share/dukat-laptop/old` |
| Backups | `~/.local/share/dukat-laptop/backups` |

The service sees only its own folder, not your other files. It may use one processor and 2 GB of memory. The chain takes about 60 MB of disk a day.

**Never run one chain folder, or a backup of it, on two computers.** Two nodes with one key sign twice. On a real chain that costs a part of the stake and the licence.

No chain name is used twice on this computer, because a payment signed for one chain would also be good on another with the same name and wallet. The names are kept in `~/.local/share/dukat-laptop/used-names`. Leave that file where it is.

## Go back to a backup

```sh
dukat-laptop stop
dukat-laptop restore ~/.local/share/dukat-laptop/backups/dukat-....tar.gz
dukat-laptop start
```

Everything after the backup is undone, payments included. The record of what the validator signed last goes back too, so it signs some block numbers a second time. In a workshop of one that does no harm. **On a chain with other validators, never do this.** `restore` refuses it on a chain that was opened to other computers. The replaced chain moves to `~/.local/share/dukat-laptop/old`, and its key is put away there, so it cannot sign again. A backup file always holds a working key, so never unpack one by hand to run it.

## When the program changes

A chain goes on only with the version it has, so `build` stops when the repository has another one, and your chain keeps running. There are two ways to a newer version. While the chain is only for practice, the quick one is enough:

**A new chain begins.** From the newer repository, or the `deploy` folder of the newer desktop app:

```sh
bash deploy/dukat-fresh.sh
```

It says what is lost and what stays, and begins when you type `new chain`. That takes about a minute if the finished program came with the script, as it does with the app. The same wallets are members, the practice members too, and each gets 100 test DUKT. This computer's validator signs from the first block, with a new key and without any vote. It is the only one that signs: validators [in containers](MACHINES.md) of the old chain become [machines that mine](MINERS.md). The chain's name gets the next number.

**Coins, stake, votes, the Senate, honours, licences and everything in the worlds begin again**, also the worlds recorded with `MsgRecordWorld`. The old chain is put aside whole in `~/.local/share/dukat-laptop/old`. Nothing deletes it, so look at its size now and then. If the new chain makes no block, the old one comes back. Once the new one stands, the old keys are put away, so the old chain cannot sign again. If the window closes in the middle, run the same command again.

**The same chain goes on.** Coins, stake, votes, worlds and lands stay as they are. The members decide it, and nobody can skip that, because every rule of the chain is in the program. New code takes **two votes, with two thirds of the votes each time**. From the newer repository, or the `deploy` folder of the newer desktop app:

```sh
bash deploy/dukat-upgrade.sh
```

It does everything from the proposal to the first block of the new version, with every wallet in `dukat-wallet` on this computer that may vote. First it shows what it is going to sign. Then `dukat-wallet` asks for your passphrase, once. Leave the window open. It says what comes next and at what time, and votes when a vote opens. If the window closes, run the same command again: it goes on from where the chain stands. `bash deploy/dukat-upgrade.sh status` only looks.

With quick days it takes about 95 minutes: 21 minutes of talk, 14 for the first vote, 30 in between, 14 for the second vote, and 14 more before the decision is carried out. A minute later the chain stops and waits, also overnight, until the new program is there. If you have [practice members](PRACTICE-WALLET.md), they back the proposal and vote as each sees fit. Outside the founding term a proposal needs ten members behind it, or a senator.

The script calls `dukat-laptop upgrade`, which you can also run by itself. Before the vote it builds the new program beside the old one and changes nothing. After the chain has stopped it writes a backup, starts the new program and waits for new blocks. Then [machines in containers](MACHINES.md) follow.

If the new version cannot make its first block, the old program comes back by itself and the chain still waits. `dukat-laptop keep-version` then goes on without the new version. On a chain with several computers each of them runs these commands, and more than two thirds of the stake must do the same. A backup from before belongs to the older program, which is kept in `~/.local/share/dukat-laptop/old`.

**A new chain that keeps more.** `renew` takes the licences, the recorded worlds, the Senate and the verdicts along. It does not know the machines in containers, which have to join again by a vote:

```sh
bash deploy/dukat-laptop.sh renew
dukat-laptop start
```

It keeps your address and the validator's name, and the chain's name gets the next number (`dukat-workshop-laptop-2`). The licences and the worlds recorded with `MsgRecordWorld` come along, and the members too if the new version can carry them. The command prints how many. **Coins, stake, votes and every world grown in [matches against Pip](LIFE-MINING.md) begin again.** Wallets keep their addresses and need the new chain ID. The old chain moves to `~/.local/share/dukat-laptop/old`, and comes back if the new one cannot begin. When the new one stands, the old chain's key is put away, so it cannot sign again.

The move to the project's server works the same way: `carry` here, then `CARRY=FILE` with the server's own script. The server makes a new signing key. No key leaves this computer.
