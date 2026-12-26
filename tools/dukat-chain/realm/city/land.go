package city

import (
	"errors"
	"slices"
	"strings"
)

// The city stands on real ground of the big world, and the market square lies on the land's camp. Not every land can feed a
// city. Some are all sand, or all mountain. So there are patterns, three of the practice lands, turned and mirrored so that
// their sea and their mountains lie where they lie here already. What a land has enough of stays as it is, and only what it
// lacks is taken from the pattern.

// Plots is the ground around a camp as the world gives it. Kind is one of the kinds of ground above, and Height counts
// from the level of the sea. Ores says for each block of 4 by 4 plots whether there is iron in it, if it is rock.
type Plots struct {
	Kind   [Side * Side]byte
	Height [Side * Side]int
	Ores   [Side / block * Side / block]bool
	// Pick chooses between patterns that fit about equally well.
	Pick uint64
}

const (
	block  = 4
	shore  = 4 // so many plots a beach is wide at least
	digits = "0123456789abcdefghijklmnopqrstuvwxyz"
	low    = 2 // the height of the plain. High water comes no higher
	foot   = 3 // the height of the foot of the mountains, where the slopes are sunny
	top    = 9
	rises  = 9 // so much higher in the world is one step up here
	clear  = 15
	// close is how many plots worse than the best a pattern may fit.
	close = 400
)

// a sort is one of the things that a land needs, and who brings what is missing.
type sort struct {
	has    func(*Ground) bool
	brings string // the letters of the pattern that are laid over the land
}

var sorts = []sort{
	{func(g *Ground) bool {
		return g.plots(Rock)+g.plots(Ore) >= 400 && g.sites(4, Rock, Ore) >= 10 && g.sites(4, Ore) >= 3
	}, "ril"},
	{func(g *Ground) bool { return g.plots(Woods) >= 400 }, "f"},
	{func(g *Ground) bool { return g.sites(5, Grass, Soil) >= 80 && g.sites(10, Grass, Soil) >= 6 }, "gs"},
	{func(g *Ground) bool { return g.plots(Soil) >= 200 && g.sites(5, Soil) >= 5 }, "s"},
	{func(g *Ground) bool { return g.plots(Water) >= 250 && g.sites(4, Beach) >= 5 }, "wb"},
}

// patterns are the lands in the tables, each turned by up to three quarters, and mirrored.
var patterns = func() (all []*Ground) {
	for _, one := range t.Patterns {
		plain := GroundFrom(one)
		for way := range 8 {
			all = append(all, turned(plain, way%4, way > 3))
		}
	}
	return all
}()

func turned(plain *Ground, turns int, mirrored bool) *Ground {
	g := new(Ground)
	for at := range g.Kind {
		u, v := at%Side, at/Side
		if mirrored {
			u, v = v, u
		}
		for range turns {
			u, v = v, Side-1-u
		}
		g.Kind[at], g.Height[at] = plain.Kind[v*Side+u], plain.Height[v*Side+u]
	}
	return g
}

// Settle makes the ground of a city from a piece of the world. The same piece always gives the same ground.
func Settle(p *Plots) *Ground {
	g := new(Ground)
	middle := p.Height[Side/2*Side+Side/2]
	p.smooth()
	for at, kind := range p.Kind {
		x, y := at%Side, at/Side
		// A block of plots is level, so that houses can stand on it.
		high, n := 0, 0
		for v := y / block * block; v < y/block*block+block; v++ {
			for u := x / block * block; u < x/block*block+block; u++ {
				high += p.Height[v*Side+u]
				n++
			}
		}
		up := max(0, high/n-middle) / rises
		step := low + min(1, up/2) // the plain is level, but for hills
		switch {
		case kind == Water:
			step = 0
		case kind == Beach:
			step = 1
		case kind == Rock:
			step = min(top, foot+1+up/2)
			if p.Ores[y/block*(Side/block)+x/block] && p.whole(x/block, y/block, Rock) {
				kind = Ore
			}
		case kind == Grass && step == foot:
			kind = Slope
		}
		g.Kind[at], g.Height[at] = kind, byte(step)
	}
	return g.complete(p.Pick)
}

// smooth takes the frayed edges off, so that a beach is wide enough for boats and a field for a plough: each plot becomes
// what most plots around it are. Beside the sea lies a beach.
func (p *Plots) smooth() {
	for range 2 {
		was := p.Kind
		for at := range p.Kind {
			var n [Ore + 1]int
			for v := max(0, at/Side-2); v <= min(Side-1, at/Side+2); v++ {
				for u := max(0, at%Side-2); u <= min(Side-1, at%Side+2); u++ {
					n[was[v*Side+u]]++
				}
			}
			for kind, many := range n {
				if many > n[p.Kind[at]] {
					p.Kind[at] = byte(kind)
				}
			}
		}
	}
	was := p.Kind
	for at, kind := range was {
		if kind != Water {
			continue
		}
		x, y := at%Side, at/Side
		for v := max(0, y-shore); v <= min(Side-1, y+shore); v++ {
			for u := max(0, x-shore); u <= min(Side-1, x+shore); u++ {
				if k := &p.Kind[v*Side+u]; *k != Water && *k != Rock && max(u-x, x-u)+max(v-y, y-v) <= shore+1 {
					*k = Beach
				}
			}
		}
	}
}

