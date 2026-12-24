package pilot

import (
	"errors"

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
		falling = falling || d <= 1 && e.Raised == 1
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
			if e.Raised == 1 && d <= 1 {
				score -= 1000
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
