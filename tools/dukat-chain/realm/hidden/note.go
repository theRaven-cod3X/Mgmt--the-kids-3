package hidden

import (
	"crypto/sha256"
	"errors"

	"github.com/consensys/gnark-crypto/ecc/bn254/fr"
)

// Number is a number of the proof system, written in 32 bytes with the highest first.
type Number = [fr.Bytes]byte

var errNumber = errors.New("this is not a number of the proof system")

func read(b []byte) (n fr.Element, err error) {
	if len(b) != fr.Bytes || n.SetBytesCanonical(b) != nil {
		return n, errNumber
	}
	return n, nil
}

// Fresh is a new secret or salt.
func Fresh() Number {
	var n fr.Element
	if _, err := n.SetRandom(); err != nil { // the system's own randomness never fails
		panic(err)
	}
	return n.Bytes()
}

// From makes a number of any text, for the chain's half of the chance and for Bind.
func From(text []byte) (n Number) {
	sum := sha256.Sum256(text)
	copy(n[1:], sum[1:]) // 248 bits always fit
	return n
}

// Seal is what the chain gets of a secret.
func Seal(secret []byte) (Number, error) {
	s, err := read(secret)
	if err != nil {
		return Number{}, err
	}
	var tag fr.Element
	tag.SetUint64(sealTag)
	return pair(s, tag), nil
}

func pair(a, b fr.Element) Number {
	out := hash(a, b)
	return out.Bytes()
}

// Drawn is the first note: a seal with the chance that the next block brought.
func Drawn(seal, chance []byte) (Number, error) {
	s, err := read(seal)
	if err != nil {
		return Number{}, err
	}
	c, err := read(chance)
	if err != nil {
		return Number{}, err
	}
	return pair(s, c), nil
}

// StartOf is which of the starts a secret and the chance lead to.
func StartOf(secret, chance []byte) (int, error) {
	s, err := read(secret)
	if err != nil {
		return 0, err
	}
	c, err := read(chance)
	if err != nil {
		return 0, err
	}
	n := pair(s, c)
	return (int(n[30])<<8 | int(n[31])) % Starts, nil
}

// Note seals a place. Whoever knows the salt can open it.
func Note(p Place, salt []byte) (Number, error) {
	s, err := read(salt)
	if err != nil {
		return Number{}, err
	}
	if p.X < 0 || p.Y < 0 || p.X >= Side || p.Y >= Side {
		return Number{}, errors.New("this place is not on the planet")
	}
	return pair(p.number(), s), nil
}

// IsNumber tells whether these bytes are one.
func IsNumber(b []byte) bool {
	_, err := read(b)
	return err == nil
}

const (
	// LetterKey is how long the key is with which a walk is sealed for a helper (prove/letter.go), and LetterSize how
	// long every such letter is, so that it does not tell how far the walk goes.
	LetterKey  = 1184 + 32
	LetterSize = 1088 + 32 + 16 + 1 + 2*32 + 4 + Steps/2
)
