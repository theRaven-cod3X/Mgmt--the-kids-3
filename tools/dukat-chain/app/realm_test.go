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
	require.Equal(t, realm.Player{Trips: 2, Freed: 1, Kinds: 1 << animals[0].Species}, who.Player)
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

	// The stables of Augeas are done with a building as big as it gets, and the apples with a harvest of 500 goods.
	did := func(labour int) bool {
		var who realm.QueryPlayerResponse
		w.ask("Player", &realm.QueryPlayerRequest{Address: me}, &who)
		return who.Player.Did(labour)
	}
	require.False(t, did(4))
	for range 3 {
		w.block(14*24*time.Hour, nil)
		w.must(player, collect)
	}
	require.True(t, did(10))
	w.must(player, build(realm.Farm))
	require.False(t, did(4))
	w.must(player, build(realm.Farm))
	require.True(t, did(4))
	w.must(player, &realm.MsgGiveLand{Owner: me, Number: number, To: account(rival).String()})
	require.Equal(t, []uint32{3, 0, 0, 0, 1}, w.lands()[0].Buildings, "a building stays with its land")
	require.NotZero(t, w.send(player, collect).Code)
}

func TestARivalConquersAHarvest(t *testing.T) {
	owner, rival := secp256k1.GenPrivKey(), secp256k1.GenPrivKey()
	w := walkers{miners{newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		for _, p := range []*secp256k1.PrivKey{owner, rival} {
			give(account(p), 50)(state, a)
		}
	}), t}}
	gate := realm.Gates("Pip")[2]
	me, other := account(owner).String(), account(rival).String()
	begin := func(who string, number uint64, tide int) realm.Start {
		return realm.Start{World: realm.World{Seed: "Pip", Tide: tide}, Player: who, Number: number, X: gate.X, Y: gate.Y, Friend: -1, Room: realm.LandsEach}
	}
	p, err := pilot.Trip(begin(me, 1, 0))
	require.NoError(t, err)
	w.must(owner, &realm.MsgTrip{Player: me, Number: 1, Start: landOf(gate.X, gate.Y), Log: p.Log})
	number := w.lands()[0].Number
	who := func(address string) realm.Player {
		var res realm.QueryPlayerResponse
		w.ask("Player", &realm.QueryPlayerRequest{Address: address}, &res)
		return res.Player
	}
	tide := func() int {
		var now realm.QueryRealmResponse
		w.ask("Realm", &realm.QueryRealmRequest{}, &now)
		return int(now.Tide)
	}
	trips := uint64(0)
	attack := func(r realm.Raid) (*realm.MsgTrip, *abci.ExecTxResult) {
		t.Helper()
		s := begin(other, trips+1, tide())
		s.Raid = &r
		p, err := pilot.New(s)
		require.NoError(t, err)
		require.NoError(t, p.Raid())
		msg := &realm.MsgTrip{Player: other, Number: trips + 1, Start: landOf(gate.X, gate.Y), Tide: uint32(s.Tide), Log: p.Log, Raid: &r}
		res := w.must(rival, msg)
		trips++
		return msg, res
	}

	// A new land has peace for a week. The trip counts, and the attack does not.
	attack(w.lands()[0].Defence(0))
	require.Empty(t, w.lands()[0].Conqueror)

	w.block(14*24*time.Hour, nil)
	w.must(owner, &realm.MsgCollect{Owner: me, Numbers: []uint32{number}})
	w.must(owner, &realm.MsgBuild{Owner: me, Number: number, Building: realm.Farm})
	drill := func(n, formation uint32) *realm.MsgDrill {
		return &realm.MsgDrill{Owner: me, Number: number, Hoplites: n, Formation: formation}
	}
	require.NotZero(t, w.send(rival, &realm.MsgDrill{Owner: other, Number: number, Hoplites: 1}).Code)
	require.Contains(t, w.send(owner, drill(11, 0)).Log, "room for 10")
	require.Contains(t, w.send(owner, drill(0, 0)).Log, "nothing")
	require.Contains(t, w.send(owner, drill(0, 3)).Log, "formation")
	had := who(me).Goods
	w.must(owner, drill(2, 1))
	require.Equal(t, had.Fish-20, who(me).Goods.Fish)
	require.Contains(t, w.send(owner, drill(1, 1)).Log, "once an hour")
	w.block(5*24*time.Hour, nil)

	// Whoever says that nobody was there conquers nothing.
	weak := w.lands()[0].Defence(0)
	weak.Hoplites = 0
	attack(weak)
	require.Empty(t, w.lands()[0].Conqueror)
	require.NotZero(t, w.send(owner, &realm.MsgTrip{Player: me, Number: 2, Start: landOf(gate.X, gate.Y), Raid: &weak, Log: realm.Log{realm.Home}}).Code, "one's own land")

	w.block(3*24*time.Hour, nil)
	daily, waiting := realm.World{Seed: "Pip", Tide: tide()}.Harvest(w.lands()[0], w.now.Unix())
	require.NotZero(t, waiting.Grain)
	_, res := attack(w.lands()[0].Defence(0))
	t.Log("an attack took", res.GasUsed, "gas")
	l := w.lands()[0]
	require.Equal(t, other, l.Conqueror)
	require.True(t, who(other).Did(7), "the mares of Diomedes")
	require.Equal(t, me, l.Owner, "the land stays")
	require.Zero(t, l.Hoplites)
	require.Equal(t, []uint32{0}, l.Buildings)
	require.InDelta(t, waiting.Grain, who(other).Goods.Grain, float64(daily.Grain))

	// For a week the harvest is the rival's, and nothing else.
	w.block(3*24*time.Hour, nil)
	require.Contains(t, w.send(owner, &realm.MsgCollect{Owner: me, Numbers: []uint32{number}}).Log, "rival holds")
	require.NotZero(t, w.send(rival, &realm.MsgBuild{Owner: other, Number: number}).Code)
	require.NotZero(t, w.send(rival, &realm.MsgGiveLand{Owner: other, Number: number, To: me}).Code)
	before := who(other).Goods.Grain
	w.must(rival, &realm.MsgCollect{Owner: other, Numbers: []uint32{number}})
	require.Greater(t, who(other).Goods.Grain, before)
	w.must(owner, drill(1, 0))
	attack(w.lands()[0].Defence(0))
	require.Equal(t, l.HeldUntil, w.lands()[0].HeldUntil, "there is peace now")
	w.block(5*24*time.Hour, nil)
	require.NotZero(t, w.send(rival, &realm.MsgCollect{Owner: other, Numbers: []uint32{number}}).Code)
	mine := who(me).Goods.Grain
	w.must(owner, &realm.MsgCollect{Owner: me, Numbers: []uint32{number}})
	require.Less(t, who(me).Goods.Grain-mine, 2*daily.Grain, "only what grew since the week ended")
}

