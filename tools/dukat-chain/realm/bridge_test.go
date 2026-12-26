package realm

import (
	"fmt"
	"testing"

	"github.com/stretchr/testify/require"
)

// Every age has a place for a bridge, and on a trip it leads over the water, where nobody can walk without it.
func TestABridgeLeadsOverTheWater(t *testing.T) {
	t.Parallel()
	lands := map[int]bool{}
	for age := range uint32(len(AgeNames)) {
		span, ok := Site("Pip", age)
		require.True(t, ok, "age %d", age)
		lands[span.Land()] = true
		right, down := 0, 1
		if span.East {
			right, down = 1, 0
		}
		w := World{Seed: "Pip", Tide: int(age) * TidesEach}
		for _, bridges := range [][]Span{nil, {span}} {
			walk, err := Begin(Start{World: w, Player: "somebody", Number: 1, X: int(span.X), Y: int(span.Y), Friend: -1, Room: LandsEach, Bridges: bridges}, nil, nil)
			require.NoError(t, err)
			for _, l := range walk.order {
				l.enemies = nil
			}
			way := byte(5)
			if span.East {
				way = 3
			}
			decks := 0
			for range int(span.Long) * 2 {
				require.NoError(t, walk.Do(way, nil))
				if tile, _ := walk.tile(walk.X, walk.Y); tile == Deck {
					decks++
					require.ErrorContains(t, walk.Claim(), "a bridge is no place for a camp")
					require.Error(t, walk.gather())
				}
				if walk.X == int(span.X)+right*(int(span.Long)-1) && walk.Y == int(span.Y)+down*(int(span.Long)-1) {
					break
				}
			}
			over := walk.X >= int(span.X)+right*(int(span.Long)-1) && walk.Y >= int(span.Y)+down*(int(span.Long)-1)
			require.Equal(t, bridges != nil, over, "age %d, %v", age, span)
			require.Equal(t, bridges != nil, decks >= shortest/2, "%d squares over water", decks)
		}
	}
	require.Len(t, lands, len(AgeNames), "each stands somewhere else")
	_, ok := Site("Pip", uint32(len(AgeNames)))
	require.False(t, ok, "the last age has the last bridge")
}

// Most planets have a place in most ages.
func TestOtherPlanetsHaveBridgesToo(t *testing.T) {
	t.Parallel()
	none := 0
	for n := range 6 {
		for age := range uint32(len(AgeNames) - 1) {
			if _, ok := Site(fmt.Sprint("planet ", n), age); !ok {
				none++
			}
		}
	}
	require.LessOrEqual(t, none, 2)
}

func TestEveryPuzzleMasterHasTheirOwn(t *testing.T) {
	t.Parallel()
	for i := range 20 {
		p := BridgePuzzle("Pip", 0, fmt.Sprint("member ", i))
		good := answer(p)
		require.NotEmpty(t, good)
		require.True(t, p.Solved(good))
		require.False(t, p.Solved(nil))
		q := BridgePuzzle("Pip", 1, fmt.Sprint("member ", i))
		require.NotEqual(t, p.Cells, q.Cells)
	}
}
