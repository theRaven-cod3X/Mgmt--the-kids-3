package pilot

import (
	"errors"
	"slices"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// Raid walks to the rival's camp of this trip, beats its defenders, conquers it and goes back home.
func (p *Pilot) Raid() error {
	if p.Start.Raid == nil {
		return errors.New("this trip attacks nobody")
	}
	x, y := int(p.Start.Raid.X), int(p.Start.Raid.Y)
	for p.Seize() != nil {
		if p.Over {
			return errors.New("the attack failed")
		}
		if err := p.Go(func(a, b int) bool { return far(a, b, x, y) <= 3 }); err != nil {
			return err
		}
		if p.Seize() == nil {
			break
		}
		var near *realm.Enemy
		for _, e := range p.Enemies() {
			if e.Kind == realm.Hoplite && (near == nil || far(e.X, e.Y, p.X, p.Y) < far(near.X, near.Y, p.X, p.Y)) {
				near = &e
			}
		}
		if near == nil {
			return errors.New("nobody is left, and yet the camp stands")
		}
		if err := p.Go(func(a, b int) bool { return far(a, b, near.X, near.Y) <= 2 }); err != nil {
			return err
		}
		if err := p.Act(realm.Stay); err != nil {
			return err
		}
	}
	if err := p.Act(realm.Conquer); err != nil {
		return err
	}
	hx, hy := p.Start.X, p.Start.Y
	if err := p.Go(func(a, b int) bool { return far(a, b, hx, hy) <= 2 }); err != nil {
		return err
	}
	return p.Act(realm.Home)
}

// route is a way over the map to a place: a square every few steps, from the temple that lies nearest on foot.
func route(w realm.World, x, y int) (from realm.Gate, way []realm.Gate, ok bool) {
	const step, wide = 8, 600
	left, top := max(0, x/step-wide/2), max(0, y/step-wide/2)
	g := w.Look(left*step, top*step, wide, step)
	before := make([]int, wide*wide)
	goal := (y/step-top)*wide + x/step - left
	before[goal] = goal + 1
	for next := []int{goal}; len(next) > 0; next = next[1:] {
		at := next[0]
		for _, t := range realm.Gates(w.Seed) {
			if t.X/step-left == at%wide && t.Y/step-top == at/wide {
				for ; at != goal; at = before[at] - 1 {
					way = append(way, realm.Gate{X: (left + at%wide) * step, Y: (top + at/wide) * step})
				}
				return t, append(way, realm.Gate{X: x, Y: y}), true
			}
		}
		for _, s := range steps[1:] {
			nx, ny := at%wide+s[0], at/wide+s[1]
			if nx < 0 || ny < 0 || nx >= wide || ny >= wide {
				continue
			}
			if to := ny*wide + nx; before[to] == 0 && g.Tiles[to] >= realm.Sand && g.Tiles[to] != realm.Snow {
				before[to] = at + 1
				next = append(next, to)
			}
		}
	}
	return from, nil, false
}

// follow walks along a route. The route looks at every eighth square only, so a square of it can lie on a rock in the sea.
// The pilot then makes for the next one.
func (p *Pilot) follow(way []realm.Gate) error {
	for i := 0; i < len(way); i += 5 {
		if err := p.Go(func(a, b int) bool { return far(a, b, way[i].X, way[i].Y) <= 5 }); err != nil && (!errors.Is(err, errNoWay) || i+5 >= len(way)) {
			return err
		}
	}
	return nil
}

// Hunt walks to a monster's lair from the nearest temple, beats it and goes back.
func Hunt(s realm.Start, beast int) (*Pilot, error) {
	lair := realm.Lairs(s.Seed)[beast]
	from, way, ok := route(s.World, lair.X, lair.Y)
	if !ok {
		return nil, errors.New("no temple lies on this continent")
	}
	s.X, s.Y = from.X, from.Y
	p, err := New(s)
	if err != nil {
		return nil, err
	}
	return p, p.hunt(beast, way)
}

func (p *Pilot) hunt(beast int, way []realm.Gate) error {
	if err := p.follow(way); err != nil {
		return err
	}
	for p.Slain>>beast&1 == 0 {
		if p.Over {
			return errors.New("the monster won")
		}
		var it *realm.Enemy
		for _, e := range p.Enemies() {
			if e.Kind == realm.Monster && e.Which == beast {
				it = &e
			}
		}
		if it == nil {
			return errors.New("the lair is empty")
		}
		if fought, err := p.fight(); err != nil {
			return err
		} else if fought {
			continue
		}
		if err := p.Go(func(a, b int) bool { return far(a, b, it.X, it.Y) <= 3 }); err != nil {
			return err
		}
		if err := p.Act(realm.Stay); err != nil {
			return err
		}
	}
	slices.Reverse(way)
	if err := p.follow(way); err != nil {
		return err
	}
	hx, hy := p.Start.X, p.Start.Y
	if err := p.Go(func(a, b int) bool { return far(a, b, hx, hy) <= 2 }); err != nil {
		return err
	}
	return p.Act(realm.Home)
}

// duel fights as hoplites have to be fought: strike whoever is beside you, step back before the blow falls, and come again.
func (p *Pilot) duel() (bool, error) {
	var close []realm.Enemy
	beside, falling := false, false
	for _, e := range p.Enemies() {
		d := far(e.X, e.Y, p.X, p.Y)
		if e.Awake && d <= 6 {
			close = append(close, e)
		}
		beside = beside || d <= 1
		falling = falling || d <= e.Reach() && e.Raised > 0 && e.Raised <= e.Reach()-d+1
	}
	if beside && !falling && p.Act(realm.Strike) == nil {
		p.struck = p.Tick
		return true, nil
	}
	if len(close) == 0 {
		return false, nil
	}
	if !falling && p.Tick-p.struck >= 4 { // the arm is ready: go to meet the nearest
		near := close[0]
		for _, e := range close {
			if far(e.X, e.Y, p.X, p.Y) < far(near.X, near.Y, p.X, p.Y) {
				near = e
			}
		}
		for w := byte(1); w <= 8; w++ {
			if x, y := p.X+steps[w][0], p.Y+steps[w][1]; p.Stand(x, y) && far(near.X, near.Y, x, y) < far(near.X, near.Y, p.X, p.Y) {
				return true, p.Act(w)
			}
		}
		return true, p.Act(realm.Stay)
	}
	// The best square beside this one is far from all of them, and first of all from those who strike next.
	best, way := -1<<30, byte(realm.Stay)
	for w := byte(0); w <= 8; w++ {
		x, y := p.X+steps[w][0], p.Y+steps[w][1]
		if w > 0 && !p.Stand(x, y) {
			continue
		}
		score, least := 0, 6
		for _, e := range close {
			d := far(e.X, e.Y, x, y)
			if d == 0 {
				score -= 1 << 20
			}
			if e.Raised > 0 && e.Raised <= e.Reach() && d <= e.Reach() {
				score -= 1000 * (e.Reach() - d + 1)
			}
			least = min(least, d)
			score += d
		}
		if least > 2 { // far enough: let them come
			least = 2
		}
		if score += least * 100; score > best {
			best, way = score, w
		}
	}
	return true, p.Act(way)
}

// Beside plays a whole trip to a land next to another one.
func Beside(s realm.Start, number uint32) (*Pilot, error) {
	for _, n := range realm.Around(number) {
		if p, err := try(s, s.MakeLand(int(n)%realm.Lands, int(n)/realm.Lands)); err == nil {
			return p, nil
		}
	}
	return nil, errPoor
}
