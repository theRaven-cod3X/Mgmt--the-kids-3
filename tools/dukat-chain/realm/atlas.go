package realm

import (
	"cmp"
	"fmt"
	"math"
	"slices"
)

// The one map on which planets lie: squares side by side, each a planet of 16,384 squares, and Slovjacko in the middle.
// This file is the rule of who lies beside whom, and joined.go is what the chain does with it. The website and the
// practice map have the same rule in ../../../public/planet-atlas.js, and atlas_test.go compares the two. What it says is
// in ../../../docs/JOINED-MAP.md.

const (
	// Birth is how many planets around an empty place make a common one there, which nobody owns.
	Birth = 3
	// OffersEach is how many places a new planet can choose from, if there are as many.
	OffersEach = 3
)

// The kinds of Offer.
const (
	OfferHome     = "home"     // beside a player's planet, in the nearer half of the map
	OfferFrontier = "frontier" // beside a player's planet, in the farther half
	OfferMiddle   = "middle"   // beside a common planet, or where one comes to life with it
	OfferBeside   = "beside"   // beside an own planet
)

// Spot is a planet on the map.
type Spot struct {
	Place
	Player bool // somebody owns it
}

// Free is an empty place beside a planet.
type Free struct {
	Place
	Beside []Spot
}

// Beside is the place past one edge, by the number of the edge in a voyage.
func (p Place) Beside(edge uint32) Place {
	return Place{East: p.East + Beyond[edge][0], South: p.South + Beyond[edge][1]}
}

// Crossings is how many times a ship crosses from one place to another.
func (p Place) Crossings(to Place) int {
	return abs(int(p.East)-int(to.East)) + abs(int(p.South)-int(to.South))
}

// Touches says whether a place is one of the eight around another, or the same.
func (p Place) Touches(to Place) bool {
	return max(abs(int(p.East)-int(to.East)), abs(int(p.South)-int(to.South))) <= 1
}

// Ring is the eight places around one, from the north-west, row by row.
func (p Place) Ring() (all []Place) {
	for south := int32(-1); south <= 1; south++ {
		for east := int32(-1); east <= 1; east++ {
			if east != 0 || south != 0 {
				all = append(all, Place{East: p.East + east, South: p.South + south})
			}
		}
	}
	return all
}

// FreePlaces are all empty places beside a planet, the nearest to the middle first.
func FreePlaces(spots []Spot) (all []Free) {
	taken, at := make(map[Place]bool, len(spots)), map[Place]int{}
	for _, s := range spots {
		taken[s.Place] = true
	}
	for _, s := range spots {
		for edge := uint32(1); edge < uint32(len(Beyond)); edge++ {
			place := s.Beside(edge)
			if taken[place] {
				continue
			}
			i, known := at[place]
			if !known {
				i = len(all)
				at[place], all = i, append(all, Free{Place: place})
			}
			all[i].Beside = append(all[i].Beside, s)
		}
	}
	slices.SortFunc(all, func(a, b Free) int {
		return cmp.Or(cmp.Compare(a.Crossings(Place{}), b.Crossings(Place{})), cmp.Compare(a.South, b.South), cmp.Compare(a.East, b.East))
	})
	return all
}

func (f Free) has(player bool) bool {
	return slices.ContainsFunc(f.Beside, func(s Spot) bool { return s.Player == player })
}

func where(all []Free, fits func(Free) bool) (some []Free) {
	for _, f := range all {
		if fits(f) {
			some = append(some, f)
		}
	}
	return some
}

// Offers are the three places for a new planet. They follow from the map and one line of text. While the map is small, a
// kind can be missing, and another free place takes its turn.
func Offers(spots []Spot, line string) (out []Offer) {
	dice, all, used := chanceOf("pip-atlas/1", line), FreePlaces(spots), map[Place]bool{}
	take := func(from ...[]Free) (*Place, int) { // from the first list that has any left
		for i, list := range from {
			if left := where(list, func(f Free) bool { return !used[f.Place] }); len(left) > 0 {
				one := left[dice.next(len(left))].Place
				used[one] = true
				return &one, i
			}
		}
		return nil, 0
	}
	ripe := map[Place]bool{} // one planet more, and a common one is born there
	for _, f := range all {
		if len(f.Beside) == Birth-1 {
			ripe[f.Place] = true
		}
	}
	players := where(all, func(f Free) bool { return f.has(true) })
	middle, _ := take(where(all, func(f Free) bool { return f.has(false) }), where(all, func(f Free) bool {
		for edge := uint32(1); edge < uint32(len(Beyond)); edge++ {
			if ripe[f.Place.Beside(edge)] {
				return true
			}
		}
		return false
	}))
	half, near := (len(players)+1)/2, all[:(len(all)+1)/2]
	home, _ := take(players[:half], near, all)
	frontier, _ := take(players[half:], all[len(near):], all)
	kind := OfferMiddle
	if middle == nil {
		kind = OfferHome
		middle, _ = take(near, all)
	}
	for _, o := range []struct {
		kind  string
		place *Place
	}{{OfferHome, home}, {OfferFrontier, frontier}, {kind, middle}} {
		if o.place != nil {
			out = append(out, Offer{Kind: o.kind, Place: *o.place})
		}
	}
	return out
}

// NextDoor are up to three free sides of a player's own planets, for the next one. If all are taken, it is the usual three.
func NextDoor(spots []Spot, own []Place, line string) (out []Offer) {
	dice := chanceOf("pip-atlas/1 next door", line)
	sides := where(FreePlaces(spots), func(f Free) bool {
		return slices.ContainsFunc(f.Beside, func(s Spot) bool { return slices.Contains(own, s.Place) })
	})
	if len(sides) == 0 {
		return Offers(spots, line)
	}
	for len(sides) > 0 && len(out) < OffersEach {
		i := dice.next(len(sides))
		out = append(out, Offer{Kind: OfferBeside, Place: sides[i].Place})
		sides = slices.Delete(sides, i, i+1)
	}
	return out
}

// NextTo is the place for the continent of a new world: beside the one before it, on a side that a line of text chooses. If none of
// the four sides is free, it is one of the nearest free places.
func NextTo(spots []Spot, before Place, line string) Place {
	all := FreePlaces(spots)
	near := math.MaxInt
	for _, f := range all {
		near = min(near, f.Crossings(before))
	}
	all = where(all, func(f Free) bool { return f.Crossings(before) == near })
	dice := chanceOf("pip-atlas/1 next to", line)
	return all[dice.next(len(all))].Place
}

var nameFront = [...]string{"Bor", "Jas", "Lip", "Vel", "Mor", "Kal", "Zor", "Dub", "Hav", "Sit", "Ruž", "Bre", "Čer", "Lub", "Mod", "Tis"}
var nameBack = [...]string{"ovo", "inka", "ava", "any", "enec", "isko", "ina", "avec", "ovica", "ín"}

// ReadyName is a made-up name.
func ReadyName(line string) string {
	dice := chanceOf("pip-name/1", line)
	front := nameFront[dice.next(len(nameFront))]
	return front + nameBack[dice.next(len(nameBack))]
}

// commonName is what a planet is called that nobody made.
func commonName(p Place) string { return ReadyName(fmt.Sprintf("%d %d 0", p.East, p.South)) }
