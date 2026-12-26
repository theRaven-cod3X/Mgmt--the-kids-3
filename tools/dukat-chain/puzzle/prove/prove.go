// Package prove makes the proofs of solved puzzles. The chain program never uses it, only the wallet.
package prove

import (
	"sync"

	"github.com/consensys/gnark/backend/plonk"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/puzzle"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden/prove"
)

// made is worked out once, when the first proof is needed.
var made = sync.OnceValue(func() prove.Keys { return prove.KeysOf(puzzle.Rules) })

// Key is what everybody needs to check proofs.
func Key() (plonk.VerifyingKey, error) { return made().Key() }

// Prove shows that somebody knows the answer.
func Prove(f puzzle.Found, squares []int, bound hidden.Number) ([]byte, error) {
	all, err := f.Witness(squares, bound)
	if err != nil {
		return nil, err
	}
	proof, err := made().Prove(all)
	if err != nil {
		return nil, err
	}
	return proof, f.Verify(bound, proof)
}
