# More validators in containers on one computer

**Test coins only.** [`deploy/dukat-machines.sh`](../deploy/dukat-machines.sh) puts more validators beside the [practice chain on your Linux computer](LAPTOP-CHAIN.md), each in a container of its own. With three of them there are four validators, and the chain goes on when any one is missing.

**What this shows, and what it cannot.** Joining, the votes, a validator that stays away and a later upgrade are the real thing. But all of them stop when the computer stops, and one person holds every key, so it is not safer than one validator. Only [other computers](DESKTOP-APP.md#join-somebodys-chain-as-a-validator) change that.

## What a machine is

- **One container** with the node program (`dukatd`) and nothing else: no shell, no other files, nothing downloaded. It is the very program that your chain runs, compared by its checksum.
- **A signing key of its own**, made inside it. No key is copied from your validator, and no two machines share one.
- **A wallet of its own** as its operator. The wallet's key stays in `dukat-wallet` on your computer and never goes into the container.
- **A service of your own user.** It starts when you log in and comes back after a crash. It cannot write outside its own folder, has no special rights, and may use one processor and 1 GB of memory at the most.
- **An address inside this computer**, `127.0.0.11` for the first and so on. No port is open to your home network or the internet, so other computers do not see it.

## What you need

- The practice chain running on this computer. If it has gone on with a newer version, each new machine starts from a copy of its blocks, for which the chain stands still a few seconds.
- Podman 4.6 or newer. Ubuntu 24.04 and Zorin OS 18 have 4.9. This is the only step with your administrator password: `sudo apt install podman`
- One wallet for each machine in `dukat-wallet`. `bash deploy/test-wallets.sh` makes `test-1`, `test-2` and `test-3`. If they are [members from the first block](LAPTOP-CHAIN.md#more-wallets-that-vote), one vote is enough. Otherwise it takes two.
- About 600 MB of free memory for each machine, and 60 MB of disk a day for each.

## Set it up

The desktop app brings the script too: `~/.local/opt/dukat-desktop/lib/Dukat/deploy/dukat-machines.sh`, or `/usr/lib/Dukat/deploy/dukat-machines.sh` after the `.deb`.

```sh
bash dukat-machines.sh check
bash dukat-machines.sh up test-1 test-2 test-3
bash dukat-machines.sh next
```

`up` makes the machines, lets them into your chain and starts them. Your own node restarts a few times for that. They then follow every block and sign nothing.

`next` does the next step to a validator. When there is nothing to do yet, it says when to come back. Run it again until it says "4 validators, all there":

| When (a quick chain) | What `next` does |
| --- | --- |
| At once | The first wallet proposes that all three may run a validator. The treasury sends each of them 1,001 test DUKT with it |
| 21 minutes later | Each of your wallets votes yes. The vote is open for 14 minutes |
| After the vote | The first wallet hands the decision on. It waits 7 minutes |
| After that | The first wallet carries it out |
| At once | Each wallet begins its validator with 1,000 DUKT |

**Do it early.** While the chain's founding term runs, its first wallet proposes. On a quick chain that is the first 2 hours and 10 minutes after the start. Later only a senator can propose, so you would first have to win a seat in an election. The votes and the other steps may come after that time.

`dukat-wallet` shows every transaction, and asks for your passphrase and a `yes`. The script sees neither. If the chain's first wallet is only in Keplr, `next` prints what to paste there, and which button to press.

## Use it

| Command | What it does |
| --- | --- |
| `status` | Every machine: its block, whether it signs, memory and disk, and whether the chain can do without one |
| `stop machine-1` | Lets one stand still, also after a restart. The others go on |
| `start machine-1`, or `start` | Lets it go on, or all of them. It fetches the blocks it missed |
| `logs machine-1` | The last lines of its log |
| `upgrade` | After `dukat-laptop upgrade`: the machines go on with the version that the members chose |
| `remove machine-1` | Takes it away for good. Its folder is put aside with its key retired. Nothing is deleted |

**Stop one and bring it back.** Run `stop machine-1`, wait a minute and run `status`: your own node's block has moved on. Then `start machine-1` and `status` again: it has the same block as the others. Stop two of the four, and the chain waits until one is back. Nothing is lost.

A validator that misses more than 23,750 of the last 25,000 blocks, which takes over half a day, is put out. It loses 0.1% of its stake the first time in a year, 1% the second time and 5% from the third time on. `dukat-wallet return test-1` puts it back.

**Before a restart or an upgrade** nothing special is needed. `dukat-upgrade.sh`, beside this script, takes the whole chain [to a new version](LAPTOP-CHAIN.md#when-the-program-changes): the votes, then this computer's own node, then every machine. By hand it is `dukat-laptop upgrade` first, which waits up to two minutes for the others and says that the node waits, and then `dukat-machines.sh upgrade`. The chain goes on when more than two thirds of the stake run the new version, so with four equal validators one machine may come later. Until then it stands at the block of the new version. Run the same command again to bring it along.

**A new chain.** [`dukat-fresh.sh`](LAPTOP-CHAIN.md#when-the-program-changes) begins a new practice chain that only this computer's own validator signs. The machines are put aside with their keys, and as many [machines that mine](MINERS.md) take their place. Their wallets stay members. For more validators on the new chain, begin here again with `up`.

## Never

- Never copy a machine's folder, and never run one twice. Two nodes with one key sign twice, which costs 5% of the stake and the licence for good. That is also why there is no backup command: a machine that lost its folder is made anew.
- Never type recovery words into this script. It does not ask for them.

## Other computers too

The machines and a computer in your private network can be on one chain. `dukat-laptop open IP` opens your own node at its private address. It keeps calling the machines, so they stay connected. The other computer knows only your own node, and hears from the machines through it.

## Where everything is

| What | Where |
| --- | --- |
| The machines, each with the key that signs its blocks | `~/.local/share/dukat-machines` |
| Machines you removed | `~/.local/share/dukat-machines/old` |
| The services | `~/.config/containers/systemd/dukat-machine-1.container` and so on |
| The program's image | `localhost/dukat-node` in your user's Podman |
