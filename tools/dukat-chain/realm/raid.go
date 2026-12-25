package realm

import (
	"errors"
	"slices"
)

// Rivalry is for those who want it. Whoever raises the red banner over a land can be attacked there for a week, and may
// attack others who fly one. Without a banner nobody can touch a land.
//
// A rival first challenges the owner, and sets aside as much as the land gives in a week. The chain keeps the defence as it
// is then. If the rival walks there, beats it and hands the trip in within the hour, they have the stake back and the
// land's harvest for a week. If not, the stake is the owner's. So both risk the same, and the owner need not be there. The
// land itself, the NFT, always stays with its owner, and so do its buildings and what waited to be collected.
//
// A player has one challenge or one conquered harvest at a time, so nobody, and no program, can take a whole world.

const (
	// Watch is how many hoplites every camp has from the start, and MostHoplites how many more its owner can drill.
	Watch        = 2
	MostHoplites = 10
	// MostHelpers is how many neighbours' camps send a hoplite.
	MostHelpers = 4
	// ConquestDays is for how long a harvest goes to the conqueror, PeaceDays how long after a conquest nobody can attack
	// again, and NewPeaceDays how long a new land, or one that held out, is left alone.
	ConquestDays = 7
	PeaceDays    = 14
	NewPeaceDays = 7
	// BannerDays is for how long a banner flies. Then it comes down by itself, so nobody is at war who has stopped playing.
	BannerDays = 7
	// ChallengeFor is how long a rival has for the attack, in seconds. A trip takes about a quarter of an hour.
	ChallengeFor = 3600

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

// Open says whether rivals can challenge this land at a time, and its owner others from it.
func (l LandNFT) Open(now int64) bool { return now < l.BannerUntil && now >= l.PeaceUntil }

// Challenged is the challenge that a player can still win on this land, or nil.
func (l LandNFT) Challenged(player string, now int64) *Challenge {
	if c := l.Challenge; c != nil && c.Player == player && now < c.Until {
		return c
	}
	return nil
}

// Won takes the stake of a challenge that the land has held out, or nothing.
func (l *LandNFT) Won(now int64) (stake Goods) {
	if c := l.Challenge; c != nil && now >= c.Until {
		stake, l.Challenge = c.Stake, nil
	}
	return stake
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

// fall is what a conquest does to a land.
func (l *LandNFT) fall(rival string, now int64) {
	l.Conqueror, l.HeldUntil, l.PeaceUntil, l.Collected = rival, now+ConquestDays*Day, now+PeaceDays*Day, now
	l.Hoplites, l.Challenge = 0, nil
}

// Week is how many pieces of goods come in a week, of all kinds.
func (g Goods) Week() uint64 { return ConquestDays * (g.Wood + g.Ore + g.Fish + g.Grain) }

// Stake is what a rival with these goods sets aside: as many pieces as the land gives in a week, first of what they have
// most of.
func (g Goods) Stake(daily Goods) (stake Goods, enough bool) {
	rest := daily.Week()
	if g.Wood+g.Ore+g.Fish+g.Grain < rest {
		return stake, false
	}
	for rest > 0 {
		has, puts := &g.Wood, &stake.Wood
		for _, of := range [...][2]*uint64{{&g.Ore, &stake.Ore}, {&g.Fish, &stake.Fish}, {&g.Grain, &stake.Grain}} {
			if *of[0] > *has {
				has, puts = of[0], of[1]
			}
		}
		n := min(rest, *has)
		*puts, *has, rest = n, 0, rest-n
	}
	return stake, true
}
