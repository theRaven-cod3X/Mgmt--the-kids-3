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
	// The first camp costs 20 groše and the animal one: half is burned, and half is Pip's.
	require.Equal(t, int64(210_000+sendFee), had-w.balance(account(player)))
	require.Equal(t, int64(105_000), purse()-saved)
	require.LessOrEqual(t, w.supply(), supply-105_000)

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
	require.Error(t, q.Act(realm.Camp), "a camp on dry ground never moves")
	require.NoError(t, q.Go(func(x, y int) bool { return max(x-next.X, next.X-x, y-next.Y, next.Y-y) <= 3 }))
	require.NoError(t, q.Act(realm.Home))
	again := &realm.MsgTrip{Player: begin.Player, Number: 2, Start: lands[0].Number, Friend: animals[0].Id + 1, Log: q.Log}
	stolen := *again
	stolen.Player, stolen.Number = account(rival).String(), 2
	require.NotZero(t, w.send(rival, &stolen).Code, "somebody else's camp")
	w.must(player, again)
	require.Equal(t, uint64(1), w.lands()[0].Trips)
	require.Equal(t, [2]uint32{lands[0].X, lands[0].Y}, [2]uint32{w.lands()[0].X, w.lands()[0].Y})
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
	require.Equal(t, realm.Player{Trips: 2, Freed: 1, Kinds: 1 << animals[0].Species, Labours: 1 << 7}, who.Player)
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

