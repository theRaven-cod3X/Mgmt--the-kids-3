package puzzle

import (
	_ "embed"
	"errors"
	"fmt"

	"github.com/consensys/gnark-crypto/ecc"
	"github.com/consensys/gnark/backend/witness"
	"github.com/consensys/gnark/constraint"
	"github.com/consensys/gnark/frontend"
	"github.com/consensys/gnark/frontend/cs/scs"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
)

// ProofSize is how long every proof is.
const ProofSize = hidden.ProofSize

//go:generate go run ./prove/keys puzzle.vk
//go:embed puzzle.vk
var ruleKey []byte

var key = hidden.ReadKey(ruleKey)

// ErrProof is every way in which a proof can be wrong.
var ErrProof = errors.New("this proof does not show that you know the answer")

// Bind is for whom and what a proof is good, so nobody can hand in the proof of another.
func Bind(chain, player string, day uint32) hidden.Number {
	return hidden.From(fmt.Appendf(nil, "pip-puzzle-solved/1\n%s\n%s\n%d", chain, player, day))
}

// Rules is the circuit in the form in which proofs are made.
func Rules() (constraint.ConstraintSystem, error) {
	return frontend.Compile(ecc.BN254.ScalarField(), scs.NewBuilder, &solution{})
}

func (f Found) solution(bound hidden.Number) *solution {
	given, end := f.Given.number(), f.End.number()
	return &solution{Given: given[:], End: end[:], Bound: bound[:]}
}

// Verify checks a proof. It takes about a millisecond, whatever is in it.
func (f Found) Verify(bound hidden.Number, proof []byte) error {
	public, err := frontend.NewWitness(f.solution(bound), ecc.BN254.ScalarField(), frontend.PublicOnly())
	if err != nil {
		return err
	}
	if !hidden.CheckProof(key(), public, proof) {
		return ErrProof
	}
	return nil
}

// Solves tells whether the squares, each of them x + 12 * y, are the answer.
func (f Found) Solves(squares []int) bool {
	b := f.Given
	for _, p := range squares {
		if p < 0 || p >= Side*Side || !inFrame(p) || b.has(p) {
			return false
		}
		b.flip(p)
	}
	return len(squares) == Missing && b.end() == f.End
}

func inFrame(p int) bool { return within(p%Side) && within(p/Side) }
func within(n int) bool  { return n >= edge && n < edge+Frame }

// Witness fills in the rule for a true answer.
func (f Found) Witness(squares []int, bound hidden.Number) (witness.Witness, error) {
	if !f.Solves(squares) {
		return nil, errors.New("these squares are not the answer")
	}
	return f.fill(squares, bound)
}

// fill writes down a false answer too, so that a test can show that the rule itself refuses it.
func (f Found) fill(squares []int, bound hidden.Number) (witness.Witness, error) {
	c := f.solution(bound)
	for i := range c.Added {
		c.Added[i] = 0
	}
	for _, p := range squares {
		c.Added[(p/Side-edge)*Frame+p%Side-edge] = 1
	}
	return frontend.NewWitness(c, ecc.BN254.ScalarField())
}

// Answer works out the two missing squares. The page's hints and the tests use it.
func (f Found) Answer() []int {
	if all := f.Given.answers(f.End); len(all) == 1 {
		return all[0][:]
	}
	return nil
}
