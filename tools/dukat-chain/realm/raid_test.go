package realm_test

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

func target(t *testing.T, s realm.Start) realm.Raid {
	for _, d := range [][2]int{{1, 0}, {0, 1}, {-1, 0}, {0, -1}, {1, 1}, {-1, -1}} {
		l := s.MakeLand(s.X/realm.LandSide+d[0], s.Y/realm.LandSide+d[1])
		if !l.Ownable() {
			continue
		}
		for i := range l.Tiles {
			at := (i + len(l.Tiles)/2 + 128) % len(l.Tiles)
			if l.Tiles[at] == realm.Grass {
				x, y := l.X*realm.LandSide+at%realm.LandSide, l.Y*realm.LandSide+at/realm.LandSide
				if p, err := pilot.New(s); err == nil && p.Go(func(a, b int) bool { return max(a-x, x-a, b-y, y-b) <= 2 }) == nil {
					return realm.Raid{Land: uint32(l.Y*realm.Lands + l.X), X: uint32(x), Y: uint32(y)}
				}
				break
			}
		}
	}
	t.Fatal("no land to attack")
	return realm.Raid{}
}

// A full defence stops whoever stands and trades blows. Whoever steps back in time can still win.
func TestAnAttackAndItsReplay(t *testing.T) {
	t.Parallel()
	s := start(t, 2)
	attack := func(bold bool, r realm.Raid) (*pilot.Pilot, realm.Start, error) {
		s := s
		s.Raid = &r
		p, err := pilot.New(s)
		require.NoError(t, err)
		p.Bold = bold
		return p, s, p.Raid()
	}
	r := target(t, s)
	_, _, err := attack(true, r)
	require.NoError(t, err, "a camp nobody prepared falls to anybody")
	for formation := range uint32(len(realm.Formations)) {
		r.Formation, r.Hoplites, r.Helpers = formation, realm.MostHoplites, realm.MostHelpers
		p, _, err := attack(true, r)
		require.Error(t, err)
		require.True(t, p.Fell)
		require.False(t, p.Conquered)
		p, with, err := attack(false, r)
		require.NoError(t, err)
		require.GreaterOrEqual(t, p.Beaten, 16)
		t.Logf("%s: a careful attacker takes %d ticks and keeps %d hearts", realm.Formations[formation].Name, p.Tick, p.Hearts)
		cells := uint64(0)
		again, err := realm.Replay(with, p.Log, func(n uint64) { cells += n })
		require.NoError(t, err)
		require.True(t, again.Conquered)
		require.Less(t, cells/100, uint64(3_000_000), "in gas")
		_, err = realm.Replay(s, p.Log, nil)
		require.Error(t, err, "without saying whom it attacks")
	}
	r.Hoplites++
	s.Raid = &r
	_, err = pilot.New(s)
	require.Error(t, err)
	r.Hoplites, r.X = 0, 0
	_, err = pilot.New(s)
	require.Error(t, err)
}

func TestAStakeAndAChallenge(t *testing.T) {
	t.Parallel()
	require.Equal(t, []uint32{1, 64, 65}, realm.Around(0))
	require.Len(t, realm.Around(70), 8)

	daily := realm.Goods{Wood: 4, Ore: 4, Fish: 4, Grain: 8}
	_, enough := realm.Goods{Wood: 100, Grain: 39}.Stake(daily)
	require.False(t, enough)
	stake, enough := realm.Goods{Wood: 100, Grain: 41, Fish: 7}.Stake(daily)
	require.True(t, enough)
	require.Equal(t, realm.Goods{Wood: 100, Grain: 40}, stake)

	l := realm.LandNFT{BannerUntil: 100, PeaceUntil: 10, Challenge: &realm.Challenge{Player: "rival", Until: 50, Stake: stake}}
	require.Equal(t, []bool{false, true, true, false}, []bool{l.Open(9), l.Open(10), l.Open(99), l.Open(100)})
	require.NotNil(t, l.Challenged("rival", 49))
	require.Nil(t, l.Challenged("other", 49))
	require.Nil(t, l.Challenged("rival", 50))
	require.Zero(t, l.Won(49))
	require.Equal(t, stake, l.Won(50))
	require.Zero(t, l.Won(51), "a stake is won once")
}
