package city

import (
	"math"
	"slices"
)

// Borders, laws, the weekly trouble, what the Game of Life proposes, mischief, the market day, the council and the guests:
// page/polis.js, mischief.js, fair.js, council.js, guests.js and deeds.js.

const week = 7

// hour is called once an hour of the city.
func (c *City) hour() {
	c.mischief()
	c.hear()
	c.look()
	c.trade()
	if c.Minutes%Day != dawn {
		return
	}
	c.morning()
	c.weekly()
	c.gather()
	c.arrive()
	c.propose()
}

// ---------- mischief ----------

const (
	messStall = iota
	messFish
	messStreet
)

var messHours = [3]int{5, 3, 4}

func (c *City) chance() int {
	if c.Best < 1 || c.Calm > c.Minutes {
		return 0
	}
	folk, order := c.people(), 0
	if c.stands(well) && c.count(well)*60 >= folk {
		order++
	}
	if c.stands(moot) {
		order++
	}
	n := min(6, 1+folk/45) * 20 * (3 - order)
	if c.gift("dog") {
		return n / 6
	}
	return n / 3
}

func (c *City) deed(k int) { c.Deeds[k] = min(9999, c.Deeds[k]+1) }

// What somebody does is counted for the roles.
const (
	deedSwap = iota
	deedCaught
	deedPlayed
	deedJudged
	deedHands
	deedsAll
)

func (c *City) mischief() {
	if c.Mess >= 0 {
		if c.Minutes < c.MessUntil {
			return
		}
		g, n := [3]good{fish, flax, amber}[c.dice("gift", c.Minutes, 3)], 4.0
		if g == amber {
			n = 1
		}
		c.Mess, c.MessUntil, c.MessFish = -1, 0, 0
		c.deed(deedPlayed)
		c.store(g, n, c.room())
		return
	}
	var can []int
	for k := range messHours {
		if k != c.Prank && (k != messFish || c.Goods[fish] >= 3) && (k != messStreet || slices.ContainsFunc(c.Items, func(i *item) bool { return i.Cart })) {
			can = append(can, k)
		}
	}
	if hour := c.Minutes % Day / 60; hour < 8 || hour >= 20 || c.dice("prank", c.Minutes, 1000) >= c.chance() {
		return
	}
	kind := messStall // without fish and carts only the stall is left, even twice in a row
	if len(can) > 0 {
		kind = can[c.dice("which", c.Minutes, len(can))]
	}
	c.Mess, c.Prank, c.MessUntil, c.MessFish = kind, kind, c.Minutes+messHours[kind]*60, 0
	if kind == messFish {
		c.Goods[fish] -= 3
		c.MessFish = 3
	}
}

// calm ends mischief: by the player's own dog, or by a cat that lets go of the fish.
func (c *City) calm(caught bool) bool {
	if c.Mess < 0 || caught && c.Mess != messFish {
		return false
	}
	back := c.MessFish
	if !caught {
		back = min(2, back)
	} else {
		c.deed(deedCaught)
	}
	c.store(fish, float64(back), c.room())
	c.Mess, c.MessUntil, c.MessFish, c.Calm = -1, 0, 0, c.Minutes+Day
	return true
}

// ---------- the law and its deeds ----------

func (c *City) decree(law int) bool {
	stays := 14
	if c.lawIs("mixed") {
		stays = 7
	}
	if law < 0 || law >= len(t.Laws) || c.Best < 1 || c.Law == law || c.Law >= 0 && c.Changed+stays-c.today() > 0 {
		return false
	}
	c.Law, c.Changed = law, c.today()
	return true
}

// lasting is the deed whose days are not over yet, or -1.
func (c *City) lasting() int {
	if c.LawDeed >= 0 && c.LawDeedUntil > c.Minutes {
		return c.LawDeed
	}
	return -1
}

