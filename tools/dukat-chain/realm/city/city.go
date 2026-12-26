package city

import (
	"math"
	"slices"
	"strconv"
)

const (
	// Side is how many plots a city is wide. One plot is one square of the big world.
	Side = 96
	// Tick is how many minutes the rules work out at once, and Day a day of the city.
	Tick = 5
	Day  = 1440
	dawn = 360

	angry = 20       // below this the people of a home stop working
	helps = 3 * 1440 // minutes of work until an animal comes to help
	cart  = 12.0
	sack  = 6.0
)

// The kinds of ground.
const (
	Water byte = iota
	Beach
	Grass
	Soil
	Slope
	Woods
	Rock
	Ore
)

// GroundNames are the page's words for them, and GroundLetters how they are sent to the page.
var GroundNames = [...]string{"sea", "beach", "grass", "soil", "slope", "forest", "rock", "iron"}

const GroundLetters = "wbgslfri"

// Ground is what a city stands on. It never changes.
type Ground struct {
	Kind, Height [Side * Side]byte
	// gives is how much more a work wins here than elsewhere, for each good. Zero means as everywhere.
	gives [goodsAll]float64
}

type spot struct{ X, Y int }

type under struct{ X, Y, Kind int }

type item struct {
	ID, Kind, X, Y int
	Left           float64 // minutes until it is finished
	Mood, Sad      float64
	People         int
	Paid           int // parts of the temple
	Pile           float64
	Stock          [3]part // what a maker has to work with. N is 0 where there is nothing
	Used, Leg      int
	Hurt           int
	Cart, Beast    bool
	Open, Shut     bool
	Rest           bool // the player has told them to stop
	Bakes          bool
	Over           []under
}

func (i *item) row() *kindRow { return &t.Kinds[i.Kind] }

func (i *item) stock(g good) float64 {
	for _, s := range i.Stock {
		if s.Good == g && s.N != 0 {
			return s.N
		}
	}
	return 0
}

func (i *item) put(g good, n float64) {
	for k := range i.Stock {
		if i.Stock[k].N != 0 && i.Stock[k].Good == g {
			i.Stock[k].N = n
			return
		}
	}
	if n == 0 {
		return
	}
	for k := range i.Stock {
		if i.Stock[k].N == 0 {
			i.Stock[k] = part{g, n}
			return
		}
	}
	panic("city: a work with too many goods") // no recipe has more than three
}

type walker struct {
	From       int
	Trail      []spot
	Ahead      []spot
	Wait       float64
	Cart, Back bool
	Load       []part
}

type unit struct{ Kind, Rest int }

type company struct {
	Goal                                    int
	Units                                   []int
	Order                                   int
	Food, Packed                            float64
	Quick, Back, There, Lately, Slow, Tired bool
	At, Step, Clock, Hurt, Gone             int
	Load                                    []part
}

type tale struct {
	Goal, Hurt, Gone, Since int
	There                   bool
	Units                   []int
	Load                    []part
}

type longing struct {
	ID, At   int
	Promised bool
}

type word struct {
	ID          string
	At          int
	Wish, Other int // -1 for none
	Said        string
}

type person struct {
	ID, Home, Kept, Away, Sails, Turn int
	Heart                             float64
	Wish                              *longing
	Had                               []int
	Glad                              int // the wish that came true, or -1
	Past                              []string
	Now                               *word
}

type ask struct {
	Move       bool
	X, Y, Home int
}

type trouble struct {
	Kind, Day int
	Yield     bool
}

type pick struct {
	ID, Base, Run, Sent, Next int
}

type won struct{ ID, Day int }

type council struct {
	Day   int
	Offer []int
	Pick  *pick
	Won   []won
}

