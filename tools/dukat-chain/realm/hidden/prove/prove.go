// Package prove makes the proofs of hidden walks, finds and secret stores, in up to a few seconds. The chain program never uses it, only the wallet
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

// made are the keys of each rule, worked out once, when its first proof is needed.
var made = map[string]func() Keys{hidden.WalkRule: keysOf(hidden.WalkRule), hidden.FindRule: keysOf(hidden.FindRule), hidden.TakeRule: keysOf(hidden.TakeRule)}

func keysOf(rule string) func() Keys {
	return sync.OnceValue(func() Keys {
		return KeysOf(func() (constraint.ConstraintSystem, error) { return hidden.Rules(rule) })
	})
}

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

// Key is what everybody needs to check proofs of a rule.
func Key(rule string) (plonk.VerifyingKey, error) {
	return made[rule]().Key()
}

// Key is what everybody needs to check proofs of this rule.
func (k Keys) Key() (plonk.VerifyingKey, error) { return k.vk, k.err }

// Prove makes the proof of one walk.
func Prove(m *hidden.Map, l *hidden.StartList, w hidden.Walk, bound hidden.Number) ([]byte, hidden.Public, error) {
	all, public, err := hidden.Witness(m, l, w, bound)
	if err != nil {
		return nil, public, err
	}
	proof, err := proves(hidden.WalkRule, all)
	if err != nil {
		return nil, public, err
	}
	return proof, public, hidden.Verify(public, proof)
}

// Find makes the proof that a player takes a find into the secret store. "after" is that store then.
func Find(l *hidden.FindList, f hidden.Find, bound hidden.Number) (proof []byte, public hidden.PublicFind, after hidden.Goods, err error) {
	all, public, after, err := hidden.WitnessFind(l, f, bound)
	if err != nil {
		return nil, public, after, err
	}
	if proof, err = proves(hidden.FindRule, all); err != nil {
		return nil, public, after, err
	}
	return proof, public, after, hidden.VerifyFind(public, proof)
}

// Take makes the proof that a secret store holds what leaves it.
func Take(store, out hidden.Goods, salt, afterSalt []byte, bound hidden.Number) (proof []byte, public hidden.PublicTake, left hidden.Goods, err error) {
	all, public, left, err := hidden.WitnessTake(store, out, salt, afterSalt, bound)
	if err != nil {
		return nil, public, left, err
	}
	if proof, err = proves(hidden.TakeRule, all); err != nil {
		return nil, public, left, err
	}
	return proof, public, left, hidden.VerifyTake(public, proof)
}

func proves(rule string, all witness.Witness) ([]byte, error) { return made[rule]().Prove(all) }

// Prove makes a proof. all are the values that everybody sees and those that nobody does.
func (k Keys) Prove(all witness.Witness) ([]byte, error) {
	if k.err != nil {
		return nil, k.err
	}
	// The option hides the secrets whatever computers can do one day, not only from those of today.
	proof, err := plonk.Prove(k.rules, k.pk, all, backend.WithStatisticalZeroKnowledge())
	if err != nil {
		return nil, err
	}
	var out bytes.Buffer
	_, err = proof.WriteTo(&out)
	return out.Bytes(), err
}