// Rivals raise a banner, set the same at stake and have an hour.
func TestARivalUnderARedBanner(t *testing.T) {
	owner, rival, neighbour := secp256k1.GenPrivKey(), secp256k1.GenPrivKey(), secp256k1.GenPrivKey()
	w := walkers{miners{newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		for _, p := range []*secp256k1.PrivKey{owner, rival, neighbour} {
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
	p, err = pilot.Beside(begin(other, 1, 0), number)
	require.NoError(t, err)
	w.must(rival, &realm.MsgTrip{Player: other, Number: 1, Start: landOf(gate.X, gate.Y), Log: p.Log})
	land := func(whose string) realm.LandNFT {
		all := w.lands()
		return all[slices.IndexFunc(all, func(l realm.LandNFT) bool { return l.Owner == whose })]
	}
	beside := land(other).Number
	far := realm.Gates("Pip")[4]
	s := begin(other, 2, 0)
	s.X, s.Y = far.X, far.Y
	p, err = pilot.Trip(s)
	require.NoError(t, err)
	w.must(rival, &realm.MsgTrip{Player: other, Number: 2, Start: landOf(far.X, far.Y), Log: p.Log})
	base := uint32(p.Camps[0].Land)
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
	trips := uint64(2)
	attack := func(r realm.Raid) *abci.ExecTxResult {
		t.Helper()
		s := begin(other, trips+1, tide())
		s.Raid = &r
		s.Owns = func(n int) bool { return n == int(base) || n == int(beside) }
		p, err := pilot.New(s)
		require.NoError(t, err)
		require.NoError(t, p.Raid())
		res := w.must(rival, &realm.MsgTrip{Player: other, Number: trips + 1, Start: landOf(gate.X, gate.Y), Tide: uint32(s.Tide), Log: p.Log, Raid: &r})
		trips++
		return res
	}
	collect := func(key *secp256k1.PrivKey, number uint32) *abci.ExecTxResult {
		return w.send(key, &realm.MsgCollect{Owner: account(key).String(), Numbers: []uint32{number}})
	}
	banner := func(key *secp256k1.PrivKey, number uint32) *abci.ExecTxResult {
		return w.send(key, &realm.MsgBanner{Owner: account(key).String(), Number: number})
	}
	challenge := &realm.MsgChallenge{Player: other, Number: number, From: base}
	drill := func(n, formation uint32) *realm.MsgDrill {
		return &realm.MsgDrill{Owner: me, Number: number, Hoplites: n, Formation: formation}
	}

	// A new land has peace for a week. After that nobody attacks without a banner on both sides and a stake.
	require.Contains(t, banner(owner, number).Log, "peace")
	w.block(8*24*time.Hour, nil)
	require.NotZero(t, banner(rival, number).Code)
	require.Contains(t, w.send(rival, challenge).Log, "under your own red banner")
	require.Zero(t, banner(rival, base).Code)
	require.Contains(t, w.send(rival, challenge).Log, "no red banner")
	require.Zero(t, banner(owner, number).Code)
	require.Contains(t, w.send(rival, challenge).Log, "less than this land gives in a week")
	w.block(6*24*time.Hour, nil)
	require.Zero(t, collect(owner, number).Code)
	require.Zero(t, collect(rival, base).Code)
	w.must(owner, &realm.MsgBuild{Owner: me, Number: number, Building: realm.Farm, Swap: true})
	require.NotZero(t, w.send(rival, &realm.MsgDrill{Owner: other, Number: number, Hoplites: 1}).Code)
	require.Contains(t, w.send(owner, drill(11, 0)).Log, "room for 10")
	require.Contains(t, w.send(owner, drill(0, 0)).Log, "nothing")
	require.Contains(t, w.send(owner, drill(0, 3)).Log, "formation")
	had := who(me).Goods
	w.must(owner, drill(1, 1))
	require.Equal(t, had.Fish-10, who(me).Goods.Fish)

	// A trip without a challenge counts, and its attack does not.
	attack(land(me).Defence(0))
	require.Empty(t, land(me).Conqueror)

	stake := func() uint64 {
		daily, _ := realm.World{Seed: "Pip", Tide: tide()}.Harvest(land(me), 0)
		return daily.Week()
	}
	sum := func(g realm.Goods) uint64 { return g.Wood + g.Ore + g.Fish + g.Grain }
	before := who(other).Goods
	require.NotZero(t, w.send(owner, &realm.MsgChallenge{Player: me, Number: number, From: number}).Code, "one's own land")
	w.must(rival, challenge)
	require.Equal(t, sum(before)-stake(), sum(who(other).Goods))
	require.Contains(t, w.send(rival, challenge).Log, "one challenge")
	require.Contains(t, w.send(owner, &realm.MsgGiveLand{Owner: me, Number: number, To: account(neighbour).String()}).Log, "challenged this land")
	raid := land(me).Challenge.Raid
	require.Equal(t, uint32(1), raid.Hoplites)
	w.must(owner, drill(1, 0)) // too late for this one

	// Whoever says that nobody was there conquers nothing, and can still win.
	weak := raid
	weak.Hoplites = 0
	attack(weak)
	require.Empty(t, land(me).Conqueror)
	mine := who(me).Goods
	_, waiting := realm.World{Seed: "Pip", Tide: tide()}.Harvest(land(me), w.now.Unix())
	res := attack(raid)
	t.Log("an attack took", res.GasUsed, "gas")
	l := land(me)
	require.Equal(t, other, l.Conqueror)
	require.True(t, who(other).Did(7), "the mares of Diomedes")
	require.Zero(t, l.Hoplites)
	require.Nil(t, l.Challenge)
	require.Equal(t, []uint32{1}, l.Buildings, "no building falls")
	require.Equal(t, before, who(other).Goods, "the stake is back")
	require.InDelta(t, sum(mine.Plus(waiting)), sum(who(me).Goods), 4, "what waited stays the owner's")

	// For a week the harvest is the rival's, and nothing else.
	w.block(3*24*time.Hour, nil)
	require.Contains(t, collect(owner, number).Log, "rival holds")
	require.NotZero(t, w.send(rival, &realm.MsgBuild{Owner: other, Number: number}).Code)
	require.NotZero(t, w.send(rival, &realm.MsgGiveLand{Owner: other, Number: number, To: me}).Code)
	require.Zero(t, collect(rival, number).Code)
	require.Greater(t, sum(who(other).Goods), sum(before))
	require.Contains(t, banner(owner, number).Log, "peace")
	w.block(5*24*time.Hour, nil)
	require.NotZero(t, collect(rival, number).Code)

	// The next one lets the hour go by. The stake is the owner's, and there is peace for a week.
	w.block(7*24*time.Hour, nil)
	w.must(rival, &realm.MsgGiveLand{Owner: other, Number: beside, To: account(neighbour).String()})
	beside = base
	require.Zero(t, collect(owner, number).Code)
	require.Zero(t, collect(rival, base).Code)
	require.Zero(t, banner(owner, number).Code)
	require.Zero(t, banner(rival, base).Code)
	w.must(rival, challenge)
	raid, lost := land(me).Challenge.Raid, sum(land(me).Challenge.Stake)
	require.Equal(t, uint32(1), raid.Helpers, "a neighbour helps")
	require.Equal(t, stake(), lost)
	had = who(me).Goods
	w.block(time.Hour, nil)
	attack(raid)
	require.Less(t, land(me).HeldUntil, w.now.Unix())
	require.Zero(t, collect(owner, number).Code)
	require.GreaterOrEqual(t, sum(who(me).Goods), sum(had)+lost)
	require.Contains(t, banner(owner, number).Log, "peace")
	require.Contains(t, w.send(rival, challenge).Log, "no red banner")

	// A sealed formation. The rival cannot win before the owner has had ten minutes to open it.
	secret := []byte("thirty-two bytes, and nobody else")[:realm.SecretSize]
	orders := func(formation uint32) []byte {
		return realm.SealOrders("dukat-workshop-test", me, 0, number, formation, secret)
	}
	show := func(formation uint32) *realm.MsgShowOrders {
		return &realm.MsgShowOrders{Owner: me, Number: number, Formation: formation, Secret: secret}
	}
	meet := func() {
		t.Helper()
		w.block(8*24*time.Hour, nil)
		w.must(owner, &realm.MsgCollect{Owner: me, Numbers: []uint32{number}})
		require.Zero(t, collect(rival, base).Code)
		require.Zero(t, banner(owner, number).Code)
		require.Zero(t, banner(rival, base).Code)
		w.must(rival, challenge)
	}
	sealed := drill(0, land(me).Formation)
	sealed.Orders = secret[:5]
	require.Contains(t, w.send(owner, sealed).Log, "32 bytes")
	sealed.Orders = orders(2)
	w.must(owner, sealed)
	require.Contains(t, w.send(owner, sealed).Log, "nothing")
	require.Contains(t, w.send(owner, show(2)).Log, "after a challenge")
	meet()
	c := land(me).Challenge
	require.EqualValues(t, realm.OrdersWait+realm.ChallengeFor, c.Until-w.now.Unix())
	early := begin(other, trips+1, tide())
	early.Raid, early.Owns = &c.Raid, func(n int) bool { return n == int(base) }
	p, err = pilot.New(early)
	require.NoError(t, err)
	require.NoError(t, p.Raid())
	hasty := &realm.MsgTrip{Player: other, Number: trips + 1, Start: landOf(gate.X, gate.Y), Tide: uint32(early.Tide), Log: p.Log, Raid: &c.Raid}
	require.Contains(t, w.send(rival, hasty).Log, "still open a sealed formation")
	require.Contains(t, w.send(owner, show(1)).Log, "does not open")
	stolen := show(2)
	stolen.Owner = other
	require.NotZero(t, w.send(rival, stolen).Code)
	w.must(owner, show(2))
	require.NotZero(t, w.send(owner, show(2)).Code, "it is open")
	require.Empty(t, land(me).Orders)
	c = land(me).Challenge
	require.EqualValues(t, 2, c.Raid.Formation)
	require.NotEqual(t, uint32(2), land(me).Formation, "for this challenge only")
	attack(c.Raid)
	require.Equal(t, other, land(me).Conqueror)

	// An owner who is away: the formation that everybody sees counts.
	w.block(8*24*time.Hour, nil)
	w.must(owner, sealed)
	meet()
	w.block(realm.OrdersWait*time.Second, nil)
	require.Contains(t, w.send(owner, show(2)).Log, "ten minutes")
	raid = land(me).Challenge.Raid
	require.Equal(t, land(me).Formation, raid.Formation)
	w.block(2*time.Hour, nil)
	require.NotEmpty(t, land(me).Orders, "nobody learned it")

	// Whoever gets a land decides anew.
	w.must(owner, &realm.MsgGiveLand{Owner: me, Number: number, To: account(neighbour).String()})
	require.Zero(t, w.lands()[slices.IndexFunc(w.lands(), func(l realm.LandNFT) bool { return l.Number == number })].BannerUntil)
	require.Empty(t, w.lands()[slices.IndexFunc(w.lands(), func(l realm.LandNFT) bool { return l.Number == number })].Orders)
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
	require.Contains(t, w.send(player, choose(5)).Log, "already")
	require.Contains(t, w.send(player, choose(1)).Log, "next age")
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

	w.block(92*24*time.Hour, nil) // a new age
	w.must(player, choose(1))
	require.Contains(t, w.send(player, choose(5)).Log, "next age")
	require.Equal(t, uint32(1), now().Patron)
}
