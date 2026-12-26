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
	// topRevision is the first 512 by 512 board, the widest that fits in one transaction. wide.go goes on from there.
	topRevision = 4

	// Up to 256 by 256 a board has to live some times as long as the world has lived. At 512 by 512 they settle too soon for
	// that, so no number would ever do (docs/LIFE-MINING.md has what was measured). An answer there reaches a fixed number of
	// generations instead. A board that still develops lives another roundHarder generations about half the time, so asking for so
	// many more doubles the search.
	roundTarget = 18_000
	roundHarder = 1_200

	// Everything that comes back to itself after 1 to shortLag generations is an oscillator. A spaceship on a board
	// without edges comes back after a multiple of the side: a glider after 4 sides, the slowest small ones after 10.
	shortLag = 60
	longLags = 10
	// window is how many sides of generations after the target are compared with what follows them.
	window = 2
	// checkSides is what the check after the last generation costs, in sides of generations: 12 to play, 8 to compare.
	checkSides = longLags + window + 8

	// MaxWork is the most one answer may cost every validator, in cells. The search for a planet needs a little less.
	MaxWork = 12_000_000_000
)

// Side is how wide a board is after it has grown so many times, up to 512. World.Width knows the wider ones.
func Side(revision uint32) int { return firstSide << min(revision, topRevision) }

// Rounds counts the answers on boards of 512 by 512 from 1, the one that made it so wide. Before boards grew wider than
// that, a world could have many. It is 0 for smaller boards.
func Rounds(revision uint32) uint64 {
	if revision < topRevision {
		return 0
	}
	return uint64(revision - topRevision + 1)
}

// Target is how many generations the next board has to live, up to 512 by 512. wide.go has what comes after.
func Target(revision uint32, lived uint64, times uint32) uint64 {
	if revision < topRevision {
		return lived * uint64(times)
	}
	return roundTarget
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
	// Side is how wide the round makes the board (Round.Side). Above 512 the answer is played on 512 by 512 cells of it.
	Side   uint32
	Target uint64
	// Board is the world so far, packed as in QueryWorldResponse.
	Board []byte
	// Drawing is what the owner drew on the next board, or nothing (hand.go).
	Drawing []byte
	// Chance is what the transaction that asked for this board came to (chance.go).
	Chance []byte
	// Beep says that he plays on this world, as he does on every one from a lantern game.
	Beep bool
}

// start lays out the next board as the game does when a player continues a world (placeContinued in public/life.js):
// the world so far in the top left quarter, a small drawing in the middle of the top right, a big one bottom right.
// On the widest board the world stays where it is, and a big drawing joins one quarter of it, another one each round.
// The drawings come out of a hash, so nobody can choose them. It also holds the solver's address, so an answer
// copied from someone else is not an answer.
func (p Puzzle) start(nonce uint64) *board {
	n, old := p.sides()
	half, small := n/2, n/4
	b := newBoard(n)
	for i := range old * old {
		if p.Board[i/8]>>(i%8)&1 == 1 {
			b.set(i%old, i/old)
		}
	}
	seed := p.seed(nonce)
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
		quarter := int(p.Revision-topRevision+3) % 4
		draw('b', half, quarter%2*half, quarter/2*half)
		return b
	}
	draw('s', small, half+small/2, small/2)
	draw('b', half, half, half)
	p.drawn(b, nonce, old)
	return b
}

func (p Puzzle) seed(nonce uint64) [32]byte {
	text := fmt.Appendf(nil, "pip-mining/1\n%s\n%s\n%s\n%s\n%d", p.Chain, p.World, p.Head, p.Solver, nonce)
	if len(p.Drawing) > 0 {
		text = fmt.Appendf(text, "\ndrawn %x", Drawn(p.Drawing))
	}
	if len(p.Chance) > 0 {
		text = fmt.Appendf(text, "\nchance %x", p.Chance)
	}
	return sha256.Sum256(text)
}

// sides are how wide the board is that an answer is played on, and how wide the one it begins with.
func (p Puzzle) sides() (now, before int) {
	if p.Side > testSide {
		return testSide, testSide
	}
	return Side(p.Revision), Side(p.Revision - 1)
}

func (p Puzzle) check() error {
	if p.Revision < 1 {
		return errors.New("a world grows from its last board")
	}
	if _, old := p.sides(); len(p.Board) != old*old/8 || p.Side > testSide && p.Revision <= topRevision {
		return errors.New("a world grows from its last board")
	}
	if err := validDrawing(p.Drawing); err != nil {
		return err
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
