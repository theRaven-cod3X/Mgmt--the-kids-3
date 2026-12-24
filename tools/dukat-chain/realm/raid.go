package realm

import (
	"errors"
	"slices"
)

// A rival can walk to somebody's land, beat those who guard its camp and conquer its harvest for a week. The owner
// prepares the defence before and need not be there. The land itself, the NFT, always stays with its owner.
//
// A player holds one conquered harvest at a time, so nobody, and no program, can take a whole world.
//
// The trip of a rival says which defence it met. The chain plays it against that, and the conquest counts only if it was
// the true one. So a trip that began just before the owner changed something is still a trip.

const (
	// Watch is how many hoplites every camp has from the start, and MostHoplites how many more its owner can drill.
	Watch        = 2
	MostHoplites = 10
	// MostHelpers is how many neighbours' camps send a hoplite.
	MostHelpers = 4
	// ConquestDays is for how long a harvest goes to the conqueror, PeaceDays how long after a conquest nobody can attack
	// again, and NewPeaceDays how long a new land is left alone.
	ConquestDays = 7
	PeaceDays    = 14
	NewPeaceDays = 7
	// DrillRest is how long a defence stays as it is after a change, in seconds. A trip takes about a quarter of an hour.
	DrillRest = 3600

	hopliteHearts = 3
	hopliteNotice = 10
	seize         = 3 // so close to the camp one conquers it
)

// HopliteCost is bread, fish and bronze.
var HopliteCost = Goods{Ore: 5, Fish: 10, Grain: 10}

// Formation is how hoplites stand around their camp.
type Formation struct {
	Name string `json:"name"`
	Does string `json:"does"`
}

// The order is kept on the chain. A new one goes to the end.
var Formations = [...]Formation{
	{"Ring", "They stand evenly around the camp"},
	{"Phalanx", "They stand close together, and all fight at once"},
	{"Ambush", "They stand far out and come from every side"},
}

// post is where the hoplite number i of n would like to stand, seen from the camp.
func post(formation uint32, i, n int) (dx, dy int) {
	// Sixteen ways around, a hundred squares out.
	around := [16][2]int{{0, -100}, {38, -92}, {71, -71}, {92, -38}, {100, 0}, {92, 38}, {71, 71}, {38, 92},
		{0, 100}, {-38, 92}, {-71, 71}, {-92, 38}, {-100, 0}, {-92, -38}, {-71, -71}, {-38, -92}}
	far := 5
	switch formation {
	case 1:
		return i%4 - 1, i/4 + 1
	case 2:
		far = 14
	}
	at := around[i*16/n%16]
	return at[0] * far / 100, at[1] * far / 100
}

// Count is how many defend the camp.
func (r *Raid) Count() int { return Watch + int(r.Hoplites) + int(r.Helpers) }

func (r *Raid) valid() error {
	if r.Land >= Lands*Lands || r.X >= Side || r.Y >= Side || landAt(int(r.X), int(r.Y)) != int(r.Land) ||
		r.Hoplites > MostHoplites || r.Helpers > MostHelpers || int(r.Formation) >= len(Formations) {
		return errors.New("there is no such defence")
	}
	return nil
}

