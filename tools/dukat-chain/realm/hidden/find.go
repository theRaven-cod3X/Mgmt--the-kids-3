package hidden

import (
	"errors"

	"github.com/consensys/gnark-crypto/ecc"
	"github.com/consensys/gnark-crypto/ecc/bn254/fr"
	"github.com/consensys/gnark/backend/witness"
	"github.com/consensys/gnark/frontend"
	"github.com/consensys/gnark/std/permutation/poseidon2"
)

// Finds in the fog, and the secret store that they go into. One lies in each land, and everybody can work out where. Only
// the player knows who stands beside one. A proof says: "I stand close to a find that I have not taken on this way, the
// chance of the block after my walk says which good lies there, and I put it into my store." The chain learns neither
// which find it was nor what lay there. Another proof takes goods out of the store without showing what stays.

const (
	// Near is how close to a find one has to stand, each way.
	Near = 16
	// FindSize is how many pieces lie at each.
	FindSize = 5
	// Kinds are the goods: wood, ore, fish and grain.
	Kinds = 4

	placeTag = 0x7069702d66696e64 // "pip-find", for a place in the list
	spentTag = 0x7069702d74616b65 // "pip-take", for the mark of a find that was taken
	kindBits = 2
	nearBits = 6
	mostBits = 32 // of each good in a store
)

// Goods are pieces of each kind.
type Goods [Kinds]uint32

// EmptyStore is the note of a store with nothing in it. Everybody knows it.
var EmptyStore = func() Number { n, _ := Goods{}.Note(make([]byte, fr.Bytes)); return n }()

func (g Goods) number() (n fr.Element) {
	var shift, one fr.Element
	shift.SetUint64(1 << mostBits)
	for _, k := range g {
		one.SetUint64(uint64(k))
		n.Mul(&n, &shift).Add(&n, &one)
	}
	return n
}

// Note seals a store.
func (g Goods) Note(salt []byte) (Number, error) {
	s, err := read(salt)
	if err != nil {
		return Number{}, err
	}
	return pair(g.number(), s), nil
}

// FindList is the tree of all finds.
type FindList struct {
	Places []Place
	tree   [][]fr.Element
}

// Lay needs one place for each land.
func Lay(places []Place) *FindList {
	leaves := make([]fr.Element, Starts)
	var tag fr.Element
	tag.SetUint64(placeTag)
	for i := range leaves {
		leaves[i] = hash(places[i].number(), tag)
	}
	return &FindList{places, grow(leaves)}
}

func (l *FindList) Root() Number { return l.tree[startsDepth][0].Bytes() }

func near(a, b int) bool { return a-b <= Near && b-a <= Near }

// Beside is the find that one can take from a place, or -1.
func (l *FindList) Beside(p Place) int {
	for i, f := range l.Places {
		if near(f.X, p.X) && near(f.Y, p.Y) {
			return i
		}
	}
	return -1
}

func numberOf(n int) (e fr.Element) {
	e.SetUint64(uint64(n))
	return e
}

// Spent is the mark of a find that was taken. It says nothing about which one, but the same find gives the same mark.
func Spent(secret []byte, find int) (Number, error) {
	s, err := read(secret)
	if err != nil {
		return Number{}, err
	}
	return pair(hash(s, numberOf(spentTag)), numberOf(find)), nil
}

// KindOf is which good lies at a find.
func KindOf(secret, chance []byte, find int) (int, error) {
	s, err := read(secret)
	if err != nil {
		return 0, err
	}
	c, err := read(chance)
	if err != nil {
		return 0, err
	}
	n := pair(hash(s, c), numberOf(find))
	return int(n[fr.Bytes-1]) % Kinds, nil
}

// PublicFind is what everybody knows about one find.
type PublicFind struct {
	Finds, Here, Seal, Chance, Spent, Before, After, Bound Number
}

