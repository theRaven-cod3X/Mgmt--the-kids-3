package app

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

// What more than half of the computers choose for Beep happens to every trip that begins on the next day.
func TestBeepHasOneIdeaADay(t *testing.T) {
	player := secp256k1.GenPrivKey()
	c := newChain(t, 4, func(state map[string]json.RawMessage, a *App) { give(account(player), 50)(state, a) })
	for _, k := range c.operators {
		require.Zero(t, c.send(k, offer(k, "", "beep")).Code)
	}
	w := walkers{miners{c, t}}
	today := func(planet uint32) (res realm.QueryRealmResponse) {
		w.ask("Realm", &realm.QueryRealmRequest{Planet: planet}, &res)
		return res
	}
	plans := "abcdabcdabcd"
	// evening plays the rest of a day on which the computers answer so, and goes on to the next one.
	evening := func(letters string) {
		for i, k := range c.operators {
			require.Empty(t, c.seal(k, map[string]string{"beep": plans + string(letters[i])}))
		}
		c.hour(13)
		for i, k := range c.operators {
			require.Empty(t, c.open(k, map[string]string{"beep": plans + string(letters[i])}))
		}
		c.hour(1)
	}
	c.hour(1)
	first := today(0)
	require.Equal(t, c.now.Unix()/86_400, first.Day)
	require.Zero(t, first.Event)

	evening("ccca")
	wood := today(0)
	require.EqualValues(t, realm.FallenTrees, wood.Event)
	require.Equal(t, first.Day+1, wood.Day)

	gate, me := realm.Gates("Pip")[2], account(player).String()
	begin := realm.Start{World: realm.World{Seed: "Pip"}, Player: me, Number: 1, X: gate.X, Y: gate.Y, Friend: -1, Room: realm.LandsEach, Event: wood.Event}
	p, err := pilot.Trip(begin)
	require.NoError(t, err)
	plain := begin
	plain.Event = realm.NoEvent
	q, err := pilot.Trip(plain)
	require.NoError(t, err)
	require.NotEqual(t, p.Log, q.Log, "who has wood gathers less")

	evening("aabb") // no more than half
	require.Zero(t, today(0).Event)
	evening("bbbd")
	require.EqualValues(t, realm.KeenWatch, today(0).Event)
	evening("dddd")
	require.Zero(t, today(0).Event)
	evening("aaaa")
	require.EqualValues(t, realm.SleepyWatch, today(0).Event)

	// A trip keeps the day on which it began, and brings home what it found then.
	trip := func(log realm.Log, day int64) *realm.MsgTrip {
		return &realm.MsgTrip{Player: me, Number: 1, Start: landOf(gate.X, gate.Y), Log: log, Day: day}
	}
	require.NotZero(t, c.send(player, trip(p.Log, first.Day)).Code, "nothing happened on that day")
	require.NotZero(t, c.send(player, trip(p.Log, today(0).Day+1)).Code, "tomorrow")
	require.NotZero(t, c.send(player, trip(p.Log, today(0).Day-14)).Code, "too long ago")
	var got realm.MsgTripResponse
	w.answer(w.must(player, trip(p.Log, wood.Day)), &got)
	require.EqualValues(t, realm.FallenTrees, got.Event)
	require.Len(t, got.Lands, 1)

	// A chain that stood still for some days has forgotten nothing and made nothing up.
	c.block(5*24*time.Hour, nil)
	require.Zero(t, today(0).Event)
	event, known, err := c.Dukat.BeepsEvent(c.ctx(), wood.Day)
	require.NoError(t, err)
	require.True(t, known)
	require.EqualValues(t, realm.FallenTrees, event)
}
