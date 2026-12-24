// Package envelope lets worlds of the Game of Life carry payments. Every payment uses up one generation that all
// validators have checked, and pays a small carrying fee for it. docs/PAYMENTS-IN-WORLDS.md explains the rules.
// The coins themselves always arrive at once: only a fee can wait.
package envelope

import (
	"cosmossdk.io/math"

	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// maxFee keeps a vote from making payments dear: 0.1 dukát.
const maxFee = 100_000

// DefaultRules are the numbers of a workshop. The Assembly sets the real ones.
func DefaultRules() Rules {
	return Rules{
		Groups: []Group{
			{UpTo: "10000000", Fee: "100"},   // 10 dukáty in a world of 32 by 32
			{UpTo: "100000000", Fee: "200"},  // 100 in one of 64 by 64
			{UpTo: "1000000000", Fee: "400"}, // 1,000 in one of 128 by 128
			{Fee: "800"},
		},
		Validators: 30,
		Pip:        20,
		// A first game has at most 24 generations, and each growth to 256 by 256 adds 9 times as many as before.
		Steps:     []Step{{0, 20}, {24, 30}, {240, 40}, {2184, 50}},
		LineTimes: 3,
		WaitDays:  30,
		Refill:    50,
	}
}

func number(text string) (math.Int, bool) {
	if text == "" {
		return math.ZeroInt(), true
	}
	n, ok := math.NewIntFromString(text)
	return n, ok && !n.IsNegative()
}

func (r Rules) Validate() error {
	bad := sdkerrors.ErrInvalidRequest.Wrap
	if len(r.Groups) < 1 || len(r.Groups) > 5 {
		return bad("there are 1 to 5 groups of amounts, one for each width of a board")
	}
	last := math.ZeroInt()
	for i, g := range r.Groups {
		if fee, ok := number(g.Fee); !ok || fee.GT(math.NewInt(maxFee)) {
			return bad("a carrying fee is a whole number of micro-dukáty up to 100000")
		}
		if i == len(r.Groups)-1 {
			if g.UpTo != "" {
				return bad("the last group has no biggest amount")
			}
			continue
		}
		most, ok := number(g.UpTo)
		if !ok || !most.GT(last) {
			return bad("the groups go from the smallest amount to the biggest")
		}
		last = most
	}
	if len(r.Steps) < 1 || len(r.Steps) > 8 || r.Steps[0].From != 0 {
		return bad("there are 1 to 8 steps, and the first begins at 0")
	}
	for i, s := range r.Steps {
		if i > 0 && s.From <= r.Steps[i-1].From {
			return bad("the steps go up")
		}
		if uint64(r.Validators)+uint64(r.Pip)+uint64(s.Share) > 100 {
			return bad("the parts of a fee are more than all of it")
		}
	}
	if r.LineTimes > 100 || r.WaitDays < 1 || r.WaitDays > 365 || r.Refill > 100 {
		return bad("line_times is up to 100, wait_days 1 to 365, refill up to 100")
	}
	return nil
}

// class is the group an amount belongs to, and its carrying fee.
func (r Rules) class(amount math.Int) (int, math.Int) {
	at := len(r.Groups) - 1
	for i, g := range r.Groups[:at] {
		if most, _ := number(g.UpTo); amount.LTE(most) {
			at = i
			break
		}
	}
	fee, _ := number(r.Groups[at].Fee)
	return at, fee
}

// FeeFor is what carrying this amount costs, in micro-dukáty.
func (r Rules) FeeFor(amount math.Int) math.Int {
	_, fee := r.class(amount)
	return fee
}

// share is the owner's percentage once a world has carried so many payments, and how many more it stays so.
func (r Rules) share(carried uint64) (percent uint32, stays uint64) {
	stays = 1 << 62
	for _, s := range r.Steps {
		if s.From > carried {
			return percent, s.From - carried
		}
		percent = s.Share
	}
	return percent, stays
}

func percentOf(n math.Int, percent uint32) math.Int { return n.MulRaw(int64(percent)).QuoRaw(100) }

// owners is the owner's part of n payments' fees, for a world that has carried so many.
func (r Rules) owners(carried, n uint64, fees math.Int) math.Int {
	sum := math.ZeroInt()
	if n == 0 {
		return sum
	}
	for done := uint64(0); done < n; {
		percent, stays := r.share(carried + done)
		some := min(stays, n-done)
		sum = sum.Add(fees.Mul(math.NewIntFromUint64(some)).MulRaw(int64(percent)))
		done += some
	}
	return sum.Quo(math.NewIntFromUint64(n)).QuoRaw(100)
}
