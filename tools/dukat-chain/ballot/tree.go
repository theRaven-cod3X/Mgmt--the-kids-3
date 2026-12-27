package ballot

import (
	"encoding/hex"
	"errors"
	"fmt"

	"github.com/consensys/gnark-crypto/ecc/bn254/fr"
	"github.com/consensys/gnark-crypto/ecc/bn254/fr/poseidon2"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
)

var hasher = poseidon2.NewCompressor(poseidon2.NewDefaultPermutation())

func hash(left, right fr.Element) (out fr.Element) {
	hasher.CompressField(&out, &left, &right)
	return out
}

func number(n hidden.Number) (e fr.Element) {
	e.SetBytes(n[:])
	return e
}

func tag(n uint64) (e fr.Element) {
	e.SetUint64(n)
	return e
}

// Vote names one secret vote of a chain.
type Vote struct {
	Chain string
	// Kind is Election or Proposal.
	Kind  string
	ID    uint64
	Stage uint32
}

const (
	Election = "election"
	Proposal = "proposal"
)

func (v Vote) number() fr.Element {
	return number(hidden.From(fmt.Appendf(nil, "pip-ballot/1\n%s\n%s\n%d\n%d", v.Chain, v.Kind, v.ID, v.Stage)))
}

func paperNumber(paper string) fr.Element {
	return number(hidden.From([]byte("pip-ballot-paper/1\n" + paper)))
}

// Secret is the number that opens one member's ballot in one vote. It comes from a salt that only they have.
type Secret hidden.Number

func NewSecret(salt string) Secret {
	return Secret(hidden.From([]byte("pip-ballot-secret/1\n" + salt)))
}

func (s Secret) with(kind uint64) fr.Element { return hash(number(hidden.Number(s)), tag(kind)) }

// Seal is what the member hands in, in small letters.
func (s Secret) Seal(paper string) string {
	return text(hash(s.with(sealTag), paperNumber(paper)))
}

// Once is the number of this ballot, by which the chain knows that it was opened.
func (s Secret) Once(v Vote) hidden.Number {
	n := hash(s.with(onceTag), v.number())
	return n.Bytes()
}

func text(e fr.Element) string { return number32(e.Bytes()) }

func number32(b [32]byte) string { return hex.EncodeToString(b[:]) }

// Seals is the tree of all seals of a vote that has closed.
type Seals struct {
	rows [][]fr.Element // without the empty places on the right
}

// empty are the nodes over nothing, from the bottom up.
var empty = func() (all [depth + 1]fr.Element) {
	for i := range depth {
		all[i+1] = hash(all[i], all[i])
	}
	return all
}()

// NewSeals grows the tree. Everybody has to take the seals in the same order: by the address of their members.
func NewSeals(seals []string) (*Seals, error) {
	if len(seals) == 0 || len(seals) > 1<<depth {
		return nil, fmt.Errorf("a vote has 1 to %d sealed ballots", 1<<depth)
	}
	row := make([]fr.Element, len(seals))
	for i, s := range seals {
		b, err := hex.DecodeString(s)
		if err != nil || len(b) != fr.Bytes {
			return nil, errors.New("this is no seal")
		}
		row[i].SetBytes(b) // a seal that is too large for a number opens for nobody, and is only its maker's loss
	}
	t := &Seals{rows: [][]fr.Element{row}}
	for level := range depth {
		up := make([]fr.Element, (len(row)+1)/2)
		for i := range up {
			right := empty[level]
			if 2*i+1 < len(row) {
				right = row[2*i+1]
			}
			up[i] = hash(row[2*i], right)
		}
		row = up
		t.rows = append(t.rows, row)
	}
	return t, nil
}

func (t *Seals) top() fr.Element { return t.rows[depth][0] }

// find is the way up from a seal.
func (t *Seals) find(seal string) (right [depth]bool, beside [depth]fr.Element, found bool) {
	at := -1
	for i, s := range t.rows[0] {
		if text(s) == seal {
			at = i
			break
		}
	}
	if at < 0 {
		return right, beside, false
	}
	for level := range depth {
		right[level] = at&1 == 1
		if other := at ^ 1; other < len(t.rows[level]) {
			beside[level] = t.rows[level][other]
		} else {
			beside[level] = empty[level]
		}
		at /= 2
	}
	return right, beside, true
}