func (c *City) doDeed() bool {
	at := slices.IndexFunc(t.Deeds, func(d struct {
		ID    string
		Felt  float64
		Works float64
		Lasts int
	}) bool {
		return c.lawIs(d.ID)
	})
	if at < 0 || c.LawDeed >= 0 && c.LawDeedDay+t.Deed-c.today() > 0 {
		return false
	}
	switch t.Deeds[at].ID {
	case "stoic":
		if c.Goods[grain] < t.Bread {
			return false
		}
		c.Goods[grain] -= t.Bread
	case "cynic":
		if c.Party > 0 {
			return false
		}
		c.Party = Day
		if c.gift("goat") {
			c.Party += Day
		}
	}
	c.LawDeed, c.LawDeedDay, c.LawDeedUntil = at, c.today(), c.Minutes+t.Deeds[at].Lasts
	return true
}

// ---------- the borders ----------

func (c *City) gate(i *item) bool {
	if i == nil || i.Kind != tower || i.Left > 0 {
		return false
	}
	i.Shut = !i.Shut
	c.changed()
	return true
}

// open is where somebody gets to on foot from the edges of the land. Wolves stop at spikes too, people only at walls and
// closed towers.
func (c *City) open(wolves bool) *[Side * Side]bool {
	var seen [Side * Side]bool
	var todo []spot
	step := func(x, y int) {
		if !inside(x, y) || seen[y*Side+x] || c.ground.Kind[y*Side+x] == Water {
			return
		}
		if i := c.what(x, y); i != nil && i.Left == 0 && !c.Worn && (i.Kind == wall || i.Kind == spikes && wolves || i.Kind == tower && i.Shut) {
			return
		}
		seen[y*Side+x] = true
		todo = append(todo, spot{x, y})
	}
	for k := range Side {
		step(k, 0)
		step(0, k)
		step(k, Side-1)
		step(Side-1, k)
	}
	for len(todo) > 0 {
		at := todo[len(todo)-1]
		todo = todo[:len(todo)-1]
		step(at.X+1, at.Y)
		step(at.X, at.Y+1)
		step(at.X-1, at.Y)
		step(at.X, at.Y-1)
	}
	return &seen
}

func (i *item) any(is func(at int) bool) bool {
	w := i.row().Wide
	for v := range w {
		for u := range w {
			if is((i.Y+v)*Side + i.X + u) {
				return true
			}
		}
	}
	return false
}

// leads says if a road goes from the market square to the edge of the land or to a landing place. free leaves out toll places.
func (c *City) leads(free bool) bool {
	roads, m := &c.network().roads, c.theMarket()
	var seen [Side * Side]bool
	todo := beside(market, m.X, m.Y)
	for len(todo) > 0 {
		at := todo[len(todo)-1]
		todo = todo[:len(todo)-1]
		i := c.what(at.X, at.Y)
		if i != nil && i.Kind == quay && i.Left == 0 {
			return true
		}
		if !inside(at.X, at.Y) || !roads[at.Y*Side+at.X] || seen[at.Y*Side+at.X] || free && i.Kind == toll {
			continue
		}
		if at.X == 0 || at.Y == 0 || at.X == Side-1 || at.Y == Side-1 {
			return true
		}
		seen[at.Y*Side+at.X] = true
		todo = append(todo, spot{at.X + 1, at.Y}, spot{at.X, at.Y + 1}, spot{at.X - 1, at.Y}, spot{at.X, at.Y - 1})
	}
	return false
}

