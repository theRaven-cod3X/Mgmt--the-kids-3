package realm

import (
	"slices"
	"sync"
)

// Six great monsters live in lairs far from the temples. Where follows from the seed, as with the gates. A lair belongs to
// everyone, as a temple does, so everyone can meet its monster, and on every trip it is there again.

// Beast is a kind of monster and how it fights.
type Beast struct {
	Name  string `json:"name"`
	Does  string `json:"does"`
	Myth  string `json:"myth"`
	Heads int    `json:"hearts"`

	notice int
	pace   int // it rests one tick in so many. 0 is never
	raise  int // ticks until its blow falls
	rest   int // ticks after a blow
	reach  int
	harm   int
	regrow int // without a strike for so many ticks it gets a heart back. 0 is never
}

// The order is kept on the chain, in Player.labours. A new one goes to the end.
var Beasts = [...]Beast{
	{"Lion of Nemea", "It is almost as quick as you", "No arrow went through its skin", 6, 10, 6, 3, 3, 1, 1, 0},
	{"Hydra of Lerna", "It is slow and reaches two squares. If you let it rest, its heads grow back", "Two heads grew where one was cut off", 8, 8, 2, 4, 3, 2, 1, 30},
	{"Boar of Erymanthos", "It charges as fast as you run and takes two hearts. Then it is out of breath", "Heracles chased it into deep snow", 5, 12, 0, 2, 14, 1, 2, 0},
	{"Birds of Stymphalos", "They see you from far away, and their feathers reach two squares", "Their feathers were made of bronze", 4, 16, 5, 4, 2, 2, 1, 0},
	{"Bull of Crete", "It is strong and takes two hearts", "It came out of the sea to King Minos", 8, 9, 4, 3, 4, 1, 2, 0},
	{"Cerberus", "It has three heads and hardly rests between its bites", "It guards the gate of Hades", 10, 8, 4, 2, 2, 1, 1, 0},
}

// Reach is how many squares away a blow of this enemy still hits.
func (e *Enemy) Reach() int {
	if e.Kind == Monster {
		return Beasts[e.Which].reach
	}
	return 1
}

const (
	// lairFar is how many lands lie at least between a lair and the nearest temple, and lairWay how many squares of the
	// chart the way there has at most. Two of those are a land.
	lairFar = 4
	lairWay = 12
	// lairTries is how many lands are looked at, so the search takes a moment and no more.
	lairTries = 120
	leash     = 30
)

// Lair is where a monster lives. Its place in Lairs is that of the monster in Beasts.
type Lair struct {
	X int `json:"x"`
	Y int `json:"y"`
}

func (l Lair) Land() int { return landAt(l.X, l.Y) }

// lairApart is how many lands lie at least between two lairs, if there is room, and otherwise.
var lairApart = [...]int{12, 6, 3}

var lairs sync.Map // by seed, as the gates

// Lairs finds a place for each monster that one can walk to from a temple, on ground that stays dry for long. A planet
// with little land can have fewer.
func Lairs(seed string) []Lair {
	if known, ok := lairs.Load(seed); ok {
		return known.([]Lair)
	}
	lands := lairLands(seed)
	var all []Lair
	for _, apart := range lairApart {
		for age := len(AgeNames) - 2; age >= 0; age-- {
			w := World{Seed: seed, Tide: age * TidesEach}
			for _, n := range lands {
				x, y := n%Lands, n/Lands
				if len(all) == len(Beasts) || slices.ContainsFunc(all, func(l Lair) bool { return max(abs(l.X/LandSide-x), abs(l.Y/LandSide-y)) < apart }) {
					continue
				}
				if g, ok := w.clearing(x, y); ok {
					all = append(all, Lair(g))
				}
			}
		}
	}
	// Which monster gets which place is drawn too, so the first is not always in the best one.
	dice := chance(chanceOf(seed, "lairs").at(1, 0))
	for i := len(all) - 1; i > 0; i-- {
		k := dice.next(i + 1)
		all[i], all[k] = all[k], all[i]
	}
	lairs.Store(seed, all)
	return all
}

// lairLands are the lands that are far enough from every temple and not too long a walk from one, in a drawn order.
func lairLands(seed string) (all []int) {
	way := World{Seed: seed}.walks()
	first, _ := FirstLand(seed)
	for n := range Lands * Lands {
		x, y := n%Lands, n/Lands
		middle := (y*LandSide+LandSide/2)/chartStep*chartSide + (x*LandSide+LandSide/2)/chartStep
		if way[middle] <= lairWay && n != first.Land() && templeFar(seed, x, y) >= lairFar {
			all = append(all, n)
		}
	}
	dice := chance(chanceOf(seed, "lairs").at(0, 0))
	for i := len(all) - 1; i > 0; i-- {
		k := dice.next(i + 1)
		all[i], all[k] = all[k], all[i]
	}
	if _, _, holders := shapeIn(seed); holders != nil { // the monsters are Beep's
		slices.SortStableFunc(all, func(a, b int) int { return own(holders[b] == beeps) - own(holders[a] == beeps) })
	}
	return all[:min(len(all), lairTries)]
}

// walks says for each square of the chart how many of them the way from the nearest temple on foot has, or never.
func (w World) walks() []int {
	chart := w.Look(0, 0, chartSide, chartStep)
	way := make([]int, len(chart.Tiles))
	for i := range way {
		way[i] = never
	}
	var next []int
	for _, g := range Gates(w.Seed) {
		at := g.Y/chartStep*chartSide + g.X/chartStep
		way[at] = 0
		next = append(next, at)
	}
	for ; len(next) > 0; next = next[1:] {
		at := next[0]
		for _, to := range [4]int{at - chartSide, at - 1, at + 1, at + chartSide} { // the edge of the world is sea
			if to >= 0 && to < len(way) && way[to] == never && Dry(chart.Tiles[to]) {
				way[to] = way[at] + 1
				next = append(next, to)
			}
		}
	}
	return way
}

const never = 1 << 20

// monster puts the monster of a land into its lair, unless the sea is there.
func (t *Trip) monster(l *awake) {
	for i, lair := range Lairs(t.Seed) {
		if lair.Land() != l.Y*Lands+l.X || !Dry(l.Tiles[lair.Y%LandSide*LandSide+lair.X%LandSide]) {
			continue
		}
		l.enemies = append(l.enemies, &Enemy{Kind: Monster, Which: i, X: lair.X, Y: lair.Y, Hearts: Beasts[i].Heads, homeX: lair.X, homeY: lair.Y})
	}
}