// City is a city as the chain keeps it. The page keeps the same and, besides, what is only there to be read.
type City struct {
	Minutes, Best, Party, Next int
	Goods                      [goodsAll]float64
	Items                      []*item
	Walkers                    []*walker
	Done                       []int // goals
	SwapDay                    int
	Swapped                    []int
	Known                      []int
	StudyID, StudyLeft         int // -1 for none
	Band                       []unit
	DrillKind, DrillLeft       int // -1 for none
	Trips                      int
	Trip                       *company
	Tale                       *tale
	Went                       []int // for each place the day of the last visit

	// What the page keeps in polis.
	Seed                              uint32
	Law, Changed, Toll, Shut          int
	Worn, Shabby                      bool
	Dry, Flood, Tides, Proud          int
	Trouble                           *trouble
	Last                              int // the last trouble, or -1
	Asks                              []ask
	Mess, MessUntil, MessFish, Prank  int // -1 for none
	Calm                              int
	FairBegun                         bool
	FairHeld, FairUntil               int
	FairTook                          float64
	Deeds                             [deedsAll]int
	Role, Court                       int
	Case                              *[3]int
	LawDeed, LawDeedDay, LawDeedUntil int
	Guests                            []int
	GuestsNext                        int // 0 before the first
	Council                           *council
	Spirit                            int  // the animal of the player, or -1. Its gift counts in every year
	Own                               bool // it is the animal of the player's own year, so homes are a little more content
	Turn                              *Turn

	// What it keeps in folk.
	FolkSeed            uint32
	FolkNext, FolkCount int
	Folk                []*person
	Ties                [10][10]int
	Due                 int // whose turn it is, or -1

	ground *Ground
	on     []*item // what stands on each plot
	net    *network
	ways   map[int]*path
	spend  func(uint64)
}

// Turn is what a block has drawn for a city: the number for its luck and its owner's animal from a later midnight on. Until
// then the ones before it count, so a page that plays on while a block takes a building in comes to the same city.
type Turn struct {
	At     int // in minutes of the city
	Seed   uint32
	Spirit int
	Own    bool
}

// Ahead is how long before its turn a number is drawn, at least.
const Ahead = 3 * Day

// Draw gives the city a number for its next turn. While one waits already, another changes nothing, so nobody can save again
// and again until a number suits.
func (c *City) Draw(seed uint32, animal int, own bool) {
	if c.Turn == nil {
		c.Turn = &Turn{At: (c.Minutes + Ahead + Day - 1) / Day * Day, Seed: seed, Spirit: animal, Own: own}
	}
}

// turn lets the new number count once its time has come.
func (c *City) turn() {
	if n := c.Turn; n != nil && c.Minutes >= n.At {
		c.Seed, c.Spirit, c.Own, c.Turn = n.Seed, n.Spirit, n.Own, nil
	}
}

// Fresh is a new camp: a market square, three homes and what the boat brought.
func Fresh(ground *Ground, seed uint32) *City {
	c := &City{Minutes: 480, Next: 1, SwapDay: 1, StudyID: -1, DrillKind: -1, Law: -1, Toll: 1, Last: -1, Mess: -1, Prank: -1, Role: -1, LawDeed: -1, Spirit: -1, Due: -1,
		Went: make([]int, len(t.Places)), FolkSeed: seed, FolkNext: 540, Seed: roll(strconv.FormatUint(uint64(seed), 10), "polis"), ground: ground}
	c.Goods = spread(t.Ship)
	c.add(&item{Kind: market, X: 44, Y: 44})
	for _, at := range [3]spot{{51, 41}, {54, 41}, {51, 44}} {
		c.add(&item{Kind: home, X: at.X, Y: at.Y, Mood: 55, People: 4})
	}
	for y := 41; y < 55; y++ {
		c.add(&item{Kind: road, X: 50, Y: y})
	}
	return c
}

func (c *City) add(i *item) {
	i.ID = c.Next
	c.Next++
	c.Items = append(c.Items, i)
	c.changed()
}

// changed forgets what was worked out about roads and places, because something was built, finished, opened or taken away.
func (c *City) changed() { c.on, c.net, c.ways = nil, nil, nil }

// ---------- chance, from the city alone ----------

func join(of []string, step func(byte)) {
	for i, s := range of {
		if i > 0 {
			step('|')
		}
		for k := range len(s) {
			step(s[k])
		}
	}
}

// roll is hash in page/polis.js. All words are plain letters.
func roll(of ...string) uint32 {
	h := uint32(0x811C9DC5)
	join(of, func(b byte) { h = (h ^ uint32(b)) * 0x01000193 })
	h ^= h >> 15
	h *= 0x85EBCA77
	return h ^ h>>13
}

