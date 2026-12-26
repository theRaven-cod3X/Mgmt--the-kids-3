package puzzle

import (
	"slices"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
)

// The rule itself has to refuse a false answer, whatever a changed wallet writes down.
func TestTheRuleTakesOnlyTheAnswer(t *testing.T) {
	s := Search{Seed: []byte("a day"), Shape: 0, Finder: "somebody"}
	nonce, ok := s.Look(3_900_000, 1<<28) // near the one of the other test, so that it does not take long
	require.True(t, ok)
	f, _ := s.Try(nonce)
	pair := f.Given.answers(f.End)[0]
	rules, err := Rules()
	require.NoError(t, err)
	bound := hidden.From([]byte("me"))
	solved := func(f Found, squares ...int) error {
		all, err := f.fill(squares, bound)
		require.NoError(t, err)
		return rules.IsSolved(all)
	}
	require.NoError(t, solved(f, pair[:]...))
	alive := slices.IndexFunc(framed[:], f.Given.has)
	empty := slices.IndexFunc(framed[:], func(p int) bool { return !f.Given.has(p) && p != pair[0] && p != pair[1] })
	require.Error(t, solved(f, pair[0]))
	require.Error(t, solved(f, pair[0], framed[empty]))
	require.Error(t, solved(f, pair[0], pair[1], framed[empty]))
	require.Error(t, solved(f, pair[0], framed[alive]), "a square that lives already")
	other := f
	other.End.flip(0)
	require.Error(t, solved(other, pair[:]...))
	full := f // both squares given already
	full.Given.flip(pair[0])
	full.Given.flip(pair[1])
	require.Error(t, solved(full))
	require.Error(t, solved(full, pair[:]...))
}
