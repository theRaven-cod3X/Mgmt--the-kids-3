package realm

import (
	"context"
	"os"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

// recorded is a mining module with worlds from lantern games.
type recorded struct {
	finished
	shape string
	all   *[]mining.Arrival
	held  *mining.Held // what changes hands on the first of them
}

func (r recorded) Finished(context.Context, string, int) (string, []byte, error) {
	return "", make([]byte, PlanetBoard*PlanetBoard/8), nil
}
func (r recorded) Shape(context.Context, string) (string, error) { return r.shape, nil }
func (r recorded) Arrival(_ context.Context, n uint32) (mining.Arrival, bool, error) {
	if int(n) > len(*r.all) {
		return mining.Arrival{}, false, nil
	}
	return (*r.all)[n-1], true, nil
}

// Worlds that follow each other in the chain lie side by side on the map, and each keeps the land of its game.
func TestNeighboursInTheChainAreNeighboursOnTheMap(t *testing.T) {
	s, ctx, _ := empty(t)
	shape, err := os.ReadFile("testdata/shape.txt")
	require.NoError(t, err)
	var all []mining.Arrival
	s.games = recorded{finished{}, string(shape), &all, nil}
	require.NoError(t, s.settleNext(ctx), "nothing has come yet")
	before, players := Place{}, []string{strings.Repeat("a", 20), strings.Repeat("b", 20)}
	for i := range 7 {
		owner := sdk.AccAddress(players[i%2]).String()
		a := mining.Arrival{World: strings.Repeat(string(rune('a'+i)), 64), Owner: owner, Height: int64(100 + i), Roll: []byte{byte(i * 37), 1}}
		all = append(all, a)
		require.NoError(t, s.settleNext(ctx))
		require.NoError(t, s.settleNext(ctx), "each comes once")
		at, err := s.traveller(ctx, sdk.AccAddress(players[i%2]))
		require.NoError(t, err)
		require.Equal(t, 1, at.Base.Crossings(before), "world %d", i)
		id, there, err := s.at(ctx, at.Base)
		require.NoError(t, err)
		require.True(t, there)
		p, err := s.on(ctx, id)
		require.NoError(t, err)
		require.True(t, p.Continent() && !p.Whole() && !p.Opened())
		require.Equal(t, []any{a.World, owner, a.Height, ReadyName(a.World)}, []any{p.World, p.Founder, p.Height, p.Name})
		_, land, _ := shapeIn(p.Seed)
		require.Len(t, land, shapeSide*shapeSide)
		one, found, err := p.land(ctx, p.First)
		require.NoError(t, err)
		require.True(t, found && one.Owner == owner)
		grown, err := p.grown(ctx)
		require.NoError(t, err)
		require.Equal(t, int(p.First), grown.Land)
		before = at.Base
	}

	// The owner names it once.
	name := func(who, name string) error {
		_, err := s.JoinMap(ctx, &MsgJoinMap{Owner: sdk.AccAddress(who).String(), World: all[0].World, Name: name})
		return err
	}
	require.ErrorIs(t, name(players[1], "Borovo"), errNotFounder)
	require.NoError(t, name(players[0], "My Land"))
	require.ErrorIs(t, name(players[0], "Another"), errOnMap)
	_, err = s.AskPlanet(ctx, &MsgAskPlanet{Owner: all[0].Owner, World: all[0].World, Name: "Another"})
	require.Error(t, err)
}

// The land on the map is the land of the game: what was sea there is sea here, and its mountains are mountains.
func TestAContinentHasTheLandOfItsGame(t *testing.T) {
	data, err := os.ReadFile("testdata/shape.txt")
	require.NoError(t, err)
	seed := Shaped(strings.Repeat("0", 64), string(data))
	_, shape, _ := shapeIn(seed)
	require.Len(t, shape, shapeSide*shapeSide)
	g := World{Seed: seed}.Look(shapeFar/2, shapeFar/2, shapeSide, shapeFar)
	for i, h := range shape {
		if near := min(i%shapeSide, i/shapeSide, shapeSide-1-i%shapeSide, shapeSide-1-i/shapeSide) * shapeFar; near > ocean+(highest-lowest)/16+512 {
			require.InDelta(t, int(h)*16+8, int(g.Heights[i]), 60, "land %d", i)
		}
	}
	// Deep ocean lies all around, on a planet by chance too and in every age, so nobody walks or swims to the next world.
	for _, seed := range []string{seed, "Pip", "planet 410", "a common planet"} {
		for age := range AgeNames {
			whole := World{Seed: seed, Tide: age * TidesEach}.Look(0, 0, 256, Side/256)
			for i, tile := range whole.Tiles {
				if min(i%256, i/256, 255-i%256, 255-i/256)*Side/256 < ocean {
					require.EqualValues(t, Deep, tile, "%.8s, age %d, square %d", seed, age, i)
				}
			}
		}
	}
	require.True(t, Good(seed))
	require.Equal(t, "plain", Shaped("plain", ""))
	for _, bad := range []string{"plain", "plain~", "plain~z", "plain~0", "plain~" + strings.Repeat("0z", 300), "plain~hh", "plain~!"} {
		proper, shape, _ := shapeIn(bad)
		require.Equal(t, bad, proper)
		require.Nil(t, shape)
	}
}

func (r recorded) Held(context.Context) (string, mining.Held, error) {
	if r.held == nil {
		return "", mining.Held{}, nil
	}
	return (*r.all)[0].World, *r.held, nil
}