// luck is chance in page/today.js.
func luck(of ...string) uint32 {
	h := uint32(2166136261)
	join(of, func(b byte) { h = (h ^ uint32(b)) * 16777619 })
	h = (h ^ h>>15) * 0x2C1B3C6D
	h = (h ^ h>>12) * 0x297A2D39
	return h ^ h>>15
}

func str(n int) string { return strconv.Itoa(n) }

func (c *City) seed() string { return strconv.FormatUint(uint64(c.Seed), 10) }

// dice is a number below n for something that this city meets at a time.
func (c *City) dice(what string, when, n int) int {
	return int(roll(c.seed(), what, str(when)) % uint32(n))
}

// ---------- where things stand ----------

func inside(x, y int) bool { return x >= 0 && y >= 0 && x < Side && y < Side }

func (c *City) plan() []*item {
	if c.on == nil {
		c.on = make([]*item, Side*Side)
		for _, i := range c.Items {
			w := i.row().Wide
			for v := range w {
				for u := range w {
					if inside(i.X+u, i.Y+v) && c.on[(i.Y+v)*Side+i.X+u] == nil {
						c.on[(i.Y+v)*Side+i.X+u] = i
					}
				}
			}
		}
	}
	return c.on
}

func (c *City) what(x, y int) *item {
	if !inside(x, y) {
		return nil
	}
	return c.plan()[y*Side+x]
}

// near says if at most far plots lie between a building of one kind and a block of w by w plots.
func near(wide, ax, ay, x, y, far, w int) bool {
	return x+w >= ax-far && y+w >= ay-far && x <= ax+wide+far && y <= ay+wide+far
}

func (i *item) close(h *item, far int) bool { return near(i.row().Wide, i.X, i.Y, h.X, h.Y, far, 3) }

func (c *City) about(h *item, kind int) (n int) {
	for _, i := range c.Items {
		if i.Kind == kind && i.Left == 0 && i != h && i.close(h, 0) {
			n++
		}
	}
	return n
}

const (
	lone = iota
	thrives
	crowded
)

var homeHolds, homeMood = [3]int{3, 8, 5}, [3]float64{40, 52, 34}

func (c *City) doing(h *item) int {
	n := c.about(h, home)
	if n < 2 {
		n = min(2, n+c.about(h, well))
	}
	switch {
	case n < 2:
		return lone
	case n > 3:
		return crowded
	}
	return thrives
}

func (c *City) holds(h *item) int {
	how := c.doing(h)
	if how == thrives && c.about(h, orchard) > 0 {
		return homeHolds[how] + 2
	}
	return homeHolds[how]
}

func (c *City) people() (n int) {
	for _, i := range c.Items {
		n += i.People
	}
	return n
}

func (c *City) count(kind int) (n int) {
	for _, i := range c.Items {
		if i.Kind == kind && i.Left == 0 {
			n++
		}
	}
	return n
}

func (c *City) stands(kind int) bool { return c.count(kind) > 0 }

func (c *City) homes() (all []*item) {
	for _, i := range c.Items {
		if i.Kind == home && i.Left == 0 && i.People > 0 {
			all = append(all, i)
		}
	}
	return all
}

func (c *City) hands() int {
	few, n := c.people() <= t.Folk.Stay, 0
	for _, i := range c.Items {
		if i.People > 0 && (few || i.Mood >= angry) {
			n += i.People
		}
	}
	return max(0, n-c.missing())
}

func (c *City) needed() (n int) {
	for _, i := range c.Items {
		if i.Left == 0 && !i.Rest && (i.Kind != orchard || c.knows("graft")) {
			n += i.row().Hands
		}
	}
	return n
}

var noLaw = lawRow{Room: 1, Builds: 1, Works: 1, Eats: 1, Endure: 1}

func (c *City) law() *lawRow {
	if c.Law < 0 {
		return &noLaw
	}
	return &t.Laws[c.Law]
}

func (c *City) lawIs(id string) bool { return c.Law >= 0 && t.Laws[c.Law].ID == id }

func round(n float64) float64 { return math.Floor(n + 0.5) }

func (c *City) room() float64 {
	n := x(float64(300+300*c.count(granary)), c.law().Room)
	if c.gift("rat") {
		n = x(n, 1.1)
	}
	return round(n)
}

// store puts goods into the store, as far as there is room. What lies there already stays.
func (c *City) store(g good, n, most float64) {
	c.Goods[g] = max(c.Goods[g], min(most, c.Goods[g]+n))
}

