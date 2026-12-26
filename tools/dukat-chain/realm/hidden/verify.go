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
	"github.com/consensys/gnark/frontend"
)

// Public is what everybody knows about one walk.
type Public struct {
	Map, Starts, From, To Number
	First                 bool
	Bound                 Number
}

// BindFind is for whom and what the proof of a find is good, and BindTake the one of goods that leave the store.
func BindFind(chain, player string, planet uint32) Number {
	return From(fmt.Appendf(nil, "pip-find/1\n%s\n%s\n%d", chain, player, planet))
}

func BindTake(chain, player string, planet uint32) Number {
	return From(fmt.Appendf(nil, "pip-take/1\n%s\n%s\n%d", chain, player, planet))
}

// Bind is for whom and what a proof is good, so nobody can hand in the proof of another, or the same one twice.
func Bind(chain, player string, planet, walk uint32) Number {
	return From(fmt.Appendf(nil, "pip-hidden-walk/1\n%s\n%s\n%d\n%d", chain, player, planet, walk))
}

const (
	point = bn254.SizeOfG1AffineCompressed
	// ProofSize is how long every proof of a walk is, and SmallProof one of a find or of goods that leave a secret store.
	ProofSize  = 8*point + 4 + 7*fr.Bytes + point + fr.Bytes + 4 + 1*point
	SmallProof = 8*point + 4 + 6*fr.Bytes + point + fr.Bytes + 4
)

//go:generate go run ./prove/keys
//go:embed walk.vk
var walkKey []byte

//go:embed find.vk
var findKey []byte

//go:embed take.vk
var takeKey []byte

// form is what the chain knows of a rule.
type form struct {
	key func() plonk.VerifyingKey
	// claimed are the values that a proof opens at once, and extra the commitments that look-up tables take.
	claimed, extra int
}

func formOf(key *[]byte, claimed, extra int) form {
	return form{sync.OnceValue(func() plonk.VerifyingKey {
		vk := plonk.NewVerifyingKey(ecc.BN254)
		if _, err := vk.ReadFrom(bytes.NewReader(*key)); err != nil {
			panic(err) // it is a part of the program
		}
		return vk
	}), claimed, extra}
}

var walks, finds, takes = formOf(&walkKey, 7, 1), formOf(&findKey, 6, 0), formOf(&takeKey, 6, 0)

// ErrProof is every way in which a proof can be wrong.
var ErrProof = errors.New("this proof does not show what it says")

// Verify checks the proof of a walk. It takes about a millisecond, whatever is in it.
func Verify(p Public, proof []byte) error {
	return walks.check(&walk{Map: p.Map[:], Starts: p.Starts[:], From: p.From[:], To: p.To[:], First: truth(p.First), Bound: p.Bound[:]}, proof,
		p.Map, p.Starts, p.From, p.To, p.Bound)
}

// VerifyFind checks the proof of a find.
func VerifyFind(p PublicFind, proof []byte) error {
	return finds.check(p.circuit(), proof, p.Finds, p.Here, p.Seal, p.Chance, p.Spent, p.Before, p.After, p.Bound)
}

// VerifyTake checks the proof of goods that leave a secret store.
func VerifyTake(p PublicTake, proof []byte) error {
	return takes.check(p.circuit(), proof, p.Before, p.After, p.Bound)
}

func (f form) check(c frontend.Circuit, proof []byte, numbers ...Number) (err error) {
	// The two lengths inside are looked at first, because the library makes room for as much as they say.
	first := 8 * point
	second := first + 4 + f.claimed*fr.Bytes + point + fr.Bytes
	if len(proof) != second+4+f.extra*point || int(binary.BigEndian.Uint32(proof[first:])) != f.claimed || int(binary.BigEndian.Uint32(proof[second:])) != f.extra {
		return ErrProof
	}
	defer func() {
		if recover() != nil { // the bytes come from anybody
			err = ErrProof
		}
	}()
	for _, n := range numbers { // each has one way to be written
		if _, err := read(n[:]); err != nil {
			return err
		}
	}
	got := plonk.NewProof(ecc.BN254)
	if _, err := got.ReadFrom(bytes.NewReader(proof)); err != nil {
		return ErrProof
	}
	public, err := frontend.NewWitness(c, ecc.BN254.ScalarField(), frontend.PublicOnly())
	if err != nil {
		return err
	}
	if plonk.Verify(got, f.key(), public) != nil {
		return ErrProof
	}
	return nil
}

func truth(b bool) int {
	if b {
		return 1
	}
	return 0
}
