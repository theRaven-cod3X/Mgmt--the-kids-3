package city

// The city as the page keeps it (page/city-rules.js), without the stories and the news that are only there to be read.

type object = map[string]any

func ids[T any](all []int, name func(int) T) []T {
	out := make([]T, 0, len(all))
	for _, k := range all {
		out = append(out, name(k))
	}
	return out
}

func amounts(all []part) object {
	out := object{}
	for _, p := range all {
		out[GoodNames[p.Good]] = p.N
	}
	return out
}

func spots(all []spot) [][2]int {
	out := make([][2]int, 0, len(all))
	for _, s := range all {
		out = append(out, [2]int{s.X, s.Y})
	}
	return out
}

func unitName(k int) string { return t.Units[k].ID }

var troubleNames, messNames, deedNames = [...]string{"water", "wolves", "raiders", "drought", "quarrel"}, [...]string{"stall", "fish", "street"},
	[...]string{"swap", "caught", "played", "judged", "hands"}

func (i *item) view() object {
	o := object{"id": i.ID, "kind": i.row().ID, "x": i.X, "y": i.Y, "left": i.Left}
	if i.Kind == home {
		o["mood"], o["people"], o["sad"] = i.Mood, i.People, i.Sad
	}
	if i.Kind == temple {
		o["paid"] = i.Paid
	}
	if len(i.row().Gives) > 0 {
		stock := object{}
		for _, s := range i.Stock {
			if s.N != 0 {
				stock[GoodNames[s.Good]] = s.N
			}
		}
		o["pile"], o["stock"], o["used"], o["leg"], o["cart"], o["beast"] = i.Pile, stock, i.Used, i.Leg, i.Cart, i.Beast
	}
	if i.Hurt > 0 {
		o["hurt"] = i.Hurt
	}
	if len(i.row().Uses) > 0 {
		o["open"] = i.Open
	}
	if i.Kind == tower {
		o["shut"] = i.Shut
	}
	if i.Rest {
		o["rest"] = true
	}
	if i.Bakes {
		o["bakes"] = "cakes"
	}
	if i.row().gate {
		over := [][3]any{}
		for _, u := range i.Over {
			over = append(over, [3]any{u.X, u.Y, t.Kinds[u.Kind].ID})
		}
		o["over"] = over
	}
	return o
}

// View is the city for the page.
func (c *City) View() map[string]any {
	goods, items, walkers := object{}, []object{}, []object{}
	for g, n := range c.Goods {
		goods[GoodNames[g]] = n
	}
	for _, i := range c.Items {
		items = append(items, i.view())
	}
	for _, w := range c.Walkers {
		walkers = append(walkers, object{"kind": "carrier", "from": w.From, "trail": spots(w.Trail), "ahead": spots(w.Ahead), "wait": w.Wait, "cart": w.Cart, "back": w.Back, "load": amounts(w.Load)})
	}
	o := object{"v": 6, "minutes": c.Minutes, "best": c.Best, "party": c.Party, "next": c.Next, "goods": goods, "items": items, "walkers": walkers,
		"done": ids(c.Done, func(k int) string { return t.Goals[k].ID }), "swaps": object{"day": c.SwapDay, "gone": ids(c.Swapped, func(k int) int { return k })},
		"known": ids(c.Known, func(k int) string { return t.Steps[k].ID }), "trips": c.Trips, "polis": c.state(), "folk": c.folk()}
	if c.StudyID >= 0 {
		o["study"] = object{"id": t.Steps[c.StudyID].ID, "left": c.StudyLeft}
	}
	if c.DrillKind >= 0 {
		o["drill"] = object{"kind": unitName(c.DrillKind), "left": c.DrillLeft}
	}
	band := []object{}
	for _, u := range c.Band {
		one := object{"kind": unitName(u.Kind)}
		if u.Rest > 0 {
			one["rest"] = u.Rest
		}
		band = append(band, one)
	}
	o["band"] = band
	went := object{}
	for k, day := range c.Went {
		if day > 0 {
			went[t.Places[k].ID] = day
		}
	}
	o["went"] = went
	if c.Spirit >= 0 {
		o["spirit"] = object{"animal": t.Animals[c.Spirit].ID, "yours": c.Own}
	}
	if n := c.Turn; n != nil {
		turn := object{"at": n.At, "seed": n.Seed}
		if n.Spirit >= 0 {
			turn["spirit"] = object{"animal": t.Animals[n.Spirit].ID, "yours": n.Own}
		}
		o["turn"] = turn
	}
	if k := c.Trip; k != nil {
		trip := object{"goal": t.Places[k.Goal].ID, "units": ids(k.Units, unitName), "order": t.Orders[k.Order], "food": k.Food, "packed": k.Packed, "quick": k.Quick, "at": k.At, "step": k.Step,
			"back": k.Back, "there": k.There, "clock": k.Clock, "hurt": k.Hurt, "gone": k.Gone, "load": amounts(k.Load), "lately": k.Lately, "story": []any{}}
		if k.Slow {
			trip["slow"] = true
		}
		if k.Tired {
			trip["tired"] = true
		}
		o["trip"] = trip
	}
	if k := c.Tale; k != nil {
		o["tale"] = object{"goal": t.Places[k.Goal].ID, "there": k.There, "units": ids(k.Units, unitName), "load": amounts(k.Load), "hurt": k.Hurt, "gone": k.Gone, "since": k.Since, "story": []any{}}
	}
	return o
}

