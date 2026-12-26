package city

import (
	"cmp"
	"math"
	"slices"
)

// How time goes by, as in page/city-rules.js and page/craft.js.

const crust = 30.0 // homes leave so much bread to the academy and the sports hall, as long as there is grain

func (c *City) spare(g good, kind int) float64 {
	keep := left[g]
	if kind == sawmill {
		keep = 40
	}
	return max(0, c.Goods[g]-keep)
}

// recipe is what a work makes now, and from what.
func (c *City) recipe(i *item) (takes, gives []part) {
	k := i.row()
	switch {
	case len(k.Gives) == 0, i.Kind == orchard && !c.knows("graft"):
		return nil, nil
	case i.Kind == bakehouse && i.Bakes:
		return cakesFrom, cakesTo
	case i.Kind == smokehouse: // what lies there already goes first
		if x(i.stock(fish), 100)+c.Goods[fish] > x(i.stock(meat), 100)+c.Goods[meat] {
			return smokedFish, k.Gives
		}
		return smokedMeat, k.Gives
	}
	return k.Takes, k.Gives
}

func (c *City) larder() float64 {
	n, food := c.people(), c.Goods[grain]+x(c.Goods[bread], 1.5)
	if n > 0 {
		return food / x(x(float64(n), t.Eats[0].N), c.law().Eats)
	}
	if food > 0 {
		return math.Inf(1)
	}
	return 0
}

func (c *City) fed() bool { return c.larder() > float64(t.Folk.Hungry) }

func (c *City) idle() float64 {
	n := c.people()
	if n == 0 {
		return 0
	}
	return float64(max(0, n-c.missing()-c.needed())) / float64(n)
}

func (c *City) bored() float64 {
	if c.people() < t.Idle.From {
		return 0
	}
	return min(t.Idle.Most, round(x(x(max(0, c.idle()-t.Idle.Free), 100), t.Idle.Each)))
}

// loaves says if the homes eat bread now, and not grain.
func (c *City) loaves() bool {
	keep := 0.0
	if c.Goods[grain] > 0 {
		keep = crust
		if c.Council != nil && c.Council.Pick != nil && t.Wanted[c.Council.Pick.ID].ID == "bread" {
			keep += c.asked(c.Council.Pick.ID)[0].N
		}
	}
	return c.Goods[bread] > keep
}

// air is what all homes feel alike. It changes only when somebody comes or goes.
type air struct {
	fed, loaves bool
	all         float64
}

func (c *City) air() (a air) {
	a.fed, a.loaves = c.fed(), c.loaves()
	a.all -= c.bored()
	if c.Proud > c.Minutes {
		a.all += 10
	}
	if d := c.lasting(); d >= 0 {
		a.all += t.Deeds[d].Felt
	}
	if c.stands(moot) {
		a.all += 4
	}
	if c.Own {
		a.all += t.Own
	}
	if c.Mess == messStall {
		a.all -= 3
	}
	return a
}

// aim is where the mood of a home goes, step by step.
func (c *City) aim(h *item, a air) float64 {
	by, how := c.supply(h.X, h.Y), thrives
	if c.Party == 0 {
		how = c.doing(h)
	}
	n := homeMood[how] + a.all
	if by == nothing || !a.fed {
		n -= 45
	}
	if by == byRoad {
		if a.loaves {
			n += 5
		}
		for _, like := range [3]part{{fish, 6}, {beer, 8}, {flax, 6}} {
			if c.Goods[like.Good] > 0 {
				n += like.N
			}
		}
	}
	for _, kind := range [4]struct {
		kind, far int
		much      float64
	}{{well, 12, 6}, {shrine, 9, 6}, {masks, 18, 6}, {sports, 18, 8}} {
		if slices.ContainsFunc(c.Items, func(i *item) bool {
			return i.Kind == kind.kind && i.Left == 0 && (kind.kind != sports || i.Open) && i.close(h, kind.far)
		}) {
			n += kind.much
		}
	}
	if h.Sad > 0 { // a bad day is felt, however much else is fine
		n = min(n, 100) - h.Sad
	}
	return max(0, min(100, n))
}

