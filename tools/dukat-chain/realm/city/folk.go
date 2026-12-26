package city

import (
	"cmp"
	"math"
	"slices"
	"strconv"
)

// The citizens with a name, as in page/folk.js, and the judge's quarrels, as in page/roles.js. On the chain the seed of
// the city always picks what they do. A language model on the player's computer may only find the words.

const (
	pauseFor = 600     // minutes between two decisions in the whole city
	waitFor  = 2 * Day // so long somebody waits for an answer
	packs    = Day / 2 // from saying farewell to the boat
	givesUp  = 8 * Day // before a wish is dropped that nobody promised
	awayFor  = 3 * Day // before somebody thinks of coming back
	best     = 6.0
)

// from is how many people live here when the next one gets a name.
var from = [...]int{10, 18, 28, 40, 55, 72, 92, 115, 140, 170}

func (c *City) folkSeed() string { return strconv.FormatUint(uint64(c.FolkSeed), 10) }

func name(p *person) string { return t.People[p.ID].ID }

func (c *City) lot(p *person, what string, n int) int {
	return int(luck(c.folkSeed(), name(p), str(c.FolkCount), what) % uint32(n))
}

func (c *City) here() (all []*person) {
	for _, p := range c.Folk {
		if p.Away == 0 {
			all = append(all, p)
		}
	}
	return all
}

func (c *City) homeOf(p *person) *item {
	for _, i := range c.Items {
		if i.ID == p.Home && i.Kind == home {
			return i
		}
	}
	return nil
}

func (c *City) tie(a, b *person) int { return c.Ties[min(a.ID, b.ID)][max(a.ID, b.ID)] }

func (c *City) bind(a, b *person, n int) {
	c.Ties[min(a.ID, b.ID)][max(a.ID, b.ID)] = max(-2, min(2, n))
}

func (p *person) warm(by float64) { p.Heart = max(0, min(best, p.Heart+by)) }

func (c *City) cheer(h *item, far int, by float64) {
	for _, i := range c.homes() {
		if i == h || h != nil && i.close(h, far) {
			i.Mood = max(0, min(100, i.Mood+by))
		}
	}
}

func (c *City) clash(a, b *person) bool {
	p := []string{name(a), name(b)}
	slices.Sort(p)
	return luck(c.folkSeed(), "clash", p[0]+","+p[1])%3 == 0
}

func (c *City) free() (all []*item) {
	held := map[int]bool{}
	for _, p := range c.here() {
		held[p.Home] = true
	}
	for _, h := range c.homes() {
		if !held[h.ID] {
			all = append(all, h)
		}
	}
	return all
}

func (c *City) able(wish int) bool {
	switch w := t.Longings[wish]; w.ID {
	case "party", "law":
		return c.Best > 0
	case "space", "company":
		return true
	default:
		return t.Kinds[kindOf(w.Kind)].Stage <= c.Best
	}
}

func (c *City) granted(wish int, h *item) bool {
	switch w := t.Longings[wish]; w.ID {
	case "party":
		return c.Party > 0
	case "law":
		return c.Law >= 0
	case "space":
		return c.doing(h) != crowded
	case "company":
		return c.doing(h) != lone
	default:
		kind := kindOf(w.Kind)
		return slices.ContainsFunc(c.Items, func(i *item) bool {
			return i.Kind == kind && i.Left == 0 && (w.Far == 0 || i.close(h, w.Far))
		})
	}
}

// wishing is what somebody could wish for now: first what suits them, later anything.
func (c *City) wishing(p *person, h *item) (all []int) {
	open := func(wish int) bool { return c.able(wish) && !c.granted(wish, h) && !slices.Contains(p.Had, wish) }
	for _, id := range t.People[p.ID].Wishes {
		if wish := longingOf(id); open(wish) {
			all = append(all, wish)
		}
	}
	if len(all) == 0 {
		for wish := range t.Longings {
			if open(wish) {
				all = append(all, wish)
			}
		}
	}
	return all
}

