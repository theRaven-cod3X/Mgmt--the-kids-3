package realm_test

import (
	"context"
	"sync/atomic"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

func TestAPlanetHasContinentsAndTheFinishedBoard(t *testing.T) {
	t.Parallel()
	board := make([]byte, realm.PlanetBoard*realm.PlanetBoard/8)
	for y := 8; y < realm.PlanetBoard-8; y += 16 { // blocks all over, and one blinker
		for x := 8; x < realm.PlanetBoard-8; x += 16 {
			for _, i := range []int{0, 1, realm.PlanetBoard, realm.PlanetBoard + 1} {
				at := y*realm.PlanetBoard + x + i
				board[at/8] |= 1 << (at % 8)
			}
		}
	}
	q := realm.PlanetQuestion{Chain: "test", World: "w", Board: realm.BoardHash(board), Solver: "somebody"}
	var tries atomic.Uint64
	nonce, err := q.Search(t.Context(), 4, &tries)
	require.NoError(t, err)
	seed := q.Seed(nonce)
	sizes := realm.World{Seed: seed}.ContinentSizes()
	t.Logf("after %d tries: number %d gives continents of %v lands and %d temples", tries.Load(), nonce, sizes, len(realm.Gates(seed)))
	require.GreaterOrEqual(t, len(sizes), realm.Continents)
	require.GreaterOrEqual(t, sizes[realm.Continents-1], realm.ContinentLands)
	require.True(t, realm.Good(seed))
	q.Solver = "somebody else"
	require.NotEqual(t, seed, q.Seed(nonce))

	first, ok := realm.FirstLand(seed)
	require.True(t, ok)
	w := realm.World{Seed: seed, Grown: &realm.Grown{Land: first.Land(), Board: board}}
	l := w.MakeLand(first.X/realm.LandSide, first.Y/realm.LandSide)
	require.True(t, l.Ownable())
	require.Len(t, l.Habitats, 15*15, "every shape on the board has its place")
	require.Equal(t, 8, l.Habitats[0].Cells[0][0])
	for _, g := range realm.Gates(seed) {
		require.NotEqual(t, first.Land(), g.Land())
	}
	// Everywhere else the planet is what its seed makes of it.
	x := (first.X/realm.LandSide + 1) % realm.Lands
	require.Equal(t, realm.World{Seed: seed}.MakeLand(x, first.Y/realm.LandSide), w.MakeLand(x, first.Y/realm.LandSide))

	stopped, stop := context.WithCancel(t.Context())
	stop()
	_, err = q.Search(stopped, 2, &tries)
	require.Error(t, err)
}

func TestAPlanetsName(t *testing.T) {
	for _, bad := range []string{"", "x", "<b>hi</b>", "a planet with a name that is far too long", "one\u202etwo",
		"a\u0301\u0301\u0301\u0301b", "\u0301ab", "a \u0301b", "ab\u200c", "a\u200c\u200cb", "1\u200cb", "a\ufe0fb", "a\u034fb", "a\u20ddb"} {
		_, err := realm.PlanetName(bad)
		require.Error(t, err, bad)
	}
	for in, out := range map[string]string{"  New   Ithaca ": "New Ithaca", "Říp 2": "Říp 2", "Pip’s": "Pip’s",
		"मृत सागर": "मृत सागर", "อ่าวมังกร": "อ่าวมังกร", "সোনার বাংলা": "সোনার বাংলা", "می\u200cخواهم": "می\u200cخواهم", "Việt": "Việt"} {
		got, err := realm.PlanetName(in)
		require.NoError(t, err)
		require.Equal(t, out, got)
	}
}
