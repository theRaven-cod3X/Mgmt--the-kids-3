package realm

import (
	"errors"
	"fmt"
	"slices"
	"sync"
)

// A trip is one walk through the world, from a gate or an own camp until the player goes home. It moves in small
// steps called ticks, and what happens follows from the seed, the player, the number of the trip and what the player
// does. So the chain can play it again from the log and come to the same end.

const (
	// MaxTicks is about a quarter of an hour. MaxLands is how many lands one trip may wake, since each costs work.
	MaxTicks  = 6000
	MaxLands  = 24
	MaxFinds  = 3
	WoodNeeds = 8
	StoneNeed = 4
	// uphill is how many times as much a camp takes on bare rock and snow, where nothing grows.
	uphill = 3
	// light is how many pieces a player carries without getting slower.
	light = WoodNeeds + StoneNeed
	// LandsEach is how many lands one wallet may free in a world.
	LandsEach = 4

	hearts     = 5
	gatherFor  = 6
	digFor     = 18 // under grass
	strikeRest = 3
	near       = 16 // a land wakes when the player is this close to it
	sight      = 40 // enemies further away rest
	beeEvery   = 240
)

// What a player can do in one tick. 1 to 8 are steps, clockwise from the top. A byte of the log holds one of these in
// its low half, and in its high half how many more times it is done.
const (
	Stay = 0
	// 1 to 8 are steps.
	Strike   = 9
	Gather   = 10
	Camp     = 11
	Befriend = 12 // the next bytes are how many squares are added, and each of them: y * 16 + x
	Home     = 13
	Conquer  = 14 // a rival's camp (raid.go)
)

var ways = [9][2]int{{}, {0, -1}, {1, -1}, {1, 0}, {1, 1}, {0, 1}, {-1, 1}, {-1, 0}, {-1, -1}}

// Enemy is a guard or a wanderer that is awake.
type Enemy struct {
	Kind   Kind
	X, Y   int
	Hearts int
	Awake  bool // it has noticed the player
	Raised int  // ticks until its blow falls, while it is above 0
	Which  int  // for a monster, its place in Beasts

	homeX, homeY, way, rest int
	struck                  int // the tick of the last strike it took
}

type awake struct {
	*Land
	level   int
	enemies []*Enemy
	freed   bool
}

// stays says whether an enemy guards a place, and does not go far from it.
func (e *Enemy) stays() bool { return e.Kind != Wanderer }

// firm says whether it holds its place when it is struck, and its blow still falls.
func (e *Enemy) firm() bool { return e.Kind == Hoplite || e.Kind == Monster }

// guards says how many guards still stand on a land.
func (l *awake) guards() (n int) {
	for _, e := range l.enemies {
		if e.stays() && e.Hearts > 0 {
			n++
		}
	}
	return n
}

// Find is an animal that was won over.
type Find struct {
	Land    int // y * 64 + x
	Habitat int
	Species int
}

// CampAt is a land that was freed, and the square its camp stands on, counted in the whole world. On an own land it is
// where the camp is built again after the sea took it. A camp on dry ground never moves.
type CampAt struct {
	Land int  `json:"land"`
	X    int  `json:"x"`
	Y    int  `json:"y"`
	Own  bool `json:"own"`
}

// Start is everything a trip depends on besides the player's moves.
type Start struct {
	World
	Player string
	Number uint64
	X, Y   int
	// Friend is the species of the animal that comes along, or -1.
	Friend int
	// Room is how many more lands this player may free.
	Room int
	// Owns says whether a land is the player's own. No enemies live there. Nil is none.
	Owns func(land int) bool
	// Lost says whether the camp of an own land stands under water. Nil is never.
	Lost func(land int) bool
	// Raft is a start at sea: everything wet can be crossed until the player steps ashore (setout.go).
	Raft bool
	// What the buildings of an own camp give (build.go): wood and stone, how much later enemies notice, more hearts.
	Bag   [2]int
	Quiet int
	// Event is what Beep did on the day the trip began (event.go).
	Event uint32
	// Raid is the rival's camp this trip attacks, and its defence. Nil is none.
	Raid    *Raid
	Blessed int
	// Patron is the place of the player's god in Patrons and one, or 0 (labour.go).
	Patron int
	// Bridges are those that stood when the trip began (bridge.go).
	Bridges []Span
}