// eat is what all homes use up in five minutes.
func (c *City) eat() {
	var use [goodsAll]float64
	eats, loaves := c.law().Eats, c.loaves()
	for _, h := range c.Items {
		if h.Kind != home || h.People == 0 {
			continue
		}
		by := c.supply(h.X, h.Y)
		if by == nothing {
			continue
		}
		for _, e := range t.Eats {
			n := x(x(float64(h.People), e.N), eats)
			if e.Good == grain && loaves {
				use[bread] += n / 1.5
			} else if e.Good == grain || by == byRoad {
				use[e.Good] += n
			}
		}
	}
	for g, n := range use {
		c.Goods[g] = max(0, c.Goods[g]-x(n, Tick)/60)
	}
}

// speeds says how much of a full hour's work each work does now.
func (c *City) speeds() func(*item) float64 {
	share := 1.0
	if wanted := c.needed(); wanted > 0 {
		share = min(1, float64(c.hands())/float64(wanted))
	}
	share = x(share, c.law().Works)
	if d := c.lasting(); d >= 0 && t.Deeds[d].Works > 0 {
		share = x(share, t.Deeds[d].Works)
	}
	blessed, fat, drag := c.stands(temple), c.gift("ox"), 1.0
	if c.Mess == messStreet {
		drag = 0.9
	}
	return func(i *item) float64 {
		takes, gives := c.recipe(i)
		if i.Left > 0 || i.Hurt > 0 || i.Rest || len(gives) == 0 || len(takes) > 0 && enough[gives[0].Good] > 0 && c.Goods[gives[0].Good] >= enough[gives[0].Good] {
			return 0
		}
		n, k := share, i.row()
		if blessed && k.field {
			n = x(n, 1.25)
		}
		if fat && k.field {
			n = x(n, 1.1)
		}
		if i.Kind == farm && c.ground.Kind[(i.Y+2)*Side+i.X+2] != Soil {
			n = x(n, 0.5)
		}
		if c.Goods[tools] > 0 && k.tooled {
			n = x(n, 1.25)
		}
		if i.Beast {
			n = x(n, 1.2)
		}
		if i.Cart {
			n = x(n, drag)
		}
		if more := c.ground.gives[k.Gives[0].Good]; more > 0 && len(k.Takes) == 0 {
			n = x(n, more)
		}
		if c.Shabby {
			worn := 1.0
			worn -= t.Repairs.Worn
			n = x(n, worn)
		}
		return n
	}
}

// brisk is how fast somebody goes this year, with a cart or on foot.
func (c *City) brisk(cart bool) float64 {
	if cart && c.gift("horse") || !cart && c.gift("rabbit") {
		return 1.1
	}
	return 1
}

func carries(withCart bool) float64 {
	if withCart {
		return cart
	}
	return sack
}