func (c *City) pays(cost []part) bool {
	for _, p := range cost {
		if c.Goods[p.Good] < p.N {
			return false
		}
	}
	return true
}

func (c *City) pay(cost []part) {
	for _, p := range cost {
		c.Goods[p.Good] -= p.N
	}
}

func (c *City) today() int { return c.Minutes/Day + 1 }

// ---------- roads ----------

func beside(kind, ax, ay int) (out []spot) {
	w := t.Kinds[kind].Wide
	for k := range w {
		out = append(out, spot{ax + k, ay - 1}, spot{ax + k, ay + w}, spot{ax - 1, ay + k}, spot{ax + w, ay + k})
	}
	return out
}

func (i *item) paved() bool {
	return i != nil && i.Left == 0 && (i.Kind == road || i.Kind == toll || i.Kind == tower && !i.Shut)
}

type network struct {
	roads [Side * Side]bool
	met   map[int]bool
}

func (c *City) theMarket() *item {
	return c.Items[slices.IndexFunc(c.Items, func(i *item) bool { return i.Kind == market })]
}

// network is the roads that lead to the market square, and everything that touches them.
func (c *City) network() *network {
	if c.net != nil {
		return c.net
	}
	m := c.theMarket()
	n, todo := &network{met: map[int]bool{}}, beside(market, m.X, m.Y)
	for len(todo) > 0 {
		at := todo[len(todo)-1]
		todo = todo[:len(todo)-1]
		i := c.what(at.X, at.Y)
		if i == nil {
			continue
		}
		if !i.paved() {
			n.met[i.ID] = true
			continue
		}
		if n.roads[at.Y*Side+at.X] {
			continue
		}
		n.roads[at.Y*Side+at.X] = true
		todo = append(todo, spot{at.X + 1, at.Y}, spot{at.X, at.Y + 1}, spot{at.X - 1, at.Y}, spot{at.X, at.Y - 1})
	}
	c.net = n
	return n
}

const (
	nothing = iota
	onFoot
	byRoad
)

// supply is how a home gets its things: by road everything, on foot only grain.
func (c *City) supply(hx, hy int) int {
	roads := &c.network().roads
	for v := -4; v < 7; v++ {
		for u := -4; u < 7; u++ {
			if inside(hx+u, hy+v) && roads[(hy+v)*Side+hx+u] {
				return byRoad
			}
		}
	}
	for _, i := range c.Items {
		if (i.Kind == market || i.Kind == granary) && i.Left == 0 && near(i.row().Wide, i.X, i.Y, hx, hy, 12, 3) {
			return onFoot
		}
	}
	return nothing
}

type path struct {
	at      []spot
	minutes int
	cart    bool
}

const climb = 15

// feet is how long a worker needs for a plot of each ground, in thirds of a minute. The sea has no way.
var feet = [...]int{Beach: 20, Grass: 15, Soil: 15, Slope: 20, Woods: 30, Rock: 30, Ore: 30}

const cartFee, roadFee, houseFee = 5, 10, 40

func gap(a, b byte) int {
	if a > b {
		return int(a - b)
	}
	return int(b - a)
}

