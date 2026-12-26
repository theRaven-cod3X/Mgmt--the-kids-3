package city

import (
	"math"
	"slices"
)

// Units and expeditions, as in page/journey.js.

const (
	crew      = 5       // people in a unit
	food      = 3.0     // travel food it eats in a day
	pack      = 20.0    // pieces it carries home
	quiet     = 7       // days until a goal has something again
	mostSpare = 4       // days of spare food
	rests     = 2 * Day // how long somebody who is hurt rests
	stays     = 40
	likesIt   = 5
	picked    = 10.0
)

const (
	orderBack = iota
	orderSafe
	orderOn
)

func (c *City) missing() int {
	n := 0
	if c.Trip != nil {
		n = len(c.Trip.Units)
	}
	for _, u := range c.Band {
		if u.Rest > 0 {
			n++
		}
	}
	return crew * n
}

func (c *City) train(kind int) bool {
	yard := slices.IndexFunc(c.Items, func(i *item) bool { return i.Kind == drill && i.Left == 0 })
	if kind < 0 || kind >= len(t.Units) || yard < 0 || !c.network().met[c.Items[yard].ID] || c.DrillKind >= 0 {
		return false
	}
	have := len(c.Band)
	if c.Trip != nil {
		have += len(c.Trip.Units)
	}
	if have >= min(6, c.people()/25) || c.Goods[arms] < t.Units[kind].Arms {
		return false
	}
	if t.Units[kind].ID == "riders" && !slices.ContainsFunc(c.Items, func(i *item) bool { return i.Beast && i.Left == 0 && i.row().Beast == "horse" }) {
		return false
	}
	c.Goods[arms] -= t.Units[kind].Arms
	c.DrillKind, c.DrillLeft = kind, t.Units[kind].Time
	return true
}

func sum(units []int, hold bool) (n int) {
	for _, k := range units {
		if hold {
			n += t.Units[k].Hold
		} else {
			n += t.Units[k].Way
		}
	}
	return n
}

func (c *City) depart(goal int, many [3]int, spare, order int) bool {
	if c.Trip != nil || goal < 0 || goal >= len(t.Places) || order < 0 || order >= len(t.Orders) || spare < 0 || spare > mostSpare {
		return false
	}
	g := &t.Places[goal]
	if g.Step != "" && !c.knows(g.Step) || c.Went[goal] > 0 && c.Went[goal]+quiet > c.today() {
		return false
	}
	var who []int
	riders := true
	for k, n := range many {
		ready := 0
		for _, u := range c.Band {
			if u.Kind == k && u.Rest == 0 {
				ready++
			}
		}
		if n > ready {
			return false
		}
		who = append(who, slices.Repeat([]int{k}, n)...)
		riders = riders && (n == 0 || t.Units[k].ID == "riders")
	}
	if len(who) == 0 {
		return false
	}
	eat := x(x(float64(len(who)), food), float64(2*g.Days+spare))
	if riders {
		eat /= 2
	}
	eat = math.Ceil(eat)
	asked := 0.0
	for _, p := range g.Asks {
		if p.Good == grain {
			asked = p.N
		}
	}
	over := max(0, math.Floor(c.Goods[grain]-asked-x(c.room(), t.SpareGrain.Above)))
	baked := min(eat, math.Floor(over/t.SpareGrain.Each))
	packed := min(eat-baked, math.Floor(c.Goods[travel]))
	if eat-packed-baked > 0 || !c.pays(g.Asks) {
		return false
	}
	c.Goods[travel] -= packed
	c.Goods[grain] -= x(baked, t.SpareGrain.Each)
	c.pay(g.Asks)
	for _, k := range who {
		at := slices.IndexFunc(c.Band, func(u unit) bool { return u.Kind == k && u.Rest == 0 })
		c.Band = slices.Delete(c.Band, at, at+1)
	}
	c.Trips++
	c.Trip = &company{Goal: goal, Units: who, Order: order, Food: eat, Packed: packed, Quick: riders}
	return true
}

