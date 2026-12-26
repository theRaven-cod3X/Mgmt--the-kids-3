# Machines that mine

**Test coins only.** [`deploy/dukat-miners.sh`](../deploy/dukat-miners.sh) runs up to nine machines beside the [practice chain on your Linux computer](LAPTOP-CHAIN.md), each in a container of its own. They sign no blocks. They join your validator's node, look for the bigger boards that owners of worlds ask for ([how that works](LIFE-MINING.md)), and are paid for each one they find. Only a validator signs. To run more validators instead, see [MACHINES.md](MACHINES.md).

With one validator the chain stands still while this computer sleeps, and goes on when it wakes. Containers on the same computer would sleep with it, so they never made the chain safer.

## What you need

- Your practice chain, running, and the desktop app or `dukat-wallet` from the same package.
- Podman 4.6 or newer. It needs your administrator password once: `sudo apt install podman`
- Little memory while nobody asks for a board (26 MB measured for each machine). A search takes at most one processor for each machine, and always gives way to the validator and your own work. A machine never gets more than 1,024 MB.

## Begin

[`dukat-fresh.sh`](LAPTOP-CHAIN.md#when-the-program-changes) makes them by itself when machines signed the chain before it. Otherwise:

```bash
bash dukat-miners.sh up 3
```

The desktop app brings the script: `~/.local/opt/dukat-desktop/lib/Dukat/deploy/dukat-miners.sh`, or `/usr/lib/Dukat/deploy/dukat-miners.sh` after the `.deb`.

Then give each machine 2 test DUKT, once. In the app one signature does it for all: *My validator*, *Machines and backups*, *Give them coins*. In the terminal: `dukat-wallet send WALLET ADDRESS 2`, with the addresses from `status`. One DUKT of them stands behind the world that a machine works for, and the rest pays the network's fees. A stake that leaves a world is paid out 7 days later, but can stand behind the next world at once.

## What a machine does

- It takes your own worlds first, then the best paid board of somebody else. It never asks for a bigger board itself: that is your press on *Grow the world*.
- What it earns goes to your wallet by itself, from 0.1 DUKT on. The first 2 DUKT stay with it. For a board of your own world only two thirds of your own fee come back, so do not expect a profit.
- It leaves your validator's first board to you. A validator is paid only after its own wallet has recorded a world and mined a board, and a machine would be faster.
- It rests while the computer runs on its battery.

| Command | What it does |
| --- | --- |
| `status` | What each machine does, its address, what it found and earned |
| `stop miner-1` | Lets it stand still, also after a restart of the computer |
| `start` | Lets all go on, with the program that came with this script |
| `back miner-1` | Stops mining and sends you everything. What stood behind a world follows up to 7 days later, and the machine then ends by itself |
| `logs miner-1` | Its last lines |
| `remove miner-1` | Takes it away. Its folder is put aside in `~/.local/share/dukat-miners/old` |

## Its key

No key of yours goes into a machine. It makes a small wallet of its own, whose key lies open in `~/.local/share/dukat-miners/miner-1/mining`, so that it can sign without you. Whoever can read your files can take what is in it, so keep only a little there. Its program sends coins only to the wallet you named.

**A new chain.** The machines and their addresses stay. The coins of the old chain do not, so give each its 2 DUKT again.

## Another validator's node

`DUKAT_NODE=http://127.0.0.1:26657` names the node that new machines join, and this is the usual one. A node answers only its own computer. To mine from another computer, let that computer [join the chain](LAPTOP-CHAIN.md) with a node of its own, and run the machines beside it.

Tried with four signing containers that became one validator and three miners, in a virtual Ubuntu 24.04. Not tried: a week of mining, a real battery, boards of 1,024 and wider.