func longingOf(id string) int {
	for k, l := range t.Longings {
		if l.ID == id {
			return k
		}
	}
	panic("city: nobody wishes for " + id)
}

// stir looks once an hour who comes, whose wish came true, who sails away, and who wants to decide something.
func (c *City) stir() {
	now := c.Minutes
	for _, p := range c.here() {
		h := c.homeOf(p)
		if h == nil || h.People == 0 { // their home is gone, so they look for another
			free := c.free()
			if len(free) == 0 {
				p.Away, p.Now, p.Wish = now, nil, nil
				p.warm(-1)
				continue
			}
			h = free[0]
			p.Home = h.ID
		}
		if p.Wish != nil && c.granted(p.Wish.ID, h) {
			if p.Wish.Promised {
				p.warm(2)
				p.Kept++
			} else {
				p.warm(1)
			}
			p.Had, p.Glad = append(p.Had, p.Wish.ID), p.Wish.ID
			p.Wish, p.Now = nil, nil
		}
		if p.Wish != nil && !p.Wish.Promised && now-p.Wish.At > givesUp {
			p.Had, p.Wish = append(p.Had, p.Wish.ID), nil
		}
		if p.Sails > 0 && now >= p.Sails {
			p.Away, p.Sails, p.Now, p.Wish = now, 0, nil, nil
			for _, o := range c.here() {
				if c.tie(p, o) > 0 {
					o.warm(-1)
				}
			}
			continue
		}
		if p.Now != nil && p.Now.Said == "" && now-p.Now.At > waitFor {
			p.Now.Said = "late"
		}
	}
	c.moveIn()
	if c.Due >= 0 || now < c.FolkNext {
		return
	}
	// Whoever has most to say comes first: a wish that came true, then those who have been quiet longest.
	var can []*person
	for _, p := range c.Folk {
		if p.Away > 0 && now-p.Away > awayFor && p.Heart > 0 && len(c.free()) > 0 || p.Away == 0 && p.Sails == 0 && (p.Now == nil || p.Now.Said != "") {
			can = append(can, p)
		}
	}
	if len(can) == 0 {
		return
	}
	at := slices.IndexFunc(can, func(p *person) bool { return p.Glad >= 0 })
	if at < 0 {
		at = 0
		first := func(p *person) uint32 { return luck(c.folkSeed(), name(p), str(c.FolkCount)) }
		slices.SortStableFunc(can, func(a, b *person) int { return cmp.Or(a.Turn-b.Turn, cmp.Compare(first(a), first(b))) })
	}
	c.FolkNext = now + pauseFor
	c.FolkCount++
	can[at].Turn, c.Due = c.FolkCount, can[at].ID
}

func (c *City) moveIn() {
	var left []int
	for id := range t.People {
		if !slices.ContainsFunc(c.Folk, func(p *person) bool { return p.ID == id }) {
			left = append(left, id)
		}
	}
	free := c.free()
	if len(left) == 0 || len(free) == 0 || c.people() < from[len(c.Folk)] {
		return
	}
	id := left[luck(c.folkSeed(), "who", str(len(c.Folk)))%uint32(len(left))]
	p := &person{ID: id, Home: free[luck(c.folkSeed(), "where", t.People[id].ID)%uint32(len(free))].ID, Heart: 3, Glad: -1}
	c.Folk = append(c.Folk, p)
	c.FolkCount++
	c.settle(p, move{id: "hello", wish: -1, other: -1})
}

type move struct {
	id          string
	wish, other int
}

