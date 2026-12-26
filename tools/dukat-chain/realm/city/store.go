package city

import (
	"encoding/binary"
	"errors"
	"math"
)

// How the chain keeps a city: one number after the other, in the order of keep. The same lines write and read, so that
// they cannot disagree.

const version = 2 // before 2 a city had no turn

var errStored = errors.New("this city cannot be read")

type tape struct {
	data []byte
	read bool
	bad  bool
	old  bool // from before a city had a turn
}

func (t *tape) int(n *int) {
	if !t.read {
		t.data = binary.AppendVarint(t.data, int64(*n))
		return
	}
	v, size := binary.Varint(t.data)
	if size <= 0 {
		t.bad, t.data = true, nil
		return
	}
	*n, t.data = int(v), t.data[size:]
}

func (t *tape) ints(all ...*int) {
	for _, n := range all {
		t.int(n)
	}
}

func (t *tape) float(n *float64) {
	if !t.read {
		if whole := math.Trunc(*n); whole == *n && math.Abs(whole) < 1<<40 { // most are whole
			v := int(whole)<<1 | 1
			t.int(&v)
			return
		}
		t.data = binary.BigEndian.AppendUint64(append(t.data, 0), math.Float64bits(*n))
		return
	}
	if len(t.data) > 0 && t.data[0] != 0 {
		var v int
		t.int(&v)
		*n = float64(v >> 1)
		return
	}
	if len(t.data) < 9 {
		t.bad, t.data = true, nil
		return
	}
	*n, t.data = math.Float64frombits(binary.BigEndian.Uint64(t.data[1:])), t.data[9:]
}

func (t *tape) flags(all ...*bool) {
	n := 0
	for k, f := range all {
		if *f {
			n |= 1 << k
		}
	}
	t.int(&n)
	for k, f := range all {
		*f = n>>k&1 == 1
	}
}

func (t *tape) text(s *string) {
	n := len(*s)
	if t.int(&n); !t.read {
		t.data = append(t.data, *s...)
		return
	}
	if n < 0 || n > len(t.data) {
		t.bad, t.data = true, nil
		return
	}
	*s, t.data = string(t.data[:n]), t.data[n:]
}

func list[T any](t *tape, all *[]T, each func(*T)) {
	n := len(*all)
	t.int(&n)
	if t.read {
		if n < 0 || n > len(t.data) { // each takes a byte at least
			t.bad = t.bad || n != 0
			return
		}
		if *all = nil; n > 0 {
			*all = make([]T, n)
		}
	}
	for k := range *all {
		each(&(*all)[k])
	}
}

func maybe[T any](t *tape, one **T, each func(*T)) {
	there := *one != nil
	if t.flags(&there); !there {
		return
	}
	if t.read {
		*one = new(T)
	}
	each(*one)
}

func (t *tape) parts(all *[]part) {
	list(t, all, func(p *part) {
		t.int((*int)(&p.Good))
		t.float(&p.N)
	})
}

// path keeps a way as its first plot and the turns after it.
func (t *tape) path(all *[]spot) {
	var was spot
	list(t, all, func(s *spot) {
		d := (s.X-was.X)*512 + s.Y - was.Y
		if s == &(*all)[0] {
			d = s.X*512 + s.Y
		}
		if !t.read {
			d += 512*2 + 2 // one byte or two for a step
		}
		t.int(&d)
		if t.read {
			d -= 512*2 + 2
			dx := (d + 256) >> 9
			*s = spot{was.X + dx, was.Y + d - dx*512}
		}
		was = *s
	})
}