// toil lets works make their goods, and carriers bring them to the store and fetch what is needed.
func (c *City) toil() {
	speed, most := c.speeds(), c.room()
	out := map[int]bool{}
	for _, w := range c.Walkers {
		out[w.From] = true
	}
	works := 0
	tame := slices.ContainsFunc(c.Items, func(i *item) bool { return i.Beast }) // the first animal comes on the first day
	for _, i := range c.Items {
		k := i.row()
		takes, gives := c.recipe(i)
		if len(gives) == 0 || i.Left > 0 {
			continue
		}
		good, much := gives[0].Good, x(speed(i), Tick)/60
		if much > 0 && i.Pile < 2*cart && !slices.ContainsFunc(takes, func(p part) bool { return i.stock(p.Good) < x(p.N, much) }) {
			for _, p := range takes {
				i.put(p.Good, i.stock(p.Good)-x(p.N, much))
			}
			i.Pile += x(gives[0].N, much)
			if k.tooled {
				works++
			}
			if !i.Beast && k.Beast != "" {
				i.Used += Tick
				if i.Used >= helps || !tame && i.Used >= 480 {
					tame, i.Beast = true, true
				}
			}
		}
		if out[i.ID] || i.Hurt > 0 {
			continue
		}
		fetch := !i.Rest && slices.ContainsFunc(takes, func(p part) bool { return i.stock(p.Good) < 2 && c.spare(p.Good, i.Kind) >= 1 })
		if (i.Pile < 4 || c.Goods[good] >= most) && !fetch {
			continue
		}
		road := c.way(i)
		if road == nil {
			continue
		}
		i.Leg, i.Cart = road.minutes, road.cart
		w := &walker{From: i.ID, Trail: []spot{road.at[0]}, Ahead: slices.Clone(road.at[1:]), Wait: 15, Cart: road.cart}
		if c.Goods[good] < most {
			if take := min(i.Pile, carries(road.cart)); take > 0 {
				w.Load = []part{{good, take}}
				i.Pile -= take
			}
		}
		c.Walkers = append(c.Walkers, w)
	}
	if c.Goods[tools] > 0 {
		c.Goods[tools] = max(0, c.Goods[tools]-x(x(float64(works), t.Wear), Tick)/60)
	}
	c.carry(most)
}

func (c *City) carry(most float64) {
	stay := c.Walkers[:0:0]
	for _, w := range c.Walkers {
		w.Wait -= x(3*Tick, c.brisk(w.Cart)) // in thirds of a minute
		at := slices.IndexFunc(c.Items, func(i *item) bool { return i.ID == w.From })
		if at < 0 {
			continue
		}
		from := c.Items[at]
		for len(w.Ahead) > 0 && w.Wait <= 0 {
			to, was := w.Ahead[0], w.Trail[len(w.Trail)-1]
			w.Ahead, w.Trail = w.Ahead[1:], append(w.Trail, to)
			i := c.what(to.X, to.Y)
			on := i.paved()
			if !on {
				w.Cart = false // the road is gone, so the rest goes on foot
			}
			if w.Cart {
				w.Wait += cartFee
				continue
			}
			g, fee := to.Y*Side+to.X, houseFee
			if on {
				fee = roadFee
			} else if i == nil {
				fee = feet[c.ground.Kind[g]]
			}
			w.Wait += float64(fee + climb*gap(c.ground.Height[g], c.ground.Height[was.Y*Side+was.X]))
		}
		if len(w.Ahead) > 0 || w.Wait > 0 {
			stay = append(stay, w)
			continue
		}
		if !w.Back {
			for _, p := range w.Load {
				c.store(p.Good, p.N, most)
			}
			n := len(w.Trail)
			w.Load, w.Back, w.Wait = nil, true, 30
			w.Ahead = slices.Clone(w.Trail[:n-1])
			slices.Reverse(w.Ahead)
			w.Trail = []spot{w.Trail[n-1]}
			takes, _ := c.recipe(from)
			for _, p := range takes {
				if n := min(carries(w.Cart)/float64(len(takes)), c.spare(p.Good, from.Kind), max(0, cart-from.stock(p.Good))); n > 0 {
					w.Load = append(w.Load, part{p.Good, n})
					c.Goods[p.Good] -= n
				}
			}
			stay = append(stay, w)
			continue
		}
		for _, p := range w.Load {
			from.put(p.Good, from.stock(p.Good)+p.N)
		}
	}
	c.Walkers = stay
}

var meal = []part{{grain, 15}} // what the academy eats in a day while there is no bread