// menu is the fair moves of somebody, three at most, in an order that the seed shuffles.
func (c *City) menu(p *person) []move {
	h := c.homeOf(p)
	var all []move
	say := func(id string, wish, other int) { all = append(all, move{id, wish, other}) }
	if p.Away > 0 {
		mood, n := 0.0, 0
		for _, i := range c.Items {
			if i.Kind == home && i.People > 0 {
				mood += i.Mood
				n++
			}
		}
		if mood/float64(max(1, n)) >= 50 {
			say("back", -1, -1)
		}
		say("stay-away", -1, -1)
		return all
	}
	if h == nil {
		return []move{{"stroll", -1, -1}}
	}
	others := slices.DeleteFunc(c.here(), func(o *person) bool { return o == p || o.Sails > 0 })
	var other *person
	bond := 0
	if len(others) > 0 {
		other = others[c.lot(p, "other", len(others))]
		bond = c.tie(p, other)
	}
	wish := -1
	if wishes := c.wishing(p, h); len(wishes) > 0 {
		wish = wishes[c.lot(p, "wish", len(wishes))]
	}
	site := slices.ContainsFunc(c.Items, func(i *item) bool { return i.Left > 60 && i.Kind != road || i.Hurt > 0 })
	if p.Glad >= 0 {
		say("thank", -1, -1)
		say("invite", -1, -1)
		return c.shuffled(p, all)
	}
	if p.Heart <= 1 {
		say("leave", -1, -1)
	}
	if p.Wish != nil {
		say("remind", p.Wish.ID, -1)
		if p.Heart < 3 || h.Mood < 40 {
			say("cross", -1, -1)
		}
	} else if wish >= 0 {
		say("ask", wish, -1)
	}
	if site && p.Heart >= 3 {
		say("help", -1, -1)
	}
	if other != nil {
		if bond < 0 {
			say("peace", -1, other.ID)
		}
		if (bond > 0 || bond == 0 && !c.clash(p, other)) && bond < 2 {
			say("friend", -1, other.ID)
		}
		if bond <= 0 && bond > -2 && (c.clash(p, other) || h.Mood < 40) {
			say("quarrel", -1, other.ID)
		}
		if other.Wish != nil && bond > 0 {
			say("speak", other.Wish.ID, other.ID)
		}
	}
	if h.Mood >= 60 && p.Heart >= 3 {
		say("party", -1, -1)
	}
	say("stroll", -1, -1)
	return c.shuffled(p, all)
}

func (c *City) shuffled(p *person, all []move) []move {
	fresh := slices.DeleteFunc(slices.Clone(all), func(m move) bool { return slices.Contains(p.Past, m.id) })
	if len(fresh) == 0 {
		fresh = all
	}
	by := func(m move) uint32 { return luck(c.folkSeed(), name(p), str(c.FolkCount), m.id) }
	slices.SortStableFunc(fresh, func(a, b move) int { return cmp.Compare(by(a), by(b)) })
	return fresh[:min(3, len(fresh))]
}

func (c *City) person(id int) *person {
	for _, p := range c.Folk {
		if p.ID == id {
			return p
		}
	}
	return nil
}

// decide lets the one whose turn it is do something.
func (c *City) decide() {
	if c.Due < 0 {
		return
	}
	p := c.person(c.Due)
	moves := c.menu(p)
	c.settle(p, moves[c.lot(p, "pick", len(moves))])
}

func (c *City) settle(p *person, m move) {
	h, other := c.homeOf(p), c.person(m.other)
	if c.Due == p.ID {
		c.Due = -1
	}
	if m.id == "stay-away" {
		p.Away = c.Minutes // thinks about it again in some days
		return
	}
	p.Past = append(slices.Clone(p.Past), m.id)
	p.Past = p.Past[max(0, len(p.Past)-3):]
	p.Now = &word{ID: m.id, At: c.Minutes, Wish: m.wish, Other: m.other}
	switch m.id {
	case "ask":
		p.Wish = &longing{ID: m.wish, At: c.Minutes}
	case "remind":
		if c.Minutes-p.Wish.At > 2*Day {
			if p.Wish.Promised {
				p.warm(-1)
			} else {
				p.warm(-0.5)
			}
		}
	case "thank":
		c.store(t.People[p.ID].Gift.Good, t.People[p.ID].Gift.N, c.room())
		p.Glad = -1
	case "invite":
		came := 0
		for _, i := range c.Items {
			if came < 4 && i.Kind == home && i.Left == 0 && i.People < c.holds(i) && c.fed() && c.supply(i.X, i.Y) != nothing {
				i.People++
				came++
			}
		}
		p.Glad = -1
	case "help":
		c.help()
	case "party":
		c.cheer(h, 9, 10)
	case "friend":
		c.bind(p, other, c.tie(p, other)+1)
	case "quarrel":
		c.bind(p, other, c.tie(p, other)-1)
		c.cheer(h, 0, -6)
		if o := c.homeOf(other); o != nil {
			c.cheer(o, 0, -6)
		}
	case "peace":
		c.bind(p, other, 1)
	case "cross":
		c.cheer(h, 6, -5)
	case "leave":
		p.Sails = c.Minutes + packs
	case "back":
		p.Away = 0
		if free := c.free(); len(free) > 0 {
			p.Home = free[0].ID
		}
		p.Heart = max(3, p.Heart)
	}
}

