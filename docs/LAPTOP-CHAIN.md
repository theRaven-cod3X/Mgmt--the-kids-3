# The practice chain on your own Linux computer

This runs the dukát workshop chain with one validator on a Linux laptop or PC, in the background, so that you can practise with wallets. **Test coins only.** They are worth nothing, and nobody outside your computer can see the chain or join it. For the project's server there is [another guide](FIRST-VALIDATOR.md).

DUKT is not mined. A validator puts down a stake and signs blocks, and that is the "mining software" of this chain: `dukatd`, which this guide installs.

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
| `dukat-laptop remove` | Takes the service and the program away. The chain, its key and the backups stay |

After a crash the chain starts again by itself. It starts when you log in and stops when you log out. While the laptop sleeps, the chain sleeps too, and then goes on.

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
| Old chains, after `renew` | `~/.local/share/dukat-laptop/old` |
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

Everything after the backup is undone, payments included. The record of what the validator signed last goes back too, so it signs some block numbers a second time. In a workshop of one that does no harm. **On a chain with other validators, never do this.** The replaced chain moves to `~/.local/share/dukat-laptop/old`. Never start it again.

## When the program changes

**A new version of `dukatd` means a new chain.** A chain goes on only with the version that began it, so `build` stops when the repository has a newer one, and your old chain keeps running. When you want the new version, for example for the juries, run this from the repository:

```sh
bash deploy/dukat-laptop.sh renew
dukat-laptop start
```

It keeps your address and the validator's name, and the chain's name gets the next number (`dukat-workshop-laptop-2`). The worlds and licences come along, and the members too if the new version can carry them. The command prints how many. **Coins, stake and votes begin again.** Wallets keep their addresses and need the new chain ID. The old chain moves to `~/.local/share/dukat-laptop/old`, and comes back if the new one cannot begin. Never start it beside the new one.

The move to the project's server works the same way: `carry` here, then `CARRY=FILE` with the server's own script. The server makes a new signing key. No key leaves this computer.
