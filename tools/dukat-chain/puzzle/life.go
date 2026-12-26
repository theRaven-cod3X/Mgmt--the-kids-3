package puzzle

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"math/bits"
	"math/rand/v2"
	"slices"
	"strings"
	"sync"
	"sync/atomic"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
)

// A puzzle is a board of 12 by 12 squares with nothing alive around it. Two squares are missing. Put back, the board
// settles into the shape of the day in exactly 24 generations. Everything that was alive at the start lies in the frame,
// the 8 by 8 squares in the middle.
const (
	Side    = 12
	Frame   = 8
	Steps   = 24
	Missing = 2

	edge  = (Side - Frame) / 2
	whole = 1<<Side - 1
	inner = (1<<Frame - 1) << edge
)

// Shapes are the ones that a day can ask for. Each is rare at the end of a random board, so finding a puzzle takes about
// a minute of one processor or less, and checking one a few thousandths of a second.
var Shapes = []string{"oo../o.o./..o./..oo", "oo../o.o./.o.o/..oo", "oo../o..o/..oo"}

// Board is one row after the other, and square x of a row is bit x.
type Board [Side]uint16

func (b *Board) step() (next Board) {
	var one, two [Side + 2]uint16 // how many live in the three squares around each one of a row, as a sum of two bits
	for y, r := range b {
		w, e := r<<1&whole, r>>1
		one[y+1], two[y+1] = r^w^e, r&w|r&e|w&e
	}
	for y, r := range b {
		// The sum of the nine squares, in four bits.
		a, c, d := one[y], one[y+1], one[y+2]
		s0, k0 := a^c^d, a&c|a&d|c&d
		a, c, d = two[y], two[y+1], two[y+2]
		s1 := a ^ c ^ d
		k1 := a&c | a&d | c&d
		k2 := s1 & k0
		s1 ^= k0
		s2 := k1 ^ k2
		s3 := k1 & k2
		three := s0 & s1 &^ s2 &^ s3
		four := s2 &^ s1 &^ s0 &^ s3
		next[y] = three | four&r
	}
	return next
}

// settles plays a board to its end. It is good only if the board stands still from the last generation on, and not before.
func (b Board) settles() (end Board, ok bool) {
	before := b
	for range Steps {
		before, b = b, b.step()
	}
	return b, b != before && b.step() == b
}

func (b Board) end() Board {
	for range Steps {
		b = b.step()
	}
	return b
}

// shape writes a board's living squares without the empty ones around them.
func (b *Board) shape() string {
	var all uint16
	first, last := -1, 0
	for y, r := range b {
		if r != 0 {
			all |= r
			last = y
			if first < 0 {
				first = y
			}
		}
	}
	if first < 0 {
		return ""
	}
	var out strings.Builder
	for y := first; y <= last; y++ {
		if y > first {
			out.WriteByte('/')
		}
		for x := bits.TrailingZeros16(all); x < bits.Len16(all); x++ {
			out.WriteByte(".o"[b[y]>>x&1])
		}
	}
	return out.String()
}

// turned are the eight ways in which a shape can lie.
func turned(shape string) (all []string) {
	rows := strings.Split(shape, "/")
	for range 4 {
		quarter := make([]string, len(rows[0]))
		for x := range quarter {
			for y := len(rows) - 1; y >= 0; y-- {
				quarter[x] += rows[y][x : x+1]
			}
		}
		rows = quarter
		mirror := slices.Clone(rows)
		slices.Reverse(mirror)
		all = append(all, strings.Join(rows, "/"), strings.Join(mirror, "/"))
	}
	return all
}

var lying = func() (all []map[string]bool) {
	for _, s := range Shapes {
		ways := map[string]bool{}
		for _, t := range turned(s) {
			ways[t] = true
		}
		all = append(all, ways)
	}
	return all
}()

// touches tells whether something lives at the edge of the board. There the shape could only stand still because the
// board ends.
func (b *Board) touches() bool {
	if b[0]|b[Side-1] != 0 {
		return true
	}
	for _, r := range b {
		if r&(1|1<<(Side-1)) != 0 {
			return true
		}
	}
	return false
}

func (b *Board) flip(square int) { b[square/Side] ^= 1 << (square % Side) }

func (b *Board) has(square int) bool { return b[square/Side]>>(square%Side)&1 == 1 }

// framed are the squares of the frame.
var framed = func() (all [Frame * Frame]int) {
	for i := range all {
		all[i] = (i/Frame+edge)*Side + i%Frame + edge
	}
	return all
}()