func (c *City) morning() {
	var keep, mend [goodsAll]float64
	shut := false
	for _, i := range c.Items {
		if i.Left > 0 {
			continue
		}
		k := i.row()
		shut = shut || i.Shut
		for _, p := range k.Keep {
			keep[p.Good] += p.N
		}
		if c.Best == 0 || i.Rest || i.Kind == market || k.Line || k.gate || i.Kind == well || i.Kind == orchard || i.Kind == shrine || i.Kind == temple {
			continue
		}
		list := t.Repairs.Work
		if i.Kind == home {
			list = t.Repairs.Home
		}
		for _, p := range list {
			mend[p.Good] += p.N
		}
	}
	way := c.leads(false)
	take := func(all [goodsAll]float64, spare float64) bool {
		for g, n := range all {
			if n > 0 && c.Goods[g] < n+spare {
				return false
			}
		}
		for g, n := range all {
			c.Goods[g] -= n
		}
		return true
	}
	c.Worn = !take(keep, 0)
	c.Shabby = !take(mend, t.Repairs.Spare)
	switch {
	case way && c.Best > 0:
		c.Shut = 0
		n := t.Tolls[0]
		if !c.leads(true) {
			n = t.Tolls[c.Toll]
		}
		groups := math.Ceil(x(float64(1+c.Best), n.Come))
		if n.Good != nil {
			c.store(*n.Good, x(groups, n.N), c.room())
		} else {
			c.store(good(c.dice("gift", c.today(), 6)), x(groups, 3), c.room())
		}
	case shut && !way:
		if c.Shut++; c.Shut >= 3 {
			c.grieve(c.homes(), t.Weighs.Gate)
		}
	default:
		c.Shut = 0
	}
}

// ---------- one announced trouble a week ----------

// grieve is a bad day for some homes. It weighs on them for a while, less from hour to hour.
func (c *City) grieve(homes []*item, much float64) {
	sad := round(x(much, c.law().Endure))
	for _, h := range homes {
		h.Mood = max(0, h.Mood-x(max(0, sad-h.Sad), t.Weighs.AtOnce))
		h.Sad = max(h.Sad, sad)
	}
}

func (c *City) without(all []*item) (dry []*item) {
	for _, i := range all {
		if !slices.ContainsFunc(c.Items, func(w *item) bool {
			return w.Kind == well && w.Left == 0 && max(w.X-i.X, i.X-w.X, w.Y-i.Y, i.Y-w.Y) <= 14
		}) {
			dry = append(dry, i)
		}
	}
	return dry
}

func (c *City) fields() (all []*item) {
	for _, i := range c.Items {
		if i.row().field && i.Left == 0 {
			all = append(all, i)
		}
	}
	return all
}

// wet is what high water reaches. dikes says if they hold it.
func (c *City) wet(dikes bool) (all []*item) {
	var far [Side * Side]int
	var todo []int
	for at := range far {
		far[at] = 99
		if c.ground.Kind[at] == Water {
			far[at] = 0
			todo = append(todo, at)
		}
	}
	for k := 0; k < len(todo); k++ {
		at := todo[k]
		if far[at] >= 40 {
			continue
		}
		px, py := at%Side, at/Side
		for _, n := range [4]spot{{px + 1, py}, {px, py + 1}, {px - 1, py}, {px, py - 1}} {
			to := n.Y*Side + n.X
			if !inside(n.X, n.Y) || far[to] < 99 || c.ground.Height[to] > 2 {
				continue
			}
			if i := c.what(n.X, n.Y); dikes && i != nil && i.Left == 0 && (i.Kind == dike || i.Kind == wall || i.Kind == tower && i.Shut) {
				continue
			}
			far[to] = far[at] + 1
			todo = append(todo, to)
		}
	}
	most := min(20, 10+2*c.Tides)
	for _, i := range c.Items {
		if i.Left == 0 && !i.row().under && i.any(func(at int) bool { return far[at] <= most }) {
			all = append(all, i)
		}
	}
	return all
}

const (
	troubleWater = iota
	troubleWolves
	troubleRaiders
	troubleDrought
	troubleQuarrel
	troublesAll
)

func (c *City) choose() int {
	var all, other []int
	for k := range troublesAll {
		switch k {
		case troubleWater:
			if !slices.ContainsFunc(c.Items, func(i *item) bool {
				return i.Left == 0 && (i.row().ID == "fishery" || i.Kind == quay || i.row().ID == "amber")
			}) && len(c.wet(false)) == 0 {
				continue
			}
		case troubleWolves:
			if c.gift("tiger") {
				continue
			}
		case troubleRaiders:
			if c.Best == 0 {
				continue
			}
		case troubleDrought:
			if len(c.fields()) == 0 || c.gift("dragon") {
				continue
			}
		}
		all = append(all, k)
		if k != c.Last {
			other = append(other, k)
		}
	}
	if len(other) == 0 {
		other = all
	}
	return other[c.dice("week", c.today(), len(other))]
}