func TestNeighboursHelpInADefence(t *testing.T) {
	owner, neighbour, rival := secp256k1.GenPrivKey(), secp256k1.GenPrivKey(), secp256k1.GenPrivKey()
	w := walkers{miners{newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		for _, p := range []*secp256k1.PrivKey{owner, neighbour, rival} {
			give(account(p), 50)(state, a)
		}
	}), t}}
	gate := realm.Gates("Pip")[2]
	begin := func(who *secp256k1.PrivKey, tide int) realm.Start {
		return realm.Start{World: realm.World{Seed: "Pip", Tide: tide}, Player: account(who).String(), Number: 1, X: gate.X, Y: gate.Y, Friend: -1, Room: realm.LandsEach}
	}
	p, err := pilot.Trip(begin(owner, 0))
	require.NoError(t, err)
	w.must(owner, &realm.MsgTrip{Player: account(owner).String(), Number: 1, Start: landOf(gate.X, gate.Y), Log: p.Log})
	number := w.lands()[0].Number
	p, err = pilot.Beside(begin(neighbour, 0), number)
	require.NoError(t, err)
	w.must(neighbour, &realm.MsgTrip{Player: account(neighbour).String(), Number: 1, Start: landOf(gate.X, gate.Y), Log: p.Log})
	require.Len(t, w.lands(), 2)
	land := func(number uint32) realm.LandNFT {
		all := w.lands()
		return all[slices.IndexFunc(all, func(l realm.LandNFT) bool { return l.Number == number })]
	}

	w.block(8*24*time.Hour, nil)
	var now realm.QueryRealmResponse
	w.ask("Realm", &realm.QueryRealmRequest{}, &now)
	for n, helpers := range []int{0, 1} { // the first one leaves out the neighbour's hoplite
		require.Empty(t, land(number).Conqueror)
		s, r := begin(rival, int(now.Tide)), land(number).Defence(helpers)
		s.Number, s.Raid = uint64(n+1), &r
		p, err := pilot.New(s)
		require.NoError(t, err)
		require.NoError(t, p.Raid())
		w.must(rival, &realm.MsgTrip{Player: s.Player, Number: s.Number, Start: landOf(gate.X, gate.Y), Tide: uint32(s.Tide), Log: p.Log, Raid: &r})
	}
	require.Equal(t, account(rival).String(), land(number).Conqueror)
}

func TestAGodAndALabour(t *testing.T) {
	player := secp256k1.GenPrivKey()
	w := walkers{miners{newChain(t, 1, func(state map[string]json.RawMessage, a *App) { give(account(player), 50)(state, a) }), t}}
	me := account(player).String()
	now := func() realm.Player {
		var who realm.QueryPlayerResponse
		w.ask("Player", &realm.QueryPlayerRequest{Address: me}, &who)
		return who.Player
	}
	choose := func(god uint32) *realm.MsgPatron { return &realm.MsgPatron{Player: me, God: god} }
	require.Contains(t, w.send(player, choose(5)).Log, "after your first trip")

	gate := realm.Gates("Pip")[2]
	s := realm.Start{World: realm.World{Seed: "Pip"}, Player: me, Number: 1, X: gate.X, Y: gate.Y, Friend: -1, Room: realm.LandsEach}
	p, err := pilot.New(s)
	require.NoError(t, err)
	require.NoError(t, p.Act(realm.Home))
	w.must(player, &realm.MsgTrip{Player: me, Number: 1, Start: landOf(gate.X, gate.Y), Log: p.Log})

	require.NotZero(t, w.send(player, choose(0)).Code)
	require.NotZero(t, w.send(player, choose(uint32(len(realm.Patrons)+1))).Code)
	w.must(player, choose(5)) // Asclepius: one more heart
	require.Contains(t, w.send(player, choose(1)).Log, "stays")
	require.Equal(t, uint32(5), now().Patron)

	s.Number = 2
	plain, err := pilot.Hunt(s, 0)
	require.NoError(t, err)
	s.Patron = 5
	p, err = pilot.Hunt(s, 0)
	require.NoError(t, err)
	require.Equal(t, plain.Hearts+1, p.Hearts)
	res := w.must(player, &realm.MsgTrip{Player: me, Number: 2, Start: landOf(p.Start.X, p.Start.Y), Log: p.Log})
	t.Logf("a hunt of %d ticks took %d gas", p.Tick, res.GasUsed)
	for i := range realm.Labours {
		require.Equal(t, i == 0, now().Did(i), realm.Labours[i].Name)
	}
	require.Empty(t, w.lands())
	require.Empty(t, w.animals())
}
