# The first validator, on the project's own server

**A workshop with test coins.** This guide starts one validator of the dukát chain on the server that already runs the sites. The chain is private: it listens on that server only, its coins are worth nothing, and nobody outside can see it or join it. [The Charter](CHARTER.md) (Part X) asks for this first step: *"One node alone is a workshop, not a network."*

The dukát chain has no miners. It uses **proof of stake**: a validator puts down 1,000 dukáty, signs blocks and loses part of the stake if it lies. "Mining" in this project means that work.

## What is ready and what is not

| Part | State |
| --- | --- |
| The node program, `dukatd` | Built and tested. It is the standard Cosmos SDK 0.55.2 and CometBFT 0.40.1, unchanged, plus [our own rules](../tools/dukat-chain/README.md) |
| Licence, 1,000 dukáty bond, limits on stake, penalties, 5% a year from a reserve | In the program, tested against the numbers in [the model](../public/consensus.js) |
| Replaying shared worlds (proof of game) | In the program. Every validator replays each world and keeps only true results |
| One validator, then four, on one computer | Rehearsed: restart, power cut, one of four lost, two of four lost, recovery |
| Fees | In the program and tested: a base fee that rises and falls with demand and is burned. An ordinary payment costs about 0.0001 dukát |
| The signing key on a device of its own | Built and rehearsed on one computer, with [its own short guide](../tools/dukat-chain/README.md#a-signing-device). This workshop does not need it |
| A server that is lost | Rehearsed: a new one takes a snapshot from the others and signs again with the same device |
| A public testnet | **Not ready.** [The setup for four machines](#from-one-to-four) is built and rehearsed. It needs three more people with machines of their own |
| The DAO's votes and treasury on this chain | In the program and tested: [the members, the Assembly and the treasury's timelock](../tools/dukat-chain/README.md#the-assembly) stand in the first block, and you are the first member. In a workshop one of the Charter's days lasts a minute. **One thing is missing**: a page to propose and vote with a wallet |
| Juries drawn by lot | In the program and rehearsed: [reviews of proposals and facts about worlds](../tools/dukat-chain/README.md#juries). With one validator the lot is practice only, because that validator makes every block. The Charter's other juries are still to be built |
| Securing the chain with the treasury | In the program and tested: the Assembly votes on an amount, and every validator gets [the same part](../tools/dukat-chain/README.md#the-treasurys-stake). How much is the Assembly's choice |
| Moving to a new chain | In the program and rehearsed: every world with its history, every licence and every member, [carry over](#when-the-program-changes) |
| Granting a licence by vote while the chain runs | In the program and tested: grant, confirm, take back, and the count of jails that calls for a recall. The first licences come from the genesis |
| Paying for AI training (proof of learning) | In the program and tested: tasks, sealed results, an auditor, equal pay. **It waits for** dukáty in the contributor pool, which starts empty |
| A chain with value | **Not ready, and not only a matter of software.** It needs an outside audit, legal advice, the EU white paper, every signing key on a device of its own, and the Assembly's decision |

The real chain starts from a new first block. Test coins never carry over to it. Worlds, licences and members can, and so do the tested program, the server setup and the practice.

## Before you start

- The pull request with this guide is merged, and the server has a [verified checkout](../deploy/HOSTINGER.md#verified-setup) of that commit in `/root/game-setup`.
- One **public** address that starts with `cosmos1`. In Keplr, make a separate account for this and copy its address. Nobody needs the secret words, and no step here asks for them. If anything ever does, stop.
- About 45 minutes, most of it waiting. The sites stay online the whole time.

Open the server's terminal (Hostinger: VPS, then **Terminal**) and go to the checkout:

```sh
cd /root/game-setup
```

## Step 1. Look

```sh
bash deploy/dukat-node.sh check
```

*What you should see:* a line with `yes` for the disk, the memory, ports 26656 and 26657, and the game. The last line is `This server is ready.` This step changes nothing. If a line says `no`, stop there.

## Step 2. Build

```sh
bash deploy/dukat-node.sh build
```

The server installs the Go compiler from Ubuntu's own packages and builds the program from the checkout, at low priority. For the part that runs contracts it downloads one exact compiler and one exact library, and checks both before it uses them. This takes 10 to 25 minutes.

*What you should see:* two lines, `expected` and `built`, with the same long number, then `The program is ready`. The same number means the server made exactly the program that was tested. If they differ, the script stops and installs nothing.

## Step 3. Make the validator

Put your own address in place of `cosmos1...`:

```sh
bash deploy/dukat-node.sh install "First validator" cosmos1...
```

This makes the key that signs blocks, on the server, and writes the chain's first block. Nothing runs yet.

*What you should see:* a short public card with a name, an operator (your address, now starting with `dukat1`), a signer and a node. The card holds no secret.

## Step 4. Start

```sh
bash deploy/dukat-node.sh start
```

*What you should see,* within a minute and a half: `The validator is running.`, a block number, and two doors that both start with `127.0.0.1`. That means only the server itself can reach them.

Now open gameoflife.digital in your browser and check that it is as fast as before.

## Step 5. Look again tomorrow

```sh
bash deploy/dukat-node.sh status
```

The block number grows by up to 17,000 a day, one about every five seconds. The reserve shrinks a little with every block: that is the validator's pay, 5% of 1,000 dukáty a year, in test coins.

## Stop it, or take it away

```sh
bash deploy/dukat-node.sh stop      # stops it; "start" goes on from the same block
bash deploy/dukat-node.sh remove    # also takes the program away; the key and the blocks stay in /var/lib/dukat
```

After `remove`, a new `build` of the same version and `start` go on with the same key and the same blocks. After a restart of the server the node starts by itself.

## When the program changes

A chain goes on only with the version of the program that began it. When you bring a newer checkout to the server, `build` compares the two. If the program is the same, everything goes on as before. If it is not, `build` stops and changes nothing, and the running validator goes on.

To move to the new version, write down what should come along, put the old workshop aside and begin another. It gets a new key, a new first block and the next number in its name:

```sh
bash deploy/dukat-node.sh stop
bash deploy/dukat-node.sh carry /root/dukat-workshop-1.json
mv /var/lib/dukat /var/lib/dukat-workshop-1
bash deploy/dukat-node.sh build
CARRY=/root/dukat-workshop-1.json CHAIN_ID=dukat-workshop-2 bash deploy/dukat-node.sh install "First validator" cosmos1...
bash deploy/dukat-node.sh start
```

`carry` has to come first, because only the old program reads the old chain. It writes the worlds, the licences and the members, and the new chain replays every world again before it starts. For an empty new chain, leave out that line and `CARRY=...`. Test coins, votes and blocks stay behind in the old folder. Never start that folder again.

Members keep the day they joined, and the Founder stays the Founder, so use the same address as before. With another address you become an ordinary member who first waits. If you lost the old one, begin an empty chain. A chain that began with the version before juries existed does not bring its members along this way.

## How the live sites are protected

- The node may use half a processor of the server's four and 2 GB of its 16 GB of memory. The sites go first when the server is busy, and the node is stopped before they are if memory runs out.
- The system blocks the node from every address except the server itself. No firewall rule, DNS record or Caddy setting changes.
- It runs as its own user, `dukat`, which cannot read the game's files, its database or its secrets.
- The whole installation was tried on a stand-in with the server's own system, Ubuntu 26.04. The limits on processor and memory could not be measured there, so step 4 asks you to look at the site yourself.
- In a rehearsal it used about 260 MB of memory at the start, and an earlier build 400 MB after 7,000 blocks made at full speed. The blocks take about 60 MB of disk a day, or 20 GB a year. `status` shows how much is free on the server and warns below 20 GB.

## Two rules about the signing key

1. **Never copy `/var/lib/dukat` to a second machine.** Two nodes with one key sign twice. On a real chain that costs 5% of the stake and the licence, for good.
2. **On a network of four, never go back to an older snapshot of the server with the node on it.** The node would forget what it already signed. In this workshop of one it does no harm.

The key sits in a file here because nothing of value is behind it. Before the chain carries value it belongs on [a separate signing device](../tools/dukat-chain/README.md#a-signing-device), as the Charter says.

## From one to four

The setup for this is ready and was rehearsed on four stand-in servers. It needs three more people, each with their own machine, and a licence for each by the Assembly's vote. It is still a workshop with test coins, under a new chain ID. The four operators are the first members of its Assembly, and the owner of the first card is its Founder. If you bring a file from `carry` along, the members and the Founder of the old chain go on instead, and new operators join them.

1. **Everyone** does steps 1 and 2 above and compares the checksum. On the project's server, first stop the workshop of one and put it aside, key included. It never runs again:

   ```sh
   bash deploy/dukat-node.sh stop
   mv /var/lib/dukat /var/lib/dukat-workshop-1
   ```

2. **Everyone** makes a card, with the machine's own public IP address at the end, and sends the card to the others. Everything on it is public, the address included.

   ```sh
   bash deploy/dukat-node.sh card "Name" cosmos1... 203.0.113.7
   ```

3. Agree on a start time in UTC and on the order of the cards. **Everyone** runs this with the same four files in the same order:

   ```sh
   CHAIN_ID=dukat-workshop-2 bash deploy/dukat-node.sh join 2027-01-10T12:00:00Z card-1.json card-2.json card-3.json card-4.json
   ```

   *What you should see:* a line that starts with `sha256`. Read it to each other. If one differs, nobody starts.

4. If the machine has a firewall, let in the three addresses that `join` prints, on port 26656 only. The script does not touch the firewall. On the project's server that is a change to `ufw`, so take a snapshot first.
5. **Everyone** starts: `bash deploy/dukat-node.sh start`. The first ones wait for the others. `status` shows how many are connected.

Each node speaks to the validators on the cards and to nobody else. systemd holds it to their addresses, and the program turns away any node whose ID is on no card. If a validator's address changes, everyone needs its new one, so use fixed addresses.

With four, the chain goes on when one stops. With two gone it waits, and continues when one comes back.

[Back to the rehearsal guide](VALIDATOR-REHEARSAL.md) · [The chain's design](CHAIN.md) · [The program](../tools/dukat-chain/README.md)