func (s Start) owns(land int) bool { return s.Owns != nil && s.Owns(land) }

type Trip struct {
	Start
	Tick        int
	X, Y        int
	Hearts      int
	Wood, Stone int
	Finds       []Find
	Camps       []CampAt
	Over        bool
	Fell        bool
	Conquered   bool
	Beaten      int
	// Afloat says that the player is still on the raft.
	Afloat bool
	// Slain are the monsters beaten, one bit each, in the order of Beasts.
	Slain uint32
	// Farthest is how many lands the player was away from the start.
	Farthest int
	// Said is what happened in the last tick, for the page.
	Said []string

	lands map[int]*awake
	order []*awake // the same, from the top left: a map has no order, and every computer needs the same one
	dice  chance
	busy  int // ticks until the player can do something again
	rest  int // ticks until the next strike
	work  int // ticks of gathering so far
	spend func(cells uint64)
	make  func(x, y int) *Land
}

// What a trip costs those who replay it, in cells of the Game of Life, the unit of ../mining.
const (
	landWork  = 24_000_000
	tickWork  = 3_000
	enemyWork = 400
)

// Begin starts a trip. spend is told of the work before it is done, and may stop it by a panic, as a gas meter does.
// remake works out a land; nil is World.MakeLand itself.
func Begin(s Start, spend func(uint64), remake func(x, y int) *Land) (*Trip, error) {
	if spend == nil {
		spend = func(uint64) {}
	}
	if remake == nil {
		remake = s.MakeLand
	}
	if s.Raid != nil {
		if err := s.Raid.valid(); err != nil {
			return nil, err
		}
		if s.owns(int(s.Raid.Land)) {
			return nil, errors.New("this land is your own")
		}
	}
	t := &Trip{Start: s, X: s.X, Y: s.Y, Afloat: s.Raft, Wood: s.wood(), Stone: s.Bag[1], lands: map[int]*awake{}, spend: spend, make: remake,
		dice: chance(chanceOf(s.Seed, "trip "+s.Player).at(int(s.Number), 0))}
	t.Hearts = t.Most()
	t.wake()
	if !t.ground(t.X, t.Y, true) {
		return nil, errors.New("the sea has reached this place. Begin somewhere else")
	}
	return t, nil
}

func (s Start) has(species int) bool { return s.Friend == species }

// Most is how many hearts the player can have.
func (t *Trip) Most() int {
	most := hearts + t.Blessed
	if t.has(tortoise) {
		most++
	}
	if t.Patron == asclepius {
		most++
	}
	return most
}

func (t *Trip) say(format string, a ...any) { t.Said = append(t.Said, fmt.Sprintf(format, a...)) }

func landAt(x, y int) int { return y/LandSide*Lands + x/LandSide }

// wake makes the land under the player, and any land close by.
func (t *Trip) wake() {
	for dy := -near; dy <= near; dy += near {
		for dx := -near; dx <= near; dx += near {
			x, y := t.X+dx, t.Y+dy
			if x < 0 || y < 0 || x >= Side || y >= Side || t.lands[landAt(x, y)] != nil || len(t.lands) >= MaxLands {
				continue
			}
			t.spend(landWork)
			l := &awake{Land: t.make(x/LandSide, y/LandSide)}
			l.level = Level(t.Seed, l.X, l.Y)
			home := t.owns(landAt(x, y))
			attacked := t.Raid != nil && int(t.Raid.Land) == landAt(x, y)
			if attacked { // its wild guards were beaten when it was freed
				t.man(l)
			}
			t.monster(l)
			for _, h := range l.Habitats {
				if h.Kind == Animal || h.Drowned || home || attacked {
					continue
				}
				e := &Enemy{Kind: h.Kind, X: l.X*LandSide + h.X, Y: l.Y*LandSide + h.Y, Hearts: 2, way: 2 + 2*t.dice.next(4)}
				if h.Kind == Wanderer {
					e.Hearts = 1
				}
				if l.level >= 3 {
					e.Hearts++
				}
				e.homeX, e.homeY = e.X, e.Y
				if max(abs(e.X-t.Start.X), abs(e.Y-t.Start.Y)) < 12 {
					continue // nobody waits right beside the start
				}
				l.enemies = append(l.enemies, e)
			}
			t.lands[landAt(x, y)] = l
			t.order = append(t.order, l)
			slices.SortFunc(t.order, func(a, b *awake) int { return (a.Y-b.Y)*Lands + a.X - b.X })
		}
	}
}