// way is the quickest way from a work to the market square or a granary: by cart if there is a road all the way, else on
// foot across the land. The order in which plots are looked at decides between ways of the same length, so it is the page's.
func (c *City) way(from *item) *path {
	if p, ok := c.ways[from.ID]; ok {
		return p
	}
	c.work(wayWork)
	if c.ways == nil {
		c.ways = map[int]*path{}
	}
	on := c.plan()
	var goal [Side * Side]bool
	for _, i := range c.Items {
		if i != from && i.Left == 0 && (i.Kind == market || i.Kind == granary) {
			for _, at := range beside(i.Kind, i.X, i.Y) {
				if inside(at.X, at.Y) {
					goal[at.Y*Side+at.X] = true
				}
			}
		}
	}
	search := func(cart bool) *path {
		var cost, back [Side * Side]int32
		for k := range cost {
			cost[k], back[k] = math.MaxInt32, -1
		}
		var rows [][]int32
		add := func(at int, much int32, by int32) {
			if much < cost[at] {
				cost[at], back[at] = much, by
				for len(rows) <= int(much/5) {
					rows = append(rows, nil)
				}
				rows[much/5] = append(rows[much/5], int32(at))
			}
		}
		fee := func(x, y int) int {
			if !inside(x, y) || c.ground.Kind[y*Side+x] == Water {
				return -1
			}
			i := on[y*Side+x]
			switch {
			case cart && i.paved():
				return cartFee
			case cart:
				return -1
			case i == nil:
				return feet[c.ground.Kind[y*Side+x]]
			case i.paved():
				return roadFee
			}
			return houseFee
		}
		for _, at := range beside(from.Kind, from.X, from.Y) {
			if f := fee(at.X, at.Y); f >= 0 {
				add(at.Y*Side+at.X, int32(f), -1)
			}
		}
		for r := 0; r < len(rows); r++ {
			for _, at := range rows[r] {
				if cost[at] != int32(r*5) {
					continue
				}
				if goal[at] {
					p := &path{minutes: (r*5 + 2) / 3, cart: cart}
					for a := at; a >= 0; a = back[a] {
						p.at = append(p.at, spot{int(a) % Side, int(a) / Side})
					}
					slices.Reverse(p.at)
					return p
				}
				px, py := int(at)%Side, int(at)/Side
				for _, n := range [4]spot{{px + 1, py}, {px, py + 1}, {px - 1, py}, {px, py - 1}} {
					if f := fee(n.X, n.Y); f >= 0 {
						if !cart {
							f += climb * gap(c.ground.Height[n.Y*Side+n.X], c.ground.Height[at])
						}
						add(n.Y*Side+n.X, cost[at]+int32(f), at)
					}
				}
			}
		}
		return nil
	}
	p := search(true)
	if p == nil {
		p = search(false)
	}
	c.ways[from.ID] = p
	return p
}

// ---------- building ----------

func (c *City) knows(step string) bool {
	return slices.ContainsFunc(c.Known, func(k int) bool { return t.Steps[k].ID == step })
}

// mayBuild says if something can stand there. free leaves out what it costs.
func (c *City) mayBuild(kind, ax, ay int, free bool) bool {
	k := &t.Kinds[kind]
	if kind == market || k.Stage > c.Best || k.Step != "" && !c.knows(k.Step) || !inside(ax, ay) {
		return false
	}
	right, roads := 0, 0
	for v := range k.Wide {
		for u := range k.Wide {
			if !inside(ax+u, ay+v) {
				return false
			}
			at, i := (ay+v)*Side+ax+u, c.what(ax+u, ay+v)
			g := c.ground.Kind[at]
			if g == Water || g == Woods || c.ground.Height[at] != c.ground.Height[ay*Side+ax] {
				return false
			}
			if i != nil {
				if !k.gate || !i.row().under || i.Left != 0 {
					return false
				}
				if i.Kind == road {
					roads++
				}
			}
			if len(k.On) == 0 || slices.Contains(k.On, GroundNames[g]) {
				right++
			}
		}
	}
	if 2*right < k.Wide*k.Wide || k.gate && roads < 3 {
		return false
	}
	if kind == camp || kind == lodge {
		trees := false
		for v := -2; v < k.Wide+2; v++ {
			for u := -2; u < k.Wide+2; u++ {
				trees = trees || inside(ax+u, ay+v) && c.ground.Kind[(ay+v)*Side+ax+u] == Woods
			}
		}
		if !trees {
			return false
		}
	}
	return free || c.pays(k.Cost)
}

func (c *City) build(kind, ax, ay int, free bool) bool {
	if kind < 0 || kind >= len(t.Kinds) || !c.mayBuild(kind, ax, ay, free) {
		return false
	}
	k := &t.Kinds[kind]
	if !free {
		c.pay(k.Cost)
	}
	made := &item{ID: c.Next, Kind: kind, X: ax, Y: ay, Left: k.Time}
	c.Next++
	if kind == home {
		made.Mood = 55
	}
	if kind == temple {
		made.Paid = 1
	}
	if k.gate { // it takes the place of the road and the wall under it, and gives them back later
		stay := c.Items[:0:0]
		for _, i := range c.Items {
			if i.row().under && i.X >= ax && i.Y >= ay && i.X < ax+k.Wide && i.Y < ay+k.Wide {
				made.Over = append(made.Over, under{i.X, i.Y, i.Kind})
			} else {
				stay = append(stay, i)
			}
		}
		c.Items = stay
	}
	c.Items = append(c.Items, made)
	c.changed()
	return true
}

