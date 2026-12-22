# dukatd · the node program of the dukát chain

This is the program a validator runs. It uses the Cosmos SDK 0.55.2 and CometBFT 0.40.1 as ordinary dependencies, unchanged. Everything of ours is in `dukat/`. It is ready for a private workshop with test coins. [The guide for the first validator](../../docs/FIRST-VALIDATOR.md) says what is still missing for a public chain.

| Folder | What is in it |
| --- | --- |
| `dukat/` | Our rules: licences, the stake cap, the validators' pay, the replay of worlds |
| `app/` | How the modules fit together, and the workshop's genesis |
| `cmd/dukatd/` | The commands |
| `rehearse/` | One validator, then four, as real processes on 127.0.0.1 |
| `proto/` | The messages. `generate.sh` turns them into `dukat/dukat.pb.go` |

## Where each rule lives

| Rule (the Charter, Part X) | In the program |
| --- | --- |
| Only the holder of a licence runs a validator | Checked inside staking, so no kind of transaction gets around it. No message can transfer a licence |
| 1,000 dukáty of its own | The smallest self-bond a new validator may set |
| At most 10% commission, at most 99 validators | Checked when a validator joins; set in the genesis |
| No validator with a third of all stake, or twice an equal share | Checked on every new delegation once there are four validators. Leaving is never refused |
| The Founder's locked pools never stake | A list in the genesis. The workshop has no such pools |
| Signing two blocks: 5% and the licence | The SDK's evidence and slashing modules, then our revocation |
| Staying away: 0.01% and jail | The SDK's slashing module, with the Cosmos Hub's window of 10,000 blocks |
| 5% a year from the reserve, the rest stays owed | Paid every block into the standard distribution module |
| Every shared world is replayed | `MsgRecordWorld` runs [the keeper in tools/worldchain](../worldchain/README.md). A false world fails and is not kept |

Three things are left out on purpose. There is no `gov` module, because coins never vote. There is no `mint` module, so nothing can make new dukáty. There is no wallet command: `dukatd` cannot make, import or sign with a wallet key, and `broadcast` only sends what was signed elsewhere.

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

## Known limits

- Licences come from the genesis. A licence that runs out stops its holder from joining, and does not yet remove a validator that is already there.
- Moving worlds and licences into a new genesis is not built, so `export` is not offered.
- A transaction with a false world takes a place in a block as a refused transaction. The world itself is never recorded.
- The three-jails recall, licences by vote, base fees that burn and contracts are not here yet.
- Nobody outside the project has reviewed this code.

## Known security flaws

`./known-flaws.sh` looks up everything the program can reach in Go's list of known flaws, and any flaw fails. It accepts one: `GO-2026-5932`, an unmaintained package with no fixed version, which the Cosmos SDK uses to write exported wallet keys as text. `dukatd` has no command that holds or exports a wallet key. The exception covers that text format only, and goes when the SDK stops using it.