func (c *City) state() object {
	asks, deeds := []object{}, object{}
	for _, a := range c.Asks {
		if a.Move {
			asks = append(asks, object{"kind": "move", "x": a.X, "y": a.Y, "home": a.Home})
		} else {
			asks = append(asks, object{"kind": "born", "x": a.X, "y": a.Y})
		}
	}
	for k, n := range c.Deeds {
		if n > 0 {
			deeds[deedNames[k]] = n
		}
	}
	p := object{"seed": c.Seed, "law": nil, "changed": c.Changed, "toll": c.Toll, "shut": c.Shut, "worn": c.Worn, "shabby": c.Shabby, "dry": c.Dry, "flood": c.Flood, "tides": c.Tides, "proud": c.Proud,
		"trouble": nil, "last": "", "asks": asks, "judged": []any{}, "heard": []any{}, "log": []any{}, "mess": nil, "calm": c.Calm, "deeds": deeds, "court": c.Court, "case": nil}
	if c.Law >= 0 {
		p["law"] = t.Laws[c.Law].ID
	}
	if c.Trouble != nil {
		p["trouble"] = object{"kind": troubleNames[c.Trouble.Kind], "day": c.Trouble.Day, "yield": c.Trouble.Yield}
	}
	if c.Last >= 0 {
		p["last"] = troubleNames[c.Last]
	}
	if c.Mess >= 0 {
		p["mess"] = object{"kind": messNames[c.Mess], "until": c.MessUntil, "fish": c.MessFish, "seen": false}
	}
	if c.Prank >= 0 {
		p["prank"] = messNames[c.Prank]
	}
	if c.FairBegun {
		p["fair"] = object{"held": c.FairHeld, "took": c.FairTook, "until": c.FairUntil}
	}
	if c.Role >= 0 {
		p["role"] = t.Roles[c.Role]
	}
	if k := c.Case; k != nil {
		p["case"] = object{"n": k[0], "a": t.People[k[1]].ID, "b": t.People[k[2]].ID}
	}
	if c.LawDeed >= 0 {
		p["deed"] = object{"law": t.Deeds[c.LawDeed].ID, "day": c.LawDeedDay, "until": c.LawDeedUntil}
	}
	if c.GuestsNext > 0 {
		p["guests"] = object{"here": ids(c.Guests, func(k int) string { return t.Animals[k].ID }), "next": c.GuestsNext}
	}
	if k := c.Council; k != nil {
		wish := func(k int) string { return t.Wanted[k].ID }
		done := []object{}
		for _, w := range k.Won {
			done = append(done, object{"id": wish(w.ID), "day": w.Day})
		}
		one := object{"day": k.Day, "offer": ids(k.Offer, wish), "pick": nil, "won": done}
		if k.Pick != nil {
			one["pick"] = object{"id": wish(k.Pick.ID), "base": k.Pick.Base, "run": k.Pick.Run, "sent": k.Pick.Sent, "next": k.Pick.Next}
		}
		p["council"] = one
	}
	return p
}

func (c *City) folk() object {
	wish := func(k int) string { return t.Longings[k].ID }
	all, ties := []object{}, object{}
	for _, p := range c.Folk {
		one := object{"id": name(p), "home": p.Home, "heart": p.Heart, "kept": p.Kept, "away": p.Away, "sails": p.Sails, "turn": p.Turn, "wish": nil, "had": ids(p.Had, wish), "glad": "",
			"past": append([]string{}, p.Past...), "facts": []any{}, "now": nil}
		if p.Wish != nil {
			one["wish"] = object{"id": wish(p.Wish.ID), "at": p.Wish.At, "promised": p.Wish.Promised}
		}
		if p.Glad >= 0 {
			one["glad"] = wish(p.Glad)
		}
		if n := p.Now; n != nil {
			now := object{"id": n.ID, "at": n.At, "words": "", "own": false}
			if n.Wish >= 0 {
				now["wish"] = wish(n.Wish)
			}
			if n.Other >= 0 {
				now["other"] = t.People[n.Other].ID
			}
			if n.Said != "" {
				now["said"] = n.Said
			}
			one["now"] = now
		}
		all = append(all, one)
	}
	for a := range c.Ties {
		for b := a + 1; b < len(c.Ties); b++ {
			if c.Ties[a][b] != 0 {
				x, y := t.People[a].ID, t.People[b].ID
				ties[min(x, y)+","+max(x, y)] = c.Ties[a][b]
			}
		}
	}
	f := object{"seed": c.FolkSeed, "next": c.FolkNext, "count": c.FolkCount, "all": all, "ties": ties, "log": []any{}, "due": nil}
	if c.Due >= 0 {
		f["due"] = object{"id": t.People[c.Due].ID}
	}
	return f
}
