package app

import (
	"encoding/json"
	"os/exec"
	"runtime"
	"sync/atomic"
	"testing"
	"time"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/envelope"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

// A finished game of 256 by 256 squares opens a planet: its board is the first land there, and somebody's computer finds the rest.
func TestAFinishedGameOpensItsPlanet(t *testing.T) {
	data, err := exec.Command("node", "../../../scripts/world-chain.mjs", "--fixtures").Output()
	require.NoError(t, err, "Node.js makes the synthetic worlds")
	var games []json.RawMessage
	require.NoError(t, json.Unmarshal(data, &games))
	var game struct{ ID string }
	require.NoError(t, json.Unmarshal(games[0], &game))
	owner := secp256k1.GenPrivKeyFromSecret([]byte("an owner of worlds"))
	solver, player := secp256k1.GenPrivKeyFromSecret([]byte("a solver")), secp256k1.GenPrivKeyFromSecret([]byte("a player"))
	w := walkers{miners{newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		for _, p := range []*secp256k1.PrivKey{owner, solver, player} {
			give(account(p), 100)(state, a)
		}
	}), t}}
	me := account(owner).String()
	ask := &realm.MsgAskPlanet{Owner: me, World: game.ID, Name: " New  Ithaca "}
	planets := func() (res realm.QueryPlanetsResponse) {
		w.ask("Planets", &realm.QueryPlanetsRequest{}, &res)
		return res
	}
	held := func() int64 { return w.balance(authtypes.NewModuleAddress(realm.ModuleName)) }
	purse := func() int64 { return w.balance(authtypes.NewModuleAddress(envelope.PurseName)) }

	w.must(owner, &mining.MsgMintWorld{Owner: me, World: string(games[0])})
	w.must(owner, &mining.MsgJoinWorld{Player: me, Id: game.ID, Stake: "1000000"})
	for i, nonce := range []uint64{1, 0, 159} {
		require.Contains(t, w.send(owner, ask).Log, "256 by 256", i)
		w.must(owner, &mining.MsgOpenWorld{Owner: me, Id: game.ID, MaxFee: "20000000"})
		round := w.rolled(game.ID).World.Round
		if nonce == unknown {
			nonce = w.search(game.ID, me)
		}
		w.must(owner, &mining.MsgSolveWorld{Solver: me, Id: game.ID, Revision: round.Revision, Target: round.Target, Nonce: nonce})
	}

	// The owner sets a fee aside, and can take it back.
	require.NotZero(t, w.send(solver, &realm.MsgAskPlanet{Owner: account(solver).String(), World: game.ID, Name: "Mine"}).Code)
	require.Contains(t, w.send(owner, &realm.MsgAskPlanet{Owner: me, World: game.ID, Name: "<i>"}).Log, "a name has")
	had := w.balance(account(owner))
	w.must(owner, ask)
	require.Equal(t, int64(1_010_000+sendFee), had-w.balance(account(owner)), "one dukát, and a hundredth for the first land's NFT")
	require.Equal(t, int64(1_000_000), held())
	require.Contains(t, w.send(owner, ask).Log, "waits for its planet already")
	require.NotZero(t, w.send(solver, &realm.MsgDropPlanet{Owner: account(solver).String(), World: game.ID}).Code)
	w.must(owner, &realm.MsgDropPlanet{Owner: me, World: game.ID})
	require.Zero(t, held())
	require.Empty(t, planets().Asks)
	w.must(owner, ask)

	// The owner's computer finds a planet with enough continents. Half of the fee is burned, and half goes to the purse.
	a := planets().Asks[0]
	require.Equal(t, "New Ithaca", a.Name)
	require.Equal(t, realm.BoardHash(w.world(game.ID).Board), a.Board)
	question := realm.PlanetQuestion{Chain: "dukat-workshop-test", World: a.World, Board: a.Board, Solver: me}
	var tries atomic.Uint64
	began := time.Now()
	nonce, err := question.Search(t.Context(), runtime.NumCPU(), &tries)
	require.NoError(t, err)
	t.Logf("found after %d tries in %s", tries.Load(), time.Since(began))
	find := &realm.MsgFindPlanet{Solver: me, World: game.ID, Nonce: nonce}
	require.Contains(t, w.send(solver, &realm.MsgFindPlanet{Solver: account(solver).String(), World: game.ID, Nonce: nonce}).Log, "only the owner")
	had = w.balance(account(owner))
	saved, supply := purse(), w.supply()
	began = time.Now()
	res := w.must(owner, find)
	t.Logf("the check took %d gas and %s", res.GasUsed, time.Since(began))
	require.Equal(t, int64(sendFee), had-w.balance(account(owner)), "nobody is paid")
	require.Equal(t, int64(500_000), purse()-saved)
	require.GreaterOrEqual(t, supply-w.supply(), int64(500_000))
	require.Zero(t, held())
	require.NotZero(t, w.send(owner, find).Code)
	require.Contains(t, w.send(owner, ask).Log, "has its planet already")

	all := planets()
	require.Empty(t, all.Asks)
	require.Len(t, all.Planets, 2)
	require.Equal(t, "Pip", all.Planets[0].Seed)
	p := all.Planets[1]
	require.Equal(t, []any{uint32(1), "New Ithaca", me, game.ID, question.Seed(nonce)}, []any{p.Id, p.Name, p.Founder, p.World, p.Seed})
	var lands realm.QueryLandsResponse
	w.ask("Lands", &realm.QueryLandsRequest{Planet: 1}, &lands)
	require.Len(t, lands.Lands, 1)
	require.Equal(t, []any{p.First, me}, []any{lands.Lands[0].Number, lands.Lands[0].Owner})
	require.Empty(t, w.lands(), "the first planet is another one")

	// It has a sea of its own, and the finished board.
	var here realm.QueryRealmResponse
	w.ask("Realm", &realm.QueryRealmRequest{Planet: 1}, &here)
	require.Equal(t, w.world(game.ID).Board, here.Board)
	require.Zero(t, here.Tide, "a new planet has a sea of its own age")
	grown := &realm.Grown{Land: int(p.First), Board: here.Board}
	world := realm.World{Seed: p.Seed, Grown: grown}

	// The founder walks on the own board, and finds there what grew in the game.
	first := lands.Lands[0]
	l := world.MakeLand(int(first.Number)%realm.Lands, int(first.Number)/realm.Lands)
	t.Logf("the first land has %d habitats", len(l.Habitats))
	home := realm.Start{World: world, Player: me, Number: 1, X: int(first.X), Y: int(first.Y), Friend: -1, Room: 3, Owns: func(n int) bool { return n == int(first.Number) }}
	walk, err := pilot.New(home)
	require.NoError(t, err)
	require.NoError(t, walk.Gather(l))
	require.NoError(t, walk.Go(func(x, y int) bool { return x == home.X && y == home.Y }))
	require.NoError(t, walk.Act(realm.Home))
	w.must(owner, &realm.MsgTrip{Player: me, Planet: 1, Number: 1, Start: first.Number, Log: walk.Log})
	// A harvest stops accumulating after StoreDays. Even the poorest land
	// yields four of each good per day, so four collections cover the ship.
	var who realm.QueryPlayerResponse
	for range 4 {
		w.block(realm.StoreDays*24*time.Hour, nil)
		w.must(owner, &realm.MsgCollect{Owner: me, Planet: 1, Numbers: []uint32{first.Number}})
		who = realm.QueryPlayerResponse{}
		w.ask("Player", &realm.QueryPlayerRequest{Planet: 1, Address: me}, &who)
		goods := who.Player.Goods
		require.NotZero(t, goods.Wood+goods.Grain+goods.Fish)
		if goods.Wood >= realm.ShipCost.Wood && goods.Fish >= realm.ShipCost.Fish {
			break
		}
	}
	require.GreaterOrEqual(t, who.Player.Goods.Wood, realm.ShipCost.Wood)
	require.GreaterOrEqual(t, who.Player.Goods.Fish, realm.ShipCost.Fish)
	who = realm.QueryPlayerResponse{}
	w.ask("Player", &realm.QueryPlayerRequest{Address: me}, &who)
	require.Equal(t, realm.Player{}, who.Player)

	gate := realm.Gates(p.Seed)[2]
	w.ask("Realm", &realm.QueryRealmRequest{Planet: 1}, &here)
	world.Tide = int(here.Tide)
	trip, err := pilot.Trip(realm.Start{World: world, Player: account(player).String(), Number: 1, X: gate.X, Y: gate.Y, Friend: -1, Room: realm.LandsEach})
	require.NoError(t, err)
	var before int64
	msg := &realm.MsgTrip{Player: account(player).String(), Number: 1, Start: landOf(gate.X, gate.Y), Log: trip.Log, Tide: here.Tide}
	require.NotZero(t, w.send(player, msg).Code, "on the first planet this trip never happened")
	msg.Planet = 1
	require.Contains(t, w.send(player, msg).Log, "Sail there first")

	// Others come over the ocean. The founder builds a ship from the harvest, and gives it away.
	friend := account(player).String()
	launch := &realm.MsgLaunch{Owner: me, Planet: 1, Name: "Argo"}
	require.Contains(t, w.send(player, &realm.MsgLaunch{Owner: friend, Name: "Argo"}).Log, "200 wood")
	w.must(owner, launch)
	require.Contains(t, w.send(player, &realm.MsgGiveShip{Owner: friend, Id: 1, To: friend}).Log, "not your ship")
	w.must(owner, &realm.MsgGiveShip{Owner: me, Id: 1, To: friend})
	sail := func(from, to string, number uint64, target uint32) *realm.MsgSail {
		_, log, err := pilot.Cross(realm.Passage{From: from, To: to, Length: realm.SeaLong(0, 1), Player: friend, Ship: 1, Number: number})
		require.NoError(t, err)
		return &realm.MsgSail{Player: friend, Ship: 1, Number: number, To: target, Log: log}
	}
	there := sail(p.Seed, "Pip", 1, 0)
	require.Contains(t, w.send(player, &realm.MsgSail{Player: friend, Ship: 1, Number: 1, To: 1, Log: there.Log}).Log, "lies there already")
	require.Contains(t, w.send(player, &realm.MsgSail{Player: friend, Ship: 1, Number: 2, Log: there.Log}).Log, "next voyage is number 1")
	require.Contains(t, w.send(player, &realm.MsgSail{Player: friend, Ship: 1, Number: 1, Log: there.Log[:9]}).Log, "other coast")
	w.must(player, there)
	require.NotZero(t, w.send(player, there).Code, "each voyage counts once")
	w.must(player, sail("Pip", p.Seed, 2, 1))
	for planet := range uint32(2) {
		var who realm.QueryPlayerResponse
		w.ask("Player", &realm.QueryPlayerRequest{Address: friend, Planet: planet}, &who)
		require.True(t, who.Player.Did(9), "the cattle of Geryon")
	}
	var ships realm.QueryShipsResponse
	w.ask("Ships", &realm.QueryShipsRequest{}, &ships)
	require.Len(t, ships.Ships, 1)
	require.Equal(t, []any{"Argo", friend, me, uint32(1), uint64(2), uint32(256)}, []any{ships.Ships[0].Name, ships.Ships[0].Owner, ships.Ships[0].BuiltBy, ships.Ships[0].Planet, ships.Ships[0].Voyages, ships.Ships[0].Longest})

	// Everybody who came plays there. Half of what new NFTs cost is burned, half goes to the purse, and the founder gets nothing.
	before, saved = w.balance(account(owner)), purse()
	w.must(player, msg)
	require.Equal(t, before, w.balance(account(owner)))
	require.Equal(t, int64(105_000), purse()-saved)
	lands.Lands = nil
	w.ask("Lands", &realm.QueryLandsRequest{Planet: 1}, &lands)
	require.Len(t, lands.Lands, 2)
	// The planet has no end. Whoever sails past its edge finds the next part, and the planet grows by it.
	cross := func(from, to string, edge uint32, number uint64) *realm.MsgSail {
		_, log, err := pilot.Cross(realm.Passage{From: from, To: to, Length: 256, Player: friend, Ship: 1, Number: number, Planks: who.Player.Planks()})
		require.NoError(t, err)
		return &realm.MsgSail{Player: friend, Ship: 1, Number: number, Beyond: edge, Log: log}
	}
	w.ask("Player", &realm.QueryPlayerRequest{Address: friend, Planet: 1}, &who)
	east, looks := realm.PartSeed(p.Seed, 1, 0)
	t.Logf("%d looks past the edge", looks)
	out := cross(p.Seed, east, 2, 3)
	require.Contains(t, w.send(player, &realm.MsgSail{Player: friend, Ship: 1, Number: 3, Beyond: 5, Log: out.Log}).Log, "no such edge")
	require.Contains(t, w.send(player, &realm.MsgSail{Player: friend, Ship: 1, Number: 3, Beyond: 2, Log: out.Log[:9]}).Log, "other coast")
	require.Len(t, planets().Planets, 2, "a voyage that fails finds nothing")
	first1 := lands.Lands
	t.Logf("finding a part took %d gas", w.must(player, out).GasUsed)
	require.Len(t, planets().Planets, 3)
	part := planets().Planets[2]
	require.Equal(t, []any{uint32(2), "New Ithaca", east, me, friend, uint32(1), int32(1), int32(0), uint32(0)}, []any{part.Id, part.Name, part.Seed, part.Founder, part.Finder, part.Of, part.East, part.South, part.First})

	// It has a young sea, no owner, and trips as everywhere. Its founder gets nothing there either.
	here = realm.QueryRealmResponse{}
	w.ask("Realm", &realm.QueryRealmRequest{Planet: 2}, &here)
	require.Zero(t, here.Tide)
	require.Empty(t, here.Board)
	gate = realm.Gates(east)[0]
	trip, err = pilot.Trip(realm.Start{World: realm.World{Seed: east}, Player: friend, Number: 1, X: gate.X, Y: gate.Y, Friend: -1, Room: realm.LandsEach})
	require.NoError(t, err)
	before = w.balance(account(owner))
	w.must(player, &realm.MsgTrip{Player: friend, Planet: 2, Number: 1, Start: landOf(gate.X, gate.Y), Log: trip.Log})
	require.Equal(t, before, w.balance(account(owner)))

	// Back past its western edge lies the first part, and from there the same way leads to the same part again.
	w.must(player, cross(east, p.Seed, 4, 4))
	w.must(player, cross(p.Seed, east, 2, 5))
	require.Len(t, planets().Planets, 3)
	corner, _ := realm.PartSeed(p.Seed, 1, -1)
	w.must(player, cross(east, corner, 1, 6))
	require.Equal(t, []any{uint32(3), uint32(1), int32(1), int32(-1)}, []any{planets().Planets[3].Id, planets().Planets[3].Of, planets().Planets[3].East, planets().Planets[3].South})
	w.ask("Ships", &realm.QueryShipsRequest{}, &ships)
	lands.Lands = nil
	w.ask("Lands", &realm.QueryLandsRequest{Planet: 1}, &lands)
	require.Equal(t, first1, lands.Lands, "nothing changed on the first part")
}
