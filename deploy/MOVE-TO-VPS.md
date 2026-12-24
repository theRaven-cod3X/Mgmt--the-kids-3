# From the laptop to the server

The plan for moving the dukát practice chain from the owner's Linux laptop to the project's server, and for setting up the server's secrets on the way. **It is a plan. None of it has been run on the live server.** The coins are test coins, and nothing here makes anything public.

The sites already run on the server and do not move. Only the chain does. `dukat-laptop` and `dukat-wallet` are the two laptop programs. They are still being built, so check their names against their own guides on the day.

## What moves

| | Moves? | How |
| --- | --- | --- |
| Worlds, licences, members, their voted rules and the verdicts of juries | Yes | In one file. The new chain checks it again before its first block |
| Your wallet | It never was in the chain | The same wallet and the same address go on. Nothing is copied |
| The program | Built again on the server | From the same commit, with the same checksum |
| Test coins, stake, open votes, old blocks | No | They stay with the old chain. The new one starts with its own test coins |
| The key that signs blocks | **Never** | The server makes its own. Two machines with one key sign twice |
| Secrets of the sites | They are on the server already | You add the missing ones there, [by name](SECRETS.md) |

So the server gets a **new chain** with a new name, and the laptop's chain ends. That is the safe way, and it is also what a new version of the program needs.

| | Laptop | Server |
| --- | --- | --- |
| Chain | `dukat-workshop-laptop-1`, or a later number | `dukat-workshop-1` |
| Command | `dukat-laptop` | `bash deploy/dukat-node.sh` |
| Service | `dukat-laptop.service`, yours | `dukat-node.service`, its own user |
| Folder | `~/.local/share/dukat-laptop/chain` | `/var/lib/dukat` |

## Before the day

Each line can be done on its own, days apart. All of it is yours to do, because it needs your keys, your accounts or your approval.

1. **The sites' release is live** and `game-deploy --status` says it is well.
2. **The laptop's chain has run for a few days** without trouble, and you have sent a payment and voted with your wallet.
3. **Three keys, made on the laptop**: one to log in, one to approve releases, one to open backups. [The safety guide](SERVER-SAFETY.md) has the commands. Their private halves never leave the laptop, except for your own safe copy.
4. **The server is locked down**: key-only login, your own approver key, and a warning when a backup fails. [Parts 1, 2 and 4](SERVER-SAFETY.md).
5. **The secrets are in order.** On the server:

   ```sh
   cd /root/game-setup
   bash deploy/server-secrets.sh check
   ```

   The last line should say `Nothing is wrong`. Then add the ones you want, and [save a locked copy](SECRETS.md#save-a-copy). None is needed for the chain.
6. **A snapshot of the server** in Hostinger's panel, on the day itself. It replaces the previous one.

## The day

About an hour, most of it waiting. The sites stay online.

**1. Server: look, and build.** The laptop's chain goes on meanwhile. The checkout must be the same commit as the laptop's. Compare the output of the first line on both.

```sh
git -C /root/game-setup rev-parse HEAD
cd /root/game-setup
bash deploy/dukat-node.sh check
bash deploy/dukat-node.sh build
```

*What you should see:* `This server is ready.`, then two equal checksums and `The program is ready`. If anything else appears, stop here. Nothing has moved yet.

**2. Laptop: end the old chain and write the file.**

```sh
dukat-laptop stop
dukat-laptop carry ~/dukat-carry.json
```

*What you should see:* how many worlds and licences it wrote, and a line that starts with `sha256`.

**3. Laptop: send the file.** It holds what was public on the chain, and no key.

```sh
scp ~/dukat-carry.json root@YOUR_SERVER_IP:/root/dukat-carry.json
```

**4. Server: compare, and begin.** The first line must show the number from step 2. Put your own public address in place of `cosmos1...`, the same one as on the laptop.

```sh
sha256sum /root/dukat-carry.json
CARRY=/root/dukat-carry.json CHAIN_ID=dukat-workshop-1 bash deploy/dukat-node.sh install "First validator" cosmos1...
bash deploy/dukat-node.sh start
```

*What you should see:* `The validator is running.`, a block number that grows, and doors that all start with `127.0.0.1`. If the laptop's chain had no worlds yet, leave out `CARRY=...` and steps 2 and 3, after `dukat-laptop stop`.

**5. Look at the sites.** Open gameoflife.digital. It should be as fast as before. `bash deploy/server-secrets.sh check` and `game-deploy --status` should say what they said this morning.

**6. Laptop: reach the new chain.** The server's chain has no public door. A tunnel through your own login brings it to the laptop, for as long as this window is open:

```sh
ssh -N -L 26657:127.0.0.1:26657 root@YOUR_SERVER_IP
```

`dukat-wallet` on the laptop then finds the server's chain where the old one was. For Keplr, leave the tunnel open and start the wallet page in a second window, as before:

```sh
dukat-wallet page
```

Open http://127.0.0.1:8119 and press Connect once. Keplr lists `dukat-workshop-1` as a new network, with the same address and a balance of its own.

## If something goes wrong

| When | Do this |
| --- | --- |
| The check or the build says no | Nothing has moved. The laptop's chain still runs. Send the last lines to whoever helps you |
| `carry` or the comparison fails | `dukat-laptop start`. The old chain goes on from the same block |
| The new chain does not start | It stops itself again. `dukat-laptop start` on the laptop, and look at the server without hurry |
| The sites get slow | `bash deploy/dukat-node.sh stop`, then `dukat-laptop start` |
| The server itself is lost | [On a new server](SECRETS.md#on-a-new-server). The chain begins again from your `dukat-carry.json` |

Close the tunnel's window before `dukat-laptop start`: both use the same port. Going back is safe because the two chains share neither a name nor a key.

**What was tried.** The day was rehearsed on stand-ins, with the real program and Ubuntu 26.04: the carry file, the comparison, the new chain's first blocks, the tunnel, and the way back. So were saving the secrets and putting them back on a second server. Not tried: the real server, a real laptop's background service, Keplr, and a chain with worlds in it. Carrying worlds has its own tests in the program.

## The days after

- The next morning: `bash deploy/dukat-node.sh status`. The block number has grown by up to 17,000.
- After a week without trouble: `dukat-laptop remove` on the laptop. Keep `dukat-carry.json`.
- The laptop stays the place for trying new versions. A chain that knows upgrades can go on with a newer version after a vote ([how](../docs/LAPTOP-CHAIN.md#when-the-program-changes)). The server's script does not have that command yet, so there a new version is still a new chain: [the validator's guide](../docs/FIRST-VALIDATOR.md#when-the-program-changes).

## What this move is not

It is not the public chain. That still needs the outside audit, legal advice, more operators with machines of their own, signing keys on separate devices, and the Assembly's decision. [The validator's guide](../docs/FIRST-VALIDATOR.md#what-is-ready-and-what-is-not) keeps that list.