// man puts the defenders of the attacked camp on their squares, each on the nearest one that is free.
func (t *Trip) man(l *awake) {
	r := t.Raid
	// Only squares that can be walked to from the camp count, so no water keeps a defender out of reach.
	open := make([]bool, LandSide*LandSide)
	for next := []int{int(r.Y)%LandSide*LandSide + int(r.X)%LandSide}; len(next) > 0; next = next[1:] {
		at := next[0]
		for _, way := range ways[1:] {
			x, y := at%LandSide+way[0], at/LandSide+way[1]
			if x < 0 || y < 0 || x >= LandSide || y >= LandSide {
				continue
			}
			to := y*LandSide + x
			if tile := l.Tiles[to]; !open[to] && Dry(tile) && tile != Snow {
				open[to] = true
				next = append(next, to)
			}
		}
	}
	stands := func(x, y int) bool {
		return landAt(x, y) == int(r.Land) && open[y%LandSide*LandSide+x%LandSide] &&
			!slices.ContainsFunc(l.enemies, func(e *Enemy) bool { return e.X == x && e.Y == y })
	}
	n := r.Count()
	for i := range n {
		dx, dy := post(r.Formation, i, n)
		wx, wy := int(r.X)+dx, int(r.Y)+dy
	search:
		for ring := range LandSide {
			for y := wy - ring; y <= wy+ring; y++ {
				for x := wx - ring; x <= wx+ring; x++ {
					if max(abs(x-wx), abs(y-wy)) == ring && x >= 0 && y >= 0 && x < Side && y < Side && stands(x, y) {
						l.enemies = append(l.enemies, &Enemy{Kind: Hoplite, X: x, Y: y, Hearts: hopliteHearts, way: 2, homeX: x, homeY: y})
						break search
					}
				}
			}
		}
	}
}

// Seize says why the rival's camp cannot be conquered now, or nothing.
func (t *Trip) Seize() error {
	if t.Raid == nil {
		return errors.New("this trip attacks nobody. Choose the land before you set out")
	}
	l := t.lands[int(t.Raid.Land)]
	switch {
	case t.Conquered:
		return errors.New("you conquered this camp already")
	case l == nil || max(abs(t.X-int(t.Raid.X)), abs(t.Y-int(t.Raid.Y))) > seize:
		return errors.New("go to the rival's camp first")
	case l.guards() > 0:
		return errors.New("its defenders still stand")
	}
	return nil
}

// Held says whether a rival has the harvest of this land at a time.
func (l LandNFT) Held(now int64) bool { return l.Conqueror != "" && now < l.HeldUntil }

// Harvester is who may collect at a time.
func (l LandNFT) Harvester(now int64) string {
	if l.Held(now) {
		return l.Conqueror
	}
	return l.Owner
}

// Defence is what a rival would meet now. Neighbours are the lands around it that somebody owns and that are awake.
func (l LandNFT) Defence(helpers int) Raid {
	return Raid{Land: l.Number, X: l.X, Y: l.Y, Hoplites: l.Hoplites, Formation: l.Formation, Helpers: uint32(min(helpers, MostHelpers))}
}

// Met says whether a rival who hands in a trip now can have met this defence.
func (l LandNFT) Met(r Raid, helpers int, now int64) bool {
	is := l.Defence(helpers)
	if r == is {
		return true
	}
	is.Hoplites, is.Formation = l.HoplitesBefore, l.FormationBefore
	return r == is && now-l.Drilled < DrillRest
}

// Around are the numbers of the lands beside a land.
func Around(number uint32) (all []uint32) {
	x, y := int(number)%Lands, int(number)/Lands
	for ny := max(0, y-1); ny <= min(Lands-1, y+1); ny++ {
		for nx := max(0, x-1); nx <= min(Lands-1, x+1); nx++ {
			if nx != x || ny != y {
				all = append(all, uint32(ny*Lands+nx))
			}
		}
	}
	return all
}

// Helps says whether a neighbouring camp sends a hoplite against this attacker.
func (w World) Helps(neighbour LandNFT, attacker string) bool {
	return neighbour.Owner != attacker && !w.Asleep(neighbour)
}

// fall is what a conquest does to a land. It gives back which building lost a size, plus one, or 0.
func (l *LandNFT) fall(rival string, now int64) (broken uint32) {
	l.Conqueror, l.HeldUntil, l.PeaceUntil, l.Collected = rival, now+ConquestDays*Day, now+PeaceDays*Day, now
	l.Hoplites, l.HoplitesBefore = 0, 0
	biggest := -1
	for i, size := range l.Buildings {
		if size > 0 && (biggest < 0 || size > l.Buildings[biggest]) {
			biggest = i
		}
	}
	if biggest >= 0 {
		l.Buildings[biggest]--
	}
	return uint32(biggest + 1)
}
