package realm_test

import (
	"crypto/sha256"
	"fmt"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

func secretOf(i int) []byte {
	sum := sha256.Sum256(fmt.Append(nil, "secret ", i))
	return sum[:]
}

func startAt(w realm.World, at realm.SetDown) realm.Start {
	return realm.Start{World: w, Player: "somebody", Number: 1, X: int(at.X), Y: int(at.Y), Raft: at.Raft, Friend: -1, Room: realm.LandsEach}
}

func TestChanceSetsDownOnGoodGroundOrNearACoast(t *testing.T) {
	for _, seed := range []string{"Pip", "other"} {
		for _, tide := range []int{0, 30, 56} {
			w, lands, rafts := realm.World{Seed: seed, Tide: tide}, map[int]bool{}, 0
			for i := range 60 {
				at, err := w.SetDown(secretOf(i), []byte("chance"))
				require.NoError(t, err)
				same, err := w.SetDown(secretOf(i), []byte("chance"))
				require.NoError(t, err)
				require.Equal(t, at, same)
				require.Equal(t, at.Raft, !realm.Dry(w.Look(int(at.X), int(at.Y), 1, 1).Tiles[0]))
				require.Less(t, realm.Level(seed, at.Land()%realm.Lands, at.Land()/realm.Lands), 4)
				lands[at.Land()] = true
				if at.Raft {
					rafts++
				}
				if i < 6 {
					_, err = realm.Begin(startAt(w, at), nil, nil)
					require.NoError(t, err)
				}
			}
			require.Greater(t, len(lands), 20, "%s %d", seed, tide)
			require.Greater(t, rafts, 1)
			require.Less(t, rafts, 20)
		}
	}
	_, err := realm.World{Seed: "Pip", Tide: realm.LastTide}.SetDown(secretOf(1), nil)
	require.Error(t, err, "only peaks are left")
}

func TestARaftCarriesToTheShoreAndNoFurther(t *testing.T) {
	w := realm.World{Seed: "Pip"}
	tried := 0
	for i := 0; tried < 3; i++ {
		at, err := w.SetDown(secretOf(i), nil)
		require.NoError(t, err)
		if !at.Raft {
			continue
		}
		tried++
		p, err := pilot.New(startAt(w, at))
		require.NoError(t, err)
		require.True(t, p.Afloat)
		require.Error(t, p.Claim(), "no camp on the water")
		dry := func(x, y int) bool { return realm.Dry(w.Look(x, y, 1, 1).Tiles[0]) }
		var last [2]int
		require.NoError(t, p.Go(func(x, y int) bool {
			if !p.Afloat {
				return true
			}
			last = [2]int{p.X, p.Y}
			return dry(x, y)
		}))
		require.False(t, p.Afloat)
		require.True(t, dry(p.X, p.Y))
		require.False(t, p.Stand(last[0], last[1]), "the raft stays on the beach")
	}
}

func TestOnlyADrownedCampIsBuiltAgain(t *testing.T) {
	s := start(t, 2)
	p, err := pilot.Trip(s)
	require.NoError(t, err)
	camp := p.Camps[0]
	s.Number, s.X, s.Y = 2, camp.X, camp.Y
	s.Owns = func(land int) bool { return land == camp.Land }
	for _, lost := range []bool{false, true} {
		s.Lost = func(int) bool { return lost }
		q, err := pilot.New(s)
		require.NoError(t, err)
		require.NoError(t, q.Gather(s.MakeLand(s.X/realm.LandSide, s.Y/realm.LandSide)))
		if lost {
			require.NoError(t, q.Act(realm.Camp))
			require.True(t, q.Camps[0].Own)
		} else {
			require.ErrorContains(t, q.Act(realm.Camp), "can't be moved")
		}
	}
}

func TestEachCampCostsTwiceAsMuch(t *testing.T) {
	for freed, fee := range []int{20, 40, 80, 160, 320, 320} { // nobody frees a fifth one
		require.Equal(t, fee, realm.Player{Freed: uint32(freed)}.CampFee())
	}
}