func (c *City) clear(i *item) bool {
	if i == nil || i.Kind == market {
		return false
	}
	back := 0.5
	if i.Left == i.row().Time || i.Kind == home && c.lawIs("cynic") {
		back = 1
	}
	most := c.room()
	var paid [goodsAll]float64
	costs := [][]part{i.row().Cost}
	if i.Kind == temple {
		costs = t.Temple[:i.Paid]
	}
	for _, cost := range costs {
		for _, p := range cost {
			paid[p.Good] += p.N
		}
	}
	c.Items = slices.DeleteFunc(slices.Clone(c.Items), func(o *item) bool { return o == i })
	for _, o := range i.Over {
		c.add(&item{Kind: o.Kind, X: o.X, Y: o.Y})
	}
	for g, n := range paid {
		if n > 0 {
			c.store(good(g), x(n, back), most)
		}
	}
	c.changed()
	return true
}

// floor is where a part of the temple is finished.
func (i *item) floor() float64 {
	if i.Kind != temple || i.Paid == 0 {
		return 0
	}
	done := float64(i.Paid) / float64(len(t.Temple))
	return x(i.row().Time, 1-done)
}

func (i *item) waits() bool { return i.Kind == temple && i.Left > 0 && i.Left <= i.floor() }

func (c *City) goOn(i *item) bool {
	if i == nil || !i.waits() || !c.pays(t.Temple[i.Paid]) {
		return false
	}
	c.pay(t.Temple[i.Paid])
	i.Paid++
	return true
}

func (c *City) banquet(great bool) (cost []part) {
	barrels := 0.0
	var more []part
	for _, p := range t.Feast {
		if p.Good == beer {
			barrels = p.N
		} else {
			more = append(more, p)
		}
	}
	cost = []part{{beer, x(barrels, max(1, math.Ceil(float64(c.people())/t.FeastFor)))}}
	if great {
		cost = append(cost, more...)
	}
	if c.gift("pig") {
		for k := range cost {
			cost[k].N = round(x(cost[k].N, 0.8))
		}
	}
	return cost
}

func (c *City) feast(great bool) bool {
	cost := c.banquet(great)
	if c.Party > 0 || !c.pays(cost) {
		return false
	}
	c.pay(cost)
	c.Party = Day
	if great {
		c.Party = 3 * Day
	}
	if c.gift("goat") {
		c.Party += Day
	}
	return true
}

// ---------- swaps ----------

func (c *City) port() bool {
	met := c.network().met
	return slices.ContainsFunc(c.Items, func(i *item) bool { return i.Kind == quay && i.Left == 0 && met[i.ID] })
}

func (c *City) swap(k int) bool {
	if k < 0 || k > 5 || !c.port() {
		return false
	}
	offer := func(k, n int) int {
		h := uint32(c.today()*31+k) * 0x9E3779B1
		h ^= h >> 15
		h *= 0x85EBCA77
		return int((h ^ h>>13) % uint32(n))
	}
	var heard []good
	for g := range good(goodsAll) {
		if !slices.ContainsFunc(t.From, func(f struct {
			Good good
			Step string
		}) bool {
			return f.Good == g && !c.knows(f.Step)
		}) {
			heard = append(heard, g)
		}
	}
	give := heard[offer(k, len(heard))]
	rest := slices.DeleteFunc(heard, func(g good) bool { return g == give })
	get := rest[offer(k+50, len(rest))]
	n := max(5, x(round(12/t.Worth[give]), 5))
	m := max(1, math.Floor(x(x(n, t.Worth[give]), 0.8)/t.Worth[get]))

	gone, most := c.Swapped, 3
	if c.SwapDay != c.today() {
		gone = nil
	}
	if c.gift("monkey") {
		most = 4
	}
	if slices.Contains(gone, k) || len(gone) >= most || c.Goods[give] < n || c.Goods[get]+m > c.room() {
		return false
	}
	c.Goods[give] -= n
	c.Goods[get] += m
	c.SwapDay, c.Swapped = c.today(), append(slices.Clone(gone), k)
	return true
}
