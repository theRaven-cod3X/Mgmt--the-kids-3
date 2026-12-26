package realm

import (
	"errors"
	"fmt"
	"math"
)

// A land that is awake gives a harvest by itself, by what grows and lies on it. It goes into the store of whoever owns
// the land, and pays for buildings there. Goods are no coins, and nothing turns them into coins.

const (
	// StoreDays is for how long a harvest waits to be collected. After that no more comes in.
	StoreDays = 14
	// Day is in seconds.
	Day = 86_400
	// aLand is about what a whole land gives in a day, and least what even the poorest gives of each good.
	aLand = 100
	least = 4
	// MostSize is how often a building can be made bigger.
	MostSize = 3
	// dike is how much deeper a camp may lie below the sea for each size of its wall. In most ages the sea takes about
	// a month for that.
	dike = 8
	// harvestWork is what working out the ground of a land costs, in cells.
	harvestWork = 12_000_000
)

// The buildings, in the order in which a land keeps them. A new one goes to the end.
const (
	Farm = iota
	Workshop
	Wall
	Watchtower
	Shrine
)

// Building is a kind of building. Each has three sizes.
type Building struct {
	Name string `json:"name"`
	Does string `json:"does"` // for each size
	cost Goods
}

var Buildings = [...]Building{
	Farm:       {"Farm", "The land gives a quarter more", Goods{Wood: 40, Grain: 40}},
	Workshop:   {"Workshop", "Trips from here begin with 4 wood and 2 stone more", Goods{Wood: 60, Ore: 30}},
	Wall:       {"Wall", "The camp stays awake about a month longer when the sea comes", Goods{Wood: 20, Ore: 80}},
	Watchtower: {"Watchtower", "On trips from here enemies notice you one square later", Goods{Wood: 60, Ore: 40}},
	Shrine:     {"Shrine", "Trips from here begin with one more heart", Goods{Ore: 40, Fish: 40, Grain: 40}},
}

// Built says how big a building of a land is. 0 is none.
func (l LandNFT) Built(building int) int {
	if building < 0 || building >= len(l.Buildings) {
		return 0
	}
	return int(l.Buildings[building])
}

// Asleep says whether the sea stands over the camp.
func (w World) Asleep(l LandNFT) bool {
	height := int(w.Look(int(l.X), int(l.Y), 1, 1).Heights[0])
	return height < w.Sea()-dike*l.Built(Wall)
}

// Drowned says whether the camp's own square is under water. A wall can keep such a camp awake.
func (w World) Drowned(l LandNFT) bool {
	return !Dry(w.Look(int(l.X), int(l.Y), 1, 1).Tiles[0])
}

// Cost is what the next size of a building takes. In the mountains everything takes three times as much.
func (w World) Cost(l LandNFT, building int) (Goods, error) {
	if building < 0 || building >= len(Buildings) {
		return Goods{}, errors.New("there is no such building")
	}
	next := l.Built(building) + 1
	if next > MostSize {
		return Goods{}, fmt.Errorf("the %s is as big as it gets", Buildings[building].Name)
	}
	times := uint64(next * next)
	if tile := w.Look(int(l.X), int(l.Y), 1, 1).Tiles[0]; tile == Rock || tile == Snow {
		times *= uphill
	}
	return Buildings[building].cost.each(func(n uint64) uint64 { return n * times }), nil
}

func (g Goods) each(do func(uint64) uint64) Goods {
	return Goods{Wood: do(g.Wood), Ore: do(g.Ore), Fish: do(g.Fish), Grain: do(g.Grain)}
}

// Plus puts goods together.
func (g Goods) Plus(h Goods) Goods {
	add := func(a, b uint64) uint64 {
		if a > math.MaxUint64-b {
			return math.MaxUint64
		}
		return a + b
	}
	return Goods{Wood: add(g.Wood, h.Wood), Ore: add(g.Ore, h.Ore), Fish: add(g.Fish, h.Fish), Grain: add(g.Grain, h.Grain)}
}

// minus says whether there is enough, and what is left.
func (g Goods) minus(h Goods) (Goods, bool) {
	if g.Wood < h.Wood || g.Ore < h.Ore || g.Fish < h.Fish || g.Grain < h.Grain {
		return g, false
	}
	return Goods{Wood: g.Wood - h.Wood, Ore: g.Ore - h.Ore, Fish: g.Fish - h.Fish, Grain: g.Grain - h.Grain}, true
}

func (g Goods) none() bool { return g == Goods{} }

// Daily is what ground gives in a day, before any farm.
func Daily(tiles []byte) Goods {
	var n [Snow + 1]uint64
	for _, tile := range tiles {
		n[tile]++
	}
	// In eighths of what the best ground gives. Rock counts three times, because there is so little of it.
	share := func(eighths uint64) uint64 { return max(least, eighths*aLand/(8*LandSide*LandSide)) }
	return Goods{
		Wood:  share(8*n[Forest] + 2*n[Swamp]),
		Ore:   share(24*n[Rock] + 8*n[Snow] + 2*n[Sand] + n[Grass]),
		Fish:  share(12*n[Sea] + 8*n[Swamp]),
		Grain: share(8 * n[Grass]),
	}
}

// Harvest is what a land gives in a day, and what waits there at a time, in seconds since 1970.
func (w World) Harvest(l LandNFT, now int64) (daily, waiting Goods) {
	if w.Asleep(l) {
		return Goods{}, Goods{}
	}
	x, y := int(l.Number)%Lands*LandSide, int(l.Number)/Lands*LandSide
	daily = Daily(w.Look(x, y, LandSide, 1).Tiles).each(func(n uint64) uint64 { return n * uint64(4+l.Built(Farm)) / 4 })
	from := l.Collected
	if l.Conqueror != "" && !l.Held(now) { // what the conqueror left behind is gone
		from = max(from, l.HeldUntil)
	}
	since := uint64(max(0, min(now-from, StoreDays*Day)))
	return daily, daily.each(func(n uint64) uint64 { return n * since / Day })
}

// Swap is what somebody with these goods pays for a building on a land that gives so much a day: whatever they lack is
// paid with the good the land gives most of, two for one. So every building can be built on every ground.
func (g Goods) Swap(cost, daily Goods) (pays Goods) {
	pays = cost
	each := func(g *Goods) [4]*uint64 { return [4]*uint64{&g.Wood, &g.Ore, &g.Fish, &g.Grain} }
	has, gives, pay, most := each(&g), each(&daily), each(&pays), 0
	for i := range gives {
		if *gives[i] > *gives[most] {
			most = i
		}
	}
	for i := range pay {
		if lacks := *pay[i] - min(*pay[i], *has[i]); i != most {
			*pay[i] -= lacks
			*pay[most] += 2 * lacks
		}
	}
	return pays
}

// From lets a trip begin at an own camp, with what its buildings give.
func (s *Start) From(l LandNFT) {
	s.X, s.Y = int(l.X), int(l.Y)
	s.Bag = [2]int{4 * l.Built(Workshop), 2 * l.Built(Workshop)}
	s.Quiet, s.Blessed = l.Built(Watchtower), l.Built(Shrine)
}
