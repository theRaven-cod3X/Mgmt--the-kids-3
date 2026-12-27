// Package ballot counts secret ballots without names. While a vote is open, each member hands in a seal in their own name:
// a hash of a secret and of what they voted. When it has closed, whoever knows the secret of one of the seals proves it with
// zero knowledge, and says what is on that ballot, but not which of the seals it is (docs/SECRET-BALLOTS.md).
//
// All cryptography is from open source libraries of others, as in ../realm/hidden: the proof system PLONK and the hash
// Poseidon2 from gnark and gnark-crypto. Only the rule below is our own, and nobody outside has reviewed it yet.
package ballot

import (
	"github.com/consensys/gnark/frontend"
	"github.com/consensys/gnark/std/permutation/poseidon2"
)

const (
	depth = 16 // of the tree: up to 65,536 ballots in one vote

	sealTag = 1
	onceTag = 2
)

// opening is the rule of the proof: I know the secret of one seal in this tree, and it holds this paper.
type opening struct {
	// Seals is the top of the tree of all seals.
	Seals frontend.Variable `gnark:",public"`
	Paper frontend.Variable `gnark:",public"`
	// Vote is which vote it is, on which chain, and Once follows from it and the secret. So a ballot opens once.
	Vote frontend.Variable `gnark:",public"`
	Once frontend.Variable `gnark:",public"`

	Secret frontend.Variable
	// Right says at each step up the tree whether the node is the right one of two, and Beside is the other one.
	Right  [depth]frontend.Variable
	Beside [depth]frontend.Variable
}

func (c *opening) Define(api frontend.API) error {
	p, err := poseidon2.NewPoseidon2(api)
	if err != nil {
		return err
	}
	api.AssertIsEqual(c.Once, p.Compress(p.Compress(c.Secret, onceTag), c.Vote))
	node := p.Compress(p.Compress(c.Secret, sealTag), c.Paper)
	for i, right := range c.Right {
		api.AssertIsBoolean(right)
		node = p.Compress(api.Select(right, c.Beside[i], node), api.Select(right, node, c.Beside[i]))
	}
	api.AssertIsEqual(node, c.Seals)
	return nil
}
