// Package prove makes the proofs that open ballots. The chain program never uses it, only the wallet.
package prove

import (
	"sync"

	"github.com/consensys/gnark/backend/plonk"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/ballot"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden/prove"
)

// made is worked out once, when the first proof is needed.
var made = sync.OnceValue(func() prove.Keys { return prove.KeysOf(ballot.Rules) })

// Key is what everybody needs to check proofs.
func Key() (plonk.VerifyingKey, error) { return made().Key() }

// Prove opens the ballot that somebody sealed with this secret.
func Prove(seals *ballot.Seals, v ballot.Vote, paper string, s ballot.Secret) ([]byte, error) {
	all, err := seals.Witness(v, paper, s)
	if err != nil {
		return nil, err
	}
	proof, err := made().Prove(all)
	if err != nil {
		return nil, err
	}
	return proof, seals.Verify(v, paper, s.Once(v), proof)
}