func abs(n int) int { return max(n, -n) }

func sign(n int) int {
	switch {
	case n > 0:
		return 1
	case n < 0:
		return -1
	}
	return 0
}

func (t *Trip) tile(x, y int) (byte, *awake) {
	if x < 0 || y < 0 || x >= Side || y >= Side {
		return Deep, nil
	}
	l := t.lands[landAt(x, y)]
	if l == nil {
		return Deep, nil // beyond the last land a trip may wake
	}
	tile := l.Tiles[y%LandSide*LandSide+x%LandSide]
	if !Dry(tile) && slices.ContainsFunc(t.Bridges, func(s Span) bool { return s.Covers(x, y) }) {
		return Deck, l
	}
	return tile, l
}

// Stand says whether the player could stand on a square.
func (t *Trip) Stand(x, y int) bool { return t.ground(x, y, true) }

// ground says whether somebody can stand there.
func (t *Trip) ground(x, y int, player bool) bool {
	switch tile, l := t.tile(x, y); tile {
	case Deep:
		return player && t.Afloat && l != nil
	case Sea:
		return player && (t.Afloat || t.has(seal))
	case Snow:
		return player && t.has(goat)
	}
	return true
}

func (t *Trip) enemyAt(x, y int) *Enemy {
	for _, l := range t.order {
		for _, e := range l.enemies {
			if e.Hearts > 0 && e.X == x && e.Y == y {
				return e
			}
		}
	}
	return nil
}

// Nearest is the animal beside the player that can still be won over, and its land.
func (t *Trip) Nearest() (*Land, int, bool) {
	best, where, which := 3, (*Land)(nil), -1
	for _, l := range t.order {
		for i, h := range l.Habitats {
			far := max(abs(l.X*LandSide+h.X-t.X), abs(l.Y*LandSide+h.Y-t.Y))
			if h.Kind == Animal && !h.Drowned && far < best && !slices.ContainsFunc(t.Finds, func(f Find) bool { return f.Land == l.Y*Lands+l.X && f.Habitat == i }) {
				best, where, which = far, l.Land, i
			}
		}
	}
	return where, which, which >= 0
}

// Safe says whether the player can go home from here: at the start, unless that was at sea, at a gate or at a camp of this trip.
func (t *Trip) Safe() bool {
	close := func(x, y int) bool { return max(abs(x-t.X), abs(y-t.Y)) <= 3 }
	return !t.Raft && close(t.Start.X, t.Start.Y) ||
		slices.ContainsFunc(Gates(t.Seed), func(g Gate) bool { return close(g.X, g.Y) }) ||
		slices.ContainsFunc(t.Camps, func(c CampAt) bool { return close(c.X, c.Y) })
}

