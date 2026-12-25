package realm_test

import (
	"math"
	"slices"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

func TestHarvest(t *testing.T) {
	t.Parallel()
	w := realm.World{Seed: "Pip"}
	kinds, most := map[string]int{}, uint64(0)
	var high realm.LandNFT
	for i := range 160 { // lands from all over
		x, y := 8+i%16*3, 8+i/16*5
		l := w.MakeLand(x, y)
		if !l.Ownable() {
			continue
		}
		d := realm.Daily(l.Tiles)
		sum := d.Wood + d.Ore + d.Fish + d.Grain
		most = max(most, sum)
		require.GreaterOrEqual(t, min(d.Wood, d.Ore, d.Fish, d.Grain), uint64(4), "everything can be built everywhere, if slowly")
		require.Less(t, sum, uint64(400))
		switch max(d.Wood, d.Ore, d.Fish, d.Grain) {
		case d.Wood:
			kinds["wood"]++
		case d.Ore:
			kinds["ore"]++
		case d.Fish:
			kinds["fish"]++
		default:
			kinds["grain"]++
		}
		for at, tile := range l.Tiles {
			if high.Number == 0 && tile == realm.Rock {
				high = realm.LandNFT{Number: uint32(y*realm.Lands + x), X: uint32(x*realm.LandSide + at%realm.LandSide), Y: uint32(y*realm.LandSide + at/realm.LandSide), Collected: 1000}
			}
		}
	}
	t.Log("what these lands give most of:", kinds, "and at most in a day:", most)
	require.Len(t, kinds, 4)

	daily, waiting := w.Harvest(high, 1000+86_400*3)
	require.Equal(t, daily.Wood*3, waiting.Wood)
	_, full := w.Harvest(high, 1000+86_400*14)
	_, later := w.Harvest(high, 1000+86_400*400)
	require.Equal(t, full, later, "it waits for two weeks")
	_, before := w.Harvest(high, 10)
	require.Equal(t, realm.Goods{}, before)
	one, err := w.Cost(high, realm.Farm)
	require.NoError(t, err)
	require.Equal(t, uint64(120), one.Wood, "three times as much on rock")
	high.Buildings = []uint32{3}
	more, _ := w.Harvest(high, 1000)
	require.Equal(t, daily.Ore*7/4, more.Ore)
	_, err = w.Cost(high, realm.Farm)
	require.Error(t, err)
	_, err = w.Cost(high, 5)
	require.Error(t, err)
}

func TestAWallHoldsTheSeaBack(t *testing.T) {
	t.Parallel()
	g := realm.Gates("Pip")[0]
	l := realm.LandNFT{X: uint32(g.X), Y: uint32(g.Y)}
	when := func() int {
		for tide := range realm.LastTide + 1 {
			if (realm.World{Seed: "Pip", Tide: tide}).Asleep(l) {
				return tide
			}
		}
		return realm.LastTide + 1
	}
	last := when()
	for size := uint32(1); size <= realm.MostSize; size++ {
		l.Buildings = []uint32{0, 0, size}
		now := when()
		t.Logf("with a wall of size %d the camp sleeps at step %d", size, now)
		require.GreaterOrEqual(t, now, last+3)
		last = now
	}
}

func TestBuildingsHelpOnATrip(t *testing.T) {
	t.Parallel()
	s := start(t, 2)
	s.From(realm.LandNFT{X: uint32(s.X), Y: uint32(s.Y), Buildings: []uint32{0, 2, 0, 1, 3}})
	trip, err := realm.Begin(s, nil, nil)
	require.NoError(t, err)
	require.Equal(t, [4]int{8, 8, 8, 4}, [4]int{trip.Hearts, trip.Most(), trip.Wood, trip.Stone})
}

// Two weeks of harvest pay for all five buildings, whatever the ground, if the good a land has plenty of pays for the rest.
func TestEveryGroundPaysForEveryBuilding(t *testing.T) {
	t.Parallel()
	w := realm.World{Seed: "Pip"}
	all, plain, worst := 0, 0, 1.0
	for i := range 300 {
		x, y := 5+i%20*2+i/20%2, 5+i/20*3
		l := w.MakeLand(x, y)
		if !l.Ownable() {
			continue
		}
		at := slices.IndexFunc(l.Tiles, func(tile byte) bool { return realm.Dry(tile) && tile != realm.Rock && tile != realm.Snow })
		if at < 0 {
			continue
		}
		all++
		land := realm.LandNFT{X: uint32(x*realm.LandSide + at%realm.LandSide), Y: uint32(y*realm.LandSide + at/realm.LandSide)}
		var cost realm.Goods
		for b := range realm.Buildings {
			one, err := w.Cost(land, b)
			require.NoError(t, err)
			cost = cost.Plus(one)
		}
		daily := realm.Daily(l.Tiles)
		var store realm.Goods
		for range realm.StoreDays {
			store = store.Plus(daily)
		}
		covers := func(cost realm.Goods) float64 {
			least := math.Inf(1)
			for _, of := range [][2]uint64{{store.Wood, cost.Wood}, {store.Ore, cost.Ore}, {store.Fish, cost.Fish}, {store.Grain, cost.Grain}} {
				least = min(least, float64(of[0])/float64(max(1, of[1])))
			}
			return least
		}
		if covers(cost) >= 1 {
			plain++
		}
		worst = min(worst, covers(store.Swap(cost, daily)))
	}
	t.Logf("%d lands. Without a swap %d of them pay for all five. With it the poorest has %.0f%% of what it takes", all, plain, worst*100)
	require.Greater(t, all, 100)
	require.GreaterOrEqual(t, worst, 1.0)
}