func (c *City) weekly() {
	now := c.today()
	switch {
	case c.Trouble != nil && now >= c.Trouble.Day:
		kind, yields := c.Trouble.Kind, c.Trouble.Yield
		c.Trouble, c.Last = nil, kind
		c.come(kind, yields)
		if kind == troubleWater {
			c.Tides++
			c.Flood = c.Minutes + Day/2
		}
	case c.Trouble == nil && now%week == 5 && len(c.homes()) > 0:
		c.Trouble = &trouble{Kind: c.choose(), Day: now + 1}
	}
}

func pause(items []*item, minutes int) {
	for _, i := range items {
		i.Hurt = max(i.Hurt, minutes)
	}
}

// come lets a trouble happen. Somebody who prepared for it is proud for a day under the law of the full store.
func (c *City) come(kind int, yields bool) {
	met := func() {
		if c.lawIs("stoic") {
			c.Proud = c.Minutes + Day
		}
	}
	switch kind {
	case troubleWater:
		low, saved := c.wet(true), len(c.wet(false)) > 0
		if len(low) == 0 {
			if saved {
				c.Dry = 1
				met()
			}
			return
		}
		var homes, rest []*item
		for _, i := range low {
			if i.Kind == home {
				homes = append(homes, i)
			} else if len(i.row().Gives) > 0 {
				rest = append(rest, i)
			}
		}
		if yields {
			pause(rest, Day/2)
			c.store(amber, float64(4+min(8, len(rest)*2)), c.room())
			return
		}
		pause(rest, Day)
		c.grieve(homes, t.Weighs.Water)
	case troubleWolves:
		seen := c.open(true)
		homes := slices.DeleteFunc(c.homes(), func(h *item) bool { return !h.any(func(at int) bool { return seen[at] }) })
		if len(homes) == 0 {
			met()
			return
		}
		if yields {
			g := grain
			if c.Goods[fish] >= 20 {
				g = fish
			}
			if c.Goods[meat] >= 20 {
				g = meat
			}
			c.Goods[g] = max(0, c.Goods[g]-20)
			return
		}
		c.grieve(homes, t.Weighs.Wolves)
	case troubleRaiders:
		seen := c.open(false)
		if !c.theMarket().any(func(at int) bool { return seen[at] }) || slices.ContainsFunc(c.Band, func(u unit) bool { return u.Rest == 0 && t.Units[u.Kind].ID == "guards" }) {
			met()
			return
		}
		most := make([]good, goodsAll)
		for g := range most {
			most[g] = good(g)
		}
		slices.SortStableFunc(most, func(a, b good) int {
			switch {
			case c.Goods[a] > c.Goods[b]:
				return -1
			case c.Goods[a] < c.Goods[b]:
				return 1
			}
			return 0
		})
		if yields {
			c.Goods[most[0]] = max(0, c.Goods[most[0]]-15)
			return
		}
		for _, g := range most[:3] {
			c.Goods[g] -= min(t.Weighs.Most, math.Floor(x(c.Goods[g], t.Weighs.Part)))
		}
		c.grieve(c.homes(), t.Weighs.Raiders)
	case troubleDrought:
		dry := c.without(c.fields())
		if len(dry) == 0 {
			met()
		} else if yields {
			c.grieve(c.homes(), t.Weighs.Drought)
		} else {
			pause(dry, Day)
		}
	case troubleQuarrel:
		dry := c.without(c.homes())
		if c.stands(moot) || len(dry) == 0 {
			met()
		} else if yields && c.Goods[beer] >= 10 {
			c.Goods[beer] -= 10
		} else {
			c.grieve(dry, t.Weighs.Quarrel)
		}
	}
}

