package hidden

import (
	"testing"

	"github.com/consensys/gnark-crypto/ecc"
	"github.com/consensys/gnark/test"
	"github.com/stretchr/testify/require"
)

func findList() *FindList {
	places := make([]Place, Starts)
	for i := range places {
		places[i] = Place{i%64*256 + 100, i/64*256 + 100}
	}
	return Lay(places)
}

// The rule itself refuses every find that is none, whoever writes it down.
func TestTheRuleOfFindsRefuses(t *testing.T) {
	l := findList()
	secret, chance, salt, had, next, bound := Fresh(), From([]byte("a block")), Fresh(), Fresh(), Fresh(), BindFind("c", "p", 0)
	const which = 3*64 + 5
	lies := l.Places[which]
	at := func(x, y int) Find {
		return Find{At: Place{lies.X + x, lies.Y + y}, Salt: salt[:], Secret: secret[:], Chance: chance[:], Store: Goods{5, 0, 1 << 31, 7}, StoreSalt: had[:], AfterSalt: next[:]}
	}
	solve := func(f Find, which int, change func(c *find)) error {
		c, _, _, err := fillFind(l, f, which, bound)
		require.NoError(t, err)
		if change != nil {
			change(c)
		}
		return test.IsSolved(&find{}, c, ecc.BN254.ScalarField())
	}
	for _, d := range [][2]int{{0, 0}, {Near, -Near}, {-Near, Near}} {
		require.Equal(t, which, l.Beside(at(d[0], d[1]).At))
		require.NoError(t, solve(at(d[0], d[1]), which, nil))
	}
	require.Equal(t, -1, l.Beside(at(Near+1, 0).At))
	for _, d := range [][2]int{{Near + 1, 0}, {-Near - 1, 0}, {0, Near + 1}, {0, -Near - 1}} {
		require.Error(t, solve(at(d[0], d[1]), which, nil), "too far away")
	}
	require.Error(t, solve(at(0, 0), which, func(c *find) { c.FindX = lies.X + 1 }), "a find of one's own")
	other, err := Spent(secret[:], which+1)
	require.NoError(t, err)
	require.Error(t, solve(at(0, 0), which, func(c *find) { c.Spent = other[:] }), "the mark of another find")
	require.Error(t, solve(at(0, 0), which, func(c *find) { c.Secret = had[:] }), "another secret")
	require.Error(t, solve(at(0, 0), which, func(c *find) { c.Which[0] = 5 }), "no number")

	kind, err := KindOf(secret[:], chance[:], which)
	require.NoError(t, err)
	for { // a chance that would have brought something else
		better := Fresh()
		if other, err := KindOf(secret[:], better[:], which); err == nil && other != kind {
			require.Error(t, solve(at(0, 0), which, func(c *find) { c.Chance = better[:] }), "another chance")
			break
		}
	}
	for i := range Kinds {
		more := at(0, 0).Store
		more[i] += FindSize
		note, err := more.Note(next[:])
		require.NoError(t, err)
		err = solve(at(0, 0), which, func(c *find) { c.After = note[:] })
		if i == kind {
			require.NoError(t, err)
		} else {
			require.Error(t, err, "a good of one's own choice")
		}
	}
	all := at(0, 0).Store
	all[kind] += FindSize + 1
	note, err := all.Note(next[:])
	require.NoError(t, err)
	require.Error(t, solve(at(0, 0), which, func(c *find) { c.After = note[:] }), "more than lies there")
}

// Every kind comes up about as often.
func TestChanceIsFair(t *testing.T) {
	secret, chance, n := Fresh(), Fresh(), [Kinds]int{}
	for i := range Starts {
		kind, err := KindOf(secret[:], chance[:], i)
		require.NoError(t, err)
		n[kind]++
	}
	for _, n := range n {
		require.InDelta(t, Starts/Kinds, n, 160) // nearly six standard deviations
	}
}

func TestTheRuleOfStoresRefuses(t *testing.T) {
	salt, next, bound := Fresh(), Fresh(), BindTake("c", "p", 0)
	store, out := Goods{10, 20, 0, 5}, Goods{10, 1, 0, 0}
	c := func(left Goods, out Goods) *take {
		before, err := store.Note(salt[:])
		require.NoError(t, err)
		after, err := left.Note(next[:])
		require.NoError(t, err)
		c := PublicTake{before, after, bound, out}.circuit()
		for i, n := range store {
			c.Store[i] = n
		}
		c.StoreSalt, c.AfterSalt = salt[:], next[:]
		return c
	}
	require.NoError(t, test.IsSolved(&take{}, c(Goods{0, 19, 0, 5}, out), ecc.BN254.ScalarField()))
	require.Error(t, test.IsSolved(&take{}, c(Goods{0, 20, 0, 5}, out), ecc.BN254.ScalarField()), "it is not taken away")
	bad := c(Goods{0, 19, 0, 5}, out)
	bad.Store[0] = 11
	require.Error(t, test.IsSolved(&take{}, bad, ecc.BN254.ScalarField()), "another store")
	// More than there is would leave less than nothing. No note of 32 bits a good can say that, so the rule has to see it.
	require.Error(t, test.IsSolved(&take{}, c(Goods{1<<32 - 1, 19, 0, 5}, Goods{11, 1, 0, 0}), ecc.BN254.ScalarField()))
	_, _, _, err := WitnessTake(store, Goods{11}, salt[:], next[:], bound)
	require.Error(t, err)
	require.NotEqual(t, EmptyStore, Number{})
}
