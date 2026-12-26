package realm

import (
	"context"
	"encoding/binary"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/runtime"
	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	"github.com/cosmos/cosmos-sdk/testutil"
	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

// finished is a mining module with nothing but one board as wide as a planet.
type finished struct{ owner *string }

func (finished) Finished(context.Context, string, int) (string, []byte, error) { panic("not here") }
func (finished) MayPlay(context.Context) error                                 { return nil }
func (finished) SharedBoard(context.Context, uint32) (string, bool, error)     { return "", false, nil }
func (finished) SharedPiece(context.Context, uint32, int, int) ([]byte, error) { panic("not here") }
func (f finished) WholeBoard(context.Context, string) (string, string, error) {
	return *f.owner, "board", nil
}
func (finished) Shape(context.Context, string) (string, error) { return "", nil }
func (finished) Arrival(context.Context, uint32) (mining.Arrival, bool, error) {
	return mining.Arrival{}, false, nil
}
func (finished) WholePiece(context.Context, string, int, int) ([]byte, error) { panic("not here") }

func empty(t *testing.T) (server, sdk.Context, *string) {
	at, owner := storetypes.NewKVStoreKey(StoreKey), sdk.AccAddress(strings.Repeat("o", 20)).String()
	ctx := testutil.DefaultContext(at, storetypes.NewTransientStoreKey("t")).WithChainID("dukat-workshop-test").WithBlockHeight(1).WithBlockTime(time.Unix(1_800_000_000, 0))
	k := NewKeeper(runtime.NewKVStoreService(at), nil, finished{&owner}, nil)
	g := DefaultGenesis()
	g.Born, g.MintFee = 1, "0" // there is no bank here
	require.NoError(t, k.save(ctx, genesisKey, &g))
	return server{k}, ctx, &owner
}

// Three planets around a gap make a common one there. A shared planet that has no place yet comes first.
func TestAGapComesToLife(t *testing.T) {
	s, ctx, _ := empty(t)
	put := func(east, south int32) []uint32 {
		born, err := s.lay(ctx, &Planet{Founder: "somebody", Name: "One", Seed: "x"}, Place{East: east, South: south})
		require.NoError(t, err)
		return born
	}
	require.Empty(t, put(1, 0))
	require.Empty(t, put(2, 0))
	require.Empty(t, put(2, 1))
	born := put(0, 1)
	require.Len(t, born, 1)
	p, err := s.on(ctx, born[0])
	require.NoError(t, err)
	seed, _ := PartSeed("Pip", 1, 1)
	require.Equal(t, []any{Place{East: 1, South: 1}, seed, "", ReadyName("1 1 0"), true}, []any{p.Spot(), p.Seed, p.Founder, p.Name, p.Joined})
	_, err = s.lay(ctx, &Planet{}, Place{East: 1, South: 1})
	require.ErrorContains(t, err, "taken this place")

	// The validators have grown two planets, and nobody has seen them yet.
	kv := s.store.OpenKVStore(ctx)
	for n := uint32(1); n <= 2; n++ {
		id, err := s.upNext(ctx, planetPrefix)
		require.NoError(t, err)
		require.NoError(t, s.save(ctx, numbered(planetPrefix, id), &Planet{Id: id, Seed: "shared", Shared: n}))
		require.NoError(t, kv.Set(numbered(sharedPrefix, n), binary.BigEndian.AppendUint32(nil, id)))
	}
	require.Empty(t, put(-1, 0))
	born = put(-1, 1) // now -1,1 has a neighbour to its north and one to its east
	require.Empty(t, born)
	require.Empty(t, put(0, 2))
	born = put(-2, 2) // beside nothing yet
	require.Len(t, born, 1, "the gap between 0,2 and -1,1 and -2,2")
	p, err = s.on(ctx, born[0])
	require.NoError(t, err)
	require.Equal(t, []any{Place{East: -1, South: 2}, uint32(1), "shared"}, []any{p.Spot(), p.Shared, p.Seed})
	spots, err := s.spots(ctx)
	require.NoError(t, err)
	require.Len(t, spots, 11)
	for _, f := range FreePlaces(spots) {
		require.Less(t, len(f.Beside), Birth, "no gap stays open")
	}
	require.Contains(t, spots, Spot{Place{East: -2, South: 2}, true})
	require.Contains(t, spots, Spot{Place{East: -1, South: 2}, false})
}

// The offers come after the request, stay for a week, and end when somebody takes one of them.
func TestThreePlacesStandForAWeek(t *testing.T) {
	s, ctx, owner := empty(t)
	who, world := sdk.MustAccAddressFromBech32(*owner), strings.Repeat("a", 64)
	step := func(d time.Duration) {
		ctx = ctx.WithBlockHeight(ctx.BlockHeight() + 1).WithBlockTime(ctx.BlockTime().Add(d))
		require.NoError(t, s.drawJoining(ctx))
	}
	waiting := func() Joining {
		res, err := s.Traveller(ctx, &QueryTravellerRequest{Address: *owner})
		require.NoError(t, err)
		require.Len(t, res.Joining, 1)
		return res.Joining[0]
	}
	ask := func(name string) error {
		_, err := s.JoinMap(ctx, &MsgJoinMap{Owner: *owner, World: world, Name: name})
		return err
	}
	draw := func() []Offer {
		for n := 0; len(waiting().Offers) == 0; n++ {
			require.Less(t, n, 300)
			step(5 * time.Second)
		}
		return waiting().Offers
	}
	take := func(o Offer, n uint32) (*MsgTakePlaceResponse, error) {
		return s.TakePlace(ctx, &MsgTakePlace{Owner: *owner, World: world, Offer: n, East: o.Place.East, South: o.Place.South})
	}
	require.ErrorContains(t, ask("x"), "a name has")
	require.NoError(t, ask("Borovo"))
	require.Empty(t, waiting().Offers, "nobody knows them in the same block")
	_, err := take(Offer{}, 1)
	require.ErrorContains(t, err, "not offered any places yet")
	three := draw()
	require.Len(t, three, 3)
	require.True(t, Good(waiting().Seed))

	require.ErrorContains(t, ask("Borovo"), "the same for a week")
	require.NoError(t, ask("Lipany"))
	require.Equal(t, three, waiting().Offers, "another name brings no other places")
	step(8 * 24 * time.Hour)
	require.Equal(t, three, waiting().Offers)
	require.NoError(t, ask("Lipany"))
	seed := waiting().Seed
	three = draw()
	require.Equal(t, seed, waiting().Seed, "the land stays")
	_, err = s.lay(ctx, &Planet{Founder: "somebody", Name: "One", Seed: "x"}, three[0].Place)
	require.NoError(t, err)
	_, err = take(three[0], 1)
	require.ErrorContains(t, err, "taken this place")
	require.NoError(t, ask("Lipany"))
	three = draw()

	_, err = take(three[1], 1)
	require.ErrorContains(t, err, "none of the places")
	res, err := take(three[1], 2)
	require.NoError(t, err)
	p, err := s.on(ctx, res.Planet)
	require.NoError(t, err)
	require.Equal(t, []any{"Lipany", *owner, world, seed, three[1].Place, "board"}, []any{p.Name, p.Founder, p.World, p.Seed, p.Spot(), p.Board})
	require.True(t, p.Whole() && !p.Opened())
	land, found, err := p.land(ctx, p.First)
	require.NoError(t, err)
	require.True(t, found && land.Owner == *owner)
	at, err := s.traveller(ctx, who)
	require.NoError(t, err)
	require.Equal(t, Traveller{Base: p.Spot(), Stood: []Place{{}}, Own: []Place{p.Spot()}}, at)
	require.ErrorContains(t, ask("Again"), "on the map already")

	// The next planet of the same owner lies next door.
	world = strings.Repeat("b", 64)
	require.NoError(t, ask("Lipany"))
	for _, o := range draw() {
		require.Equal(t, OfferBeside, o.Kind)
		require.Equal(t, 1, o.Place.Crossings(p.Spot()))
	}

	// Whoever gets the game asks again, and the old owner's request is over.
	*owner = sdk.AccAddress(strings.Repeat("n", 20)).String()
	_, err = take(draw0(t, s, ctx, world), 1)
	require.ErrorContains(t, err, "only the owner")
	require.NoError(t, ask("Another"))
	require.Equal(t, "Another", waiting().Name)
	for _, o := range draw() {
		require.NotEqual(t, OfferBeside, o.Kind, "they have no planet yet")
	}
}

func draw0(t *testing.T, s server, ctx sdk.Context, world string) Offer {
	j, _, err := s.joining(ctx, world)
	require.NoError(t, err)
	return j.Offers[0]
}

// A chain from before the map keeps what is on the parts of Slovjacko, and they become planets of their own.
func TestPartsOfSlovjackoBecomePlanets(t *testing.T) {
	s, ctx, _ := empty(t)
	for i, at := range [][2]int32{{1, 0}, {1, 1}, {0, 2}, {0, -1}} {
		require.NoError(t, s.grow(ctx, &site{Planet: Planet{Seed: "part", East: at[0], South: at[1], Finder: "x"}}), i)
	}
	require.NoError(t, s.grow(ctx, &site{Planet: Planet{Seed: "part", Of: 9, East: 1}}))
	require.NoError(t, s.PartsBecomePlaces(ctx))
	spots, err := s.spots(ctx)
	require.NoError(t, err)
	require.Len(t, spots, 6, "the four, Slovjacko, and one that is born between three")
	p, err := s.on(ctx, 3)
	require.NoError(t, err)
	require.Equal(t, []any{Place{South: 2}, "part", false, true, "x"}, []any{p.Spot(), p.Seed, p.IsPart(), p.Joined, p.Finder})
	p, err = s.on(ctx, 5)
	require.NoError(t, err)
	require.True(t, p.IsPart() && !p.Joined, "a part of another planet stays one")
	_, there, err := s.at(ctx, Place{South: 1})
	require.NoError(t, err)
	require.True(t, there)
}

func (finished) Held(context.Context) (string, mining.Held, error) {
	return "", mining.Held{}, nil
}
