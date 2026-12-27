package realm

import (
	"bytes"
	"crypto/sha256"
	"fmt"
	"os"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/city"
)

// played is the seed of a planet from a real game, of which three rounds were won.
func played(t *testing.T) string {
	data, err := os.ReadFile("testdata/nature.txt")
	require.NoError(t, err)
	return Shaped("Pip", string(data))
}

// allOf is the same planet, if one of them held every land.
func allOf(seed string, who byte) string {
	at := strings.LastIndex(seed, "~")
	return seed[:at+1] + strings.Repeat(fmt.Sprintf("%dz", who), 204) + fmt.Sprintf("%dv", who)
}

func TestTheHolderOfTheGroundDecidesItsNature(t *testing.T) {
	seed := played(t)
	_, _, holders := shapeIn(seed)
	require.Len(t, holders, Lands*Lands)
	var tiles [beeps + 1][Snow + 1]int
	for _, who := range []byte{players, pips, beeps} {
		for _, tile := range (World{Seed: allOf(seed, who)}).Look(0, 0, 512, Side/512).Tiles {
			tiles[who][tile]++
		}
	}
	for _, water := range []int{Deep, Sea, Sand, Snow} {
		require.Equal(t, tiles[players][water], tiles[beeps][water], "the holder changes no coast")
		require.Equal(t, tiles[players][water], tiles[pips][water])
	}
	require.Greater(t, tiles[players][Grass], 2*tiles[players][Forest], "meadows")
	require.Greater(t, tiles[pips][Forest], 2*tiles[pips][Grass], "forests")
	t.Log("tiles", tiles)
	require.Greater(t, tiles[beeps][Swamp]+tiles[beeps][Rock], tiles[beeps][Grass]+tiles[beeps][Forest], "rock and swamp")
	require.Greater(t, tiles[beeps][Rock], 3*tiles[players][Rock])
	require.Zero(t, tiles[players][Swamp]+tiles[pips][Swamp])

	// Who lives there. The kinds are counted on lands of the same small worlds of Life.
	kinds := [beeps + 1][3]float64{}
	for _, who := range []byte{players, pips, beeps} {
		w := World{Seed: allOf(seed, who)}
		for n := 0; n < Lands*Lands; n += 41 {
			for _, h := range w.MakeLand(n%Lands, n/Lands).Habitats {
				if !h.Drowned {
					kinds[who][h.Kind]++
				}
			}
		}
	}
	t.Log("animals, guards and wanderers", kinds)
	require.Greater(t, kinds[players][Animal], 1.1*kinds[pips][Animal])
	require.Less(t, kinds[beeps][Animal], 0.6*kinds[pips][Animal])
	require.Less(t, kinds[players][Guard], 0.7*kinds[pips][Guard])
	require.Greater(t, kinds[beeps][Guard], 1.5*kinds[players][Guard])

	temples, lairs := [beeps + 1]int{}, [beeps + 1]int{}
	for _, g := range Gates(seed) {
		temples[holders[g.Land()]]++
	}
	for _, l := range Lairs(seed) {
		lairs[holders[l.Land()]]++
	}
	t.Log("temples", temples, "lairs", lairs)
	require.Greater(t, temples[pips], temples[players]+temples[beeps], "temples stand in Pip's forests where they can")
	first, ok := FirstLand(seed)
	require.True(t, ok)
	require.EqualValues(t, players, holders[first.Land()], "the owner's camp stands on their own ground")
}

// A lost game gives a harder world, and not a broken one.
func TestAWorldThatBeepHoldsCanBePlayed(t *testing.T) {
	seed := allOf(played(t), beeps)
	require.True(t, Good(seed))
	require.Len(t, Lairs(seed), len(Beasts))
	for age := range 4 {
		w, begin := World{Seed: seed, Tide: age * TidesEach}, 0
		chart := w.Look(0, 0, Side/farStep, farStep).Tiles
		for n := range Lands * Lands {
			if far := templeFar(seed, n%Lands, n/Lands); far > 0 && far <= downFar && good(piece(chart, n%Lands, n/Lands)) {
				begin++
			}
		}
		t.Log(AgeNames[age], begin)
		require.Greater(t, begin, []int{100, 50, 20, 5}[age], "lands to begin on, %s", AgeNames[age])
		_, err := w.Starts()
		require.NoError(t, err, "a hidden way has places to begin, %s", AgeNames[age])
	}
}