// answers looks for the pairs that lead to the end, and stops after the second one.
func (b Board) answers(end Board) (found [][2]int) {
	for i, p := range framed {
		if b.has(p) {
			continue
		}
		b.flip(p)
		for _, q := range framed[i+1:] {
			if b.has(q) {
				continue
			}
			b.flip(q)
			if b.end() == end {
				if found = append(found, [2]int{p, q}); len(found) == 2 {
					return found
				}
			}
			b.flip(q)
		}
		b.flip(p)
	}
	return found
}

// Search is all that the board of a number follows from. The finder is a part of it, so nobody can take the number of another.
type Search struct {
	Seed   []byte
	Shape  uint32
	Finder string
}

func (s Search) root() [32]byte {
	return sha256.Sum256(append(append([]byte("pip-puzzle/1\n"), s.Seed...), "\n"+s.Finder...))
}

// drawn is the full board of a number: about every fourth square of the frame lives. rest chooses what is missing.
func drawn(root *[32]byte, nonce uint64) (b Board, rest []byte) {
	var text [40]byte
	copy(text[:], root[:])
	binary.BigEndian.PutUint64(text[32:], nonce)
	sum := sha256.Sum256(text[:])
	for i := range Frame {
		b[edge+i] = uint16(sum[i]&sum[Frame+i]) << edge
	}
	return b, sum[2*Frame:]
}

// Found is the puzzle of a number.
type Found struct{ Given, End Board }

// try gives the puzzle of a number, if it is one. Only the last test takes long, and few numbers reach it.
func (s Search) try(root *[32]byte, nonce uint64) (f Found, ok bool) {
	b, rest := drawn(root, nonce)
	end, ok := b.settles()
	if !ok || end.touches() || int(s.Shape) >= len(lying) || !lying[s.Shape][end.shape()] {
		return f, false
	}
	var alive []int
	for _, p := range framed {
		if b.has(p) {
			alive = append(alive, p)
		}
	}
	if len(alive) < 3*Missing {
		return f, false
	}
	for i := range Missing {
		at := int(binary.BigEndian.Uint64(rest[8*i:]) % uint64(len(alive)))
		b.flip(alive[at])
		alive = slices.Delete(alive, at, at+1)
	}
	if len(b.answers(end)) != 1 {
		return f, false
	}
	return Found{b, end}, true
}

// Try looks at one number.
func (s Search) Try(nonce uint64) (Found, bool) {
	root := s.root()
	return s.try(&root, nonce)
}

// Look tries many numbers, from the first one on, and tells the one that gives a puzzle.
func (s Search) Look(first, many uint64) (uint64, bool) {
	root := s.root()
	for n := first; n != first+many; n++ {
		if _, ok := s.try(&root, n); ok {
			return n, true
		}
	}
	return 0, false
}

const lot = 1 << 14 // numbers that a processor tries before it looks whether it is time to stop

// Find searches on several processors until it has a puzzle or the context ends.
func (s Search) Find(ctx context.Context, processors int) (nonce uint64, ok bool) {
	ctx, stop := context.WithCancel(ctx)
	defer stop()
	var next atomic.Uint64
	next.Store(rand.Uint64())
	var mutex sync.Mutex
	var all sync.WaitGroup
	for range processors {
		all.Go(func() {
			for ctx.Err() == nil {
				if n, found := s.Look(next.Add(lot), lot); found {
					mutex.Lock()
					nonce, ok = n, true
					mutex.Unlock()
					stop()
				}
			}
		})
	}
	all.Wait()
	return nonce, ok
}

// Pack writes a board as the chain keeps it: square i is bit i%8 of byte i/8.
func (b *Board) Pack() []byte {
	out := make([]byte, Side*Side/8)
	for i := range Side * Side {
		if b.has(i) {
			out[i/8] |= 1 << (i % 8)
		}
	}
	return out
}

// Unpack reads what Pack wrote.
func Unpack(packed []byte) (b Board, ok bool) {
	if len(packed) != Side*Side/8 {
		return b, false
	}
	for i := range Side * Side {
		if packed[i/8]>>(i%8)&1 == 1 {
			b.flip(i)
		}
	}
	return b, true
}

// number is a board in the proof system: square i counts 2 to the i.
func (b *Board) number() (n hidden.Number) {
	for i, c := range b.Pack() {
		n[len(n)-1-i] = c
	}
	return n
}

// Squares lists what lives, each as x + 12 * y.
func (b *Board) Squares() []int {
	out := []int{}
	for i := range Side * Side {
		if b.has(i) {
			out = append(out, i)
		}
	}
	return out
}
