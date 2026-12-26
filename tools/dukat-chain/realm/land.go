// Package realm is the big world of the practice chain: 16,384 squares each way, made by the Game of Life from one seed.
// Nobody stores it. Any piece can be worked out alone, with whole numbers only, so every computer sees the same
// world. A player walks it in a trip (trip.go), and the chain plays the trip again before it hands out an NFT.
// docs/REALM.md explains the rules.
package realm

import (
	"math"
	"math/bits"
)

const (
	// Side is how many squares the world is wide, and LandSide one land. A land is what a player can own.
	Side     = 16384
	LandSide = 256
	Lands    = Side / LandSide

	// heatFor is how many generations each small world lives that shapes the ground.
	heatFor = 16
)

// The kinds of ground, numbered as in the desktop app's lands (docs/LANDS.md).
const (
	Deep = iota
	Sea
	Sand
	Grass
	Forest
	Swamp
	Rock
	Snow
	// Deck is no ground of the world: it is a bridge over water, on a trip only (bridge.go).
	Deck
)

// chance is the same everywhere (splitmix64 over FNV-1a).
type chance uint64

func chanceOf(seed string, about string) chance {
	h := uint64(0xcbf2_9ce4_8422_2325)
	for _, b := range []byte(seed + "\x00" + about) {
		h = (h ^ uint64(b)) * 0x0100_0000_01b3
	}
	return chance(h)
}

func mix(z uint64) uint64 {
	z = (z ^ z>>30) * 0xbf58_476d_1ce4_e5b9
	z = (z ^ z>>27) * 0x94d0_49bb_1331_11eb
	return z ^ z>>31
}

// at gives a number for a place, the same in whatever order places are asked for.
func (c chance) at(x, y int) uint64 {
	return mix(uint64(c) + uint64(uint32(x))*0x9e37_79b9_7f4a_7c15 ^ mix(uint64(uint32(y))+0x2545_f491_4f6c_dd1d))
}

// next gives one number after the other.
func (c *chance) next(n int) int {
	*c += 0x9e37_79b9_7f4a_7c15
	return int(mix(uint64(*c)) % uint64(n))
}

// field is a board of the Game of Life with an edge. Nothing lives outside it. It holds 64 cells a word.
type field struct {
	w, h, words int
	cells, next []uint64
}

func newField(w, h int) *field {
	words := (w + 63) / 64
	return &field{w, h, words, make([]uint64, words*h), make([]uint64, words*h)}
}

func (f *field) set(x, y int)       { f.cells[y*f.words+x/64] |= 1 << (x % 64) }
func (f *field) alive(x, y int) int { return int(f.cells[y*f.words+x/64] >> (x % 64) & 1) }

func (f *field) step() {
	none := make([]uint64, f.words)
	row := func(y int) []uint64 {
		if y < 0 || y >= f.h {
			return none
		}
		return f.cells[y*f.words:][:f.words]
	}
	last := ^uint64(0)
	if f.w%64 != 0 {
		last = 1<<(f.w%64) - 1
	}
	for y := range f.h {
		up, mid, down := row(y-1), row(y), row(y+1)
		out := f.next[y*f.words:][:f.words]
		for x := range f.words {
			u, m, d := up[x], mid[x], down[x]
			ul, ml, dl := u<<1, m<<1, d<<1
			ur, mr, dr := u>>1, m>>1, d>>1
			if x > 0 {
				ul, ml, dl = ul|up[x-1]>>63, ml|mid[x-1]>>63, dl|down[x-1]>>63
			}
			if x+1 < f.words {
				ur, mr, dr = ur|up[x+1]<<63, mr|mid[x+1]<<63, dr|down[x+1]<<63
			}
			// The eight neighbours are added bit by bit, as in ../mining/life.go.
			s1, c1 := ul^u^ur, ul&u|ur&(ul^u)
			s2, c2 := dl^d^dr, dl&d|dr&(dl^d)
			s3, c3 := ml^mr, ml&mr
			ones, c4 := s1^s2^s3, s1&s2|s3&(s1^s2)
			one := (c1 ^ c2 ^ c3 ^ c4) &^ (c1&c2 | c3&c4)
			out[x] = one & (ones | m)
		}
		out[f.words-1] &= last
	}
	f.cells, f.next = f.next, f.cells
}

// ---------- The ground ----------

