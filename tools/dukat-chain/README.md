# dukatd · the node program of the dukát chain

This is the program a validator runs. It uses the Cosmos SDK 0.55.2 and CometBFT 0.40.1 as ordinary dependencies, unchanged. Everything of ours is in `dukat/`. It is ready for a private workshop with test coins. [The guide for the first validator](../../docs/FIRST-VALIDATOR.md) says what is still missing for a public chain.

| Folder | What is in it |
| --- | --- |
| `dukat/` | Our rules: licences, the stake cap, the validators' pay, training work, the replay of worlds |
| `app/` | How the modules fit together, and the workshop's genesis |
| `cmd/dukatd/` | The commands |
| `rehearse/` | One validator, then four, as real processes on 127.0.0.1 |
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
| Training work is paid from the contributor pool | The Assembly posts a task with `MsgPostTask`. Members hand in seals, the auditor opens the result, and whoever reached it gets an equal share if at least two did. Playing never pays |
| Every shared world is replayed | `MsgRecordWorld` runs [the keeper in tools/worldchain](../worldchain/README.md). A false world fails and is not kept |

Three things are left out on purpose. There is no `gov` module, because coins never vote. There is no `mint` module, so nothing can make new dukáty. There is no wallet command: `dukatd` cannot make, import or sign with a wallet key, and `broadcast` only sends what was signed elsewhere.

## Training work

A trainer works on their own computer and hands in a **seal**: the SHA-256 of `<task id>:<trainer's address>:<SHA-256 of the result>`. Nobody can read a result out of a seal, and a copied seal pays the copier nothing, because it holds another address. When the auditor accepts a result, its hash becomes public and anyone can check every seal. The model and the training data never touch the chain.

The contributor pool starts empty. New dukáty fill it only after the founding term, so until then someone has to send dukáty there with `MsgFundPool`, for example the treasury after a vote. Whether and how much is the Assembly's choice, and no amount is written into the program.

## Test it

Go 1.26.12 or newer and Node.js 22.13 or newer. The first run downloads the pinned modules.

```sh
go test ./app        # every rule, block by block
go test ./rehearse   # real processes; about a minute
```

## Build it

```sh
GOTOOLCHAIN=go1.26.12 CGO_ENABLED=0 go build -mod=readonly -trimpath -buildvcs=false -ldflags '-s -w -buildid=' -o dukatd ./cmd/dukatd
sha256sum dukatd     # must match dukatd.sha256 on Linux x86_64
```

The build gives the same bytes on every machine. After any change to the code or its dependencies, write the new checksum to `dukatd.sha256`. The **Chain** workflow refuses a pull request where the two differ.

## With contracts

A second program runs the Assembly itself. It adds CosmWasm (`wasmd` 0.80.0) and starts with three contracts from [contracts/](../../contracts/README.md) in the first block: the member list, the Assembly and its timelock. The timelock is the chain's authority and holds the treasury, so a decision needs a proposal, a vote and the wait, and no person's key can skip them.

- Code reaches the chain only through `MsgStoreContract`, and only if the Assembly approved its SHA-256. `x/wasm` itself lets nobody upload, and only the timelock may make or change a contract.
- Contracts can send coins and call each other. Only the timelock speaks to the chain itself. Messages to other chains, and staking from a contract, are refused.

It is a separate build with its own list of dependencies, `contracts.mod`, so the workshop's program stays as small as it was. It is **for tests only** so far: no command writes its genesis, no checksum is published, and nobody outside the project has reviewed it.

```sh
(cd ../../contracts && for p in dao-members dao-assembly dao-timelock book-nft; do
  RUSTFLAGS='-C link-arg=-s' cargo +1.81 build --release --locked --lib -p $p --target wasm32-unknown-unknown; done)
go test -modfile=contracts.mod -tags contracts ./app    # needs a C compiler
```

`app/contracts_test.go` grants a licence by a real vote, recalls it, pays for training work and stores a new contract.

## Known limits

- The workshop's program has no contracts, and the Assembly's address has no key, so nothing can be granted, posted or changed there. Its first licences come from the genesis.
- Trainers must be members, and the workshop has no member list. Training work needs the program with contracts.
- An operator who bonded exactly 1,000 dukáty and was jailed for staying away first has to add the 0.01% it lost. Bonding a little more avoids this.
- In a network of exactly four, a recalled validator stays until a fifth licensed one works.
- Moving worlds and licences into a new genesis is not built, so `export` is not offered.
- A transaction with a false world takes a place in a block as a refused transaction. The world itself is never recorded.
- Base fees that burn are not here yet. With contracts, the treasury cannot delegate to the validators yet.
- Nobody outside the project has reviewed this code.

## Known security flaws

`./known-flaws.sh` looks up everything the program can reach in Go's list of known flaws, and any flaw fails. It accepts one: `GO-2026-5932`, an unmaintained package with no fixed version, which the Cosmos SDK uses to write exported wallet keys as text. `dukatd` has no command that holds or exports a wallet key. The exception covers that text format only, and goes when the SDK stops using it.
