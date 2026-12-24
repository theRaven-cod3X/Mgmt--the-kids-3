package realm_test

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"math/rand/v2"
	"slices"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

func start(t *testing.T, gate int) realm.Start {
	g := realm.Gates("Pip")
	require.Greater(t, len(g), 8)
	return realm.Start{World: realm.World{Seed: "Pip"}, Player: "dukat1someone", X: g[gate].X, Y: g[gate].Y, Friend: -1, Room: realm.LandsEach}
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

func TestTheSeaTakesTheLandAgeByAge(t *testing.T) {
	t.Parallel()
	before, beforeTiles := 101, []byte(nil)
	for age := range realm.AgeNames {
		w := realm.World{Seed: "Pip", Tide: age * realm.TidesEach}
		require.Equal(t, age, w.Age())
		g := w.Look(0, 0, 256, 64)
		dry := 0
		for i, tile := range g.Tiles {
			if realm.Dry(tile) {
				dry++
				require.True(t, beforeTiles == nil || realm.Dry(beforeTiles[i]), "nothing comes out of the sea again")
			}
		}
		share := dry * 100 / len(g.Tiles)
		t.Logf("%s: %d%% is dry", realm.AgeNames[age], share)
		require.Less(t, share, before)
		before, beforeTiles = share, g.Tiles
	}
	require.Greater(t, before, 0)
	require.Equal(t, realm.World{Seed: "Pip", Tide: realm.LastTide}.Sea(), realm.World{Seed: "Pip", Tide: 5000}.Sea())
	for i := range 256 { // the ocean goes all the way around
		for _, at := range []int{i, 255*256 + i, i * 256, i*256 + 255} {
			require.False(t, realm.Dry(realm.World{Seed: "Pip"}.Look(0, 0, 256, 64).Tiles[at]))
		}
	}
}

// A piece of the world is the same whether it is worked out alone or as part of a bigger one, and on every computer.
func TestTheWorldIsTheSameFromEverywhere(t *testing.T) {
	t.Parallel()
	w := realm.World{Seed: "Pip", Tide: 20}
	big := w.Look(5000, 5000, 300, 1)
	small := w.Look(5100, 5200, 40, 1)
	for i, tile := range small.Tiles {
		at := (200+i/40)*300 + 100 + i%40
		require.Equal(t, big.Tiles[at], tile)
		require.Equal(t, big.Heights[at], small.Heights[i])
	}
	// Written down once. If this fails, the world people know has changed, and no running chain may get that.
	sum := sha256.New()
	for _, at := range [][2]int{{5000, 5000}, {9000, 3000}} {
		l := w.MakeLand(at[0]/realm.LandSide, at[1]/realm.LandSide)
		sum.Write(l.Tiles)
		sum.Write(l.Heights)
		fmt.Fprint(sum, l.Habitats)
	}
	fmt.Fprint(sum, realm.Gates("Pip"))
	require.Equal(t, "009448dcc5776f14", hex.EncodeToString(sum.Sum(nil))[:16])
}

func TestAFalseLogIsRefused(t *testing.T) {
	t.Parallel()
	s := start(t, 2)
	p, err := pilot.Trip(s)
	require.NoError(t, err)
	refused := func(change func(realm.Start, realm.Log) (realm.Start, realm.Log)) {
		t.Helper()
		s, log := change(s, slices.Clone(p.Log))
		again, err := realm.Replay(s, log, nil)
		if err == nil { // it may be another true trip, but never with the same gains
			require.NotEqual(t, p.Camps, again.Camps)
		}
	}
	refused(func(s realm.Start, l realm.Log) (realm.Start, realm.Log) { return s, l[:len(l)-1] })
	refused(func(s realm.Start, l realm.Log) (realm.Start, realm.Log) { return s, l[1:] })
	refused(func(s realm.Start, l realm.Log) (realm.Start, realm.Log) { return s, append(l, realm.Stay) })
	refused(func(s realm.Start, l realm.Log) (realm.Start, realm.Log) { return s, realm.Log{realm.Camp, realm.Home} })
	refused(func(s realm.Start, l realm.Log) (realm.Start, realm.Log) { s.X++; return s, l })
	refused(func(s realm.Start, l realm.Log) (realm.Start, realm.Log) { s.Room = 0; return s, l })
	refused(func(s realm.Start, l realm.Log) (realm.Start, realm.Log) { return s, make(realm.Log, realm.MaxLog+1) })
	refused(func(s realm.Start, l realm.Log) (realm.Start, realm.Log) { return s, realm.Log{realm.Befriend, 9} })
	refused(func(s realm.Start, l realm.Log) (realm.Start, realm.Log) { return s, realm.Log{realm.Befriend} })
	// No bytes at all may bring a validator down.
	dice := rand.New(rand.NewPCG(3, 4))
	for range 60 {
		log := make(realm.Log, dice.IntN(300))
		for i := range log {
			log[i] = byte(dice.Uint32())
		}
		_, _ = realm.Replay(s, log, nil)
	}
}

func TestATripEndsWhenThePlayerFalls(t *testing.T) {
	t.Parallel()
	s := start(t, 1)
	fell := 0
	for number := range uint64(4) {
		s.Number = number
		p, err := pilot.New(s)
		require.NoError(t, err)
		for !p.Over { // walks towards enemies and never strikes
			way := byte(realm.Stay)
			best := 1 << 20
			for _, e := range p.Enemies() {
				if far := max(e.X-p.X, p.X-e.X) + max(e.Y-p.Y, p.Y-e.Y); far < best {
					best = far
					way = [3][3]byte{{8, 1, 2}, {7, 0, 3}, {6, 5, 4}}[1+cmp(e.Y, p.Y)][1+cmp(e.X, p.X)]
				}
			}
			require.NoError(t, p.Act(way))
			require.LessOrEqual(t, p.Tick, realm.MaxTicks)
		}
		if p.Hearts == 0 {
			fell++
		}
		require.True(t, p.Fell)
		require.Empty(t, p.Finds)
		again, err := realm.Replay(s, p.Log, nil)
		require.NoError(t, err)
		require.Equal(t, p.Tick, again.Tick)
	}
	require.Positive(t, fell, "enemies have to be a danger")
}

func cmp(a, b int) int {
	switch {
	case a > b:
		return 1
	case a < b:
		return -1
	}
	return 0
}

func TestGifts(t *testing.T) {
	t.Parallel()
	s := start(t, 2)
	s.Friend = 0 // the tortoise
	p, err := pilot.New(s)
	require.NoError(t, err)
	require.Equal(t, 6, p.Hearts)
	require.Len(t, realm.AllSpecies, 9)
	// An otter swims: somewhere there is a square it can stand on and others cannot.
	w := realm.World{Seed: "Pip", Tide: 40}
	for _, g := range realm.Gates("Pip") {
		plain, err1 := realm.Begin(realm.Start{World: w, X: g.X, Y: g.Y, Friend: -1}, nil, nil)
		otter, err2 := realm.Begin(realm.Start{World: w, X: g.X, Y: g.Y, Friend: 3}, nil, nil)
		if err1 != nil || err2 != nil {
			continue
		}
		for i := range realm.LandSide * realm.LandSide {
			x, y := g.X/realm.LandSide*realm.LandSide+i%realm.LandSide, g.Y/realm.LandSide*realm.LandSide+i/realm.LandSide
			if otter.Stand(x, y) && !plain.Stand(x, y) {
				return
			}
		}
	}
	t.Fatal("no shallow water beside any gate")
}
