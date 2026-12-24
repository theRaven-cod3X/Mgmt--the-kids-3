package realm

import (
	"errors"
	"fmt"
)

// Between the planets lies one endless ocean, and a ship crosses it. The storms on it are alive: they follow the rules
// of the Game of Life, and fresh ones come towards the ship. As with a trip, everything follows from the voyage and
// what the player does, so the chain can play it again.

const (
	// SeaWide is how many squares lie from side to side. The way to the next planet is seaLeast squares long, and
	// seaMore longer for each planet between, up to seaMost.
	SeaWide  = 64
	seaLeast = 256
	seaMore  = 64
	seaMost  = 512
	// Planks is how often a storm can hit a ship before it breaks.
	Planks = 5
	// MaxSailing is about five minutes.
	MaxSailing = 2000

	harbour   = 24 // no storm waits this close to the start
	coast     = 3  // the other side
	stormEach = 3  // the storms live on every third tick
	calmFor   = 12 // ticks after a hit in which no other one counts
	freshEach = 60
	freshFar  = 30
	windEach  = 90
	seaWork   = 3_000
)

// ShipCost is what a ship is built from.
var ShipCost = Goods{Wood: 200, Fish: 40}

// Passage is everything a voyage depends on besides what the player does.
type Passage struct {
	// From and To are the seeds of the two planets, and Length is SeaLong of their numbers.
	From, To string
	Length   int
	Player   string
	Ship     uint32
	Number   uint64
	// Planks is how often a storm can hit the ship before it breaks. 0 is the usual number.
	Planks int
}

// SeaLong is how long the way between two planets is.
func SeaLong(from, to uint32) int {
	apart := int(max(from, to) - min(from, to))
	return min(seaLeast+seaMore*(min(apart, seaMost)-1), seaMost)
}

// Voyage is a ship under way. It begins at the bottom of the sea, and the other coast is at the top.
type Voyage struct {
	Passage
	Tick int
	X, Y int
	Left int // planks
	// Wind is the way it blows to, 1 to 8 as in a trip.
	Wind    int
	Arrived bool
	Over    bool
	Said    []string

	storms *field
	dice   chance
	busy   int
	calm   int
	spend  func(uint64)
}

// Sail begins a voyage.
func Sail(s Passage, spend func(uint64)) *Voyage {
	if spend == nil {
		spend = func(uint64) {}
	}
	v := &Voyage{Passage: s, X: SeaWide / 2, Y: s.Length - 4, Left: s.Planks, spend: spend, storms: newField(SeaWide, s.Length),
		dice: chance(chanceOf(s.From+"\x00"+s.To, fmt.Sprintf("voyage %s %d", s.Player, s.Ship)).at(int(s.Number), 0))}
	if v.Left == 0 {
		v.Left = Planks
	}
	v.Wind = 1 + v.dice.next(8)
	const cloud = 9
	for top := coast + 2; top < s.Length-harbour-cloud; top += 16 {
		for range 2 {
			left := v.dice.next(SeaWide - cloud)
			for i := range cloud * cloud {
				if v.dice.next(8) < 3 {
					v.storms.set(left+i%cloud, top+i/cloud)
				}
			}
		}
	}
	return v
}

// Storm says whether a square is stormy.
func (v *Voyage) Storm(x, y int) bool {
	return x >= 0 && y >= 0 && x < SeaWide && y < v.Length && v.storms.alive(x, y) == 1
}

// Takes is how many ticks a square that way takes: one with the wind, two across it, and three against it.
func (v *Voyage) Takes(way byte) int {
	turn := abs(int(way) - v.Wind)
	return 1 + (min(turn, 8-turn)+1)/2
}

// Steer plays one tick: 0 waits, and 1 to 8 sail that way.
func (v *Voyage) Steer(way byte) error {
	if v.Over {
		return errors.New("this voyage is over")
	}
	if way > 8 {
		return errors.New("there is no such way")
	}
	v.Said = nil
	v.spend(seaWork)
	v.Tick++
	v.busy, v.calm = max(0, v.busy-1), max(0, v.calm-1)
	if way > 0 && v.busy == 0 {
		x, y := v.X+ways[way][0], v.Y+ways[way][1]
		if x >= 0 && x < SeaWide && y >= 0 && y < v.Length {
			v.X, v.Y = x, y
			v.busy = v.Takes(way)
		}
	}
	if v.Tick%freshEach == 0 {
		v.fresh()
	}
	if v.Tick%stormEach == 0 {
		v.spend(uint64(SeaWide * v.Length))
		v.storms.step()
	}
	if v.Tick%windEach == 0 {
		v.Wind = (v.Wind+6+v.dice.next(3))%8 + 1 // it turns a little, or stays
		v.Said = append(v.Said, "wind")
	}
	switch {
	case v.Y <= coast:
		v.Arrived, v.Over = true, true
		v.Said = append(v.Said, "arrived")
	case v.calm == 0 && v.Storm(v.X, v.Y):
		v.calm = calmFor
		v.Said = append(v.Said, "hit")
		if v.Left--; v.Left == 0 {
			v.Over = true
			v.Said = append(v.Said, "broken")
		}
	case v.Tick >= MaxSailing:
		v.Over = true
		v.Said = append(v.Said, "late")
	}
	return nil
}

// fresh sends three travelling shapes from ahead, towards the ship.
func (v *Voyage) fresh() {
	glider := [5][2]int{{1, 0}, {2, 1}, {0, 2}, {1, 2}, {2, 2}} // it travels to the right and down
	for i := range 3 {
		right := v.dice.next(2) == 0
		y := v.Y - freshFar - i*5
		x := v.X - freshFar + v.dice.next(12)
		if !right {
			x = v.X + freshFar - v.dice.next(12)
		}
		for _, c := range glider {
			cx := x + c[0]
			if !right {
				cx = x - c[0]
			}
			if cx >= 0 && cx < SeaWide && y+c[1] > coast {
				v.storms.set(cx, y+c[1])
			}
		}
	}
	v.Said = append(v.Said, "storm")
}

// Clone is the same voyage, to try something out.
func (v *Voyage) Clone() *Voyage {
	c, f := *v, *v.storms
	f.cells, f.next = append([]uint64(nil), v.storms.cells...), make([]uint64, len(v.storms.next))
	c.storms, c.spend = &f, func(uint64) {}
	return &c
}

// Steered is what a player did on a voyage. The low half of a byte is the way, and the high half how many more times.
type Steered []byte

func (l *Steered) Add(way byte) {
	if n := len(*l); n > 0 && (*l)[n-1]&15 == way && (*l)[n-1]>>4 < 15 {
		(*l)[n-1] += 1 << 4
		return
	}
	*l = append(*l, way)
}

// ReplayVoyage plays a whole voyage. It has to reach the other coast.
func ReplayVoyage(s Passage, log Steered, spend func(uint64)) (*Voyage, error) {
	if len(log) > MaxSailing {
		return nil, errors.New("this log is longer than a voyage can be")
	}
	v := Sail(s, spend)
	for _, b := range log {
		for range int(b>>4) + 1 {
			if err := v.Steer(b & 15); err != nil {
				return nil, fmt.Errorf("this voyage did not happen like that: %w", err)
			}
		}
	}
	if !v.Arrived {
		return nil, errors.New("this ship did not reach the other coast")
	}
	return v, nil
}