// serve lets the places that use goods use them, and the academy learn.
func (c *City) serve() {
	first := func(kind int) *item {
		for _, i := range c.Items {
			if i.Kind == kind && i.Left == 0 {
				return i
			}
		}
		return nil
	}
	for _, i := range c.Items {
		uses := i.row().Uses
		if len(uses) == 0 {
			continue
		}
		i.Open = c.network().met[i.ID] && i.Left == 0 && i.Hurt == 0 && !i.Rest && (i.Kind != academy || c.StudyID >= 0 && i == first(academy)) && (i.Kind != drill || c.DrillKind >= 0 && i == first(drill))
		if !i.Open {
			continue
		}
		if i.Kind == academy && c.Goods[bread] < 1 {
			uses = meal
		}
		share := float64(Tick) / Day
		for _, p := range uses {
			i.Open = i.Open && c.Goods[p.Good] >= x(p.N, share)
		}
		if !i.Open {
			continue
		}
		for _, p := range uses {
			c.Goods[p.Good] -= x(p.N, share)
		}
		if i.Kind == drill {
			if c.DrillLeft -= Tick; c.DrillLeft <= 0 {
				c.Band = append(c.Band, unit{Kind: c.DrillKind})
				c.DrillKind, c.DrillLeft, i.Open = -1, 0, false
			}
		}
		if i.Kind == academy {
			if c.StudyLeft -= Tick; c.StudyLeft <= 0 {
				c.Known = append(c.Known, c.StudyID)
				c.StudyID, c.StudyLeft, i.Open = -1, 0, false
			}
		}
	}
}

func (c *City) learn(id int) bool {
	school := slices.IndexFunc(c.Items, func(i *item) bool { return i.Kind == academy && i.Left == 0 })
	if id < 0 || id >= len(t.Steps) || slices.Contains(c.Known, id) || school < 0 || !c.network().met[c.Items[school].ID] || c.StudyID >= 0 ||
		slices.ContainsFunc(t.Steps[id].Needs, func(n string) bool { return !c.knows(n) }) || !c.pays(t.Steps[id].Cost) {
		return false
	}
	c.pay(t.Steps[id].Cost)
	c.StudyID, c.StudyLeft = id, t.Steps[id].Time
	return true
}

func (c *City) bake(i *item, cakes bool) bool {
	if i == nil || i.Kind != bakehouse || i.Left > 0 || cakes && !c.knows("graft") {
		return false
	}
	if i.Bakes == cakes {
		return true
	}
	_, gives := c.recipe(i)
	c.store(gives[0].Good, i.Pile, c.room())
	i.Pile, i.Bakes = 0, cakes
	return true
}

// tick lets five minutes go by.
func (c *City) tick() {
	c.Minutes += Tick
	builders, eager := float64(t.Stages[c.Best].Builders), 1.0
	if slices.ContainsFunc(c.Items, func(i *item) bool { return i.Kind == sports && i.Open }) {
		eager = 1.1
	}
	if c.gift("rooster") {
		eager = x(eager, 1.1)
	}
	built := false
	for _, i := range c.Items {
		if i.Left == 0 || builders <= 0 || i.waits() {
			continue
		}
		if i.row().Line { // four plots of road in the time of one house
			builders -= 0.25
		} else {
			builders--
		}
		i.Left = max(i.floor(), i.Left-x(x(Tick, c.law().Builds), eager))
		built = built || i.Left == 0
	}
	if built {
		c.changed()
	}
	c.toil()
	c.serve()
	c.march()
	c.eat()
	c.feel()
	c.newcomers()
	c.Party = max(0, c.Party-Tick)
	folk := c.people()
	for s := len(t.Stages) - 1; s > c.Best; s-- {
		if folk >= t.Stages[s].From && len(c.Known) >= t.Stages[s].Crafts {
			c.Best = s
		}
	}
	if c.Minutes%60 == 0 {
		c.hour()
		c.reach()
	}
}

// feel changes moods, and lets people leave a home that has no room or no food for them.
func (c *City) feel() {
	folk, endure := c.people(), c.law().Endure
	var a air
	if c.Minutes%30 == 0 {
		a = c.air()
	}
	for _, i := range c.Items {
		i.Hurt = max(0, i.Hurt-Tick)
		if i.Kind != home || i.Left > 0 || c.Minutes%30 != 0 {
			continue
		}
		i.Sad = max(0, i.Sad-0.5) // a bad day is forgotten within a day
		if to := c.aim(i, a); to > i.Mood {
			i.Mood = min(to, i.Mood+2)
		} else {
			i.Mood = max(to, i.Mood-x(1.5, endure))
		}
		if c.Minutes%180 != 0 {
			continue
		}
		full := a.fed && c.supply(i.X, i.Y) != nothing
		if i.People > c.holds(i) || i.People > 0 && folk > t.Folk.Stay && (!full || i.Mood < float64(t.Folk.Leave)) && c.Minutes%720 == 0 {
			i.People--
			folk--
			a = c.air()
		}
	}
}

