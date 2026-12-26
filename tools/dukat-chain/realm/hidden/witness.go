package hidden

import (
	"errors"
	"slices"

	"github.com/consensys/gnark-crypto/ecc"
	"github.com/consensys/gnark/backend/witness"
	"github.com/consensys/gnark/constraint"
	"github.com/consensys/gnark/frontend"
	"github.com/consensys/gnark/frontend/cs/scs"
)

// Walk is what only the player and whoever makes the proof know.
type Walk struct {
	// Secret and Chance are for the first walk, Salt opens the note of the last one.
	Secret, Chance, Salt []byte
	// Path is every square, the first one too. Two that follow each other are the same or neighbours.
	Path []Place
	// NewSalt is for the note at the end.
	NewSalt []byte
}

// The three rules, by the names of their keys.
const (
	WalkRule = "walk"
	FindRule = "find"
	TakeRule = "take"
)

// Rules is a rule in the form in which proofs are made.
func Rules(name string) (constraint.ConstraintSystem, error) {
	c, ok := map[string]frontend.Circuit{WalkRule: &walk{}, FindRule: &find{}, TakeRule: &take{}}[name]
	if !ok {
		return nil, errors.New("there is no such rule")
	}
	return frontend.Compile(ecc.BN254.ScalarField(), scs.NewBuilder, c)
}

// blockAt is a block's number in the tree: first its place in its land, then the land's.
func blockAt(bx, by int) int {
	in := func(n int) int { return n % landBlocks }
	return in(bx) | in(by)<<landBits | bx>>landBits<<landDepth | by>>landBits<<(landDepth+treeDepth/2-landBits)
}

// Fits is how many squares of a path one walk can hold, the first one too.
func Fits(path []Place) int {
	var met []Place
	for i, p := range path {
		if b := (Place{p.X / blockSide, p.Y / blockSide}); i > 0 && !slices.Contains(met, b) {
			if len(met) == Blocks {
				return i
			}
			met = append(met, b)
		}
		if i > Steps {
			return i
		}
	}
	return len(path)
}

// Witness fills in the rule. It says why a walk is none, before anybody works on a proof that cannot come out.
func Witness(m *Map, l *StartList, w Walk, bound Number) (witness.Witness, Public, error) {
	c, p, err := fill(m, l, w, bound, true)
	if err != nil {
		return nil, p, err
	}
	all, err := frontend.NewWitness(c, ecc.BN254.ScalarField())
	return all, p, err
}

// fill does the work of Witness. Without honest it writes down a forbidden walk too, so that a test can show that the rule
// itself refuses it.
func fill(m *Map, l *StartList, w Walk, bound Number, honest bool) (c *walk, p Public, err error) {
	if len(w.Path) == 0 || Fits(w.Path) != len(w.Path) {
		return nil, p, errors.New("this walk is too long for one proof")
	}
	p = Public{Map: m.Root(), Starts: l.Root(), First: w.Salt == nil, Bound: bound}
	c = &walk{Map: p.Map[:], Starts: p.Starts[:], First: truth(p.First), Bound: bound[:], X: w.Path[0].X, Y: w.Path[0].Y,
		Secret: 0, Chance: 0, Salt: 0, NewSalt: w.NewSalt}
	start := 0 // any of them will do for a later walk: the rule does not look at it then
	if p.First {
		c.Secret, c.Chance = w.Secret, w.Chance
		if start, err = StartOf(w.Secret, w.Chance); err != nil {
			return nil, p, err
		}
		if honest && l.Places[start] != w.Path[0] {
			return nil, p, errors.New("chance has set you down somewhere else")
		}
		seal, err := Seal(w.Secret)
		if err != nil {
			return nil, p, err
		}
		if p.From, err = Drawn(seal[:], w.Chance); err != nil {
			return nil, p, err
		}
	} else {
		c.Salt = w.Salt
		if p.From, err = Note(w.Path[0], w.Salt); err != nil {
			return nil, p, err
		}
	}
	for i, e := range beside(l.tree, start) {
		c.StartBeside[i] = e
	}
	if p.To, err = Note(w.Path[len(w.Path)-1], w.NewSalt); err != nil {
		return nil, p, err
	}
	c.From, c.To = p.From[:], p.To[:]

	var met []Place
	at := w.Path[0]
	enter := func(b Place) int {
		if i := slices.Index(met, b); i >= 0 {
			return i
		}
		x, y := b.X/landBlocks, b.Y/landBlocks
		land, number := m.at(x, y), blockAt(b.X, b.Y)
		one := &c.Crossed[len(met)]
		for i := range one.At {
			one.At[i] = number >> i & 1
		}
		halves := opened(land, b.X%landBlocks, b.Y%landBlocks)
		one.Open = [2]frontend.Variable{halves[0], halves[1]}
		for i, e := range slices.Concat(beside(blocksOf(land), number%(1<<landDepth)), beside(m.tree, y*Lands+x)) {
			one.Beside[i] = e
		}
		met = append(met, b)
		return len(met) - 1
	}
	for i := range Steps {
		to := at
		if i+1 < len(w.Path) {
			to = w.Path[i+1]
		}
		dx, dy := to.X-at.X, to.Y-at.Y
		if honest && (dx < -1 || dx > 1 || dy < -1 || dy > 1) {
			return nil, p, errors.New("a step goes to a neighbouring square")
		}
		if honest && (to.X <= 0 || to.Y <= 0 || to.X >= Side-1 || to.Y >= Side-1 || !m.look(to.X/LandSide, to.Y/LandSide)[to.Y%LandSide*LandSide+to.X%LandSide]) {
			return nil, p, errors.New("nobody can walk there")
		}
		c.DX[i], c.DY[i], c.Col[i], c.Row[i] = dx, dy, to.X%blockSide, to.Y%blockSide
		c.In[i] = enter(Place{to.X / blockSide, to.Y / blockSide})
		at = to
	}
	for len(met) < Blocks { // the rest of the room shows the first block again
		c.Crossed[len(met)] = c.Crossed[0]
		met = append(met, Place{-1, -1})
	}
	return c, p, nil
}
