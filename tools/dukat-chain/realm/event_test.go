package realm

import (
	"testing"

	"github.com/stretchr/testify/require"
)

// Two squares more or less, whatever a watchtower gives, and two pieces of wood beside a workshop's.
func TestWhatBeepDoesToATrip(t *testing.T) {
	for event, want := range map[uint32][2]int{NoEvent: {1, 4}, SleepyWatch: {3, 4}, KeenWatch: {-1, 4}, FallenTrees: {1, 6}} {
		trip, err := Begin(Start{World: World{Seed: "Pip"}, Number: 1, X: Gates("Pip")[0].X, Y: Gates("Pip")[0].Y, Friend: -1, Quiet: 1, Bag: [2]int{4, 2}, Event: event}, nil, nil)
		require.NoError(t, err)
		require.Equal(t, want[0], trip.lateness())
		require.Equal(t, want[1], trip.Wood)
		require.Equal(t, 2, trip.Stone)
	}
}
