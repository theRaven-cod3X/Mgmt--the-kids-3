package city

import (
	"errors"
	"fmt"
)

// The log of a session: for each move how many times five minutes went by before it, as a number of seven bits a byte, then
// the number of the move, then its arguments, a byte each (page/moves.js).

// arguments is how many bytes each move takes. New moves only at the end, here as in the page.
var arguments = map[string]int{"wait": 0, "build": 3, "clear": 2, "goOn": 2, "gate": 2, "bake": 3, "law": 1, "toll": 1, "feast": 1, "swap": 1, "learn": 1, "train": 1, "depart": 6,
	"answer": 2, "letCome": 1, "wish": 1, "give": 0, "role": 1, "judge": 1, "say": 2, "deed": 0, "dog": 0, "caught": 0, "rest": 2}

var errMove = errors.New("this move was not possible")

func (c *City) do(name string, a []byte) bool {
	n := func(k int) int { return int(a[k]) }
	switch name {
	case "wait":
		return true
	case "build":
		return c.build(n(0), n(1), n(2), false)
	case "clear":
		return c.clear(c.what(n(0), n(1)))
	case "goOn":
		return c.goOn(c.what(n(0), n(1)))
	case "gate":
		return c.gate(c.what(n(0), n(1)))
	case "bake":
		return c.bake(c.what(n(0), n(1)), n(2) > 0)
	case "law":
		return c.decree(n(0))
	case "toll":
		if n(0) >= len(t.Tolls) {
			return false
		}
		c.Toll = n(0)
		return true
	case "feast":
		return c.feast(n(0) > 0)
	case "swap":
		if !c.swap(n(0)) {
			return false
		}
		c.deed(deedSwap)
		return true
	case "learn":
		return c.learn(n(0))
	case "train":
		return c.train(n(0))
	case "depart":
		return c.depart(n(0), [3]int{n(1), n(2), n(3)}, n(4), n(5))
	case "answer":
		return c.answer(n(0), n(1) > 0)
	case "letCome":
		if c.Trouble != nil {
			c.Trouble.Yield = n(0) > 0
		}
		return true
	case "wish":
		return c.pickWish(n(0) - 1)
	case "give":
		return c.give()
	case "role":
		if n(0) >= len(t.Roles) {
			return false
		}
		c.Role = n(0)
		return true
	case "judge":
		return c.judge(n(0))
	case "say":
		return c.say(n(0), n(1))
	case "deed":
		return c.doDeed()
	case "dog":
		return c.calm(false)
	case "caught":
		return c.calm(true)
	case "rest":
		return c.pause(c.what(n(0), n(1)))
	}
	return false
}

// live lets five minutes go by for the city and its people.
func (c *City) live() {
	c.turn()
	c.tick()
	if c.Minutes%60 == 0 {
		c.stir()
		c.decide()
	}
}

// Costs of a replay, in units of work. One takes 10 to 20 billionths of a second.
const (
	tickWork = 100
	moveWork = 100
	wayWork  = 4000
)

// work tells how much work comes next. It grows with the city, and with each home that has to look at all buildings around it.
func (c *City) work(n int) {
	if c.spend != nil {
		c.spend(uint64(n))
	}
}

func (c *City) tickCosts() int {
	n, homes := len(c.Items), 0
	for _, i := range c.Items {
		if i.Kind == home {
			homes++
		}
	}
	all := tickWork + 2*n + 3*homes
	if c.Minutes%30 == 25 { // the next step looks at the mood of every home
		all += homes * n / 2
	}
	if c.Minutes%60 == 55 { // goals and people with a name
		all += homes*n/2 + 4*n
	}
	if c.Minutes%Day == dawn-Tick { // borders, trouble and what the Game of Life proposes
		all += 3000 + homes*homes
	}
	return all
}

// read takes a log apart: before each move so many times five minutes went by. do may end it with an error.
func read(log []byte, do func(steps int, name string, args []byte) error) error {
	broken := errors.New("this log cannot be read")
	for k := 0; k < len(log); {
		steps, shift := 0, 0
		for {
			if k >= len(log) || shift > 14 {
				return broken
			}
			b := log[k]
			k++
			steps |= int(b&127) << shift
			if shift += 7; b < 128 {
				break
			}
		}
		if k >= len(log) || int(log[k]) >= len(t.Moves) {
			return broken
		}
		name := t.Moves[log[k]]
		k++
		n := arguments[name]
		if k+n > len(log) {
			return broken
		}
		if err := do(steps, name, log[k:k+n]); err != nil {
			return err
		}
		k += n
	}
	return nil
}

// Builds says whether a log ends with something built, made bigger or taken away. Each of these is handed in at once, so it
// can only stand at the end, and alone. Pieces of one road or one wall that are laid together count as one.
func Builds(log []byte) (yes bool, err error) {
	line := -1 // the kind of the road or wall that is being laid
	err = read(log, func(steps int, name string, args []byte) error {
		if yes && (steps > 0 || name != "build" || line < 0 || int(args[0]) != line) {
			return errors.New("what is built, made bigger or taken away is handed in at once, one thing at a time")
		}
		switch name {
		case "build":
			if yes = true; int(args[0]) < len(t.Kinds) && t.Kinds[args[0]].Line {
				line = int(args[0])
			}
		case "goOn", "clear":
			yes = true
		}
		return nil
	})
	return yes, err
}

// Play plays a log on a city. spend is told before each step how much work it is, and may stop it by a panic, as the chain's
// gas does. most is how many minutes may go by. A move that was not possible makes the whole log false.
func (c *City) Play(log []byte, most int, spend func(uint64)) error {
	c.spend = spend
	defer func() { c.spend = nil }()
	end := c.Minutes + most
	return read(log, func(steps int, name string, args []byte) error {
		if c.Minutes+steps*Tick > end {
			return fmt.Errorf("a save holds %d days of a city at most", most/Day)
		}
		for range steps {
			c.work(c.tickCosts())
			c.live()
		}
		c.work(moveWork + 4*len(c.Items))
		if !c.do(name, args) {
			return fmt.Errorf("day %d of the city, %s: %w", c.today(), name, errMove)
		}
		return nil
	})
}
