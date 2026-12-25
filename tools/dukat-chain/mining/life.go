// Package mining makes a world of the Game of Life an NFT that others can help to grow. A solver looks for a number
// whose drawings keep a twice as wide board developing for long enough. Finding it can take many tries. Checking it
// takes one replay, which every validator does. docs/LIFE-MINING.md explains the rules.
package mining

import (
	"crypto/sha256"
	"encoding/binary"
	"errors"
	"fmt"
	"math/bits"
	"slices"
)

const (
	firstSide = 32
	// topRevision is the first 512 by 512 board. From here on a world keeps its width and lives on, round after round.
	topRevision = 4

	// Up to 256 by 256 a board has to live some times as long as the world has lived. Wider boards settle soon after that
	// size, so no number would ever do (docs/LIFE-MINING.md has what was measured). A round on the widest board adds a fixed
	// number of generations instead. A board that still develops lives another roundHarder generations about half the time, so each
	// time the number of rounds doubles, the search doubles too: the tenth round takes about ten times as long as the first.
	roundTarget  = 18_000
	roundHarder  = 1_200
	hardestRound = 1024 // the rounds after this one are as hard as it is

	// Everything that comes back to itself after 1 to shortLag generations is an oscillator. A spaceship on a board
	// without edges comes back after a multiple of the side: a glider after 4 sides, the slowest small ones after 10.
	shortLag = 60
	longLags = 10
	// window is how many sides of generations after the target are compared with what follows them.
	window = 2
	// checkSides is what the check after the last generation costs, in sides of generations: 12 to play, 8 to compare.
	checkSides = longLags + window + 8

	// MaxWork is the most one answer may cost every validator, in cells. The hardest round needs a little less.
	MaxWork = 12_000_000_000
)

// Side is how wide a world's board is after it has grown so many times.
func Side(revision uint32) int { return firstSide << min(revision, topRevision) }

// Rounds counts the rounds on the widest board from 1, the one that made it so wide. It is 0 before that.
func Rounds(revision uint32) uint64 {
	if revision < topRevision {
		return 0
	}
	return uint64(revision - topRevision + 1)
}

// Target is how many generations the next board has to live. On the widest board they come on top of what the world has lived.
func Target(revision uint32, lived uint64, times uint32) uint64 {
	n := min(Rounds(revision), hardestRound)
	if n == 0 {
		return lived * uint64(times)
	}
	doubled := uint64(bits.Len64(n) - 1)
	return roundTarget + roundHarder*doubled + roundHarder*(n-1<<doubled)>>doubled
}

// Work is what checking one answer costs. It does not depend on the answer.
func Work(revision uint32, target uint64) (uint64, error) {
	n := uint64(Side(revision))
	if target > MaxWork/(n*n) || (target+checkSides*n)*n*n > MaxWork {
		return 0, fmt.Errorf("%d generations on a board of %d by %d are too much for one block", target, n, n)
	}
	return (target + checkSides*n) * n * n, nil
}

// board holds one bit a cell and 64 cells a word. Its side is a multiple of 64, and it has no edges.
type board struct {
	n, w  int
	cells []uint64
}

func newBoard(n int) *board { return &board{n, n / 64, make([]uint64, n*n/64)} }

func (b *board) set(x, y int) { b.cells[y*b.w+x/64] |= 1 << (x % 64) }

func (b *board) bytes() []byte {
	out := make([]byte, 0, len(b.cells)*8)
	for _, word := range b.cells {
		out = binary.LittleEndian.AppendUint64(out, word)
	}
	return out
}

// Puzzle is everything that decides whether a number is an answer.
type Puzzle struct {
	Chain, World, Head, Solver string
	Revision                   uint32
	Target                     uint64
	// Board is the world so far, packed as in QueryWorldResponse.
	Board []byte
}

// start lays out the next board as the game does when a player continues a world (placeContinued in public/life.js):
// the world so far in the top left quarter, a small drawing in the middle of the top right, a big one bottom right.
// On the widest board the world stays where it is, and a big drawing joins one quarter of it, another one each round.
// The drawings come out of a hash, so nobody can choose them. It also holds the solver's address, so an answer
// copied from someone else is not an answer.
func (p Puzzle) start(nonce uint64) *board {
	n := Side(p.Revision)
	half, small := n/2, n/4
	b := newBoard(n)
	old := Side(p.Revision - 1)
	for i := range old * old {
		if p.Board[i/8]>>(i%8)&1 == 1 {
			b.set(i%old, i/old)
		}
	}
	seed := sha256.Sum256(fmt.Appendf(nil, "pip-mining/1\n%s\n%s\n%s\n%s\n%d", p.Chain, p.World, p.Head, p.Solver, nonce))
	draw := func(name byte, size, left, top int) {
		var chunk [32]byte
		for i := range size * size {
			if i%32 == 0 {
				chunk = sha256.Sum256(binary.BigEndian.AppendUint32(append(seed[:], name), uint32(i/32)))
			}
			if chunk[i%32] < 96 { // three cells in eight live
				b.set(left+i%size, top+i/size)
			}
		}
	}
	if old == n {
		quarter := int(Rounds(p.Revision)-2) % 4
		draw('b', half, quarter%2*half, quarter/2*half)
		return b
	}
	draw('s', small, half+small/2, small/2)
	draw('b', half, half, half)
	return b
}