// Claim says why the land under the player cannot be freed now, or nothing.
func (t *Trip) Claim() error {
	tile, l := t.tile(t.X, t.Y)
	switch {
	case l == nil || !Dry(tile):
		return errors.New("a camp stands on dry ground")
	case tile == Deck:
		return errors.New("a bridge is no place for a camp")
	case !l.Ownable():
		return errors.New("this land is mostly water, so nobody can own it")
	case slices.ContainsFunc(Gates(t.Seed), func(g Gate) bool { return landAt(g.X, g.Y) == landAt(t.X, t.Y) }):
		return errors.New("a temple stands on this land. It belongs to everyone")
	case slices.ContainsFunc(Lairs(t.Seed), func(lair Lair) bool { return lair.Land() == landAt(t.X, t.Y) }):
		return errors.New("a monster has its lair on this land. Nobody can own it")
	case l.freed:
		return errors.New("you built a camp here already")
	case t.owns(landAt(t.X, t.Y)) && (t.Lost == nil || !t.Lost(landAt(t.X, t.Y))):
		return errors.New("your camp on this land can't be moved. Only one that the sea took is built again")
	case !t.owns(landAt(t.X, t.Y)) && t.newLands() >= t.Room:
		return fmt.Errorf("one wallet frees at most %d lands in a world", LandsEach)
	case l.guards() > 0:
		return fmt.Errorf("%d of its guards still stand", l.guards())
	}
	if wood, stone := t.campCost(tile); t.Wood < wood || t.Stone < stone {
		return fmt.Errorf("a camp takes %d wood and %d stone here", wood, stone)
	}
	return nil
}

func (t *Trip) newLands() (n int) {
	for _, c := range t.Camps {
		if !c.Own {
			n++
		}
	}
	return n
}

// CampCost is what a camp takes. In the mountains it is much more, but the sea comes there last.
func CampCost(tile byte) (wood, stone int) {
	if tile == Rock || tile == Snow {
		return WoodNeeds * uphill, StoneNeed * uphill
	}
	return WoodNeeds, StoneNeed
}

func (t *Trip) campCost(tile byte) (wood, stone int) {
	wood, stone = CampCost(tile)
	if t.Patron == demeter {
		return wood * 3 / 4, stone * 3 / 4
	}
	return wood, stone
}

// mostFinds is how many animals the player can lead home.
func (t *Trip) mostFinds() int {
	if t.Patron == pan {
		return MaxFinds + 1
	}
	return MaxFinds
}

// load is how much the player carries without getting slower.
func (t *Trip) load() int {
	if t.Patron == hermes {
		return light + 6
	}
	return light
}

// Ownable says whether a land has enough dry ground: a quarter.
func (l *Land) Ownable() bool {
	dry := 0
	for _, tile := range l.Tiles {
		if Dry(tile) {
			dry++
		}
	}
	return dry*4 >= len(l.Tiles)
}

var errOver = errors.New("this trip is over")

// Do plays one tick. An error means that the act was not possible, and nothing has changed.
func (t *Trip) Do(act byte, added [][2]int) error {
	if t.Over {
		return errOver
	}
	t.Said = nil
	if act != Gather {
		defer func() { t.work = 0 }()
	}
	ready := t.busy == 0
	switch {
	case act == Stay:
	case act <= 8:
		if ready {
			t.walk(ways[act])
		}
	case act == Strike:
		if t.rest > 0 {
			return errors.New("your arm still rests")
		}
		t.strike()
	case act == Gather:
		if err := t.gather(); err != nil {
			return err
		}
	case act == Camp:
		if err := t.Claim(); err != nil {
			return err
		}
		tile, l := t.tile(t.X, t.Y)
		wood, stone := t.campCost(tile)
		l.freed = true
		t.Wood, t.Stone = t.Wood-wood, t.Stone-stone
		t.Camps = append(t.Camps, CampAt{Land: landAt(t.X, t.Y), X: t.X, Y: t.Y, Own: t.owns(landAt(t.X, t.Y))})
		t.say("free")
	case act == Befriend:
		l, i, ok := t.Nearest()
		if !ok {
			return errors.New("no animal is close enough")
		}
		if len(t.Finds) >= t.mostFinds() {
			return fmt.Errorf("you can lead %d animals home at once", t.mostFinds())
		}
		if !PuzzleOf(t.Seed, l, i).Solved(added) {
			return errors.New("its shape does not come about that way")
		}
		t.Finds = append(t.Finds, Find{l.Y*Lands + l.X, i, l.Habitats[i].Species})
		t.say("friend")
	case act == Conquer:
		if err := t.Seize(); err != nil {
			return err
		}
		t.Conquered = true
		t.say("conquered")
	case act == Home:
		if !t.Safe() {
			return errors.New("you can go home from a temple, from where you began, or from a camp you built")
		}
		t.Over = true
		return nil
	default:
		return errors.New("there is no such act")
	}
	t.pass()
	return nil
}

