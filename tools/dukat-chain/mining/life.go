// Package mining makes a world of the Game of Life an NFT that others can help to grow. A solver looks for a number
// whose drawings keep a twice as wide board developing for long enough. Finding it can take many tries. Checking it
// takes one replay, which every validator does. docs/LIFE-MINING.md explains the rules.
package mining

import (
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"math/bits"
	"slices"
)

const (
	firstSide = 32
	// maxRevision is a 256 by 256 board.
	maxRevision = 3

	// Everything that comes back to itself after 1 to shortLag generations is an oscillator. A spaceship on a board
	// without edges comes back after a multiple of the side: a glider after 4 sides, the slowest small ones after 10.
	shortLag = 60
	longLags = 10
	// window is how many sides of generations after the target are compared with what follows them.
	window = 2
	// checkSides is what the check after the last generation costs, in sides of generations: 12 to play, 8 to compare.
	checkSides = longLags + window + 8

	// MaxWork is the most one answer may cost every validator, in cells: less than a second on an ordinary computer.
	MaxWork = 1 << 31
)

func side(revision uint32) int { return firstSide << revision }

// Work is what checking one answer costs. It does not depend on the answer.
func Work(revision uint32, target uint64) (uint64, error) {
	n := uint64(side(revision))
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

// step writes the next generation of b to next, 64 cells at a time.
func (b *board) step(next *board) {
	n, w := b.n, b.w
	for y := range n {
		up := b.cells[((y+n-1)%n)*w:][:w]
		row := b.cells[y*w:][:w]
		down := b.cells[((y+1)%n)*w:][:w]
		out := next.cells[y*w:][:w]
		for x := range w {
			l, r := x-1, x+1
			if l < 0 {
				l = w - 1
			}
			if r == w {
				r = 0
			}
			u, m, d := up[x], row[x], down[x]
			ul, ur := u<<1|up[l]>>63, u>>1|up[r]<<63
			ml, mr := m<<1|row[l]>>63, m>>1|row[r]<<63
			dl, dr := d<<1|down[l]>>63, d>>1|down[r]<<63
			// Add the eight neighbours: ones is the lowest bit, and four carries are worth two each.
			s1, c1 := ul^u^ur, ul&u|ur&(ul^u)
			s2, c2 := dl^d^dr, dl&d|dr&(dl^d)
			s3, c3 := ml^mr, ml&mr
			ones, c4 := s1^s2^s3, s1&s2|s3&(s1^s2)
			// Two or three neighbours is exactly one carry.
			one := (c1 ^ c2 ^ c3 ^ c4) &^ (c1&c2 | c3&c4)
			out[x] = one & (ones | m)
		}
	}
}

func (b *board) bytes() []byte {
	out := make([]byte, 0, len(b.cells)*8)
	for _, word := range b.cells {
		out = binary.LittleEndian.AppendUint64(out, word)
	}
	return out
}

func (b *board) hash() string {
	sum := sha256.Sum256(b.bytes())
	return hex.EncodeToString(sum[:])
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
// The drawings come out of a hash, so nobody can choose them. It also holds the solver's address, so an answer
// copied from someone else is not an answer.
func (p Puzzle) start(nonce uint64) *board {
	n := side(p.Revision)
	half, small := n/2, n/4
	b := newBoard(n)
	for i := range half * half {
		if p.Board[i/8]>>(i%8)&1 == 1 {
			b.set(i%half, i/half)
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
	draw('s', small, half+small/2, small/2)
	draw('b', half, half, half)
	return b
}

func (p Puzzle) check() error {
	if p.Revision < 1 || p.Revision > maxRevision || len(p.Board) != side(p.Revision-1)*side(p.Revision-1)/8 {
		return fmt.Errorf("a world grows from its last board, up to %d by %d", side(maxRevision), side(maxRevision))
	}
	_, err := Work(p.Revision, p.Target)
	return err
}

// Replay plays an answer. It returns the board at the target, and whether that board was still developing.
func (p Puzzle) Replay(nonce uint64) (end []byte, hash string, alive bool, err error) {
	if err := p.check(); err != nil {
		return nil, "", false, err
	}
	now := p.start(nonce)
	next := newBoard(now.n)
	for range p.Target {
		now.step(next)
		now, next = next, now
	}
	end, hash = now.bytes(), now.hash()
	return end, hash, developing(now, next), nil
}

// developing plays on and looks for a cell that follows no rhythm from here. When every cell only repeats itself, the world is
// empty, still, or a set of oscillators and spaceships, each going round on its own, and nothing new can happen.
// Comparing whole boards would miss that: blinkers beside something with a period of 7 make a board that repeats
// after 14, and a few more such periods would seem to live for ever. It overwrites both boards.
func developing(now, next *board) bool {
	n, words := now.n, len(now.cells)
	compared, length := window*n, (longLags+window)*n
	history := make([]uint64, words*length) // the generations of one word lie side by side
	for t := range length {
		for i, word := range now.cells {
			history[i*length+t] = word
		}
		now.step(next)
		now, next = next, now
	}
	lags := make([]int, 0, shortLag+longLags)
	for lag := 1; lag <= shortLag; lag++ {
		lags = append(lags, lag)
	}
	for k := 1; k <= longLags; k++ {
		lags = append(lags, k*n)
	}
	for i := range words {
		h := history[i*length:][:length]
		wild := ^uint64(0) // cells for which no rhythm has been found
		for _, lag := range lags {
			same := wild
			for t := 0; t < compared && same != 0; t++ {
				same &^= h[t] ^ h[t+lag]
			}
			if wild &^= same; wild == 0 {
				break
			}
		}
		if wild != 0 {
			return true
		}
	}
	return false
}

// Try is Replay for a solver: it gives up early on a board that has settled, and says yes only when Replay does.
func (p Puzzle) Try(nonce uint64) bool {
	now := p.start(nonce)
	next, before := newBoard(now.n), newBoard(now.n)
	every := uint64(12 * now.n) // covers still lifes, gliders and the common oscillators with periods 2, 3 and 4
	for t := uint64(1); t <= p.Target; t++ {
		now.step(next)
		now, next = next, now
		if t%every == 0 {
			if slices.Equal(now.cells, before.cells) {
				return false
			}
			copy(before.cells, now.cells)
		}
	}
	return developing(now, next)
}

// Living counts the living cells of a packed board.
func Living(packed []byte) int {
	n := 0
	for _, b := range packed {
		n += bits.OnesCount8(b)
	}
	return n
}
