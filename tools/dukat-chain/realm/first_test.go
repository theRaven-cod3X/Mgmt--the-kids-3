package realm

import (
	"os"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

// The first planet is always Slovjacko, and its land is that of the founder's first game. Worlds that came before wait, and
// lie around it afterwards. The next chain begins with the same land.
func TestTheFounderMakesTheFirstPlanet(t *testing.T) {
	s, ctx, _ := empty(t)
	shape, err := os.ReadFile("testdata/shape.txt")
	require.NoError(t, err)
	founder, other := sdk.AccAddress(strings.Repeat("f", 20)), sdk.AccAddress(strings.Repeat("a", 20))
	g := DefaultGenesis()
	g.Begin(founder, nil)
	require.NoError(t, g.Validate())
	g.Born, g.MintFee = 1, "0"
	require.NoError(t, s.save(ctx, genesisKey, &g))

	var all []mining.Arrival
	s.games = recorded{finished{}, string(shape), &all, nil}
	record := func(who sdk.AccAddress, letter string) {
		all = append(all, mining.Arrival{World: strings.Repeat(letter, 64), Owner: who.String(), Height: int64(100 + len(all)), Roll: []byte{byte(len(all)), 1}})
	}
	blocks := func(n int) {
		for range n {
			require.NoError(t, s.settleNext(ctx))
		}
	}
	record(other, "a")
	blocks(3)
	first, err := s.on(ctx, 0)
	require.NoError(t, err)
	require.Equal(t, []string{FirstPlanet, ""}, []string{first.Name, first.Seed})
	_, err = s.Trip(ctx, &MsgTrip{Player: other.String()})
	require.ErrorIs(t, err, errNoLand)
	made, err := s.Carry(ctx)
	require.NoError(t, err)
	require.Nil(t, made)
	spots, err := s.spots(ctx)
	require.NoError(t, err)
	require.Len(t, spots, 1, "the other world waits")

	record(founder, "b")
	record(founder, "c")
	blocks(6)
	first, err = s.on(ctx, 0)
	require.NoError(t, err)
	require.Equal(t, []any{FirstPlanet, founder.String(), all[1].World, all[1].Height}, []any{first.Name, first.Founder, first.World, first.Height})
	_, land, _ := shapeIn(first.Seed)
	require.Len(t, land, shapeSide*shapeSide)
	require.True(t, Good(first.Seed))
	camp, found, err := first.land(ctx, first.First)
	require.NoError(t, err)
	require.True(t, found && camp.Owner == founder.String())
	grown, err := first.grown(ctx)
	require.NoError(t, err)
	require.Equal(t, int(first.First), grown.Land)
	spots, err = s.spots(ctx)
	require.NoError(t, err)
	require.Len(t, spots, 3, "the two others, and the founder's game only once")
	at, err := s.traveller(ctx, other)
	require.NoError(t, err)
	require.Equal(t, 1, at.Base.Crossings(Place{}), "it lies beside Slovjacko")
	_, err = s.JoinMap(ctx, &MsgJoinMap{Owner: founder.String(), World: all[1].World, Name: "Another"})
	require.ErrorIs(t, err, errOnMap, "its name stays")

	made, err = s.Carry(ctx)
	require.NoError(t, err)
	next := DefaultGenesis()
	next.Begin(other, made)
	require.NoError(t, next.Validate())
	require.Equal(t, []string{first.Seed, founder.String()}, []string{next.Seed, next.Founder})
	none := GenesisState{MintFee: "0", PlanetFee: "0", TideSeconds: 60}
	require.Error(t, none.Validate(), "somebody has to make it")
}

// A name for adults stands beside a ready one, so a client that knows nothing of them shows none.
func TestANameForAdults(t *testing.T) {
	s, ctx, _ := empty(t)
	shape, err := os.ReadFile("testdata/shape.txt")
	require.NoError(t, err)
	owner := sdk.AccAddress(strings.Repeat("a", 20)).String()
	all := []mining.Arrival{{World: strings.Repeat("a", 64), Owner: owner, Height: 100, Roll: []byte{1}}}
	s.games = recorded{finished{}, string(shape), &all, nil}
	require.NoError(t, s.settleNext(ctx))
	name := func(name string, adult bool) error {
		_, err := s.JoinMap(ctx, &MsgJoinMap{Owner: owner, World: all[0].World, Name: name, Adult: adult})
		return err
	}
	require.NoError(t, name("Naked Hill", true))
	p, err := s.on(ctx, 1)
	require.NoError(t, err)
	require.Equal(t, []string{ReadyName(all[0].World), "Naked Hill"}, []string{p.Name, p.AdultName})
	require.ErrorIs(t, name("Another", false), errOnMap, "once")
}
