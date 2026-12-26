package puzzle

import (
	"github.com/consensys/gnark/frontend"
	"github.com/consensys/gnark/std/lookup/logderivlookup"
)

// solution is the rule of the proof: I know two squares of the frame that are empty in the given board, and with them the
// board becomes the end after 24 generations. Everybody sees both boards, and nobody the squares.
type solution struct {
	Given frontend.Variable `gnark:",public"`
	End   frontend.Variable `gnark:",public"`
	// Bound says for whom and what the proof is good (realm/hidden, Bind).
	Bound frontend.Variable `gnark:",public"`

	Added [Frame * Frame]frontend.Variable
}

func (c *solution) Define(api frontend.API) error {
	api.Mul(c.Bound, c.Bound) // so that it stands in the rule
	// Life in one table: twice the sum of the nine squares, less the middle one. 5, 6 and 7 live on.
	life := logderivlookup.New(api)
	for i := range 18 {
		lives := 0
		if i >= 5 && i <= 7 {
			lives = 1
		}
		life.Insert(lives)
	}
	now := api.ToBinary(c.Given, Side*Side)
	count := frontend.Variable(0)
	for i, p := range framed {
		api.AssertIsBoolean(c.Added[i])
		count = api.Add(count, c.Added[i])
		now[p] = api.Add(now[p], c.Added[i])
		api.AssertIsBoolean(now[p]) // it was empty
	}
	api.AssertIsEqual(count, Missing)
	for range Steps {
		var rows [Side * Side]frontend.Variable
		for i := range rows {
			s := now[i]
			if i%Side > 0 {
				s = api.Add(s, now[i-1])
			}
			if i%Side < Side-1 {
				s = api.Add(s, now[i+1])
			}
			rows[i] = s
		}
		ask := make([]frontend.Variable, Side*Side)
		for i := range ask {
			s := rows[i]
			if i >= Side {
				s = api.Add(s, rows[i-Side])
			}
			if i < Side*(Side-1) {
				s = api.Add(s, rows[i+Side])
			}
			ask[i] = api.Sub(api.Mul(s, 2), now[i])
		}
		now = life.Lookup(ask...)
	}
	api.AssertIsEqual(api.FromBinary(now...), c.End)
	return nil
}