func (p Puzzle) check() error {
	if p.Revision < 1 || len(p.Board) != Side(p.Revision-1)*Side(p.Revision-1)/8 {
		return errors.New("a world grows from its last board")
	}
	_, err := Work(p.Revision, p.Target)
	return err
}

// Replay plays an answer. It returns the board at the target, and whether that board was still developing.
func (p Puzzle) Replay(nonce uint64) (end []byte, hash string, alive bool, err error) {
	if err := p.check(); err != nil {
		return nil, "", false, err
	}
	r := newRun(p.start(nonce))
	for range p.Target {
		r.step()
	}
	end, hash = r.now.bytes(), r.now.hash()
	return end, hash, r.developing(), nil
}

// developing plays on and looks for a cell that follows no rhythm from here. When every cell only repeats itself, the world is
// empty, still, or a set of oscillators and spaceships, each going round on its own, and nothing new can happen.
// Comparing whole boards would miss that: blinkers beside something with a period of 7 make a board that repeats
// after 14, and a few more such periods would seem to live for ever.
func (r *run) developing() bool {
	n, words := r.now.n, len(r.now.cells)
	compared := window * n
	kept := compared + shortLag
	history := make([]uint64, words*kept) // the generations of one word lie side by side
	for t := range kept {
		for i, word := range r.now.cells {
			history[i*kept+t] = word
		}
		r.step()
	}
	// First the short rhythms. In an old world they leave few words over.
	type word struct {
		at   int
		wild uint64           // cells for which no rhythm has been found
		same [longLags]uint64 // cells that have come back so far after 1, 2 and so on sides
	}
	var left []word
	for i := range words {
		h := history[i*kept:][:kept]
		wild := ^uint64(0)
		for lag := 1; lag <= shortLag && wild != 0; lag++ {
			same := wild
			for t := 0; t < compared && same != 0; t++ {
				same &^= h[t] ^ h[t+lag]
			}
			wild &^= same
		}
		if wild != 0 {
			w := word{at: i, wild: wild}
			for k := range w.same {
				w.same[k] = wild
			}
			left = append(left, w)
		}
	}
	// Then the spaceships, which take one or more sides of the board to come back.
	for t := n; t < longLags*n+compared && len(left) > 0; t++ {
		for j := range left {
			w := &left[j]
			h, now := history[w.at*kept:][:kept], r.now.cells[w.at]
			if t < kept {
				now = h[t]
			}
			for k := range w.same {
				if from := t - (k+1)*n; from >= 0 && from < compared {
					w.same[k] &^= h[from] ^ now
				}
			}
		}
		if t >= kept {
			r.step()
		}
	}
	for _, w := range left {
		for _, same := range w.same {
			w.wild &^= same
		}
		if w.wild != 0 {
			return true
		}
	}
	return false
}

// Try is Replay for a solver: it gives up early on a board that has settled, and says yes only when Replay does.
func (p Puzzle) Try(nonce uint64) bool { return p.start(nonce).develops(p.Target) }

// develops says whether a board is still developing after so many generations.
func (b *board) develops(target uint64) bool {
	r := newRun(b)
	// A board that looks as it did 12 sides ago has settled: that covers still lifes, gliders and the common oscillators
	// with periods 2, 3 and 4. It is looked at once a side.
	var before [12][]uint64
	every := uint64(r.now.n)
	for t := uint64(1); t <= target; t++ {
		r.step()
		if t%every == 0 {
			at := t / every % 12
			if before[at] != nil && slices.Equal(r.now.cells, before[at]) {
				return false
			}
			before[at] = append(before[at][:0], r.now.cells...)
		}
	}
	return r.developing()
}

// Living counts the living cells of a packed board.
func Living(packed []byte) int {
	n := 0
	for _, b := range packed {
		n += bits.OnesCount8(b)
	}
	return n
}
