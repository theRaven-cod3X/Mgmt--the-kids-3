package hidden

import (
	"bytes"
	_ "embed"
	"encoding/binary"
	"errors"
	"fmt"
	"sync"

	"github.com/consensys/gnark-crypto/ecc"
	"github.com/consensys/gnark-crypto/ecc/bn254"
	"github.com/consensys/gnark-crypto/ecc/bn254/fr"
	"github.com/consensys/gnark/backend/plonk"
	"github.com/consensys/gnark/backend/witness"
	"github.com/consensys/gnark/frontend"
)

// Public is what everybody knows about one walk.
type Public struct {
	Map, Starts, From, To Number
	First                 bool
	Bound                 Number
}

// Bind is for whom and what a proof is good, so nobody can hand in the proof of another, or the same one twice.
func Bind(chain, player string, planet, walk uint32) Number {
	return From(fmt.Appendf(nil, "pip-hidden-walk/1\n%s\n%s\n%d\n%d", chain, player, planet, walk))
}

const (
	claimed = 7 // values that a proof opens at once
	extra   = 1 // the commitment that the look-up tables take
	point   = bn254.SizeOfG1AffineCompressed
	// ProofSize is how long every proof is.
	ProofSize = 8*point + 4 + claimed*fr.Bytes + point + fr.Bytes + 4 + extra*point
)

//go:generate go run ./prove/keys walk.vk
//go:embed walk.vk
var walkKey []byte

var key = sync.OnceValue(func() plonk.VerifyingKey {
	vk := plonk.NewVerifyingKey(ecc.BN254)
	if _, err := vk.ReadFrom(bytes.NewReader(walkKey)); err != nil {
		panic(err) // it is a part of the program
	}
	return vk
})

// ErrProof is every way in which a proof can be wrong.
var ErrProof = errors.New("this proof does not show a walk over open ground")

// Verify checks a proof. It takes about a millisecond, whatever is in it.
func Verify(p Public, proof []byte) (err error) {
	// The two lengths inside are looked at first, because the library makes room for as much as they say.
	first := 8 * point
	second := first + 4 + claimed*fr.Bytes + point + fr.Bytes
	if len(proof) != ProofSize || binary.BigEndian.Uint32(proof[first:]) != claimed || binary.BigEndian.Uint32(proof[second:]) != extra {
		return ErrProof
	}
	defer func() {
		if recover() != nil { // the bytes come from anybody
			err = ErrProof
		}
	}()
	for _, n := range []Number{p.Map, p.Starts, p.From, p.To, p.Bound} {
		if _, err := read(n[:]); err != nil {
			return err
		}
	}
	got := plonk.NewProof(ecc.BN254)
	if _, err := got.ReadFrom(bytes.NewReader(proof)); err != nil {
		return ErrProof
	}
	public, err := p.witness()
	if err != nil {
		return err
	}
	if plonk.Verify(got, key(), public) != nil {
		return ErrProof
	}
	return nil
}

func (p Public) witness() (witness.Witness, error) {
	return frontend.NewWitness(&walk{Map: p.Map[:], Starts: p.Starts[:], From: p.From[:], To: p.To[:], First: truth(p.First), Bound: p.Bound[:]},
		ecc.BN254.ScalarField(), frontend.PublicOnly())
}

func truth(b bool) int {
	if b {
		return 1
	}
	return 0
}
