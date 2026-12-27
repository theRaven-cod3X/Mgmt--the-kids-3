package ballot

import (
	_ "embed"
	"errors"

	"github.com/consensys/gnark-crypto/ecc"
	"github.com/consensys/gnark/backend/witness"
	"github.com/consensys/gnark/constraint"
	"github.com/consensys/gnark/frontend"
	"github.com/consensys/gnark/frontend/cs/scs"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
)

// ProofSize is how long every proof is.
const ProofSize = hidden.SmallProof

//go:generate go run ./prove/keys ballot.vk
//go:embed ballot.vk
var ruleKey []byte

var key = hidden.ReadKey(&ruleKey)

var (
	// ErrProof is every way in which a proof can be wrong.
	ErrProof = errors.New("this proof opens no ballot of this vote")
	// ErrSealed says that no seal of the vote fits a secret and a paper.
	ErrSealed = errors.New("this is not what you sealed. Fill in the paper as you did then")
)

// Rules is the circuit in the form in which proofs are made.
func Rules() (constraint.ConstraintSystem, error) {
	return frontend.Compile(ecc.BN254.ScalarField(), scs.NewBuilder, &opening{})
}

func (t *Seals) opening(v Vote, paper string, once hidden.Number) *opening {
	return &opening{Seals: t.top(), Paper: paperNumber(paper), Vote: v.number(), Once: once[:]}
}

// Verify checks the proof that one of these seals holds this paper. It takes about two milliseconds.
func (t *Seals) Verify(v Vote, paper string, once hidden.Number, proof []byte) error {
	public, err := frontend.NewWitness(t.opening(v, paper, once), ecc.BN254.ScalarField(), frontend.PublicOnly())
	if err != nil {
		return err
	}
	if !hidden.IsNumber(once[:]) || !hidden.CheckSmallProof(key, public, proof) {
		return ErrProof
	}
	return nil
}

// Witness fills in the rule for the ballot with this secret.
func (t *Seals) Witness(v Vote, paper string, s Secret) (witness.Witness, error) {
	right, beside, found := t.find(s.Seal(paper))
	if !found {
		return nil, ErrSealed
	}
	c := t.opening(v, paper, s.Once(v))
	c.Secret = number(hidden.Number(s))
	for i := range depth {
		c.Right[i], c.Beside[i] = 0, beside[i]
		if right[i] {
			c.Right[i] = 1
		}
	}
	return frontend.NewWitness(c, ecc.BN254.ScalarField())
}
