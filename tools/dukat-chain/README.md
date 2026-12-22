# dukatd · the node program of the dukát chain

This is the program a validator runs. It uses the Cosmos SDK 0.55.2 and CometBFT 0.40.1 as ordinary dependencies, unchanged. Everything of ours is in `dukat/`. It is ready for a private workshop with test coins. [The guide for the first validator](../../docs/FIRST-VALIDATOR.md) says what is still missing for a public chain.

| Folder | What is in it |
| --- | --- |
| `dukat/` | Our rules: licences, the stake cap, the validators' pay, training work, the replay of worlds |
| `app/` | How the modules fit together, the workshop's genesis and the Assembly's compiled contracts |
| `cmd/dukatd/` | The commands |
| `rehearse/` | One validator, then four, then a signing device and a lost server, as real processes on 127.0.0.1 |
| `proto/` | The messages. `generate.sh` turns them into `dukat/dukat.pb.go` |

## Where each rule lives

| Rule (the Charter, Part X) | In the program |
| --- | --- |
| Only the holder of a licence runs a validator | Checked inside staking, so no kind of transaction gets around it. No message can transfer a licence |
| The Assembly grants, confirms and takes back a licence | `MsgGrantLicence` and `MsgRevokeLicence`, accepted only from the Assembly's address |
| Without a licence no validator stays | It is jailed at the next block and cannot return until it has a licence again. Its stake is not touched. This waits while fewer than four licensed validators would remain, so licences that end on one day never stop the chain |
| Three jails in a year call for a recall | The chain counts them, sends the event `recall_due` and lists the operator in `query dukat licences`. The members decide |
| 1,000 dukáty of its own | The smallest self-bond a new validator may set |
| At most 10% commission, at most 99 validators | Checked when a validator joins; set in the genesis |
| No validator with a third of all stake, or twice an equal share | Checked on every new delegation once there are four validators. Leaving is never refused |
| The Founder's locked pools never stake | A list in the genesis. The workshop has no such pools |
| Signing two blocks: 5% and the licence | The SDK's evidence and slashing modules, then our revocation |
| Staying away: 0.01% and jail | The SDK's slashing module, with the Cosmos Hub's window of 10,000 blocks |
| 5% a year from the reserve, the rest stays owed | Paid every block into the standard distribution module |
| Every transaction pays a base fee, and the chain burns it | `dukat/fee.go`. The price rises after a block more than half full and falls after an emptier one, by at most 12.5%. It starts at 0.001 dukát for a million gas and never falls below that. What a transaction offers on top is a tip and goes out with the validators' pay |
| The treasury secures the chain in equal parts | `MsgStakeTreasury`, only by vote. `MsgShareTreasuryStake` keeps the parts equal and brings the rewards home |
| Training work is paid from the contributor pool | The Assembly posts a task with `MsgPostTask`. Members hand in seals, the auditor opens the result, and whoever reached it gets an equal share if at least two did. Playing never pays |
| Juries are drawn by lot | The chain gives the lot, one bit from each block (`dukat/lot.go`). A contract draws and counts: [Juries](#juries) |
| Every shared world is replayed | `MsgRecordWorld` runs [the keeper in tools/worldchain](../worldchain/README.md). A false world fails and is not kept |

Three things are left out on purpose. There is no `gov` module, because coins never vote. There is no `mint` module, so nothing can make new dukáty. There is no wallet command: `dukatd` cannot make, import or sign with a wallet key, and `broadcast` only sends what was signed elsewhere.

## Training work

A trainer works on their own computer and hands in a **seal**: the SHA-256 of `<task id>:<trainer's address>:<SHA-256 of the result>`. Nobody can read a result out of a seal, and a copied seal pays the copier nothing, because it holds another address. When the auditor accepts a result, its hash becomes public and anyone can check every seal. The model and the training data never touch the chain.

The contributor pool starts empty. New dukáty fill it only after the founding term, so until then someone has to send dukáty there with `MsgFundPool`, for example the treasury after a vote. Whether and how much is the Assembly's choice, and no amount is written into the program.

## Test it

Go 1.26.12 or newer, a C compiler and Node.js 22.13 or newer. The first run downloads the pinned modules.

```sh
go test ./app        # every rule, block by block
go test ./rehearse   # real processes; four to five minutes
# four nodes with a network each, a stranger and cut lines; needs root and Linux's ip command
sudo env "PATH=$PATH" "HOME=$HOME" DUKAT_MACHINES=1 go test -run Machines ./rehearse
```

## Build it

```sh
./build.sh dukatd
sha256sum dukatd     # must match dukatd.sha256
```

This is for Linux x86_64. The program holds a library in C and Rust that runs contracts, so `build.sh` downloads one exact C compiler (Zig) and one exact library, and checks both by SHA-256. The result is a single file with the same bytes on every machine. An ordinary `go build` works for trying things and gives other bytes. After any change to the code or its dependencies, write the new checksum to `dukatd.sha256`. The **Chain** workflow refuses a pull request where the two differ.

## Fees

`dukatd query dukat fee` shows what a million gas costs in the next block. A transaction pays for the gas it **asks for**, used or not, so ask for little more than it needs. One that offers less than the base fee is refused and costs nothing. A transaction that is let in and then fails has paid.

The floor is a number in the program: the price of an ordinary payment is then about 0.0001 dukát. The Charter names no floor, so the Assembly should confirm it before a public chain. Free voting does not depend on it: the treasury can pay a member's fees with the SDK's `feegrant`.

## A signing device

The Charter wants a validator's signing key on a separate device once the chain carries anything of value. The device needs only this program, a small Linux computer and a private line to the node, such as WireGuard. It calls the node, so it opens no port of its own.

```sh
# on the device
dukatd signer init --home ~/signer > device.json          # makes the key; device.json is its public half
# on the server, with device.json copied over
dukatd workshop identity NAME ADDRESS --signer device.json --signer-listen 10.0.0.2:26659
# on the device, with the address the server printed
dukatd signer run --home ~/signer --validator 12D3Koo...@10.0.0.2:26659 --chain-id dukat-workshop-1
```

- The two sides know each other's link key and speak to nobody else. The device signs for one chain only.
- The device keeps `data/priv_validator_state.json`, the record of what it signed last. That record is what stops it from signing two blocks at one height, which costs 5% and the licence. **Never run two devices with one key, and never move the key without its record.**
- If the device is away, this validator stops signing and the others go on. A node that starts without its device gives up after a few seconds, so let systemd start it again.
- The SDK writes a `config/priv_validator_key.json` into every home. A node with a device never signs with that file.

This is a key in a file on another computer. It keeps the key from whoever breaks into the server. It is not a hardware module, so whoever holds the device holds the key.

## A lost server

With a signing device, a server can burn down and nothing needed is gone. A new one gets the same `config.toml`, genesis and `node_key.json`, and takes a recent snapshot from the others instead of replaying every block. Its operator asks two other validators for a recent height and block hash and sets them under `[statesync]` in `config.toml`. The others must make snapshots (`snapshot-interval` in `app.toml`, off by default). `rehearse/device_test.go` does all of this.

## The Assembly

The program runs CosmWasm contracts (`wasmd` 0.80.0). Four from [contracts/](../../contracts/README.md) stand in the first block: the member list, the Assembly, its timelock and the juries. The timelock is the chain's authority and holds the treasury, so a decision needs a proposal, a vote and the wait, and no person's key can skip them. In a workshop the validators' operators are the first members, and the first card is the Founder's.

- Code reaches the chain only through `MsgStoreContract`, and only if the Assembly approved its SHA-256. `x/wasm` itself lets nobody upload. Only the timelock may start or change a contract, again only from approved code.
- Contracts can send coins and call each other. Only the timelock speaks to the chain itself. Messages to other chains, and staking from a contract, are refused.
- The compiled contracts are in `app/wasm`. `./contracts.sh` makes them again from the source, and the **Chain** workflow compares every byte.
- `workshop genesis --quick-days` makes one of the Charter's days last a minute, so a whole vote takes about 40 minutes. The contracts refuse that on any chain that is not a workshop. The licences' dates and the validators' pay keep real time.

```sh
dukatd query wasm list-contract-by-code 2                                   # 1 members, 2 Assembly, 3 timelock, 4 juries
dukatd query wasm contract-state smart ADDRESS '{"proposals":{}}'
```

`dukatd` cannot sign a proposal or a vote, because it holds no wallet key. There is no page for that yet either: it has to be signed with a wallet's own tools and sent with `broadcast`.

## Juries

The contract [dao-jury](../../contracts/dao-jury/src/lib.rs) follows the Charter (Parts V and VIII) and [the model](../../public/governance.js): 25 members drawn by lot, seven days, and 15 of the 25 for a verdict of true or false. Anything else is contested, and missing answers never lower the bar. A jury decides two things.

- **Would a proposal break a promise of Part I?** Any member may ask, once for each proposal, before its vote opens or while its decision waits to be carried out. The proposal stands still until the verdict. *True* stops it. *Contested* sends it to the Charter's two votes, and an ordinary vote it already had no longer counts. *False* lets it go on.
- **Is a fact about a world true?** Any member may propose one at a time, of a kind the Assembly chose (*Pattern*, *Myth* and *Epoch* to begin with), about a world the chain has replayed. The Assembly can put its own verdict on top. Nothing is erased.

A case goes like this. Each message is signed by a wallet and sent to contract 4.

| Step | Who | Message |
| --- | --- | --- |
| Ask for a review | A member | `{"claim":{"proposal":1,"promise":2,"reasons":"..."}}` |
| Or propose a fact | A member | `{"propose_fact":{"world":"ID","kind":"Myth","value":"Icarus","reasons":"..."}}` |
| Draw the jury, 64 to 128 blocks later | Anyone | `{"draw":{"case":1}}`, again until the case has its jury. One message looks at 100 members |
| Answer | Each juror, once | `{"answer":{"case":1,"answer":"true"}}`, or `false`, or `between` |
| Count, if the days ran out first | Anyone | `{"count":{"case":1}}` |

`{"case":{"id":1}}` shows where a case stands. A workshop with `--quick-days` that has fewer than 25 members seats them all, so even one person can practise. With real days a jury needs 25.

**The lot.** A case first fixes who can be drawn: the members whose vote counts at that moment. Only then come the 64 blocks that decide, one bit from each block's hash. Every member gets the ticket SHA-256 of `<chain ID>:<case>:<seed>:<address>`, and the lowest tickets have the seats, so anyone can redo the draw. Whoever makes a block could try many hashes, and one bit leaves them little to gain: the maker of the last block may choose between two juries, and validators who together make the last n blocks between 2^n. **A single validator makes every block and could choose any jury**, so a workshop of one is practice only.

## The treasury's stake

The Assembly may secure the chain with a part of the treasury (`MsgStakeTreasury`, the timelock's action `stake_treasury`). It votes on one amount for all validators together, and the chain gives each of them the same. The amount replaces the one before, so 0 takes everything back.

- Up to 5% of the treasury needs an ordinary vote, more needs the Charter's majority. Either way it waits seven days, like a spend. **The Charter says neither: both limits are for the Assembly to confirm.** How much to stake is written nowhere, so until a vote it is nothing.
- Anyone may send `MsgShareTreasuryStake`. It brings the parts back to equal after a validator joins or leaves, tops up what a punished validator lost, and sends the rewards home to the treasury. A validator in jail or without a licence gets nothing.
- What is taken back is free after 21 days. A validator who lies costs the treasury 5% of its part.
- The validators keep their usual commission, at most 10%, on the treasury's rewards.

`dukatd query dukat treasury-stake` shows what was decided and what is delegated now.

## Moving to a new chain

`dukatd workshop carry` reads a **stopped** node and prints what moves:

- the worlds, with their whole history, and what was decided about them
- the licences, with their dates and what each operator did
- the members, each with the day they joined, so nobody waits twice before a vote counts
- the Founder, because the founding term does not begin again

`workshop genesis --carry FILE` starts a new chain with them. Every world is replayed again before the first block, so a changed one stops the new chain. An operator whose licence was taken back or has run out cannot be one of its validators.

Who left the DAO does not come along. A validator's operator who was no member becomes one, and waits like everybody. The first card names the Founder only on a chain without an earlier one.

Coins, stake, votes, open cases, open training tasks and approved code stay behind, and so do rules the Assembly changed: the new chain begins with the Charter's. The new chain needs a new ID.

This program also reads the members of a chain that the version before it began. The setup script asks the older program, which leaves them out.

## Known limits

- There is no page to propose and vote with a wallet on this chain yet.
- A workshop's first licences come from the genesis, not from a vote.
- An operator who bonded exactly 1,000 dukáty and was jailed for staying away first has to add the 0.01% it lost. Bonding a little more avoids this.
- In a network of exactly four, a recalled validator stays until a fifth licensed one works.
- Juries do not yet decide who holds two memberships, whether a grant's work was done, honours or entries to the Games. Jury duty is not paid.
- A jury that mostly stays silent makes a proposal contested, so asking for a review can cost an ordinary proposal two more votes. The Charter's rule for missing answers says so.
- Somebody has to send the draw and the count. Until then a proposal under review waits.
- Stake is not counted as part of the treasury when the timelock works out its yearly limits, so while some is delegated those limits are lower.
- A transaction with a false world takes a place in a block as a refused transaction. The world itself is never recorded.
- Tips go to all validators by stake, not to the one that made the block.
- The rehearsals run on one computer, one of them with a separate network for each node. Four real machines still have to show the same.
- The validators on the cards are the whole network. Letting in a fifth node, or one that only watches, means changing `config.toml` on the others.
- Nobody outside the project has reviewed this code.

## Known security flaws

The scan below reads Go code only. The library that runs contracts is compiled Rust from the CosmWasm project, and new versions of it have to be followed by hand.

`./known-flaws.sh` looks up everything the program can reach in Go's list of known flaws, and any flaw fails. It accepts one: `GO-2026-5932`, an unmaintained package with no fixed version, which the Cosmos SDK uses to write exported wallet keys as text. `dukatd` has no command that holds or exports a wallet key. The exception covers that text format only, and goes when the SDK stops using it.