// ---------- what the Game of Life proposes ----------

func touches(ax, ay, bx, by int) bool { return max(ax-bx, bx-ax, ay-by, by-ay) <= 3 }

// places are where a home would touch exactly so many homes and have a road close by.
func (c *City) places(wanted int, but *item) (out []spot) {
	var homes []*item
	for _, i := range c.Items {
		if i.Kind == home && i != but {
			homes = append(homes, i)
		}
	}
	seen := map[spot]bool{}
	for _, h := range homes {
		for v := -3; v <= 3; v++ {
			for u := -3; u <= 3; u++ {
				at := spot{h.X + u, h.Y + v}
				if max(u, -u, v, -v) != 3 || seen[at] {
					continue
				}
				seen[at] = true
				n := 0
				for _, o := range homes {
					if touches(o.X, o.Y, at.X, at.Y) {
						n++
					}
				}
				if n == wanted && c.mayBuild(home, at.X, at.Y, true) && c.supply(at.X, at.Y) == byRoad {
					out = append(out, at)
				}
			}
		}
	}
	slices.SortFunc(out, func(a, b spot) int { return (a.Y-b.Y)*Side + a.X - b.X })
	return out
}

// propose looks at dawn: where three homes meet a free place, a new one wants to be born. A lonely or crowded family wants to move.
func (c *City) propose() {
	c.Asks = nil
	if c.today() < 2 {
		return
	}
	if born := c.places(3, nil); len(born) > 0 {
		at := born[c.dice("born", c.today(), len(born))]
		c.Asks = append(c.Asks, ask{X: at.X, Y: at.Y})
	}
	sad := slices.DeleteFunc(c.homes(), func(h *item) bool { return c.doing(h) == thrives })
	if len(sad) == 0 {
		return
	}
	h := sad[c.dice("sad", c.today(), len(sad))]
	to := slices.DeleteFunc(append(c.places(2, h), c.places(3, h)...), func(at spot) bool {
		return slices.ContainsFunc(c.Asks, func(a ask) bool { return touches(a.X, a.Y, at.X, at.Y) })
	})
	if len(to) > 0 {
		at := to[c.dice("move", c.today(), len(to))]
		c.Asks = append(c.Asks, ask{Move: true, X: at.X, Y: at.Y, Home: h.ID})
	}
}

func (c *City) answer(k int, yes bool) bool {
	if k < 0 || k >= len(c.Asks) {
		return false
	}
	a := c.Asks[k]
	h := -1
	if a.Move {
		h = slices.IndexFunc(c.Items, func(i *item) bool { return i.ID == a.Home && i.Kind == home })
	}
	if yes && (!a.Move || h >= 0) { // a family that is gone moves nowhere
		if !c.build(home, a.X, a.Y, true) {
			return false
		}
		if h >= 0 { // the same family in another place
			c.Items = c.Items[:len(c.Items)-1]
			c.Items[h].X, c.Items[h].Y = a.X, a.Y
			c.changed()
		}
	}
	c.Asks = slices.Delete(slices.Clone(c.Asks), k, k+1)
	return true
}

// ---------- the market day ----------

func (c *City) trade() {
	surplus := max(0, math.Floor(c.Goods[grain]-x(c.room(), t.Fair.Keep)))
	if c.FairUntil > 0 {
		c.Goods[grain] -= surplus
		c.FairTook += surplus
		if c.Minutes >= c.FairUntil {
			c.FairUntil = 0
			c.FairHeld++
		}
		return
	}
	day := c.today() % week
	if c.Best == 0 || day != t.Fair.Day && (day != t.Fair.Again || c.Goods[grain] < x(c.room(), t.Fair.Full)) || c.Minutes%Day != dawn || surplus < t.Fair.Least {
		return
	}
	c.FairBegun, c.FairTook, c.FairUntil = true, 0, c.Minutes+t.Fair.Lasts
}