func TestASeedSaysWhoHoldsTheGround(t *testing.T) {
	seed := played(t)
	proper, shape, holders := shapeIn(seed)
	require.Equal(t, "Pip", proper)
	require.Len(t, shape, shapeSide*shapeSide)
	require.NotNil(t, holders)
	plain := seed[:strings.LastIndex(seed, "~")]
	_, same, none := shapeIn(plain)
	require.Equal(t, shape, same)
	require.Nil(t, none, "an older planet keeps its nature")
	for _, bad := range []string{plain + "~", plain + "~1", allOf(seed, 4), seed + "~1"} {
		whole, shape, _ := shapeIn(bad)
		require.Equal(t, bad, whole)
		require.Nil(t, shape)
	}
	for i, at := range [][4]int{{0, 0, 64, 256}, {5000, 7000, 40, 1}, {4096, 8192, 64, 16}} { // test/planet-map.test.js has the same
		g := World{Seed: seed}.Look(at[0], at[1], at[2], at[3])
		require.Equal(t, []string{"cbc787c21baf5b7e", "ef058d7ee00663ef", "67903a47b8647542"}[i], fmt.Sprintf("%x", sha256.Sum256(append(g.Tiles, g.Heights...)))[:16])
	}
}

// A wide board gives the wild ground of its planet new holders. Whatever somebody could own or stand on stays as it is.
func TestWildGroundChangesHands(t *testing.T) {
	s, ctx, _ := empty(t)
	shape, err := os.ReadFile("testdata/nature.txt")
	require.NoError(t, err)
	owner, held := sdk.AccAddress(strings.Repeat("a", 20)), mining.Held{}
	all := []mining.Arrival{{World: strings.Repeat("a", 64), Owner: owner.String(), Height: 100, Roll: []byte{37, 1}}}
	s.games = recorded{finished{}, string(shape), &all, &held}
	require.NoError(t, s.settleNext(ctx))
	id, there, err := s.at(ctx, Place{East: 1})
	require.NoError(t, err)
	for _, at := range []Place{{East: -1}, {South: 1}, {South: -1}} {
		if !there {
			id, there, err = s.at(ctx, at)
			require.NoError(t, err)
		}
	}
	require.True(t, there)
	p, err := s.on(ctx, id)
	require.NoError(t, err)
	before := p.world(ctx)
	_, _, was := shapeIn(p.Seed)
	won := uint32(20*Lands + 40)
	require.NoError(t, p.saveAnimal(ctx, &AnimalNFT{Id: won*AnimalsPerLand + 3, Owner: owner.String()}))

	held = mining.Held{X: 0, Y: 0, Side: Lands, Holders: bytes.Repeat([]byte{beeps}, Lands*Lands)} // now everything is Beep's
	require.NoError(t, s.changeHands(ctx))
	p, err = s.on(ctx, id)
	require.NoError(t, err)
	require.EqualValues(t, 1, p.Nature.Number)
	list, err := s.Planets(ctx, &QueryPlanetsRequest{From: id})
	require.NoError(t, err)
	require.Equal(t, p.Nature, list.Planets[0].Nature)
	after, changed := p.world(ctx), 0
	for n := range Lands * Lands {
		near := func(m uint32) bool {
			x, y := n%Lands-int(m)%Lands, n/Lands-int(m)/Lands
			return max(x, -x, y, -y) < wildFrom
		}
		if who := after.holder(n%Lands, n/Lands); near(p.First) || near(won) {
			require.Equal(t, was[n], who)
		} else if require.EqualValues(t, beeps, who); was[n] != beeps {
			changed++
		}
	}
	require.Greater(t, changed, 1000)
	for _, n := range []uint32{p.First, won} { // nothing moved on the lands that belong to somebody, not even a habitat
		x, y := int(n)%Lands, int(n)/Lands
		require.Equal(t, before.MakeLand(x, y), after.MakeLand(x, y))
	}
	require.NotEqual(t, before.Look(0, 0, 512, Side/512).Tiles, after.Look(0, 0, 512, Side/512).Tiles)
	require.Equal(t, before.Look(0, 0, 512, Side/512).Heights, after.Look(0, 0, 512, Side/512).Heights, "no coast moves")
	require.Equal(t, after.Look(0, 0, 512, Side/512), World{Seed: p.Drawn()}.Look(0, 0, 512, Side/512), "the picture is that of the planet now")
	for i := range 20 { // a sealed place stays where it was
		one, err := before.SetDown([]byte{byte(i)}, []byte("chance"))
		require.NoError(t, err)
		two, err := after.SetDown([]byte{byte(i)}, []byte("chance"))
		require.NoError(t, err)
		require.Equal(t, one, two)
	}

	// A trip may still be handed in that began on the lands as they were before, and none from further back.
	text, ok := p.Nature.at(0)
	require.True(t, ok)
	require.Equal(t, before.Holders, text)
	require.NoError(t, s.changeHands(ctx))
	p, err = s.on(ctx, id)
	require.NoError(t, err)
	require.EqualValues(t, 1, p.Nature.Number, "the same holders again change nothing")
	held = mining.Held{X: 32, Y: 16, Side: 8, Holders: append(bytes.Repeat([]byte{players}, 63), nobodys)} // a round on a board of 4,096
	require.NoError(t, s.changeHands(ctx))
	p, err = s.on(ctx, id)
	require.NoError(t, err)
	require.EqualValues(t, 2, p.Nature.Number)
	_, ok = p.Nature.at(0)
	require.False(t, ok)
	text, ok = p.Nature.at(1)
	require.True(t, ok)
	require.Equal(t, after.Holders, text)
	last := p.world(ctx)
	for n := range Lands * Lands {
		x, y := n%Lands, n/Lands
		inside := x >= 32 && x < 40 && y >= 16 && y < 24 && n != 23*Lands+39
		away := max(x-40, 40-x, y-20, 20-y) >= wildFrom && max(x-int(p.First)%Lands, int(p.First)%Lands-x, y-int(p.First)/Lands, int(p.First)/Lands-y) >= wildFrom
		if inside && away {
			require.EqualValues(t, players, last.holder(x, y))
		} else {
			require.Equal(t, after.holder(x, y), last.holder(x, y), "only the ground that was played for changes")
		}
	}

	// A city stands on the ground that the map shows, and keeps it when all the lands further away change again.
	x, y, found := 0, 0, false
	for n := 0; n < Lands*Lands && !found; n++ {
		x, y = n%Lands*LandSide+LandSide/2, n/Lands*LandSide+LandSide/2
		found = was[n] == players && last.holder(n%Lands, n/Lands) == beeps && last.Look(x, y, 1, 1).Tiles[0] == Forest
	}
	require.True(t, found)
	camp := LandNFT{Number: uint32(y/LandSide*Lands + x/LandSide), Owner: owner.String(), X: uint32(x), Y: uint32(y)}
	ground := func() *city.Ground {
		one, err := p.city(ctx, camp)
		require.NoError(t, err)
		c, err := one.Open(p.Planet)
		require.NoError(t, err)
		return c.Ground()
	}
	first := ground()
	require.Equal(t, last.Town(x, y), first)
	require.NotEqual(t, before.Town(x, y), first)
	require.NoError(t, p.saveLand(ctx, &camp))
	held = mining.Held{X: 0, Y: 0, Side: Lands, Holders: bytes.Repeat([]byte{pips}, Lands*Lands)}
	require.NoError(t, s.changeHands(ctx))
	p, err = s.on(ctx, id)
	require.NoError(t, err)
	require.EqualValues(t, 3, p.Nature.Number)
	require.Equal(t, first, ground())
}