// The ground is several small worlds on top of each other. Each square of a world covers 1<<shift squares of the
// ground, and each world counts three quarters of the one before.
const (
	coarsest, finest         = 11, 2
	rainCoarsest, rainFinest = 9, 3
	usual                    = 34 // a square's usual heat, for the worlds an overview leaves out
)

// heat says how often the squares of a small world around (x0, y0) were alive, blurred: 0 to 144.
func heat(c chance, x0, y0, w, h int) []int {
	const margin = heatFor + 1 // what lies further away cannot reach the squares asked for
	f := newField(w+2*margin, h+2*margin)
	for y := range f.h {
		for x := range f.w {
			if c.at(x0-margin+x, y0-margin+y)%8 < 3 {
				f.set(x, y)
			}
		}
	}
	sum := make([]int, f.w*f.h)
	for range heatFor {
		for y := range f.h {
			for i, word := range f.cells[y*f.words:][:f.words] {
				for ; word != 0; word &= word - 1 {
					sum[y*f.w+i*64+bits.TrailingZeros64(word)]++
				}
			}
		}
		f.step()
	}
	out := make([]int, w*h)
	for y := range h {
		for x := range w {
			at, all := (y+margin)*f.w+x+margin, 0
			for _, row := range [3]int{at - f.w, at, at + f.w} {
				all += sum[row-1] + sum[row] + sum[row+1]
			}
			out[y*w+x] = all
		}
	}
	return out
}

// blend adds up small worlds for n by n squares that lie step apart, beginning at (x0, y0). The result is 0 to 144
// times 256, whatever the number of worlds.
func blend(seed, about string, from, to, x0, y0, n, step int) []int {
	out := make([]int, n*n)
	weight, all := 1<<16, 0
	for shift := from; shift >= to; shift-- {
		all += weight
		size := 1 << shift
		if size < step { // too fine to show from so far away
			for i := range out {
				out[i] += usual * 256 * weight >> 8
			}
			weight = weight * 3 / 4
			continue
		}
		cx, cy := x0>>shift, y0>>shift
		wide := (x0+(n-1)*step)>>shift - cx + 2
		high := (y0+(n-1)*step)>>shift - cy + 2
		warm := heat(chanceOf(seed, about+string(rune('a'+shift))), cx, cy, wide, high)
		ease := func(t int) int { return t * t * (3*size - 2*t) * 256 >> (3 * shift) } // 0 to 256, smooth at both ends
		for y := range n {
			gy := y0 + y*step
			top, ty := (gy>>shift-cy)*wide, ease(gy&(size-1))
			for x := range n {
				gx := x0 + x*step
				at, tx := top+gx>>shift-cx, ease(gx&(size-1))
				a := warm[at]*(256-tx) + warm[at+1]*tx
				b := warm[at+wide]*(256-tx) + warm[at+wide+1]*tx
				out[y*n+x] += (a*(256-ty) + b*ty) >> 8 * weight >> 8
			}
		}
		weight = weight * 3 / 4
	}
	for i := range out {
		out[i] = out[i] / (all >> 8)
	}
	return out
}

// Ground is a square piece of the world: what lies on each square, and how high it is, 0 to 255.
type Ground struct {
	Tiles, Heights []byte
}

// World is what everything follows from: the words the world was made from, and how far the sea has risen.
type World struct {
	Seed string
	// Holders says who holds each land now, as the third part of a seed does. Empty is as the seed has it (nature.go).
	Holders string
	Tide    int
	// Grown is the finished board that lies on one land, if the world is a planet that somebody opened (planet.go).
	Grown *Grown
	// Herds is the board that the whole planet grew from, if there is one (shared.go).
	Herds Herds
}

// The ages of a world. The ground never changes, but the sea rises, so one map goes through all of them.
var AgeNames = [...]string{"Highlands", "Mainland", "Wetlands", "Islands", "Atolls", "Last peaks"}

// seas is how high the sea stands when each age begins.
var seas = [len(AgeNames)]int{74, 102, 122, 142, 164, 186}

const (
	// TidesEach is in how many steps the sea rises during one age.
	TidesEach = 14
	// LastTide is when the last age begins. The sea rises no further.
	LastTide = TidesEach * (len(AgeNames) - 1)
	wetlands = 2
)

func (w World) Age() int { return max(0, min(w.Tide, LastTide)) / TidesEach }

