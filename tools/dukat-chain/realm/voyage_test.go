package realm_test

import (
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

func TestAShipCrossesTheOceanBetweenPlanets(t *testing.T) {
	require.Equal(t, []int{256, 256, 320, 512, 512}, []int{realm.SeaLong(0, 1), realm.SeaLong(4, 3), realm.SeaLong(0, 2), realm.SeaLong(0, 9), realm.SeaLong(1, 4_000_000_000)})
	arrived, straight := 0, 0
	for n := range uint64(12) {
		sea := realm.Passage{From: "Pip", To: "Ithaca", Length: realm.SeaLong(0, uint32(1+n%6)), Player: "somebody", Ship: 1, Number: n}
		v, log, err := pilot.Cross(sea)
		t.Logf("%d squares: %d ticks, %d planks, %v", sea.Length, v.Tick, v.Planks, err)
		if err == nil {
			arrived++
			var work uint64
			began := time.Now()
			again, err := realm.ReplayVoyage(sea, log, func(w uint64) { work += w })
			require.NoError(t, err)
			t.Logf("played again in %s, for %d gas", time.Since(began), work/100)
			require.Equal(t, []int{v.Tick, v.Planks, v.X}, []int{again.Tick, again.Planks, again.X})
			sea.Number += 100
			if _, err = realm.ReplayVoyage(sea, log, nil); err == nil {
				t.Log("the same way crosses another sea too")
			}
		}
		// Whoever does not look, and sails straight on, seldom comes through.
		blind := realm.Sail(sea, nil)
		for !blind.Over {
			require.NoError(t, blind.Steer(1))
		}
		if blind.Arrived {
			straight++
		}
	}
	t.Logf("%d of 12 careful ships arrived, and %d blind ones", arrived, straight)
	require.Equal(t, 12, arrived)
	require.Less(t, straight, 6)
	_, err := realm.ReplayVoyage(realm.Passage{Length: 256}, realm.Steered{0}, nil)
	require.ErrorContains(t, err, "other coast")
	_, err = realm.ReplayVoyage(realm.Passage{Length: 256}, realm.Steered{9}, nil)
	require.ErrorContains(t, err, "no such way")
}