// newcomers lets one come for the whole city, or two with a landing place.
func (c *City) newcomers() {
	folk := c.people()
	every := t.Folk.Every
	if c.Best == 0 && folk < t.Folk.First {
		every = t.Folk.Soon
	}
	if c.Minutes%every != 0 || c.larder() < float64(t.Folk.Larder) && folk >= t.Folk.Stay {
		return
	}
	var free []*item
	for _, i := range c.Items {
		if i.Kind == home && i.Left == 0 && i.People < c.holds(i) && (i.Mood >= 45 || i.People == 0 || folk < t.Folk.Stay) && c.supply(i.X, i.Y) != nothing {
			free = append(free, i)
		}
	}
	slices.SortStableFunc(free, func(a, b *item) int { return cmp.Or(cmp.Compare(b.Mood, a.Mood), a.ID-b.ID) })
	come := 1
	if c.port() {
		come = 2
	}
	for _, i := range free[:min(come, len(free))] {
		i.People++
	}
}

// ---------- goals ----------

func (c *City) happy(fine func(*item) bool) (n int) {
	for _, h := range c.homes() {
		if fine(h) {
			n++
		}
	}
	return n
}

func (c *City) far(goal string) int {
	switch goal {
	case "farm":
		return c.count(farm)
	case "work":
		return min(1, c.count(camp)) + min(1, c.count(quarry))
	case "house":
		return c.happy(func(h *item) bool { return c.doing(h) == thrives })
	case "cart", "beast":
		n := 0
		for _, i := range c.Items {
			if goal == "cart" && i.Cart || goal == "beast" && i.Beast {
				n++
			}
		}
		return n
	case "village", "city":
		return c.people()
	case "plum":
		return c.happy(func(h *item) bool { return c.holds(h) > homeHolds[thrives] })
	case "brew":
		return int(c.Goods[beer])
	case "learn":
		return len(c.Known)
	case "bread":
		return int(c.Goods[bread])
	case "law":
		return min(1, c.Law+1)
	case "dry":
		return c.Dry
	case "swap":
		return min(1, len(c.Swapped))
	case "glad":
		return c.happy(func(h *item) bool { return h.Mood >= 80 })
	case "toll":
		return min(1, c.count(toll)+c.count(tower))
	case "tools":
		return int(c.Goods[tools])
	case "sports":
		return one(slices.ContainsFunc(c.Items, func(i *item) bool { return i.Kind == sports && i.Open }))
	case "unit":
		return one(len(c.Band) > 0 || c.Trip != nil)
	case "far":
		return one(c.Tale != nil && c.Tale.There)
	case "amber":
		return int(c.Goods[amber])
	case "masks":
		return c.count(masks)
	case "temple":
		return c.count(temple)
	}
	panic("city: nobody counts the goal " + goal)
}

func one(yes bool) int {
	if yes {
		return 1
	}
	return 0
}

func (c *City) reach() {
	for k, g := range t.Goals {
		if slices.Contains(c.Done, k) || c.far(g.ID) < g.Need {
			continue
		}
		c.Done = append(c.Done, k)
		for _, p := range g.Gift {
			c.Goods[p.Good] += p.N
		}
	}
}

// pause lets the people of a work stop, or go on.
func (c *City) pause(i *item) bool {
	if i == nil || i.Left > 0 {
		return false
	}
	if _, gives := c.recipe(i); len(gives) == 0 && len(i.row().Uses) == 0 {
		return false
	}
	i.Rest = !i.Rest
	return true
}