// ---------- the council ----------

func (c *City) painted() int { return c.happy(func(h *item) bool { return c.doing(h) == thrives }) }

func (c *City) merry() bool {
	all, glad := c.homes(), 0
	for _, h := range all {
		if h.Mood > 50 {
			glad++
		}
	}
	return float64(glad) >= x(float64(len(all)), 0.9)
}

// can says if a city is ready for a wish and does not have it already.
func (c *City) can(id string) bool {
	switch id {
	case "bread":
		return c.knows("oven")
	case "bridge":
		return c.knows("saw")
	case "tools":
		return c.knows("smith")
	case "winter":
		return c.stands(smokehouse)
	case "calm":
		return !c.merry()
	case "busy":
		return c.idle() > 0.1
	case "masks":
		return c.stands(masks) && c.stands(smokehouse)
	case "cakes":
		return c.knows("graft")
	case "feast":
		return c.knows("games") && c.Party == 0
	case "painted":
		return c.Party == 0
	case "trip":
		return c.knows("watch")
	case "wells", "lights", "trees":
		return true
	}
	panic("city: nobody knows the wish " + id)
}

func (c *City) base(id string) int {
	switch id {
	case "wells":
		return c.count(well)
	case "trees":
		return c.count(orchard)
	case "painted":
		return c.painted()
	case "trip":
		return c.Trips
	}
	return 0
}

func (c *City) holdsWish(id string, base int) bool {
	switch id {
	case "wells":
		return c.count(well) >= base+2
	case "calm":
		return c.merry()
	case "busy":
		return c.idle() <= 0.1
	case "trees":
		return c.count(orchard) >= base+3
	case "painted":
		return c.painted() > base
	case "trip":
		return c.Trips > base && c.Trip == nil
	}
	panic("city: nobody can hold the wish " + id)
}

// asked is what a wish asks for in this city now, for a larger city more.
func (c *City) asked(id int) (goods []part) {
	more := max(1, float64(c.people())/180)
	for _, p := range t.Wanted[id].Gives {
		goods = append(goods, part{p.Good, x(round(x(p.N, more)/5), 5)})
	}
	return goods
}

func (c *City) pickWish(id int) bool {
	if c.Council == nil {
		return false
	}
	if id < 0 {
		c.Council.Pick = nil
		return true
	}
	if !slices.Contains(c.Council.Offer, id) {
		return false
	}
	c.Council.Pick = &pick{ID: id, Base: c.base(t.Wanted[id].ID)}
	return true
}

func (c *City) fulfilled() {
	c.Council.Won = append(c.Council.Won, won{c.Council.Pick.ID, c.today()})
	c.Council.Pick, c.Council.Offer = nil, nil
}

func (c *City) give() bool {
	if c.Council == nil || c.Council.Pick == nil || len(t.Wanted[c.Council.Pick.ID].Gives) == 0 || c.Council.Pick.Next > c.Minutes {
		return false
	}
	p := c.Council.Pick
	goods := c.asked(p.ID)
	if !c.pays(goods) {
		return false
	}
	c.pay(goods)
	p.Sent++
	p.Next = c.Minutes + t.Loads.Every
	if p.Sent >= t.Loads.Of {
		c.fulfilled()
	}
	return true
}

// look sees every hour whether a wish came true.
func (c *City) look() {
	if c.Council == nil || c.Council.Pick == nil {
		return
	}
	p := c.Council.Pick
	w := &t.Wanted[p.ID]
	switch {
	case w.Party:
		if c.Party > 0 {
			p.Run++
		}
		if p.Run >= w.Days*23 { // hours that they danced
			c.fulfilled()
		}
	case w.Days > 0:
		if c.Minutes%Day == Day/2 {
			if c.holdsWish(w.ID, p.Base) {
				p.Run++
			} else if !w.All {
				p.Run = 0
			}
		}
		if p.Run >= w.Days {
			c.fulfilled()
		}
	}
}

