package realm_test

import (
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

func TestLairs(t *testing.T) {
	t.Parallel()
	// Good planets, found once with realm.Good.
	seeds := []string{"Pip", "planet 410", "planet 674", "planet 1408", "planet 2445", "planet 2735", "planet 2851", "planet 3009"}
	for _, seed := range seeds {
		realm.Gates(seed)
		begin := time.Now()
		all := realm.Lairs(seed)
		took := time.Since(begin)
		dry := [6]int{}
		for age := range dry {
			for _, l := range all {
				if realm.Dry((realm.World{Seed: seed, Tide: age * realm.TidesEach}).Look(l.X, l.Y, 1, 1).Tiles[0]) {
					dry[age]++
				}
			}
		}
		t.Logf("%.12s: %d lairs in %v, dry by age %v", seed, len(all), took, dry)
		require.Len(t, all, len(realm.Beasts))
		for _, l := range all {
			require.GreaterOrEqual(t, realm.Level(seed, l.X/realm.LandSide, l.Y/realm.LandSide), 2)
		}
	}
}

// Every monster can be reached from a temple and beaten, by a program that fights as well as a good player.
func TestTheMonstersCanBeBeaten(t *testing.T) {
	t.Parallel()
	for i, beast := range realm.Beasts {
		t.Run(beast.Name, func(t *testing.T) {
			t.Parallel()
			won := 0
			for number := range uint64(4) {
				s := start(t, 0)
				s.Number = number
				p, err := pilot.Hunt(s, i)
				require.NotNil(t, p, "%v", err)
				t.Logf("try %d: %d ticks, %d hearts, %d lands awake, beaten %d, slain %b, at %d %d: %v", number, p.Tick, p.Hearts, len(p.Awake()), p.Beaten, p.Slain, p.X, p.Y, err)
				if err != nil {
					continue
				}
				won++
				require.Equal(t, uint32(1)<<i, p.Slain)
				s.X, s.Y = p.Start.X, p.Start.Y
				again, err := realm.Replay(s, p.Log, nil)
				require.NoError(t, err)
				require.Equal(t, p.Slain, again.Slain)
			}
			require.Positive(t, won)
		})
	}
}

func TestPatrons(t *testing.T) {
	t.Parallel()
	with := func(god int) *realm.Trip {
		s := start(t, 2)
		s.Patron = god
		one, err := realm.Begin(s, nil, nil)
		require.NoError(t, err)
		return one
	}
	require.Equal(t, "Asclepius", realm.Patrons[4].God)
	require.Equal(t, with(0).Hearts+1, with(5).Hearts)
	rests := func(god int) (ticks int) {
		one := with(god)
		require.NoError(t, one.Do(realm.Strike, nil))
		for one.Do(realm.Strike, nil) != nil {
			require.NoError(t, one.Do(realm.Stay, nil))
			ticks++
		}
		return ticks
	}
	require.Equal(t, rests(0)-1, rests(1), "Athena")
	require.Equal(t, realm.Planks+1, realm.Player{Patron: 6}.Planks())
	require.Equal(t, realm.Goods{Wood: 90, Ore: 27}, realm.Player{Patron: 7}.Pays(realm.Goods{Wood: 100, Ore: 30}))
	for i, l := range realm.Labours {
		require.NotEmpty(t, l.Title)
		if l.Beast > 0 {
			require.Contains(t, l.Name, realm.Beasts[l.Beast-1].Name[len(realm.Beasts[l.Beast-1].Name)-4:], i)
		}
	}
}

// Nobody owns a lair, so everyone can come and meet its monster.
func TestALairBelongsToEveryone(t *testing.T) {
	t.Parallel()
	for i, lair := range realm.Lairs("Pip") {
		s := start(t, 0)
		s.X, s.Y = lair.X+20, lair.Y
		p, err := realm.Begin(s, nil, nil)
		if err != nil {
			continue
		}
		require.ErrorContains(t, p.Claim(), "lair", i)
		return
	}
	t.Fatal("no lair to stand beside")
}
