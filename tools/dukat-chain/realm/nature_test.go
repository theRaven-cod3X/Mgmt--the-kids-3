package realm

import (
	"crypto/sha256"
	"fmt"
	"os"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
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
