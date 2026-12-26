// Package prove makes the proofs of hidden walks, in one to a few seconds. The chain program never uses it, only the wallet
// and whoever helps a player.
package prove

import (
	"bytes"
	_ "embed"
	"sync"

	"github.com/consensys/gnark-crypto/ecc/bn254/kzg"
	"github.com/consensys/gnark/backend"
	"github.com/consensys/gnark/backend/plonk"
	"github.com/consensys/gnark/backend/witness"
	"github.com/consensys/gnark/constraint"
	"github.com/consensys/gnark/logger"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
)

//go:embed ignition.srs
var ceremony []byte // ../ceremony writes it

// Keys are what it takes to make proofs of one rule.
type Keys struct {
	rules constraint.ConstraintSystem
	pk    plonk.ProvingKey
	vk    plonk.VerifyingKey
	err   error
}

// made is worked out once, when the first proof is needed.
var made = sync.OnceValue(func() Keys { return KeysOf(hidden.Rules) })

// KeysOf works out the keys of a rule, which can be that of another package (../../../puzzle).
func KeysOf(rules func() (constraint.ConstraintSystem, error)) (k Keys) {
	logger.Disable() // it would tell how long each proof took, in between the program's own words
	if k.rules, k.err = rules(); k.err != nil {
		return k
	}
	var srs, other kzg.SRS
	if _, k.err = srs.ReadFrom(bytes.NewReader(ceremony)); k.err != nil {
		return k
	}
	size, lagrange := plonk.SRSSize(k.rules)
	other.Vk = srs.Vk
	if other.Pk.G1, k.err = kzg.ToLagrangeG1(srs.Pk.G1[:lagrange]); k.err != nil {
		return k
	}
	srs.Pk.G1 = srs.Pk.G1[:size]
	k.pk, k.vk, k.err = plonk.Setup(k.rules, &srs, &other)
	return k
}

// Key is what everybody needs to check proofs.
func (k Keys) Key() (plonk.VerifyingKey, error) { return k.vk, k.err }

// Prove makes a proof. all are the values that everybody sees and those that nobody does.
func (k Keys) Prove(all witness.Witness) ([]byte, error) {
	if k.err != nil {
		return nil, k.err
	}
	// The option hides the secret whatever computers can do one day, not only from those of today.
	proof, err := plonk.Prove(k.rules, k.pk, all, backend.WithStatisticalZeroKnowledge())
	if err != nil {
		return nil, err
	}
	var out bytes.Buffer
	_, err = proof.WriteTo(&out)
	return out.Bytes(), err
}

// Key is what everybody needs to check proofs of walks.
func Key() (plonk.VerifyingKey, error) { return made().Key() }

// Prove makes the proof of one walk.
func Prove(m *hidden.Map, l *hidden.StartList, w hidden.Walk, bound hidden.Number) ([]byte, hidden.Public, error) {
	all, public, err := hidden.Witness(m, l, w, bound)
	if err != nil {
		return nil, public, err
	}
	proof, err := made().Prove(all)
	if err != nil {
		return nil, public, err
	}
	return proof, public, hidden.Verify(public, proof)
}
