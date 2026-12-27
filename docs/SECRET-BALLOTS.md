# Secret ballots

Elections, recalls and censures are voted in secret, and the names stay secret after the count. Everybody can check that only members voted, and each only once, but not who voted for whom ([Charter](CHARTER.md), "Secret ballots, open results"). All other votes stay public. So do the answers of a jury once its time is over.

## How it works

1. **Seal.** While the vote is open, your wallet hands in a seal in your name: a hash of what is on your ballot and of a secret that only your wallet has. Another seal takes its place until the vote closes. Everybody sees who handed one in, and that is how the chain knows that only members voted.
2. **Open.** After the vote you have seven days. Your computer makes a **zero-knowledge proof**: "I know the secret of one of these seals, and this is what is on that ballot." It does not say which seal. The chain checks the proof and counts the ballot.
3. **Once.** With the proof goes a number that follows from the secret and from this vote. The same ballot gives the same number again, so it opens only once. The number leads back to no seal.

A ballot that nobody opens does not count, as before.

**Nobody signs the opening, and it costs nothing.** A signature or a fee would say a name. So the chain takes this one transaction (`MsgOpenBallot`) without either, when the proof is right, the ballot is not open yet and nothing else is in it. Each sealed ballot fits once, so nobody can fill the blocks with it.

`dukat-wallet senate open WALLET ELECTION`, `dukat-wallet open-vote WALLET PROPOSAL`, the wallet page and the app do all of this by themselves ([steps](PRACTICE-WALLET.md#elect-the-senate)). The wallet forgets what was on the ballot once it is open.

## What it costs a computer

Measured on four processor cores, in a vote with 1,000 ballots: a proof takes 0.2 seconds to make, and about two seconds more the first time. Checking one takes 2 thousandths of a second. A proof has 520 bytes. A vote holds up to 65,536 secret ballots. Working out the tree of that many seals takes a computer 0.35 seconds, once for each vote.

## What it rests on

| Library | Version | Licence | What for |
| --- | --- | --- | --- |
| [gnark](https://github.com/Consensys/gnark) | 0.16.5 | Apache 2.0 | The proofs: PLONK over the curve BN254, with the public numbers of Aztec's Ignition ceremony |
| [gnark-crypto](https://github.com/Consensys/gnark-crypto) | the commit that gnark 0.16.5 names | Apache 2.0 | The curve, and the hash Poseidon2 for seals, tree and numbers |

They are the same as for the [hidden walks](REALM.md#go-on-unseen), where their audits are listed. All audits are older than these versions. Our own part is the rule in `tools/dukat-chain/ballot/circuit.go`, about forty lines. **Nobody outside has reviewed it. That has to happen before any real money.**

The seals, the count and what is open are in the contracts `dao-senate` and `dao-assembly`. They take an opened ballot only from the chain's teller (`tools/dukat-chain/ballot`), which checks the proof. All of it belongs to the main room.

After a change of the rule: `go generate ./ballot`. A new key is a change of the chain's rules.

## What stays open

- **When and from where.** Whoever runs the node that your wallet speaks to sees that computer send an opened ballot. With your own node, others can still guess from the time. Not everybody should open at the same moment that they do something else in their own name.
- **Few voters.** If only one ballot is in, or all are alike, everybody knows what each one voted. The names of those who handed one in are public.
- **A paper can be a mark.** Someone who buys a vote could ask for an unusual mix of names for the 27 seats and look for it. And whoever still has their secret can show it to somebody. This scheme does not stop a vote from being sold.
- **The count grows while ballots are opened**, for up to seven days. Whoever opens last knows what the others said, but can no longer change their own.
- **A computer that is lost.** The secret comes from the wallet's key, so the secret words bring it back. For an election you also need to fill in the same paper again. On the wallet page the browser keeps the secret, and only that browser can open the ballot.
- **Older chains.** A chain that began without a teller opens ballots by name, and the wallet does that there. So does Neutron, if the Assembly's contracts ever run there.
