package app

import (
	"context"
	"encoding/json"
	"slices"
	"testing"
	"time"

	abci "github.com/cometbft/cometbft/abci/types"
	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/envelope"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

type walkers struct{ miners }

func (w walkers) ask(path string, req interface{ Marshal() ([]byte, error) }, res interface{ Unmarshal([]byte) error }) {
	w.t.Helper()
	data, err := req.Marshal()
	require.NoError(w.t, err)
	got, err := w.Query(context.Background(), &abci.RequestQuery{Path: "/pip.realm.v1.Query/" + path, Data: data})
	require.NoError(w.t, err)
	require.Zero(w.t, got.Code, got.Log)
	require.NoError(w.t, res.Unmarshal(got.Value))
}

func (w walkers) lands() []realm.LandNFT {
	var res realm.QueryLandsResponse
	w.ask("Lands", &realm.QueryLandsRequest{}, &res)
	return res.Lands
}

func (w walkers) animals() []realm.AnimalNFT {
	var res realm.QueryAnimalsResponse
	w.ask("Animals", &realm.QueryAnimalsRequest{}, &res)
	return res.Animals
}

func landOf(x, y int) uint32 { return uint32(y/realm.LandSide*realm.Lands + x/realm.LandSide) }

func TestATripBringsALandAndAnAnimalHome(t *testing.T) {
	player, rival := secp256k1.GenPrivKey(), secp256k1.GenPrivKey()
	w := walkers{miners{newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		for _, p := range []*secp256k1.PrivKey{player, rival} {
			give(account(p), 50)(state, a)
		}
	}), t}}
	purse := func() int64 { return w.balance(authtypes.NewModuleAddress(envelope.PurseName)) }

	gate := realm.Gates("Pip")[2]
	begin := realm.Start{World: realm.World{Seed: "Pip"}, Player: account(player).String(), Number: 1, X: gate.X, Y: gate.Y, Friend: -1, Room: realm.LandsEach}
	p, err := pilot.Trip(begin)
	require.NoError(t, err)
	trip := &realm.MsgTrip{Player: begin.Player, Number: 1, Start: landOf(gate.X, gate.Y), Log: p.Log}

	for what, change := range map[string]func(*realm.MsgTrip){
		"another number":      func(m *realm.MsgTrip) { m.Number = 2 },
		"a land of nobody":    func(m *realm.MsgTrip) { m.Start = 100 },
		"an animal of nobody": func(m *realm.MsgTrip) { m.Friend = 7 },
		"a later sea":         func(m *realm.MsgTrip) { m.Tide = 1 },
		"no end":              func(m *realm.MsgTrip) { m.Log = m.Log[:len(m.Log)-1] },
	} {
		bad := *trip
		bad.Log = slices.Clone(trip.Log)
		change(&bad)
		require.NotZero(t, w.send(player, &bad).Code, what)
	}
	require.Empty(t, w.lands())

	had, supply, saved := w.balance(account(player)), w.supply(), purse()
	res := w.must(player, trip)
	t.Logf("a trip of %d ticks in %d bytes took %d gas", p.Tick, len(p.Log), res.GasUsed)
	require.Less(t, res.GasUsed, int64(2_500_000))
	lands, animals := w.lands(), w.animals()
	require.Len(t, lands, 1)
	require.Len(t, animals, 1)
	require.Equal(t, begin.Player, lands[0].Owner)
	require.Equal(t, begin.Player, animals[0].FoundBy)
	// Two NFTs cost 0.02 dukát: half is burned, and half is Pip's.
	require.Equal(t, int64(20_000+sendFee), had-w.balance(account(player)))
	require.Equal(t, int64(10_000), purse()-saved)
	require.LessOrEqual(t, w.supply(), supply-10_000)

	require.NotZero(t, w.send(player, trip).Code, "a trip counts once")
	// Nobody can hand in what somebody else did, and whoever comes second to a land finds it taken.
	copied := *trip
	copied.Player = account(rival).String()
	w.send(rival, &copied)
	require.Len(t, w.lands(), 1)
	require.Equal(t, begin.Player, w.lands()[0].Owner)

	// The next trip begins at the own camp, and the animal comes along.
	next := realm.Start{World: begin.World, Player: begin.Player, Number: 2, X: int(lands[0].X), Y: int(lands[0].Y), Friend: int(animals[0].Species), Room: 3}
	next.Owns = func(land int) bool { return land == int(lands[0].Number) }
	q, err := pilot.New(next)
	require.NoError(t, err)
	land := next.MakeLand(next.X/realm.LandSide, next.Y/realm.LandSide)
	require.NoError(t, q.Gather(land)) // nobody guards an own land
	require.NoError(t, q.Go(func(x, y int) bool {
		return max(x-next.X, next.X-x) == 5 && land.Tiles[y%realm.LandSide*realm.LandSide+x%realm.LandSide] == realm.Grass
	}))
	require.NoError(t, q.Act(realm.Camp))
	require.True(t, q.Camps[0].Own)
	require.NoError(t, q.Act(realm.Home))
	again := &realm.MsgTrip{Player: begin.Player, Number: 2, Start: lands[0].Number, Friend: animals[0].Id + 1, Log: q.Log}
	stolen := *again
	stolen.Player, stolen.Number = account(rival).String(), 2
	require.NotZero(t, w.send(rival, &stolen).Code, "somebody else's camp")
	w.must(player, again)
	require.Equal(t, uint64(1), w.lands()[0].Trips)
	require.Equal(t, [2]int{q.Camps[0].X, q.Camps[0].Y}, [2]int{int(w.lands()[0].X), int(w.lands()[0].Y)}, "the camp has moved")
	require.NotEqual(t, [2]uint32{lands[0].X, lands[0].Y}, [2]uint32{w.lands()[0].X, w.lands()[0].Y})
	require.Equal(t, uint64(1), w.animals()[0].Trips)

	// Both can be given away, by their owner only.
	to := account(rival).String()
	require.NotZero(t, w.send(rival, &realm.MsgGiveLand{Owner: to, Number: lands[0].Number, To: to}).Code)
	require.NotZero(t, w.send(player, &realm.MsgGiveLand{Owner: begin.Player, Number: lands[0].Number,
		To: authtypes.NewModuleAddress(realm.ModuleName).String()}).Code)
	w.must(player, &realm.MsgGiveLand{Owner: begin.Player, Number: lands[0].Number, To: to})
	w.must(player, &realm.MsgGiveAnimal{Owner: begin.Player, Id: animals[0].Id, To: to})
	require.Equal(t, to, w.lands()[0].Owner)
	require.Equal(t, to, w.animals()[0].Owner)
	var who realm.QueryPlayerResponse
	w.ask("Player", &realm.QueryPlayerRequest{Address: begin.Player}, &who)
	require.Equal(t, realm.Player{Trips: 2, Freed: 1}, who.Player)
	w.ask("Player", &realm.QueryPlayerRequest{Address: to}, &who)
	require.Equal(t, uint32(1), who.Player.Lands)

	// After a week the sea has risen by one step. A trip of the old sea still counts, and a week later no more.
	w.block(7*24*time.Hour, nil)
	var now realm.QueryRealmResponse
	w.ask("Realm", &realm.QueryRealmRequest{}, &now)
	require.Equal(t, uint32(1), now.Tide)
	next.Number, next.X, next.Y, next.Friend, next.Owns = 3, gate.X, gate.Y, -1, nil
	q, err = pilot.New(next)
	require.NoError(t, err)
	require.NoError(t, q.Act(realm.Home))
	late := &realm.MsgTrip{Player: begin.Player, Number: 3, Start: landOf(gate.X, gate.Y), Log: q.Log}
	w.must(player, late)
	w.block(7*24*time.Hour, nil)
	late.Number = 4
	require.Contains(t, w.send(player, late).Log, "sea has risen")
}