func (t *Trip) walk(way [2]int) {
	for _, step := range [][2]int{way, {way[0], 0}, {0, way[1]}} { // along a coast one slides
		x, y := t.X+step[0], t.Y+step[1]
		if step == [2]int{} || !t.ground(x, y, true) || t.enemyAt(x, y) != nil {
			continue
		}
		t.X, t.Y = x, y
		tile, _ := t.tile(x, y)
		if t.Afloat && Dry(tile) {
			t.Afloat = false
			t.say("ashore")
		}
		if tile == Sea && !t.Afloat || tile == Snow || tile == Swamp && !t.has(frog) || tile == Rock && !t.has(goat) || t.Wood+t.Stone > t.load() {
			t.busy = 2 // this tick and the next
		}
		t.Farthest = max(t.Farthest, abs(x/LandSide-t.Start.X/LandSide), abs(y/LandSide-t.Start.Y/LandSide))
		t.wake()
		return
	}
}

func (t *Trip) strike() {
	if t.rest = strikeRest + 1; t.Patron == athena {
		t.rest--
	}
	reach := 1
	if t.has(owl) {
		reach = 2
	}
	t.say("strike")
	for _, l := range t.order {
		for _, e := range l.enemies {
			if e.Hearts > 0 && max(abs(e.X-t.X), abs(e.Y-t.Y)) <= reach {
				e.Awake, e.struck = true, t.Tick
				if e.Hearts--; e.Hearts > 0 {
					t.say("hit")
					if e.firm() {
						continue
					}
					e.Raised = 0
					// It is pushed back a square.
					if x, y := e.X+sign(e.X-t.X), e.Y+sign(e.Y-t.Y); t.ground(x, y, false) && t.enemyAt(x, y) == nil {
						e.X, e.Y = x, y
					}
					continue
				}
				t.Beaten++
				t.say("beaten")
				if e.Kind == Monster {
					t.Slain |= 1 << e.Which
					t.say("slain")
				}
				if e.stays() && e.Kind != Monster && l.guards() == 0 {
					t.say("unguarded")
				}
			}
		}
	}
}

func (t *Trip) gather() error {
	tile, _ := t.tile(t.X, t.Y)
	takes := gatherFor
	switch tile {
	case Forest, Rock, Sand:
	case Grass:
		takes = digFor
	default:
		return errors.New("wood is in the forest, and stone on rock, on sand and, deeper, under grass")
	}
	t.work++
	if t.has(ant) {
		t.work++
	}
	if t.work < takes {
		return nil
	}
	t.work = 0
	if tile == Forest {
		t.Wood++
		t.say("wood")
	} else {
		t.Stone++
		t.say("stone")
	}
	return nil
}

// pass lets the enemies move and time go by.
func (t *Trip) pass() {
	t.Tick++
	t.busy, t.rest = max(0, t.busy-1), max(0, t.rest-1)
	if t.has(bee) && t.Tick%beeEvery == 0 && t.Hearts < t.Most() {
		t.Hearts++
		t.say("heart")
	}
	t.spend(tickWork)
	for _, l := range t.order {
		for _, e := range l.enemies {
			if e.Hearts > 0 && max(abs(e.X-t.X), abs(e.Y-t.Y)) <= sight {
				t.spend(enemyWork)
				t.move(l, e)
			}
		}
	}
	if t.Hearts <= 0 {
		t.Over, t.Fell, t.Hearts = true, true, 0
		t.Camps, t.Conquered, t.Slain = nil, false, 0
		t.keep()
		t.say("fell")
	} else if t.Tick >= MaxTicks {
		t.Over, t.Fell = true, true
		t.Camps, t.Conquered, t.Slain = nil, false, 0
		t.keep()
		t.say("late")
	}
}

