// Package pilot plays a trip by itself, for the tests: it wins an animal over, frees a land and goes home. It uses
// only what a player can see and do.
package pilot

import (
	"errors"
	"fmt"
	"slices"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// Pilot plays and writes the log.
type Pilot struct {
	*realm.Trip
	Log realm.Log

	// Bold pilots stand and trade blows with hoplites. The others step back in time.
	Bold bool

	struck int // the tick of the last blow
}

func New(s realm.Start) (*Pilot, error) {
	t, err := realm.Begin(s, nil, nil)
	return &Pilot{Trip: t}, err
}

func (p *Pilot) Act(act byte, added ...[2]int) error {
	if err := p.Do(act, added); err != nil {
		return err
	}
	p.Log.Add(act, added)
	return nil
}

func far(ax, ay, bx, by int) int {
	dx, dy := ax-bx, ay-by
	return max(dx, -dx, dy, -dy)
}

var steps = [9][2]int{{}, {0, -1}, {1, -1}, {1, 0}, {1, 1}, {0, 1}, {-1, 1}, {-1, 0}, {-1, -1}}

// stand hopes for dry ground where no land is awake yet.
func (p *Pilot) stand(x, y int) bool {
	return p.Stand(x, y) || !slices.Contains(p.Awake(), y/realm.LandSide*realm.Lands+x/realm.LandSide)
}

// toward finds a shortest way to a square that is right.
func (p *Pilot) toward(right func(x, y int) bool) (way []byte, ok bool) {
	type spot struct{ x, y int }
	from := map[spot]byte{{p.X, p.Y}: 0}
	next := []spot{{p.X, p.Y}}
	for i := 0; i < len(next) && i < 1_000_000; i++ {
		at := next[i]
		if right(at.x, at.y) {
			for w := from[at]; w != 0; w = from[at] {
				way = append(way, w)
				at = spot{at.x - steps[w][0], at.y - steps[w][1]}
			}
			slices.Reverse(way)
			return way, true
		}
		for w := byte(1); w <= 8; w++ {
			to := spot{at.x + steps[w][0], at.y + steps[w][1]}
			if _, been := from[to]; !been && p.stand(to.x, to.y) {
				from[to] = w
				next = append(next, to)
			}
		}
	}
	return nil, false
}

var errNoWay = errors.New("there is no way")

// Go walks until a square is right, and fights whoever comes close.
func (p *Pilot) Go(right func(x, y int) bool) error {
	var way []byte
	awake := 0
	for !p.Over {
		if fought, err := p.fight(); err != nil {
			return err
		} else if fought {
			way = nil
			continue
		}
		if right(p.X, p.Y) {
			return nil
		}
		if len(way) == 0 || awake != len(p.Awake()) { // new land may lie differently than hoped
			found, ok := p.toward(right)
			if !ok {
				return errNoWay
			}
			way, awake = found, len(p.Awake())
		}
		x, y := p.X, p.Y
		if err := p.Act(way[0]); err != nil {
			return err
		}
		if p.X == x+steps[way[0]][0] && p.Y == y+steps[way[0]][1] {
			way = way[1:]
		} else if p.X != x || p.Y != y {
			way = nil // it slid along something
		}
	}
	return fmt.Errorf("the trip ended on the way, after %d ticks", p.Tick)
}

func (p *Pilot) fight() (bool, error) {
	firm := func(e realm.Enemy) bool { return e.Kind == realm.Monster && far(e.X, e.Y, p.X, p.Y) <= 8 }
	if !p.Bold && (p.Start.Raid != nil || slices.ContainsFunc(p.Enemies(), firm)) {
		return p.duel()
	}
	all := p.Enemies()
	slices.SortStableFunc(all, func(a, b realm.Enemy) int { return far(a.X, a.Y, p.X, p.Y) - far(b.X, b.Y, p.X, p.Y) })
	for _, e := range all {
		if d := far(e.X, e.Y, p.X, p.Y); d > 1 {
			if e.Awake && d <= 3 {
				return true, p.Act(realm.Stay) // let it come
			}
			continue
		}
		if p.Act(realm.Strike) == nil {
			return true, nil
		}
		// The arm rests: step away from a blow that is about to fall.
		for way := byte(1); way <= 8; way++ {
			if x, y := p.X+steps[way][0], p.Y+steps[way][1]; p.Stand(x, y) && far(e.X, e.Y, x, y) > 1 {
				return true, p.Act(way)
			}
		}
		return true, p.Act(realm.Stay)
	}
	return false, nil
}

// Befriend goes to an animal of the land and solves its puzzle.
func (p *Pilot) Befriend(l *realm.Land, habitat int) error {
	h := l.Habitats[habitat]
	x, y := l.X*realm.LandSide+h.X, l.Y*realm.LandSide+h.Y
	if err := p.Go(func(a, b int) bool { return far(a, b, x, y) <= 1 }); err != nil {
		return err
	}
	near, i, ok := p.Nearest()
	if !ok {
		return errors.New("the animal is gone")
	}
	answer := Answer(realm.PuzzleOf(p.Seed, near, i))
	if answer == nil {
		return errors.New("no answer to the puzzle was found")
	}
	return p.Act(realm.Befriend, answer...)
}

// Free beats every guard of a land, gathers and builds a camp.
func (p *Pilot) Free(l *realm.Land) error {
	in := func(x, y int) bool { return x/realm.LandSide == l.X && y/realm.LandSide == l.Y }
	if err := p.Go(in); err != nil {
		return err
	}
	for {
		var guard *realm.Enemy
		for _, e := range p.Enemies() {
			hx, hy := e.Home()
			if e.Kind == realm.Guard && in(hx, hy) && (guard == nil || far(e.X, e.Y, p.X, p.Y) < far(guard.X, guard.Y, p.X, p.Y)) {
				guard = &e
			}
		}
		if guard == nil {
			break
		}
		if err := p.Go(func(x, y int) bool { return far(x, y, guard.X, guard.Y) <= 2 }); err != nil {
			return err
		}
		if err := p.Act(realm.Stay); err != nil {
			return err
		}
	}
	if err := p.Gather(l); err != nil {
		return err
	}
	return p.Act(realm.Camp)
}

// Gather finds what a camp takes on a land.
func (p *Pilot) Gather(l *realm.Land) error {
	in := func(x, y int) bool { return x/realm.LandSide == l.X && y/realm.LandSide == l.Y }
	tile := func(x, y int) byte { return l.Tiles[y%realm.LandSide*realm.LandSide+x%realm.LandSide] }
	gather := func(good func(byte) bool, enough func() bool) error {
		for !enough() {
			if err := p.Go(func(x, y int) bool { return in(x, y) && good(tile(x, y)) }); err != nil {
				return err
			}
			if err := p.Act(realm.Gather); err != nil {
				return err
			}
		}
		return nil
	}
	stony := byte(realm.Grass)
	for _, t := range l.Tiles {
		if t == realm.Rock || t == realm.Sand {
			stony = t
		}
	}
	if err := gather(func(t byte) bool { return t == stony }, func() bool { return p.Stone >= realm.StoneNeed }); err != nil {
		return err
	}
	return gather(func(t byte) bool { return t == realm.Forest }, func() bool { return p.Wood >= realm.WoodNeeds })
}

// Answer tries every way to put back at most two squares.
func Answer(p realm.Puzzle) [][2]int {
	at := func(i int) [2]int { return [2]int{i % realm.PuzzleSide, i / realm.PuzzleSide} }
	for i := range realm.PuzzleSide * realm.PuzzleSide {
		if one := [][2]int{at(i)}; p.Solved(one) {
			return one
		}
		if p.Missing > 1 {
			for j := range i {
				if two := [][2]int{at(i), at(j)}; p.Solved(two) {
					return two
				}
			}
		}
	}
	return nil
}

// Trip plays a whole one: an animal, a land with guards near the start, and home.
func Trip(s realm.Start) (*Pilot, error) {
	var last error
	for ring := 1; ring <= 3; ring++ {
		for dy := -ring; dy <= ring; dy++ {
			for dx := -ring; dx <= ring; dx++ {
				if max(dx, -dx, dy, -dy) != ring {
					continue
				}
				l := s.MakeLand(s.X/realm.LandSide+dx, s.Y/realm.LandSide+dy)
				p, err := try(s, l)
				if err == nil {
					return p, nil
				}
				if last == nil || !errors.Is(err, errPoor) {
					last = err
				}
			}
		}
	}
	return nil, last
}

func try(s realm.Start, l *realm.Land) (*Pilot, error) {
	var ground [8]int
	for _, t := range l.Tiles {
		ground[t]++
	}
	animal, guards := -1, 0
	for i, h := range l.Habitats {
		if h.Drowned {
			continue
		}
		if h.Kind == realm.Guard {
			guards++
		} else if h.Kind == realm.Animal && animal < 0 && h.Species < 3 {
			animal = i
		}
	}
	if !l.Ownable() || guards == 0 || animal < 0 || ground[realm.Forest] == 0 {
		return nil, errPoor
	}
	p, err := New(s)
	if err != nil {
		return nil, err
	}
	if err := p.Befriend(l, animal); err != nil {
		return nil, fmt.Errorf("befriend: %w", err)
	}
	if err := p.Free(l); err != nil {
		return nil, fmt.Errorf("free: %w", err)
	}
	return p, p.Act(realm.Home)
}

var errPoor = errors.New("this land has not everything a test needs")
