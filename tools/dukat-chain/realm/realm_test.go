package realm_test

import (
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

func start(t *testing.T, gate int) realm.Start {
	g := realm.Gates("Pip")
	require.Greater(t, len(g), 8)
	return realm.Start{Seed: "Pip", Player: "dukat1someone", X: g[gate].X, Y: g[gate].Y, Friend: -1, Room: realm.LandsEach}
}

func TestAWholeTripAndItsReplay(t *testing.T) {
	t.Parallel()
	for gate := range 4 {
		s := start(t, gate*2)
		begin := time.Now()
		p, err := pilot.Trip(s)
		if err != nil {
			t.Errorf("gate %d: %v", gate, err)
			continue
		}
		var work uint64
		played := time.Now()
		again, err := realm.Replay(s, p.Log, func(n uint64) { work += n })
		require.NoError(t, err)
		t.Logf("gate %d: %d ticks, %d hearts, %d beaten, %d lands awake, log %d bytes, work %d M, played in %v, replayed in %v", gate, p.Tick, p.Hearts,
			p.Beaten, len(p.Awake()), len(p.Log), work/1e6, played.Sub(begin), time.Since(played))
		require.Equal(t, p.Finds, again.Finds)
		require.Equal(t, p.Camps, again.Camps)
		require.Len(t, again.Camps, 1)
		require.False(t, again.Fell)
	}
}