// Sea is the height below which the ground is under water.
func (w World) Sea() int {
	age, tide := w.Age(), max(0, min(w.Tide, LastTide))
	if age == len(seas)-1 {
		return seas[age]
	}
	return seas[age] + (seas[age+1]-seas[age])*(tide%TidesEach)/TidesEach
}

// Look works out n by n squares that lie step apart. With a step of 1 it is the world itself, and with a bigger one
// the world from further away.
func (w World) Look(x0, y0, n, step int) Ground {
	if seed, shape, holders := shapeIn(w.Seed); shape != nil {
		if w.Holders != "" {
			holders = unpackRuns(w.Holders)
		}
		return w.lookShaped(seed, shape, holders, x0, y0, n, step)
	}
	high := blend(w.Seed, "height", coarsest, finest, x0, y0, n, step)
	rain := blend(w.Seed, "rain", rainCoarsest, rainFinest, x0, y0, n, step)
	coast := blend(w.Seed, "coast", coastCoarsest, coastFinest, x0, y0, n, step)
	middles := continents(w.Seed)
	g := Ground{make([]byte, n*n), make([]byte, n*n)}
	for i := range high {
		x, y := x0+i%n*step, y0+i/n*step
		h := (high[i] - lowest) * 256 / (highest - lowest)
		// The ground sinks towards the edge, so the ocean always surrounds the world. dx and dy are -128 to 127.
		dx, dy := x>>6-Side>>7, y>>6-Side>>7
		h -= (dx*dx*dx*dx + dy*dy*dy*dy) * 220 >> 28
		h -= strait(middles, x, y, coast[i])
		h = max(0, min(255, shelf(x, y, rain[i]), h))
		g.Heights[i], g.Tiles[i] = byte(h), w.tile(h, rain[i])
	}
	return g
}

// ---------- Continents ----------

const (
	coastCoarsest, coastFinest = 11, 7
	// An ocean lies where two continents' middles are about equally far away: where the difference is less than wide.
	// It is deepest in the middle, by so many heights.
	wide, deepest = 1500, 230
)

// continents are the middles of the pieces that oceans split the world into, 3 to 8 of them.
func continents(seed string) [][2]int {
	dice := chance(chanceOf(seed, "continents").at(0, 0))
	all := make([][2]int, 3+dice.next(6))
	for i := range all {
		all[i] = [2]int{Side/8 + dice.next(Side*3/4), Side/8 + dice.next(Side*3/4)}
	}
	return all
}

// strait is by how much the ground sinks at a place because an ocean splits two continents there. The coast moves with
// "coast", so that no ocean is straight.
func strait(middles [][2]int, x, y, coast int) int {
	first, second := math.MaxInt, math.MaxInt
	for _, m := range middles {
		dx, dy := x-m[0], y-m[1]
		if far := dx*dx + dy*dy; far < first {
			first, second = far, first
		} else if far < second {
			second = far
		}
	}
	gap := root(second) - root(first) + (coast-usual*256)/4
	if gap >= wide {
		return 0
	}
	return deepest * (wide - max(0, gap)) / wide
}

// root is the whole square root.
func root(n int) (r int) {
	for bit := 1 << ((bits.Len(uint(n)) + 1) / 2); bit > 0; bit >>= 1 {
		if next := r | bit; next*next <= n {
			r = next
		}
	}
	return r
}

const (
	lowest, highest = 5400, 12600
	rocks, snows    = 190, 214
)

// ocean is how many squares of deep ocean lie along every edge of a planet at least. Only a ship crosses them to the next one.
const ocean = 768

// shelf is how high the ground may lie so near to the edge. The rain bends the line where the deep ends.
func shelf(x, y, rain int) int {
	return 20 + max(0, min(x, y, Side-1-x, Side-1-y)-ocean-max(0, rain-lowest)/16)/2
}

func (w World) tile(h, rain int) byte {
	sea := w.Sea()
	wet, rainy := 26, 10200
	if w.Age() == wetlands {
		wet, rainy = 44, 9000
	}
	switch {
	case h < sea-34:
		return Deep
	case h < sea:
		return Sea
	case h >= snows:
		return Snow
	case h >= rocks:
		return Rock
	case h < sea+7:
		return Sand
	case h < sea+wet && rain > rainy:
		return Swamp
	case rain > 8900:
		return Forest
	}
	return Grass
}

func Dry(tile byte) bool { return tile > Sea }