// keep leaves the first animal with a player who did not come home, and the second too if a raven came along.
func (t *Trip) keep() {
	kept := 1
	if t.has(raven) {
		kept++
	}
	t.Finds = t.Finds[:min(kept, len(t.Finds))]
}

// move is all an enemy knows. A guard stays by its place and a wanderer goes its way until they notice the player.
// Further from the gates they learn more: from level 1 they call each other, from level 2 they are quicker, and at
// level 3 they are stronger.
func (t *Trip) move(l *awake, e *Enemy) {
	dx, dy := t.X-e.X, t.Y-e.Y
	far := max(abs(dx), abs(dy))
	b := Beast{raise: 3, rest: 3, reach: 1, harm: 1}
	if e.Kind == Monster {
		b = Beasts[e.Which]
	}
	if b.regrow > 0 && e.Hearts < b.Heads && t.Tick-e.struck >= b.regrow {
		e.Hearts, e.struck = e.Hearts+1, t.Tick
	}
	if e.Raised > 0 {
		if e.Raised--; e.Raised == 0 {
			e.rest = b.rest
			if far <= b.reach {
				t.Hearts -= b.harm
				t.say("hurt")
			}
		}
		return
	}
	if e.rest > 0 {
		e.rest--
		return
	}
	notice := 7
	switch e.Kind {
	case Wanderer:
		notice = 9
	case Hoplite:
		notice = hopliteNotice
	case Monster:
		notice = b.notice
	}
	if t.has(rabbit) {
		notice -= 3
	}
	if t.Patron == artemis {
		notice--
	}
	notice = max(2, notice-t.lateness())
	if !e.Awake && far <= notice {
		e.Awake = true
		if (l.level >= 1 || e.Kind == Hoplite) && e.Kind != Monster {
			for _, other := range l.enemies {
				if max(abs(other.X-e.X), abs(other.Y-e.Y)) <= 10 {
					other.Awake = true
				}
			}
		}
	}
	home := max(abs(e.X-e.homeX), abs(e.Y-e.homeY))
	most := 18
	if e.Kind == Monster {
		most = leash
	}
	if e.Awake && (far > notice+8 || e.stays() && home > most) {
		e.Awake = false
	}
	if e.Awake && far <= b.reach {
		e.Raised = b.raise
		return
	}
	// Slower than the player: two ticks of three, or three of four when quicker.
	pace := 3
	if l.level >= 2 || e.Kind == Hoplite {
		pace = 4
	}
	if e.Kind == Monster {
		pace = b.pace
	}
	if pace > 0 && t.Tick%pace == 0 {
		return
	}
	switch {
	case e.Awake:
		t.shift(e, sign(dx), sign(dy))
	case e.stays() && home > 0:
		t.shift(e, sign(e.homeX-e.X), sign(e.homeY-e.Y))
	case e.Kind == Wanderer && t.Tick%2 == 0:
		if !t.shift(e, ways[e.way][0], ways[e.way][1]) {
			e.way = 2 + 2*t.dice.next(4)
		}
	}
}

func (t *Trip) shift(e *Enemy, dx, dy int) bool {
	for _, step := range [][2]int{{dx, dy}, {dx, 0}, {0, dy}} {
		x, y := e.X+step[0], e.Y+step[1]
		if step != [2]int{} && t.ground(x, y, false) && (x != t.X || y != t.Y) && t.enemyAt(x, y) == nil {
			e.X, e.Y = x, y
			return true
		}
	}
	return false
}

// ---------- What the page sees ----------

// Enemies are the living ones on the lands that are awake.
func (t *Trip) Enemies() (all []Enemy) {
	for _, l := range t.order {
		for _, e := range l.enemies {
			if e.Hearts > 0 {
				all = append(all, *e)
			}
		}
	}
	return all
}

