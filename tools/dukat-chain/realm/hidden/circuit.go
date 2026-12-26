// Package hidden lets a player walk without telling anybody where. The wallet proves in zero knowledge that a walk began
// where the last one ended, went step by step over open ground, and ended at the place in a new sealed note. The chain
// checks the proof in about a millisecond and learns nothing else.
//
// All cryptography is from open source libraries of others: the proof system PLONK and the hash Poseidon2 from gnark and
// gnark-crypto, and the public numbers from the Ignition ceremony of 2019, so this project keeps no secret of a setup (ceremony).
// What is ours is the rule in this file. Nobody outside the project has reviewed it.
package hidden

import (
	"slices"

	"github.com/consensys/gnark/frontend"
	"github.com/consensys/gnark/std/lookup/logderivlookup"
	"github.com/consensys/gnark/std/permutation/poseidon2"
)

const (
	// Side is how many squares a planet has each way.
	Side = 1 << sideBits
	// Steps is how long one walk can be, and Blocks is how many blocks of the map it can cross.
	Steps  = 224
	Blocks = 13

	sideBits  = 14
	blockBits = 4 // a block is 16 by 16 squares
	treeDepth = 2 * (sideBits - blockBits)
	half      = 1 << (2*blockBits - 1) // the squares in each of the two numbers of a block

	// Starts is how many places there are where a hidden walk can begin.
	Starts = 1 << startsDepth
	// sealTag parts a sealed secret from every other use of the hash.
	sealTag = 0x7069702d7365616c // "pip-seal"

	startsDepth = 12

	landBits = 4 // a land is 16 by 16 blocks
)

// block is a piece of the map, with the way to the map's root.
type block struct {
	At     [treeDepth]frontend.Variable // the bits of its number (blockAt), lowest first
	Open   [2]frontend.Variable         // one bit for each square, row by row: 1 is ground where one can walk
	Beside [treeDepth]frontend.Variable
}

// walk is the rule. The chain knows only what is public.
type walk struct {
	Map    frontend.Variable `gnark:",public"` // the root of the map
	Starts frontend.Variable `gnark:",public"` // the root of the list of starts
	From   frontend.Variable `gnark:",public"`
	To     frontend.Variable `gnark:",public"`
	First  frontend.Variable `gnark:",public"` // 1 for the first walk after a new secret
	Bound  frontend.Variable `gnark:",public"` // for whom and what the proof is good (Bind)

	// The first walk opens the seal of a secret, and chance chooses one of the starts.
	Secret, Chance frontend.Variable
	StartBeside    [startsDepth]frontend.Variable
	// Any other one opens the note of the last.
	Salt frontend.Variable
	// X and Y are where it begins, NewSalt is for the new note.
	X, Y, NewSalt frontend.Variable
	// Each step is -1, 0 or 1 each way. In is the block where it ends, and Col and Row are the square there.
	DX, DY, In, Col, Row [Steps]frontend.Variable
	Crossed              [Blocks]block
}

func (c *walk) Define(api frontend.API) error {
	p, err := poseidon2.NewPoseidon2(api)
	if err != nil {
		return err
	}
	// The proof stands for all public numbers anyway. This keeps a compiler from dropping one that no rule uses.
	api.Mul(c.Bound, c.Bound)
	api.AssertIsBoolean(c.First)
	inside := func(n frontend.Variable) { api.ToBinary(n, sideBits) }
	inside(c.X)
	inside(c.Y)
	place := api.Add(c.X, api.Mul(c.Y, Side))

	sealed := p.Compress(p.Compress(c.Secret, sealTag), c.Chance)
	drawn := api.ToBinary(p.Compress(c.Secret, c.Chance), api.Compiler().FieldBitLen())
	list := climb(api, p, p.Compress(place, 0), drawn[:startsDepth], c.StartBeside[:])
	api.AssertIsEqual(c.From, api.Select(c.First, sealed, p.Compress(place, c.Salt)))
	api.AssertIsEqual(api.Mul(c.First, api.Sub(list, c.Starts)), 0)

	corners, ground := logderivlookup.New(api), logderivlookup.New(api)
	for i := range c.Crossed {
		b := &c.Crossed[i]
		for _, bit := range b.At {
			api.AssertIsBoolean(bit)
		}
		api.AssertIsEqual(climb(api, p, p.Compress(b.Open[0], b.Open[1]), b.At[:], b.Beside[:]), c.Map)
		bx := api.FromBinary(slices.Concat(b.At[:landBits], b.At[2*landBits:landBits+treeDepth/2])...)
		by := api.FromBinary(slices.Concat(b.At[landBits:2*landBits], b.At[landBits+treeDepth/2:])...)
		corners.Insert(api.Mul(1<<blockBits, api.Add(bx, api.Mul(by, Side))))
		for _, squares := range b.Open {
			for _, bit := range api.ToBinary(squares, half) {
				ground.Insert(bit)
			}
		}
	}
	at, small := place, make([]frontend.Variable, 0, 2*Steps)
	for i := range Steps {
		for _, d := range [2]frontend.Variable{c.DX[i], c.DY[i]} {
			api.AssertIsEqual(api.Mul(d, d, d), d)
		}
		at = api.Add(at, c.DX[i], api.Mul(c.DY[i], Side))
		small = append(small, c.Col[i], c.Row[i])
		// Column and row are below 16, and a block's corner lies on the map. So there is one way to write each square. The
		// edge of a map is always closed (Survey), so no step leaves it on one side and comes back on the other.
		api.AssertIsEqual(at, api.Add(corners.Lookup(c.In[i])[0], c.Col[i], api.Mul(c.Row[i], Side)))
		api.AssertIsEqual(ground.Lookup(api.Add(c.Col[i], api.Mul(c.Row[i], 1<<blockBits), api.Mul(c.In[i], 1<<(2*blockBits))))[0], 1)
	}
	for _, n := range small {
		api.ToBinary(n, blockBits)
	}
	api.AssertIsEqual(c.To, p.Compress(at, c.NewSalt))
	return nil
}

// climb goes from a leaf of a tree to its root.
func climb(api frontend.API, p *poseidon2.Permutation, node frontend.Variable, bits, beside []frontend.Variable) frontend.Variable {
	for i, bit := range bits {
		node = p.Compress(api.Select(bit, beside[i], node), api.Select(bit, node, beside[i]))
	}
	return node
}
