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
	"github.com/consensys/gnark/constraint"
	"github.com/consensys/gnark/logger"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
)

//go:embed ignition.srs
var ceremony []byte // ../ceremony writes it

type keys struct {
	rules constraint.ConstraintSystem
	pk    plonk.ProvingKey
	vk    plonk.VerifyingKey
	err   error
}

// made is worked out once, when the first proof is needed.
var made = sync.OnceValue(func() (k keys) {
	logger.Disable() // it would tell how long each proof took, in between the program's own words
	if k.rules, k.err = hidden.Rules(); k.err != nil {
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
})

// Key is what everybody needs to check proofs.
func Key() (plonk.VerifyingKey, error) { return made().vk, made().err }

// Prove makes the proof of one walk.
func Prove(m *hidden.Map, l *hidden.StartList, w hidden.Walk, bound hidden.Number) ([]byte, hidden.Public, error) {
	all, public, err := hidden.Witness(m, l, w, bound)
	if err != nil {
		return nil, public, err
	}
	k := made()
	if k.err != nil {
		return nil, public, k.err
	}
	// The option hides the walk whatever computers can do one day, not only from those of today.
	proof, err := plonk.Prove(k.rules, k.pk, all, backend.WithStatisticalZeroKnowledge())
	if err != nil {
		return nil, public, err
	}
	var out bytes.Buffer
	if _, err := proof.WriteTo(&out); err != nil {
		return nil, public, err
	}
	return out.Bytes(), public, hidden.Verify(public, out.Bytes())
}