// Find is what only the player knows.
type Find struct {
	At                   Place
	Salt, Secret, Chance []byte // of the place, of the hidden way, and of the block after the last walk
	Store                Goods
	StoreSalt, AfterSalt []byte
}

type find struct {
	Finds  frontend.Variable `gnark:",public"`
	Here   frontend.Variable `gnark:",public"`
	Seal   frontend.Variable `gnark:",public"`
	Chance frontend.Variable `gnark:",public"`
	Spent  frontend.Variable `gnark:",public"`
	Before frontend.Variable `gnark:",public"`
	After  frontend.Variable `gnark:",public"`
	Bound  frontend.Variable `gnark:",public"`

	X, Y, Salt, Secret   frontend.Variable
	FindX, FindY         frontend.Variable
	Which, Beside        [startsDepth]frontend.Variable
	Store                [Kinds]frontend.Variable
	StoreSalt, AfterSalt frontend.Variable
}

func (c *find) Define(api frontend.API) error {
	p, err := poseidon2.NewPoseidon2(api)
	if err != nil {
		return err
	}
	api.Mul(c.Bound, c.Bound)
	for _, n := range []frontend.Variable{c.X, c.Y, c.FindX, c.FindY} {
		api.ToBinary(n, sideBits)
	}
	api.AssertIsEqual(c.Here, p.Compress(api.Add(c.X, api.Mul(c.Y, Side)), c.Salt))
	api.AssertIsEqual(c.Seal, p.Compress(c.Secret, sealTag))
	for _, bit := range c.Which {
		api.AssertIsBoolean(bit)
	}
	lies := p.Compress(api.Add(c.FindX, api.Mul(c.FindY, Side)), placeTag)
	api.AssertIsEqual(c.Finds, climb(api, p, lies, c.Which[:], c.Beside[:]))
	for _, far := range []frontend.Variable{api.Sub(c.X, c.FindX), api.Sub(c.Y, c.FindY)} {
		api.ToBinary(api.Add(Near, far), nearBits)
		api.ToBinary(api.Sub(Near, far), nearBits)
	}
	which := api.FromBinary(c.Which[:]...)
	api.AssertIsEqual(c.Spent, p.Compress(p.Compress(c.Secret, spentTag), which))
	roll := api.ToBinary(p.Compress(p.Compress(c.Secret, c.Chance), which), api.Compiler().FieldBitLen())
	var after [Kinds]frontend.Variable
	for i := range after {
		same := frontend.Variable(1)
		for bit := range kindBits {
			same = api.Mul(same, api.Select(i>>bit&1, roll[bit], api.Sub(1, roll[bit])))
		}
		after[i] = api.Add(c.Store[i], api.Mul(same, FindSize))
	}
	seals(api, p, c.Before, c.Store, c.StoreSalt)
	seals(api, p, c.After, after, c.AfterSalt)
	return nil
}

// seals checks the note of a store, and that no good in it is below nothing or beyond the most.
func seals(api frontend.API, p *poseidon2.Permutation, note frontend.Variable, store [Kinds]frontend.Variable, salt frontend.Variable) {
	all := frontend.Variable(0)
	for _, n := range store {
		api.ToBinary(n, mostBits)
		all = api.Add(api.Mul(all, 1<<mostBits), n)
	}
	api.AssertIsEqual(note, p.Compress(all, salt))
}

func (p PublicFind) circuit() *find {
	return &find{Finds: p.Finds[:], Here: p.Here[:], Seal: p.Seal[:], Chance: p.Chance[:], Spent: p.Spent[:], Before: p.Before[:], After: p.After[:], Bound: p.Bound[:]}
}

// WitnessFind fills in the rule. It gives the store as it is afterwards too.
func WitnessFind(l *FindList, f Find, bound Number) (w witness.Witness, p PublicFind, after Goods, err error) {
	which := l.Beside(f.At)
	if which < 0 {
		return nil, p, after, errors.New("nothing lies here")
	}
	c, p, after, err := fillFind(l, f, which, bound)
	if err != nil {
		return nil, p, after, err
	}
	w, err = frontend.NewWitness(c, ecc.BN254.ScalarField())
	return w, p, after, err
}

