package realm

import (
	_ "embed"
	"slices"
	"strconv"
	"strings"
	"sync"
)

// Species is a kind of animal. How rare one is follows from the Game of Life: nobody sets it.
type Species struct {
	Name string `json:"name"`
	// Shapes are the still shapes it lives in, written by name(). The last species has every other shape.
	Shapes []string `json:"shapes"`
	// Gift is what it does for the player who takes it along.
	Gift string `json:"gift"`
	// Myth is why the Greeks knew it.
	Myth string `json:"myth"`
}

const (
	tortoise = iota
	bee
	rabbit
	seal
	goat
	frog
	ant
	owl
	raven
)

// AllSpecies goes from the most common to the rarest, as docs/REALM.md counts them. The order is kept on the chain,
// so a new species goes to the end.
var AllSpecies = []Species{
	tortoise: {"Tortoise", []string{"oo/oo"}, "One more heart", "Hermes made the first lyre from its shell"},
	bee:      {"Bee", []string{".o/o.o/o.o/.o"}, "A heart comes back now and then", "Bees fed the young Zeus with honey"},
	rabbit:   {"Hare", []string{"..o/.o.o/o..o/.oo"}, "Enemies notice you later", "It runs with Artemis through the woods"},
	seal:     {"Seal", []string{".o/o.o/.oo"}, "You can swim in shallow water", "Old Proteus herds the seals of Poseidon"},
	goat:     {"Goat", []string{".oo/o.o/oo"}, "You can climb snow, and rock does not slow you", "Amalthea the goat raised Zeus in a mountain cave"},
	frog:     {"Frog", []string{".o/o.o/.o"}, "Swamp does not slow you", "Leto turned unkind farmers into frogs"},
	ant:      {"Ant", []string{".oo/o..o/o..o/.oo"}, "You gather wood and stone twice as fast", "Zeus made the hard-working Myrmidons out of ants"},
	owl:      {"Owl", []string{"..o/.o.o/o.o/oo", "..o/.o.o/o.o/.o"}, "Your strike reaches two squares", "It sits on the shoulder of Athena"},
	raven:    {"Raven", nil, "If you fall, it brings one more animal home", "Apollo's messenger, once white"},
}

func speciesOf(shape [][2]int) int {
	n := name(shape)
	for i, s := range AllSpecies {
		if slices.Contains(s.Shapes, n) {
			return i
		}
	}
	return raven
}

// ---------- Winning an animal over ----------

const (
	// PuzzleSide is the board on which a player helps an animal, and PuzzleFor how long it may take to settle.
	PuzzleSide = 12
	PuzzleFor  = 12
)

// Puzzle is an animal's shape that lost some squares before it could form. With the right ones put back it settles
// into the animal's own shape. There can be more than one answer.
type Puzzle struct {
	Cells   [][2]int
	Missing int    // the most squares a player may add
	Target  string // the animal's shape, as name() writes it
}

// puzzles.txt holds one puzzle a line: the species, how many squares are missing, the shape, and the squares left. Every
// one was made by taking squares out of a board that settles into the shape, so each has an answer
// (puzzles_test.go makes the file and checks it).
//
//go:embed puzzles.txt
var puzzleText string

var allPuzzles = sync.OnceValue(func() [][]Puzzle {
	all := make([][]Puzzle, len(AllSpecies))
	for line := range strings.Lines(puzzleText) {
		part := strings.Fields(line)
		species, _ := strconv.Atoi(part[0])
		missing, _ := strconv.Atoi(part[1])
		p := Puzzle{Missing: missing, Target: part[2]}
		for i := 0; i < len(part[3]); i += 2 {
			at := func(c byte) int { return strings.IndexByte("0123456789ab", c) }
			p.Cells = append(p.Cells, [2]int{at(part[3][i]), at(part[3][i+1])})
		}
		all[species] = append(all[species], p)
	}
	return all
})

// PuzzleOf is the puzzle of one animal. Everyone who meets it gets the same.
func PuzzleOf(seed string, l *Land, habitat int) Puzzle {
	h := l.Habitats[habitat]
	dice := chance(chanceOf(seed, "puzzle").at(l.X*LandSide+h.X, l.Y*LandSide+h.Y))
	of := allPuzzles()[h.Species]
	p := of[dice.next(len(of))]
	return p.turned(dice.next(8))
}

// turned is the same puzzle, turned or mirrored in one of eight ways.
func (p Puzzle) turned(turn int) Puzzle {
	cells := make([][2]int, len(p.Cells))
	for i, c := range p.Cells {
		x, y := c[0], c[1]
		if turn&1 != 0 {
			x = PuzzleSide - 1 - x
		}
		if turn&2 != 0 {
			y = PuzzleSide - 1 - y
		}
		if turn&4 != 0 {
			x, y = y, x
		}
		cells[i] = [2]int{x, y}
	}
	p.Cells = cells
	return p
}

// Solved says whether the squares a player added bring the animal's shape about.
func (p Puzzle) Solved(added [][2]int) bool {
	if len(added) > p.Missing {
		return false
	}
	f := newField(PuzzleSide, PuzzleSide)
	for _, c := range p.Cells {
		f.set(c[0], c[1])
	}
	for _, c := range added {
		if c[0] < 0 || c[1] < 0 || c[0] >= PuzzleSide || c[1] >= PuzzleSide || f.alive(c[0], c[1]) == 1 {
			return false
		}
		f.set(c[0], c[1])
	}
	for range PuzzleFor {
		if name(f.living()) == p.Target { // every shape here is still, so it stays
			return true
		}
		f.step()
	}
	return name(f.living()) == p.Target
}
