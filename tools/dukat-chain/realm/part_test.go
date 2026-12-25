package realm_test

import (
	"math"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

func TestAPlanetHasNoEnd(t *testing.T) {
	seed, tries := realm.PartSeed("Pip", 0, 0)
	require.Equal(t, []any{"Pip", 0}, []any{seed, tries}, "the first part is the planet as it always was")
	seen := map[string]bool{"Pip": true}
	for _, at := range [][2]int32{{1, 0}, {-1, 0}, {0, 1}, {0, -1}, {3, -7}, {math.MaxInt32, math.MinInt32}} {
		seed, tries := realm.PartSeed("Pip", at[0], at[1])
		again, _ := realm.PartSeed("Pip", at[0], at[1])
		require.Equal(t, seed, again)
		require.False(t, seen[seed])
		seen[seed] = true
		sizes := realm.World{Seed: seed}.ContinentSizes()
		t.Logf("%d: %d looks, continents of %d lands, %d temples", at, tries, sizes, len(realm.Gates(seed)))
		require.GreaterOrEqual(t, sizes[realm.PartContinents-1], realm.PartLands)
		require.NotEmpty(t, realm.Gates(seed))
		// Open sea lies at every edge, so the parts belong together.
		w := realm.World{Seed: seed}
		for n := 0; n < realm.Side; n += 512 {
			for _, p := range [][2]int{{n, 0}, {0, n}, {n, realm.Side - 1}, {realm.Side - 1, n}} {
				require.False(t, realm.Dry(w.Look(p[0], p[1], 1, 1).Tiles[0]), p)
			}
		}
	}
	at := func(id, of uint32, east, south int32) realm.Planet {
		return realm.Planet{Id: id, Of: of, East: east, South: south}
	}
	require.Equal(t, 256, realm.Way(at(1, 0, 0, 0), at(9, 1, 1, 0)))
	require.Equal(t, 256, realm.Way(at(8, 1, 1, -1), at(9, 1, 0, 0-2)))
	require.Equal(t, 384, realm.Way(at(1, 0, 0, 0), at(9, 1, 3, -2)))
	require.Equal(t, 512, realm.Way(at(8, 1, math.MinInt32, 1), at(9, 1, math.MaxInt32, 0)))
	require.Equal(t, realm.SeaLong(2, 4), realm.Way(at(2, 0, 1, 0), at(4, 3, 1, 0)), "between planets as before")
	_, _, err := at(9, 1, math.MaxInt32, 1).Next(2)
	require.Error(t, err)
}