func (c *City) help() {
	var site *item
	for _, i := range c.Items {
		if i.Hurt > 0 {
			i.Hurt = 0
			return
		}
		if i.Left > 60 && i.Kind != road && (site == nil || i.Left > site.Left) {
			site = i
		}
	}
	if site != nil {
		site.Left = math.Ceil(site.Left - min(240, site.Left/2))
	}
}

// answers is what the player can say to somebody now.
func answers(p *person) []string {
	if p.Now == nil || p.Now.Said != "" || p.Away > 0 {
		return nil
	}
	switch p.Now.ID {
	case "ask", "remind", "speak":
		return []string{"yes", "no"}
	case "quarrel":
		return []string{"right", "peace"}
	case "cross":
		return []string{"sorry", "no"}
	case "leave":
		return []string{"stay", "go"}
	}
	return []string{"glad"}
}

func (c *City) say(who, what int) bool {
	p := c.person(who)
	if p == nil || what >= len(t.Says) || !slices.Contains(answers(p), t.Says[what]) {
		return false
	}
	other := c.person(p.Now.Other)
	switch t.Says[what] {
	case "yes":
		whose := p
		if p.Now.ID == "speak" {
			whose = other
			p.warm(0.5)
		}
		if whose != nil && whose.Wish != nil {
			whose.Wish.Promised, whose.Wish.At = true, c.Minutes
		}
	case "no":
		p.warm(-0.5)
	case "right":
		p.warm(1)
		if other != nil {
			other.warm(-1)
		}
	case "peace":
		if other == nil {
			return false
		}
		if p.Heart >= 2 && c.lot(p, "calm", 3) > 0 {
			c.bind(p, other, 0)
		}
	case "sorry":
		p.warm(0.5)
	case "stay":
		if p.Kept > 0 || c.lot(p, "stay", 2) == 0 {
			p.Sails, p.Heart = 0, max(2, p.Heart)
		}
	case "glad":
		p.warm(0.25)
	}
	p.Now.Said = t.Says[what]
	return true
}

// ---------- the judge ----------

func (c *City) judges() bool { return c.Role >= 0 && t.Roles[c.Role] == "judge" }

func (c *City) hear() {
	now := c.today()
	if !c.judges() || c.Case != nil || c.Court == now || c.Minutes%Day < 540 {
		return
	}
	all := c.here()
	if len(all) < 2 {
		return
	}
	a := all[c.dice("a", now, len(all))]
	rest := slices.DeleteFunc(all, func(p *person) bool { return p == a })
	b := rest[c.dice("b", now, len(rest))]
	c.Case, c.Court = &[3]int{int((uint64(c.Deeds[deedJudged]) + uint64(c.Seed)) % uint64(len(t.Hands))), a.ID, b.ID}, now
}

func (c *City) judge(say int) bool {
	if c.Case == nil || !c.judges() || say > 2 {
		return false
	}
	k := *c.Case
	c.Case = nil
	c.deed(deedJudged)
	if t.Hands[k[0]] == say {
		c.deed(deedHands)
		a, b := &person{ID: k[1]}, &person{ID: k[2]}
		c.bind(a, b, max(1, c.tie(a, b)))
	}
	return true
}