func fillFind(l *FindList, f Find, which int, bound Number) (c *find, p PublicFind, after Goods, err error) {
	kind, err := KindOf(f.Secret, f.Chance, which)
	if err != nil {
		return nil, p, after, err
	}
	after = f.Store
	if after[kind] > 1<<31 {
		return nil, p, after, errors.New("your secret store is full")
	}
	after[kind] += FindSize
	p = PublicFind{Finds: l.Root(), Chance: Number(f.Chance), Bound: bound}
	for _, one := range []struct {
		to   *Number
		make func() (Number, error)
	}{
		{&p.Here, func() (Number, error) { return Note(f.At, f.Salt) }},
		{&p.Seal, func() (Number, error) { return Seal(f.Secret) }},
		{&p.Spent, func() (Number, error) { return Spent(f.Secret, which) }},
		{&p.Before, func() (Number, error) { return f.Store.Note(f.StoreSalt) }},
		{&p.After, func() (Number, error) { return after.Note(f.AfterSalt) }},
	} {
		if *one.to, err = one.make(); err != nil {
			return nil, p, after, err
		}
	}
	c = p.circuit()
	c.X, c.Y, c.Salt, c.Secret = f.At.X, f.At.Y, f.Salt, f.Secret
	c.FindX, c.FindY = l.Places[which].X, l.Places[which].Y
	for i, e := range beside(l.tree, which) {
		c.Which[i], c.Beside[i] = which>>i&1, e
	}
	for i, n := range f.Store {
		c.Store[i] = n
	}
	c.StoreSalt, c.AfterSalt = f.StoreSalt, f.AfterSalt
	return c, p, after, nil
}

// PublicTake is what everybody knows when somebody takes goods out of a secret store.
type PublicTake struct {
	Before, After, Bound Number
	Take                 Goods
}

type take struct {
	Before frontend.Variable        `gnark:",public"`
	After  frontend.Variable        `gnark:",public"`
	Bound  frontend.Variable        `gnark:",public"`
	Take   [Kinds]frontend.Variable `gnark:",public"`

	Store                [Kinds]frontend.Variable
	StoreSalt, AfterSalt frontend.Variable
}

func (c *take) Define(api frontend.API) error {
	p, err := poseidon2.NewPoseidon2(api)
	if err != nil {
		return err
	}
	api.Mul(c.Bound, c.Bound)
	var left [Kinds]frontend.Variable
	for i := range left {
		left[i] = api.Sub(c.Store[i], c.Take[i])
	}
	seals(api, p, c.Before, c.Store, c.StoreSalt)
	seals(api, p, c.After, left, c.AfterSalt)
	return nil
}

func (p PublicTake) circuit() *take {
	c := &take{Before: p.Before[:], After: p.After[:], Bound: p.Bound[:]}
	for i, n := range p.Take {
		c.Take[i] = n
	}
	return c
}

// WitnessTake fills in the rule for goods that leave a store.
func WitnessTake(store, out Goods, salt, afterSalt []byte, bound Number) (w witness.Witness, p PublicTake, left Goods, err error) {
	for i := range store {
		if out[i] > store[i] {
			return nil, p, left, errors.New("there is not so much in your secret store")
		}
		left[i] = store[i] - out[i]
	}
	p = PublicTake{Bound: bound, Take: out}
	if p.Before, err = store.Note(salt); err != nil {
		return nil, p, left, err
	}
	if p.After, err = left.Note(afterSalt); err != nil {
		return nil, p, left, err
	}
	c := p.circuit()
	for i, n := range store {
		c.Store[i] = n
	}
	c.StoreSalt, c.AfterSalt = salt, afterSalt
	w, err = frontend.NewWitness(c, ecc.BN254.ScalarField())
	return w, p, left, err
}
