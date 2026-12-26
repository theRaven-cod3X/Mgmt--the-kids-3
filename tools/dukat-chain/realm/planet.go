package realm

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"unicode"
	"unicode/utf8"
)

// A game of Life that has grown to 256 by 256 squares can open a planet: a whole world of 16,384 by 16,384 squares with
// a sea and temples of its own. The board of the game becomes one land of it, and everything else grows from a seed.
//
// Not every seed gives a good planet. Its owner sets a fee aside, and whoever finds a number that does gets the fee. A
// search takes about a thousand tries, and the check takes one, which every validator does.
//
// The first planet, number 0, came with the chain and has no founder.

const (
	// PlanetBoard is how wide a finished game has to be: as wide as one land.
	PlanetBoard = LandSide
	// Continents is how many big pieces of dry land a good planet has when it is young, and ContinentLands how many
	// lands the smallest of them covers.
	Continents     = 6
	ContinentLands = 150

	// The continents are counted on a map of one square in 128 each way.
	chartStep = 128
	chartSide = Side / chartStep
	// planetWork is what a check costs, in cells: the map, the temples and the first land.
	planetWork = 60_000_000
)

// PlanetQuestion is everything that decides which planet a number gives.
type PlanetQuestion struct {
	Chain, World, Board, Solver string
}

// Seed is what the planet of one number grows from. The solver's address is a part of it, so an answer that somebody
// copies gives another planet.
func (q PlanetQuestion) Seed(nonce uint64) string {
	sum := sha256.Sum256(fmt.Appendf(nil, "pip-planet/1\n%s\n%s\n%s\n%s\n%d", q.Chain, q.World, q.Board, q.Solver, nonce))
	return hex.EncodeToString(sum[:])
}

// BoardHash stands for a finished board.
func BoardHash(board []byte) string {
	sum := sha256.Sum256(board)
	return hex.EncodeToString(sum[:])
}

// ContinentSizes are the pieces of dry land, the biggest first, in lands.
func (w World) ContinentSizes() (sizes []int) {
	g := w.Look(0, 0, chartSide, chartStep)
	seen := make([]bool, len(g.Tiles))
	for i := range seen {
		if seen[i] || !Dry(g.Tiles[i]) {
			continue
		}
		seen[i] = true
		piece := []int{i}
		for k := 0; k < len(piece); k++ {
			x, y := piece[k]%chartSide, piece[k]/chartSide
			for _, way := range [4][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}} {
				nx, ny := x+way[0], y+way[1]
				if nx < 0 || ny < 0 || nx >= chartSide || ny >= chartSide {
					continue
				}
				if at := ny*chartSide + nx; !seen[at] && Dry(g.Tiles[at]) {
					seen[at] = true
					piece = append(piece, at)
				}
			}
		}
		if size := len(piece) * chartStep * chartStep / (LandSide * LandSide); size > 0 {
			sizes = append(sizes, size)
		}
	}
	slices.Sort(sizes)
	slices.Reverse(sizes)
	return sizes
}

// Good says whether a seed gives a planet with enough continents, and with a place for its first land. A planet with the land
// of a game has the continents that the game made, so there it only needs a few temples.
func Good(seed string) bool {
	if _, shape, _ := shapeIn(seed); shape != nil {
		_, ok := FirstLand(seed)
		return ok && len(Gates(seed)) >= shapeGates
	}
	sizes := World{Seed: seed}.ContinentSizes()
	if len(sizes) < Continents || sizes[Continents-1] < ContinentLands {
		return false
	}
	_, ok := FirstLand(seed)
	return ok
}

// Search tries numbers on so many processors until one is an answer. It adds up its tries.
func (q PlanetQuestion) Search(ctx context.Context, processors int, tries *atomic.Uint64) (uint64, error) {
	ctx, stop := context.WithCancel(ctx)
	defer stop()
	found := make(chan uint64, processors)
	var all sync.WaitGroup
	for p := range processors {
		all.Go(func() {
			for nonce := uint64(p); ctx.Err() == nil; nonce += uint64(processors) {
				tries.Add(1)
				if Good(q.Seed(nonce)) {
					found <- nonce
					stop()
					return
				}
			}
		})
	}
	all.Wait()
	select {
	case nonce := <-found:
		return nonce, nil
	default:
		return 0, ctx.Err()
	}
}

var firstLands sync.Map // by seed, as the gates

// FirstLand is where the finished board lies on its planet, and where its camp stands: on high ground near the middle, and
// on no land with a temple.
func FirstLand(seed string) (Gate, bool) {
	if known, ok := firstLands.Load(seed); ok {
		return known.(Gate), true
	}
	const mid, off = Lands / 2, Lands / 8
	for _, at := range [][2]int{{0, 0}, {0, -1}, {-1, 0}, {1, 0}, {0, 1}, {-1, -1}, {1, -1}, {-1, 1}, {1, 1}, {0, -2}, {-2, 0}, {2, 0}, {0, 2}} {
		g, ok := gateNear(seed, mid+at[0]*off, mid+at[1]*off, players)
		if ok && !slices.ContainsFunc(Gates(seed), func(t Gate) bool { return t.Land() == g.Land() }) {
			firstLands.Store(seed, g)
			return g, true
		}
	}
	return Gate{}, false
}

// Grown is a land that somebody grew in the Game of Life: the board of a finished game, one bit a cell, row by row,
// the lowest bit of each byte first. What lasts on it are the land's habitats.
type Grown struct {
	Land  int
	Board []byte
}

func (g *Grown) field() *field {
	f := newField(LandSide, LandSide)
	for i := range min(LandSide*LandSide, len(g.Board)*8) {
		if g.Board[i/8]>>(i%8)&1 == 1 {
			f.set(i%LandSide, i/LandSide)
		}
	}
	return f
}

// PlanetName tidies up a name, or says why it cannot be one.
func PlanetName(name string) (string, error) {
	name = strings.Join(strings.Fields(name), " ")
	if n := utf8.RuneCountInString(name); n < 2 || n > 24 {
		return "", fmt.Errorf("a name has 2 to 24 letters")
	}
	odd := fmt.Errorf("a name has letters, digits, spaces, hyphens and apostrophes")
	marks, last := -1, ' ' // how many marks the last letter has, or -1 where none can stand
	for _, r := range name {
		switch {
		case unicode.IsLetter(r):
			marks = 0
		case last == joiner:
			return "", odd
		case vowelSign(r) && marks >= 0 && marks < mostMarks:
			marks++
		case r == joiner && marks >= 0:
			marks = -1
		case unicode.IsDigit(r) || strings.ContainsRune(" -'’", r):
			marks = -1
		default:
			return "", odd
		}
		last = r
	}
	if last == joiner {
		return "", odd
	}
	return name, nil
}

const (
	joiner    = '\u200c' // keeps two letters of a Persian word apart, and shows nothing itself
	mostMarks = 3        // on one letter: a dot, a vowel and a nasal sign in Hindi
)

// vowelSign tells of a mark that belongs to the letter before it, as in Hindi, Bengali and Thai, and can be seen.
func vowelSign(r rune) bool {
	return unicode.In(r, unicode.Mn, unicode.Mc) && !unicode.Is(unicode.Variation_Selector, r) && r != '\u034f'
}