func TestAHarvestPaysForBuildings(t *testing.T) {
	player, rival := secp256k1.GenPrivKey(), secp256k1.GenPrivKey()
	w := walkers{miners{newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		for _, p := range []*secp256k1.PrivKey{player, rival} {
			give(account(p), 50)(state, a)
		}
	}), t}}
	gate := realm.Gates("Pip")[2]
	me := account(player).String()
	p, err := pilot.Trip(realm.Start{World: realm.World{Seed: "Pip"}, Player: me, Number: 1, X: gate.X, Y: gate.Y, Friend: -1, Room: realm.LandsEach})
	require.NoError(t, err)
	w.must(player, &realm.MsgTrip{Player: me, Number: 1, Start: landOf(gate.X, gate.Y), Log: p.Log})
	number := w.lands()[0].Number
	store := func() realm.Goods {
		var who realm.QueryPlayerResponse
		w.ask("Player", &realm.QueryPlayerRequest{Address: me}, &who)
		return who.Player.Goods
	}
	collect := &realm.MsgCollect{Owner: me, Numbers: []uint32{number}}
	build := func(what uint32) *realm.MsgBuild { return &realm.MsgBuild{Owner: me, Number: number, Building: what} }

	require.Contains(t, w.send(player, collect).Log, "ripe")
	require.Contains(t, w.send(player, build(realm.Farm)).Log, "it takes")
	w.block(12*24*time.Hour, nil)
	require.NotZero(t, w.send(rival, &realm.MsgCollect{Owner: account(rival).String(), Numbers: []uint32{number}}).Code)
	require.NotZero(t, w.send(rival, &realm.MsgBuild{Owner: account(rival).String(), Number: number}).Code)
	res := w.must(player, &realm.MsgCollect{Owner: me, Numbers: []uint32{number, number}})
	t.Log("collecting took", res.GasUsed, "gas")
	daily, _ := realm.World{Seed: "Pip"}.Harvest(w.lands()[0], 0)
	require.InDelta(t, daily.Grain*12, store().Grain, 2, "a land named twice counts once")
	before := store()
	require.Greater(t, before.Grain, uint64(40))
	require.Greater(t, before.Wood, uint64(40))
	w.must(player, build(realm.Farm))
	require.Equal(t, before.Grain-40, store().Grain)
	require.Equal(t, []uint32{1}, w.lands()[0].Buildings)
	require.Contains(t, w.send(player, build(9)).Log, "no such building")

	w.block(100*24*time.Hour, nil)
	before = store()
	w.must(player, build(realm.Shrine))
	require.Equal(t, before.Grain+daily.Grain*5/4*14-40, store().Grain, "two weeks wait, and building collects them")
	require.Equal(t, []uint32{1, 0, 0, 0, 1}, w.lands()[0].Buildings)
	w.must(player, &realm.MsgGiveLand{Owner: me, Number: number, To: account(rival).String()})
	require.Equal(t, []uint32{1, 0, 0, 0, 1}, w.lands()[0].Buildings, "a building stays with its land")
	require.NotZero(t, w.send(player, collect).Code)
}