// gather lets the council meet every morning. It names three wishes: one that the elder likes, one that the fool likes, and one more.
func (c *City) gather() {
	if c.Best < 3 {
		return
	}
	if c.Council == nil {
		c.Council = &council{Day: c.today()}
	}
	k := c.Council
	if k.Pick != nil || (len(k.Offer) > 0 || len(k.Won) > 0) && c.today() < k.Day+t.Wishes {
		return
	}
	k.Day, k.Offer = c.today(), nil
	late := k.Won[max(0, len(k.Won)-2):]
	var can []int
	for id := range t.Wanted {
		if !slices.ContainsFunc(late, func(w won) bool { return w.ID == id }) && c.can(t.Wanted[id].ID) {
			can = append(can, id)
		}
	}
	take := func(why string, fits func(int) bool) {
		if list := slices.DeleteFunc(slices.Clone(can), func(id int) bool { return !fits(id) }); len(list) > 0 {
			k.Offer = append(k.Offer, list[c.dice(why, k.Day, len(list))])
		}
	}
	take("elder", func(id int) bool { return t.Wanted[id].Side == "stoic" })
	take("fool", func(id int) bool { return t.Wanted[id].Side == "cynic" })
	take("third", func(id int) bool { return !slices.Contains(k.Offer, id) })
}

// ---------- the twelve guests ----------

const year = 28 // days: four seasons of seven

// Animal is the number of an animal of the zodiac, or -1.
func Animal(id string) int {
	return slices.IndexFunc(t.Animals, func(a struct{ ID, At string }) bool { return a.ID == id })
}

// gift says if the gift of an animal counts now: in its year, and always for who plays as it.
func (c *City) gift(animal string) bool {
	return c.Spirit >= 0 && t.Animals[c.Spirit].ID == animal || c.Best >= 2 && t.Animals[(c.today()-1)/year%len(t.Animals)].ID == animal
}

func (c *City) arrive() {
	if c.Best < 2 {
		return
	}
	if c.GuestsNext == 0 {
		c.GuestsNext = c.today()
	}
	if c.today() < c.GuestsNext {
		return
	}
	for a := range t.Animals {
		if !slices.Contains(c.Guests, a) && c.likes(a) {
			c.Guests = append(c.Guests, a)
			c.GuestsNext = c.today() + 2
			return
		}
	}
}

// likes says if there is a free place close to the building that an animal likes. The dragon and the rooster need none.
func (c *City) likes(animal int) bool {
	id, kind := t.Animals[animal].ID, kindOf(t.Animals[animal].At)
	var homes []*item
	for _, i := range c.Items {
		if i.Kind == kind && i.Left == 0 && len(homes) < 40 {
			homes = append(homes, i)
		}
	}
	if id == "dragon" || id == "rooster" {
		return len(homes) > 0
	}
	// The page first looks for a place that no house hides. Any place that it finds then is found without that as well.
	w := t.Kinds[kind].Wide
	for _, i := range homes {
		for r := 1; r <= 4; r++ {
			for v := w + r; v >= -r-2; v-- {
				for u := w + r; u >= -r-2; u-- {
					if max(-u-2, -v-2, u-w, v-w) == r-1 && c.clearing(i.X+u, i.Y+v, id == "tiger" && r < 4) {
						return true
					}
				}
			}
		}
	}
	return false
}

func (c *City) clearing(ax, ay int, woods bool) bool {
	if !inside(ax+1, ay+1) || woods && c.ground.Kind[(ay+1)*Side+ax+1] != Woods {
		return false
	}
	h := c.ground.Height[(ay+1)*Side+ax+1]
	for b := range 3 {
		for a := range 3 {
			if !inside(ax+a, ay+b) || c.ground.Kind[(ay+b)*Side+ax+a] == Water || c.what(ax+a, ay+b) != nil || c.ground.Height[(ay+b)*Side+ax+a] != h {
				return false
			}
		}
	}
	return true
}