func (c *City) keep(t *tape) {
	t.ints(&c.Minutes, &c.Best, &c.Party, &c.Next, &c.SwapDay, &c.StudyID, &c.StudyLeft, &c.DrillKind, &c.DrillLeft, &c.Trips)
	for g := range c.Goods {
		t.float(&c.Goods[g])
	}
	each := func(n *int) { t.int(n) }
	list(t, &c.Items, func(p **item) {
		if t.read {
			*p = new(item)
		}
		i := *p
		t.ints(&i.ID, &i.Kind, &i.X, &i.Y)
		plain := i.Left == 0 && i.Kind == road
		if t.flags(&plain, &i.Cart, &i.Beast, &i.Open, &i.Shut, &i.Bakes, &i.Rest); plain {
			return
		}
		t.float(&i.Left)
		t.float(&i.Mood)
		t.float(&i.Sad)
		t.float(&i.Pile)
		t.ints(&i.People, &i.Paid, &i.Used, &i.Leg, &i.Hurt)
		for k := range i.Stock {
			t.float(&i.Stock[k].N)
			if i.Stock[k].N != 0 {
				t.int((*int)(&i.Stock[k].Good))
			}
		}
		list(t, &i.Over, func(o *under) { t.ints(&o.X, &o.Y, &o.Kind) })
	})
	list(t, &c.Walkers, func(p **walker) {
		if t.read {
			*p = new(walker)
		}
		w := *p
		t.int(&w.From)
		t.path(&w.Trail)
		t.path(&w.Ahead)
		t.float(&w.Wait)
		t.flags(&w.Cart, &w.Back)
		t.parts(&w.Load)
	})
	for _, all := range []*[]int{&c.Done, &c.Swapped, &c.Known, &c.Went, &c.Guests} {
		list(t, all, each)
	}
	list(t, &c.Band, func(u *unit) { t.ints(&u.Kind, &u.Rest) })
	maybe(t, &c.Trip, func(k *company) {
		t.ints(&k.Goal, &k.Order, &k.At, &k.Step, &k.Clock, &k.Hurt, &k.Gone)
		list(t, &k.Units, each)
		t.float(&k.Food)
		t.float(&k.Packed)
		t.flags(&k.Quick, &k.Back, &k.There, &k.Lately, &k.Slow, &k.Tired)
		t.parts(&k.Load)
	})
	maybe(t, &c.Tale, func(k *tale) {
		t.ints(&k.Goal, &k.Hurt, &k.Gone, &k.Since)
		t.flags(&k.There)
		list(t, &k.Units, each)
		t.parts(&k.Load)
	})
	seed, folk := int(c.Seed), int(c.FolkSeed)
	t.ints(&seed, &c.Law, &c.Changed, &c.Toll, &c.Shut, &c.Dry, &c.Flood, &c.Tides, &c.Proud, &c.Last, &c.Mess, &c.MessUntil, &c.MessFish, &c.Prank, &c.Calm,
		&c.FairHeld, &c.FairUntil, &c.Role, &c.Court, &c.LawDeed, &c.LawDeedDay, &c.LawDeedUntil, &c.GuestsNext, &folk, &c.FolkNext, &c.FolkCount, &c.Due, &c.Spirit)
	c.Seed, c.FolkSeed = uint32(seed), uint32(folk)
	t.flags(&c.Worn, &c.Shabby, &c.FairBegun, &c.Own)
	t.float(&c.FairTook)
	for k := range c.Deeds {
		t.int(&c.Deeds[k])
	}
	maybe(t, &c.Trouble, func(k *trouble) {
		t.ints(&k.Kind, &k.Day)
		t.flags(&k.Yield)
	})
	list(t, &c.Asks, func(a *ask) {
		t.flags(&a.Move)
		t.ints(&a.X, &a.Y, &a.Home)
	})
	maybe(t, &c.Case, func(k *[3]int) { t.ints(&k[0], &k[1], &k[2]) })
	maybe(t, &c.Council, func(k *council) {
		t.int(&k.Day)
		list(t, &k.Offer, each)
		maybe(t, &k.Pick, func(p *pick) { t.ints(&p.ID, &p.Base, &p.Run, &p.Sent, &p.Next) })
		list(t, &k.Won, func(w *won) { t.ints(&w.ID, &w.Day) })
	})
	list(t, &c.Folk, func(p **person) {
		if t.read {
			*p = new(person)
		}
		o := *p
		t.ints(&o.ID, &o.Home, &o.Kept, &o.Away, &o.Sails, &o.Turn, &o.Glad)
		t.float(&o.Heart)
		maybe(t, &o.Wish, func(w *longing) {
			t.ints(&w.ID, &w.At)
			t.flags(&w.Promised)
		})
		list(t, &o.Had, each)
		list(t, &o.Past, t.text)
		maybe(t, &o.Now, func(w *word) {
			t.text(&w.ID)
			t.ints(&w.At, &w.Wish, &w.Other)
			t.text(&w.Said)
		})
	})
	for a := range c.Ties {
		for b := a + 1; b < len(c.Ties); b++ {
			t.int(&c.Ties[a][b])
		}
	}
	if t.old {
		return
	}
	maybe(t, &c.Turn, func(k *Turn) {
		seed := int(k.Seed)
		t.ints(&k.At, &seed, &k.Spirit)
		t.flags(&k.Own)
		k.Seed = uint32(seed)
	})
}

// Bytes are how the chain stores a city.
func (c *City) Bytes() []byte {
	t := &tape{data: []byte{version}}
	c.keep(t)
	return t.data
}

// Read is the city from its bytes. They come from the chain's own store, so they are not looked at for tricks.
func Read(data []byte, ground *Ground) (*City, error) {
	if len(data) == 0 || data[0] == 0 || data[0] > version {
		return nil, errStored
	}
	c, t := &City{ground: ground}, &tape{data: data[1:], read: true, old: data[0] == 1}
	c.keep(t)
	if t.bad || len(t.data) > 0 {
		return nil, errStored
	}
	return c, nil
}