// Under tells about the land the player is on: its number, how far from a gate it counts, and its guards.
func (t *Trip) Under() (land, level, guards int, freed bool) {
	l := t.lands[landAt(t.X, t.Y)]
	return landAt(t.X, t.Y), l.level, l.guards(), l.freed
}

// Place is where the animal of a find lived.
func (t *Trip) Place(f Find) (x, y int) {
	l := t.lands[f.Land]
	return l.X*LandSide + l.Habitats[f.Habitat].X, l.Y*LandSide + l.Habitats[f.Habitat].Y
}

// AnimalID names the animal of a habitat.
func AnimalID(l *Land, habitat int) uint32 {
	return uint32((l.Y*Lands+l.X)*AnimalsPerLand + habitat)
}

// Awake are the numbers of the lands this trip has woken.
func (t *Trip) Awake() (all []int) {
	for _, l := range t.order {
		all = append(all, l.Y*Lands+l.X)
	}
	return all
}

// ---------- The log ----------

// Log is what a player did, as the chain gets it.
type Log []byte

// Add writes down one act that was done.
func (l *Log) Add(act byte, added [][2]int) {
	if act == Befriend {
		*l = append(*l, act, byte(len(added)))
		for _, c := range added {
			*l = append(*l, byte(c[1]<<4|c[0]))
		}
		*l = append(*l, Stay|0xf0) // a mark: the next act never joins the squares before it
		return
	}
	if n := len(*l); n > 0 && (*l)[n-1]&15 == act && (*l)[n-1]>>4 < 14 {
		(*l)[n-1] += 1 << 4
		return
	}
	*l = append(*l, act)
}

// MaxLog is more than any trip can fill.
const MaxLog = MaxTicks + 64

// Replay plays a whole log. Any act that was not possible makes the log false.
func Replay(s Start, log Log, spend func(uint64)) (*Trip, error) {
	if len(log) > MaxLog {
		return nil, errors.New("this log is longer than a trip can be")
	}
	t, err := Begin(s, spend, nil)
	if err != nil {
		return nil, err
	}
	for i := 0; i < len(log); i++ {
		act, times := log[i]&15, int(log[i]>>4)+1
		if log[i] == Stay|0xf0 {
			continue
		}
		var added [][2]int
		if act == Befriend {
			if times != 1 || i+1 >= len(log) || log[i+1] > 8 || i+1+int(log[i+1]) >= len(log) {
				return nil, errors.New("this log cannot be read")
			}
			n := int(log[i+1])
			for _, c := range log[i+2 : i+2+n] {
				added = append(added, [2]int{int(c & 15), int(c >> 4)})
			}
			t.spend(puzzleWork)
			i += 1 + n
		}
		for range times {
			if err := t.Do(act, added); err != nil {
				return nil, fmt.Errorf("this trip did not happen like that: %w", err)
			}
		}
	}
	if !t.Over {
		return nil, errors.New("this trip has no end")
	}
	return t, nil
}

const puzzleWork = 1_000_000

// ---------- Gates ----------

// Gate is where trips begin. There are up to 16, spread over the world. The land around one belongs to everyone.
type Gate struct {
	X int `json:"x"`
	Y int `json:"y"`
}

// Temples are the gods whose temples stand at the gates, in the order of Gates.
var Temples = [gateRows * gateRows]string{"Zeus", "Hera", "Poseidon", "Demeter", "Athena", "Apollo", "Artemis", "Ares",
	"Aphrodite", "Hephaestus", "Hermes", "Dionysus", "Hestia", "Pan", "Asclepius", "Hades"}

// Land is the number of the land a gate stands on.
func (g Gate) Land() int { return landAt(g.X, g.Y) }

var gates sync.Map // by seed: they follow from it alone

const gateRows = 4