// whole says whether a block is of one kind only.
func (p *Plots) whole(bx, by int, kind byte) bool {
	for v := range block {
		for u := range block {
			if p.Kind[(by*block+v)*Side+bx*block+u] != kind {
				return false
			}
		}
	}
	return true
}

// complete levels the camp and brings what the land lacks.
func (g *Ground) complete(pick uint64) *Ground {
	alike, most := make([]int, len(patterns)), 0
	for i, p := range patterns {
		for at, kind := range g.Kind {
			alike[i] += one(like(kind) == like(p.Kind[at]))
		}
		most = max(most, alike[i])
	}
	var fit []*Ground
	for i, p := range patterns {
		if alike[i] >= most-close {
			fit = append(fit, p)
		}
	}
	best := fit[pick%uint64(len(fit))]
	g.camp()
	for range 2 { // what one brings can take away from another
		for _, s := range sorts {
			if s.has(g) {
				continue
			}
			for at, kind := range best.Kind {
				if strings.IndexByte(s.brings, GroundLetters[kind]) >= 0 {
					g.Kind[at], g.Height[at] = kind, best.Height[at]
				}
			}
			g.camp()
		}
	}
	if g.Whole() != nil {
		*g = *best
		g.camp()
	}
	return g
}

// Whole says what a ground lacks for a city that reaches the great temple, if anything.
func (g *Ground) Whole() error {
	for _, s := range sorts {
		if !s.has(g) {
			return errors.New("too little ground of " + s.brings)
		}
	}
	return nil
}

// Borrowed is 1 if the ground is one of the patterns and nothing else.
func (g *Ground) Borrowed() int {
	return one(slices.ContainsFunc(patterns, func(p *Ground) bool { q := *p; q.camp(); return q == *g }))
}

// like puts the kinds together that lie together.
func like(kind byte) byte {
	switch kind {
	case Beach:
		return Water
	case Soil, Slope:
		return Grass
	case Ore:
		return Rock
	}
	return kind
}

// camp makes a round meadow in the middle, for the market square and the first homes.
func (g *Ground) camp() {
	for at, kind := range g.Kind {
		dx, dy := at%Side-Side/2, at/Side-Side/2
		if dx*dx+dy*dy <= clear*clear && (kind != Soil || g.Height[at] != low) {
			g.Kind[at], g.Height[at] = Grass, low
		}
	}
}

func (g *Ground) plots(kind byte) (n int) {
	for _, k := range g.Kind {
		n += one(k == kind)
	}
	return n
}

// sites counts how many level squares so many plots wide fit beside each other on some kinds of ground, where people get
// to from the camp on foot.
func (g *Ground) sites(wide int, kinds ...byte) (n int) {
	var used [Side * Side]bool
	near := g.afoot()
	for y := range Side - wide + 1 {
	next:
		for x := range Side - wide + 1 {
			height := g.Height[y*Side+x]
			for v := range wide {
				for u := range wide {
					at := (y+v)*Side + x + u
					fine := near[at] && !used[at] && g.Height[at] == height
					if fine {
						fine = false
						for _, k := range kinds {
							fine = fine || g.Kind[at] == k
						}
					}
					if !fine {
						continue next
					}
				}
			}
			for v := range wide {
				for u := range wide {
					used[(y+v)*Side+x+u] = true
				}
			}
			n++
		}
	}
	return n
}

// afoot is where people get to from the camp without a boat.
func (g *Ground) afoot() (seen [Side * Side]bool) {
	const start = Side/2*Side + Side/2
	todo := []int{start}
	seen[start] = true
	for len(todo) > 0 {
		at := todo[len(todo)-1]
		todo = todo[:len(todo)-1]
		x, y := at%Side, at/Side
		for _, n := range [4][2]int{{x + 1, y}, {x, y + 1}, {x - 1, y}, {x, y - 1}} {
			if k := n[1]*Side + n[0]; n[0] >= 0 && n[1] >= 0 && n[0] < Side && n[1] < Side && !seen[k] && g.Kind[k] != Water {
				seen[k] = true
				todo = append(todo, k)
			}
		}
	}
	return seen
}

// GroundFrom reads what Letters wrote.
func GroundFrom(letters [2]string) *Ground {
	g := new(Ground)
	for at := range g.Kind {
		g.Kind[at] = byte(strings.IndexByte(GroundLetters, letters[0][at]))
		g.Height[at] = byte(strings.IndexByte(digits, letters[1][at]))
	}
	return g
}

// Letters is the ground as the page gets it: a letter for each plot, and its height.
func (g *Ground) Letters() (kinds, heights string) {
	a, b := make([]byte, len(g.Kind)), make([]byte, len(g.Kind))
	for at, kind := range g.Kind {
		a[at], b[at] = GroundLetters[kind], digits[g.Height[at]]
	}
	return string(a), string(b)
}

// Ground is what the city stands on.
func (c *City) Ground() *Ground { return c.ground }
