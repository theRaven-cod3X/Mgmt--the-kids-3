package app

import (
	"encoding/json"
	"testing"
	"time"

	abci "github.com/cometbft/cometbft/abci/types"
	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

// Three members build a bridge, each in another role. One alone cannot, and neither can somebody without a vote.
func TestABridgeNeedsThreeMembers(t *testing.T) {
	mayor, ferryman, puzzler, stranger := secp256k1.GenPrivKey(), secp256k1.GenPrivKey(), secp256k1.GenPrivKey(), secp256k1.GenPrivKey()
	all := []*secp256k1.PrivKey{mayor, ferryman, puzzler, stranger}
	w := walkers{miners{newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		var names []string
		for _, key := range all {
			give(account(key), 50)(state, a)
			if key != stranger {
				names = append(names, account(key).String())
			}
		}
		f, err := NewFounding(names, true, nil)
		require.NoError(t, err)
		require.NoError(t, a.addAssembly(state, f))
	}), t}}
	name := func(key *secp256k1.PrivKey) string { return account(key).String() }
	player := func(key *secp256k1.PrivKey) realm.Player {
		var res realm.QueryPlayerResponse
		w.ask("Player", &realm.QueryPlayerRequest{Address: name(key)}, &res)
		return res.Player
	}
	bridges := func() []realm.Bridge {
		var res realm.QueryBridgesResponse
		w.ask("Bridges", &realm.QueryBridgesRequest{}, &res)
		return res.Bridges
	}
	refused := func(key *secp256k1.PrivKey, msg *realm.MsgHelpBridge, why string) {
		t.Helper()
		res := w.send(key, msg)
		require.NotZero(t, res.Code, why)
		require.Contains(t, res.Log, why)
	}

	// Everybody walks once from another temple, and comes home with a land and an animal.
	gates := realm.Gates("Pip")
	land := map[*secp256k1.PrivKey]uint32{}
	for i, key := range all {
		for _, gate := range gates[2+i:] {
			p, err := pilot.Trip(realm.Start{World: realm.World{Seed: "Pip"}, Player: name(key), Number: 1, X: gate.X, Y: gate.Y, Friend: -1, Room: realm.LandsEach})
			if err != nil {
				continue // too little around this temple
			}
			var res realm.MsgTripResponse
			w.answer(w.must(key, &realm.MsgTrip{Player: name(key), Number: 1, Start: landOf(gate.X, gate.Y), Log: p.Log}), &res)
			if len(res.Lands) == 1 {
				land[key] = res.Lands[0]
				break
			}
		}
		require.NotZero(t, land[key])
	}
	help := func(key *secp256k1.PrivKey, role uint32) *realm.MsgHelpBridge {
		return &realm.MsgHelpBridge{Player: name(key), Role: role, Name: "Bohuš", Land: land[key], Ship: 1, Swap: true}
	}
	solved := func(key *secp256k1.PrivKey) *realm.MsgHelpBridge {
		msg := help(key, 3)
		for _, c := range pilot.Answer(realm.BridgePuzzle("Pip", 0, name(key))) {
			msg.Answer = append(msg.Answer, byte(c[1]<<4|c[0]))
		}
		return msg
	}

	refused(mayor, help(mayor, 1), "it takes")
	refused(ferryman, help(ferryman, 2), "not your ship")
	for range 5 { // the store fills
		w.block(14*24*time.Hour, nil)
		for _, key := range all {
			w.must(key, &realm.MsgCollect{Owner: name(key), Numbers: []uint32{land[key]}})
		}
	}
	w.must(ferryman, &realm.MsgLaunch{Owner: name(ferryman), Name: "Vltava"})

	// Who has no vote may play everything else.
	refused(stranger, help(stranger, 1), "only members of the Assembly")
	refused(mayor, help(mayor, 0), "no such role")
	refused(mayor, help(mayor, 4), "no such role")
	wrong := help(mayor, 1)
	wrong.Land = land[ferryman]
	refused(mayor, wrong, "own land")
	wrong = help(mayor, 1)
	wrong.Name = "<b>"
	refused(mayor, wrong, "letters")
	wrong = help(mayor, 1)
	wrong.Age = 1
	refused(mayor, wrong, "another age")
	require.Empty(t, bridges())

	before, coins, supply := player(mayor).Goods, w.balance(account(mayor)), w.supply()
	res := w.must(mayor, help(mayor, 1))
	t.Log("the first helper took", res.GasUsed, "gas")
	require.Equal(t, int64(sendFee), coins-w.balance(account(mayor)), "nothing but the network's fee")
	require.GreaterOrEqual(t, supply, w.supply())
	b := bridges()
	require.Len(t, b, 1)
	span, ok := realm.Site("Pip", 0)
	require.True(t, ok)
	require.Equal(t, span, b[0].Span)
	require.NotEqual(t, before, player(mayor).Goods)

	// Alone it ends here: the mayor owns a land, has an animal and even gets the ship, and still has one role only.
	refused(mayor, solved(mayor), "three different members")
	w.must(ferryman, &realm.MsgGiveShip{Owner: name(ferryman), Id: 1, To: name(mayor)})
	refused(mayor, help(mayor, 2), "three different members")
	w.must(mayor, &realm.MsgGiveShip{Owner: name(mayor), Id: 1, To: name(ferryman)})
	refused(ferryman, help(ferryman, 1), "its Mayor already")

	// Whoever leaves gets everything back, and the place is free again.
	require.NotZero(t, w.send(puzzler, &realm.MsgLeaveBridge{Player: name(puzzler)}).Code)
	w.must(mayor, &realm.MsgLeaveBridge{Player: name(mayor)})
	require.Equal(t, before, player(mayor).Goods)
	require.NotZero(t, w.send(mayor, &realm.MsgLeaveBridge{Player: name(mayor)}).Code, "only once")
	w.must(mayor, help(mayor, 1))

	copied := solved(mayor)
	copied.Player = name(puzzler)
	refused(puzzler, copied, "does not come about") // each has their own puzzle
	refused(puzzler, help(puzzler, 3), "does not come about")
	w.must(puzzler, solved(puzzler))

	// Two are not enough. A trip that says it knew the bridge is false.
	gate := gates[2]
	trip := func(tide int, knows uint32, spans []realm.Span) *realm.MsgTrip {
		number := player(mayor).Trips + 1
		p, err := pilot.New(realm.Start{World: realm.World{Seed: "Pip", Tide: tide}, Player: name(mayor), Number: number, X: gate.X, Y: gate.Y, Friend: -1, Bridges: spans})
		require.NoError(t, err)
		require.NoError(t, p.Act(realm.Home))
		return &realm.MsgTrip{Player: name(mayor), Number: number, Start: landOf(gate.X, gate.Y), Log: p.Log, Tide: uint32(tide), Bridges: knows}
	}
	var now realm.QueryRealmResponse
	w.ask("Realm", &realm.QueryRealmRequest{}, &now)
	require.Zero(t, bridges()[0].Finished)
	require.Contains(t, w.send(mayor, trip(int(now.Tide), 1, nil)).Log, "no such bridge")

	var done realm.MsgHelpBridgeResponse
	w.answer(w.must(ferryman, help(ferryman, 2)), &done)
	require.True(t, done.Finished)
	b = bridges()
	require.Equal(t, w.now.Unix(), b[0].Finished)
	require.Len(t, b[0].Builders, 3)
	for _, one := range b[0].Builders {
		require.Equal(t, "Bohuš", one.Name)
	}
	refused(stranger, help(stranger, 1), "only members of the Assembly")
	require.Contains(t, w.send(mayor, &realm.MsgLeaveBridge{Player: name(mayor)}).Log, "stands")
	w.must(mayor, trip(int(now.Tide), 1, []realm.Span{span}))
	require.Contains(t, w.send(mayor, trip(int(now.Tide), 2, nil)).Log, "no such bridge")
	w.must(mayor, trip(int(now.Tide), 0, nil)) // it began before the bridge stood

	// A new age has a bridge of its own. What was given to one that never stood can be taken back later.
	w.block(30*24*time.Hour, nil)
	refused(mayor, help(mayor, 1), "another age")
	next := help(mayor, 1)
	next.Age = 1
	before = player(mayor).Goods
	w.must(mayor, next)
	require.Len(t, bridges(), 2)
	w.block(91*24*time.Hour, nil)
	late := help(ferryman, 2)
	late.Age = 1
	refused(ferryman, late, "another age")
	w.must(mayor, &realm.MsgLeaveBridge{Player: name(mayor), Age: 1})
	require.Equal(t, before, player(mayor).Goods)
}

// answer reads what a message gave back.
func (w walkers) answer(res *abci.ExecTxResult, into interface{ Unmarshal([]byte) error }) {
	w.t.Helper()
	var all sdk.TxMsgData
	require.NoError(w.t, all.Unmarshal(res.Data))
	require.NoError(w.t, into.Unmarshal(all.MsgResponses[0].Value))
}