// march lets the company go on for five minutes, and the hurt ones rest.
func (c *City) march() {
	for k := range c.Band {
		c.Band[k].Rest = max(0, c.Band[k].Rest-Tick)
	}
	if c.Trip == nil {
		return
	}
	c.Trip.Clock += Tick
	long := Day
	if c.Trip.Quick {
		long = Day / 2
	}
	if c.Trip.Clock >= long {
		c.Trip.Clock -= long
		c.stage()
	}
}

func percent(of ...string) int { return int(roll(of...) % 100) }

// stage is one day of a trip, or half a day for riders. The company decides by its order.
func (c *City) stage() {
	k := c.Trip
	g := &t.Places[k.Goal]
	luck := percent(c.seed(), "trip", str(c.Trips), str(k.Step))
	k.Step++
	eats := x(float64(len(k.Units)), food)
	if k.Quick {
		eats /= 2
	}
	hungry := k.Food < eats
	k.Food = max(0, k.Food-eats)
	if hungry && !k.Back {
		k.Back = true
	} else if hungry {
		k.Tired = true
	}
	switch {
	case luck < 24 && !k.Lately:
		switch {
		case sum(k.Units, false) >= g.Way:
		case k.Order == orderBack && !k.Back:
			k.Back = true
			if k.At > 0 {
				k.Lately = true
				return
			}
		default:
			k.Lately, k.Slow = true, true
			return
		}
	case luck < 48 && !k.Lately:
		switch {
		case sum(k.Units, true) >= g.Hold:
			if k.Order == orderOn && len(k.Units) > k.Gone+1 && percent(str(luck), str(c.Trips), str(k.Step), "likes") < likesIt {
				k.Gone++
			}
		case k.Order == orderBack && !k.Back:
			k.Back = true
			if k.At > 0 {
				k.Lately = true
				return
			}
		case k.Order != orderOn:
			k.Lately = true
			return
		default:
			for i := range k.Load {
				k.Load[i].N -= math.Floor(k.Load[i].N / 3)
			}
			k.Hurt = min(len(k.Units), k.Hurt+1)
			if k.Gone < len(k.Units) && percent(str(luck), str(c.Trips), str(k.Step), "stays") < stays {
				k.Gone++
			}
		}
	}
	k.Lately = false
	if !k.Back {
		k.At++
		if k.At < g.Days {
			return
		}
		k.Back, k.There = true, true
		space := x(float64(len(k.Units)), pack)
		for _, p := range g.Holds {
			if take := min(space, p.N); take > 0 {
				k.Load = append(k.Load, part{p.Good, take})
				space -= take
			}
		}
		c.Went[k.Goal] = c.today()
		return
	}
	k.At--
	if k.At > 0 {
		return
	}
	c.comeHome()
}

// comeHome brings the company home.
func (c *City) comeHome() {
	k := c.Trip
	g := &t.Places[k.Goal]
	if k.There && k.Order == orderOn && k.Hurt == 0 && !k.Slow && !k.Tired {
		bold := 1.0 / 3
		bold += 1
		for i := range k.Load {
			k.Load[i].N = round(x(k.Load[i].N, bold))
		}
	}
	var rest [goodsAll]float64
	for _, p := range k.Load {
		rest[p.Good] = p.N
	}
	rest[travel] = math.Floor(min(k.Food, k.Packed))
	rest[grain] = x(math.Floor(max(0, k.Food-k.Packed)), t.SpareGrain.Each)
	if !k.There {
		for _, p := range g.Asks {
			rest[p.Good] += p.N
		}
		if k.Order == orderBack {
			k.Load = []part{{fruit, x(picked, float64(len(k.Units)))}}
			rest[fruit] = k.Load[0].N
		}
	}
	most := c.room()
	for p, n := range rest {
		c.store(good(p), n, most)
	}
	rested := 1
	if c.gift("snake") {
		rested = 2
	}
	home := k.Units[:len(k.Units)-k.Gone]
	for i, kind := range home {
		u := unit{Kind: kind}
		if i < k.Hurt {
			u.Rest = rests / rested
		} else if k.Tired {
			u.Rest = Day / rested
		}
		c.Band = append(c.Band, u)
	}
	c.Tale = &tale{Goal: k.Goal, There: k.There, Units: slices.Clone(home), Load: k.Load, Hurt: k.Hurt, Gone: k.Gone, Since: c.Minutes}
	c.Trip = nil
}