// Gates finds the places from which people walk into the world.
func Gates(seed string) []Gate {
	if known, ok := gates.Load(seed); ok {
		return known.([]Gate)
	}
	var all []Gate
	const apart = Lands / gateRows
	var near [gateRows * gateRows]Gate
	var found [len(near)]bool
	var work sync.WaitGroup
	for i := range near { // each search stands by itself, so the order they end in changes nothing
		work.Go(func() { near[i], found[i] = gateNear(seed, i%gateRows*apart+apart/2, i/gateRows*apart+apart/2, pips) })
	}
	work.Wait()
	for i, g := range near {
		if found[i] {
			all = append(all, g)
		}
	}
	gates.Store(seed, all)
	return all
}

// gateNear looks around a land, further and further out, for high ground, so that the gate stays dry as long as it can. Where the
// ground has holders, it first looks on the lands of one: temples stand in Pip's forests, and a new owner's camp on their own.
func gateNear(seed string, cx, cy int, whose byte) (Gate, bool) {
	if _, _, holders := shapeIn(seed); holders != nil {
		if g, ok := gateOn(seed, cx, cy, func(n int) bool { return holders[n] == whose }); ok {
			return g, true
		}
	}
	return gateOn(seed, cx, cy, func(int) bool { return true })
}

func gateOn(seed string, cx, cy int, may func(land int) bool) (Gate, bool) {
	heights := map[int][]byte{} // of the lands seen before: the ground never changes, only the sea does
	for age := len(AgeNames) - 2; age >= 0; age-- {
		w := World{Seed: seed, Tide: age * TidesEach}
		for ring := range Lands / gateRows / 2 {
			for y := cy - ring; y <= cy+ring; y++ {
				for x := cx - ring; x <= cx+ring; x++ {
					if max(abs(x-cx), abs(y-cy)) != ring || !may(y*Lands+x) {
						continue
					}
					known, before := heights[y*Lands+x]
					if !before {
						known = w.Look(x*LandSide, y*LandSide, LandSide/clearStep, clearStep).Heights
						heights[y*Lands+x] = known
					}
					if !w.mayClear(known) {
						continue
					}
					if g, ok := w.clearing(x, y); ok {
						return g, true
					}
				}
			}
		}
	}
	return Gate{}, false
}

const clearStep = 16

// mayClear says whether enough of a land lies between the sea and the rocks. Without that, clearing finds nothing.
func (w World) mayClear(heights []byte) bool {
	n, sea := 0, w.Sea()
	for _, h := range heights {
		if int(h) >= sea && h < rocks {
			n++
		}
	}
	return n*2 >= len(heights)
}

// clearing is a place near the middle of a land where something can stand, if the land is mostly good ground.
func (w World) clearing(x, y int) (Gate, bool) {
	const step = clearStep
	good := 0
	for _, tile := range w.Look(x*LandSide, y*LandSide, LandSide/step, step).Tiles {
		if tile >= Sand && tile <= Forest {
			good++
		}
	}
	if good*2 < LandSide/step*LandSide/step {
		return Gate{}, false
	}
	at := Gate{X: x*LandSide + LandSide/2, Y: y*LandSide + LandSide/2}
	for _, tile := range w.Look(at.X, at.Y, LandSide/4, 1).Tiles[:LandSide/4] { // to the right of the middle
		if tile == Grass || tile == Forest {
			return at, true
		}
		at.X++
	}
	return Gate{}, false
}

// Level is how much the enemies of a land know, 0 to 3: more the further it lies from the nearest gate.
func Level(seed string, x, y int) int { return min(3, templeFar(seed, x, y)/2) }

// templeFar is how many lands away the nearest temple is.
func templeFar(seed string, x, y int) int {
	least := Lands
	for _, g := range Gates(seed) {
		least = min(least, max(abs(g.X/LandSide-x), abs(g.Y/LandSide-y)))
	}
	return least
}

// Home is where an enemy came from.
func (e Enemy) Home() (x, y int) { return e.homeX, e.homeY }

// Kin is the level of the land an enemy came from.
func (e Enemy) Kin(seed string) int { return Level(seed, e.homeX/LandSide, e.homeY/LandSide) }
