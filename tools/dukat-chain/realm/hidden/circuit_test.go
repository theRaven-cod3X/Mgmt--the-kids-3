package hidden

import (
	"testing"

	"github.com/consensys/gnark-crypto/ecc"
	"github.com/consensys/gnark/test"
	"github.com/stretchr/testify/require"
)

// Everything is open but one column in each land, and the edge of the planet.
func field(x, y int) *Land {
	var l Land
	for i := range l {
		l[i] = i%LandSide != 100
	}
	return &l
}

// The rule itself refuses every walk that is none, whoever writes it down.
func TestTheRuleRefuses(t *testing.T) {
	m := Survey(field)
	places := make([]Place, Starts)
	for i := range places {
		places[i] = Place{300 + i%50, 5000 + i}
	}
	l := List(places)
	secret, chance, salt, other, bound := Fresh(), From([]byte("a block")), Fresh(), Fresh(), Bind("c", "p", 0, 1)
	n, err := StartOf(secret[:], chance[:])
	require.NoError(t, err)
	at := places[n]
	first := func(path ...Place) Walk {
		return Walk{Secret: secret[:], Chance: chance[:], Path: path, NewSalt: other[:]}
	}
	later := func(path ...Place) Walk { return Walk{Salt: salt[:], Path: path, NewSalt: other[:]} }
	solve := func(w Walk, change func(c *walk)) error {
		c, _, err := fill(m, l, w, bound, false)
		require.NoError(t, err)
		if change != nil {
			change(c)
		}
		return test.IsSolved(&walk{}, c, ecc.BN254.ScalarField())
	}
	require.NoError(t, solve(first(at, Place{at.X + 1, at.Y + 1}), nil))
	require.NoError(t, solve(later(Place{99, 9000}, Place{98, 9000}), nil))

	require.Error(t, solve(first(Place{at.X + 1, at.Y}), nil), "a start that chance did not choose")
	require.Error(t, solve(first(at), func(c *walk) { c.First = 0 }), "a first walk that calls itself a later one")
	require.Error(t, solve(later(at), func(c *walk) { c.First = 1 }), "a later walk that calls itself a first one")
	require.Error(t, solve(later(Place{99, 9000}, Place{100, 9000}), nil), "a closed square")
	require.Error(t, solve(later(Place{99, 9000}, Place{101, 9000}), nil), "a step of two")
	require.Error(t, solve(later(Place{99, 9000}, Place{99, 9002}), nil), "a step of two the other way")
	require.Error(t, solve(later(Place{99, 9000}, Place{98, 9000}), func(c *walk) { c.To = c.From }), "another end")
	require.Error(t, solve(later(Place{50, 50}), func(c *walk) { c.X, c.Y = 50+Side, 49 }), "a place written in another way")
	// Over the edge: from the first square of a row to the last one of the row above.
	require.Error(t, solve(later(Place{1, 9000}, Place{0, 9000}), nil), "the edge")
	require.Error(t, solve(later(Place{0, 9000}, Place{Side - 1, 8999}), func(c *walk) { c.DX[0], c.DY[0] = -1, 0 }), "over the edge")
	require.Error(t, solve(later(Place{99, 9000}, Place{100, 9000}), func(c *walk) { // a map of one's own
		c.Crossed[0].Open[0], c.Crossed[0].Open[1] = c.Crossed[1].Open[0], c.Crossed[1].Open[1]
	}), "a changed map")
	require.Error(t, solve(later(Place{99, 9000}), func(c *walk) { c.Col[0], c.Row[0] = 3+Side, 7 }), "a column outside of its block")
}

func TestFits(t *testing.T) {
	path := []Place{{500, 500}}
	for i := range 400 {
		path = append(path, Place{501 + i, 500})
	}
	require.Equal(t, 1+11+12*16, Fits(path))
	path = path[:1]
	for range 400 {
		path = append(path, path[0])
	}
	require.Equal(t, Steps+1, Fits(path))
}
