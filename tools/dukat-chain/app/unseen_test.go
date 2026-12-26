package app

import (
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden/prove"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

// The validators agree on a map, chance sets a player down, and two proved walks later a trip begins at the end of the way.
// Making the map looks at the whole planet, so this takes a while.
func TestAPlayerWalksUnseen(t *testing.T) {
	player, rival := secp256k1.GenPrivKeyFromSecret([]byte("unseen")), secp256k1.GenPrivKey()
	c := newChain(t, 3, func(state map[string]json.RawMessage, a *App) {
		give(account(player), 50)(state, a)
		give(account(rival), 50)(state, a)
	})
	w := walkers{miners{c, t}}
	me := account(player).String()
	secret := hidden.Fresh()
	seal, err := hidden.Seal(secret[:])
	require.NoError(t, err)
	wish := &realm.MsgSetOut{Player: me, Seal: seal[:], Hidden: true}
	require.Contains(t, w.send(player, wish).Log, "no map of this planet yet")

	// The day's job, by two of three computers. The third one lies.
	for _, k := range c.operators {
		require.Zero(t, c.send(k, offer(k, "", "maps")).Code)
	}
	c.hour(1)
	var rules realm.QueryRealmResponse
	w.ask("Realm", &realm.QueryRealmRequest{}, &rules)
	day := c.theJobs()
	world := realm.World{Seed: rules.Realm.Seed, Tide: rules.Realm.MapTide(day.Day)}
	began := time.Now()
	ground := hidden.Survey(world.Open)
	starts, err := world.Starts()
	require.NoError(t, err)
	t.Log("the map and the starts", time.Since(began))
	answer := world.MapAnswer(ground, starts, day.Seed)
	for i, said := range []string{answer, answer, strings.Repeat("0", len(answer))} {
		require.Empty(t, c.seal(c.operators[i], map[string]string{"maps": said}))
	}
	c.hour(13)
	for i, said := range []string{answer, answer, strings.Repeat("0", len(answer))} {
		require.Empty(t, c.open(c.operators[i], map[string]string{"maps": said}))
		c.reports(c.operators[i])
	}
	c.hour(1)
	var res realm.QueryPlayerResponse
	w.ask("Player", &realm.QueryPlayerRequest{Address: me}, &res)
	root, first := ground.Root(), starts.Root()
	require.Equal(t, []realm.GroundMap{{Tide: uint32(world.Tide), Ground: root[:], Starts: first[:]}}, res.Maps)

	big := *wish
	big.Seal = []byte(strings.Repeat("\xff", 32))
	require.NotZero(t, w.send(player, &big).Code, "not a number of the proof system")
	w.must(player, wish)
	c.block(time.Second, nil)
	out := w.settingOut(player)
	require.NotEmpty(t, out.Note)
	number, err := hidden.StartOf(secret[:], out.Chance)
	require.NoError(t, err)
	at := starts.Places[number]

	// Two walks of up to 200 squares to somewhere else.
	salts := []hidden.Number{hidden.Fresh(), hidden.Fresh()}
	step := func(i int) *realm.MsgWalkHidden {
		var way []hidden.Place
		for far := 150; len(way) == 0; far -= 10 {
			for _, to := range []hidden.Place{{X: at.X + far, Y: at.Y}, {X: at.X, Y: at.Y + far}, {X: at.X - far, Y: at.Y}, {X: at.X, Y: at.Y - far}} {
				if way = hidden.Way(world.Open, at, to); way != nil {
					break
				}
			}
		}
		way = hidden.Within(way)
		walk := hidden.Walk{Path: way, NewSalt: salts[i][:]}
		if i == 0 {
			walk.Secret, walk.Chance = secret[:], out.Chance
		} else {
			walk.Salt = salts[i-1][:]
		}
		began := time.Now()
		proof, public, err := prove.Prove(ground, starts, walk, hidden.Bind("dukat-workshop-test", me, 0, uint32(i+1)))
		require.NoError(t, err)
		at = way[len(way)-1]
		t.Log("walk", i+1, "of", len(way)-1, "steps, proved in", time.Since(began))
		return &realm.MsgWalkHidden{Player: me, To: public.To[:], Tide: uint32(world.Tide), Proof: proof}
	}
	now := func() uint32 {
		var res realm.QueryRealmResponse
		w.ask("Realm", &realm.QueryRealmRequest{}, &res)
		return res.Tide
	}
	open := func(salt hidden.Number) *realm.MsgTrip {
		place := &realm.SetDown{X: uint32(at.X), Y: uint32(at.Y)}
		return &realm.MsgTrip{Player: me, Number: 1, Start: uint32(place.Land()), Secret: salt[:], Place: place, Tide: now()}
	}
	require.Contains(t, w.send(player, open(secret)).Log, "take a first hidden walk")

	one := step(0)
	for what, change := range map[string]func(*realm.MsgWalkHidden){
		"another end":        func(m *realm.MsgWalkHidden) { m.To = out.Note },
		"another map":        func(m *realm.MsgWalkHidden) { m.Tide++ },
		"no proof":           func(m *realm.MsgWalkHidden) { m.Proof = nil },
		"a changed proof":    func(m *realm.MsgWalkHidden) { m.Proof = append([]byte{m.Proof[0] ^ 1}, m.Proof[1:]...) },
		"a proof of noughts": func(m *realm.MsgWalkHidden) { m.Proof = make([]byte, hidden.ProofSize) },
	} {
		bad := *one
		change(&bad)
		require.NotZero(t, w.send(player, &bad).Code, what)
	}
	stolen := *one
	stolen.Player = account(rival).String()
	require.NotZero(t, w.send(rival, &stolen).Code)
	had := w.balance(account(player))
	w.must(player, one)
	require.Equal(t, int64(realm.WalkFee+sendFee), had-w.balance(account(player)))
	require.NotZero(t, w.send(player, one).Code, "a proof is good once")
	w.must(player, step(1))
	require.EqualValues(t, 2, w.settingOut(player).Walks)

	// The trip begins where the way ended, and nowhere else.
	trip := open(salts[1])
	p, err := pilot.Trip(realm.Start{World: realm.World{Seed: world.Seed, Tide: int(trip.Tide)}, Player: me, Number: 1, X: at.X, Y: at.Y, Friend: -1, Room: realm.LandsEach})
	require.NoError(t, err)
	trip.Log = p.Log
	for what, change := range map[string]func(*realm.MsgTrip){
		"no place":      func(m *realm.MsgTrip) { m.Place = nil },
		"a raft":        func(m *realm.MsgTrip) { m.Place = &realm.SetDown{X: m.Place.X, Y: m.Place.Y, Raft: true} },
		"another place": func(m *realm.MsgTrip) { m.Place = &realm.SetDown{X: m.Place.X + 1, Y: m.Place.Y} },
		"an old salt":   func(m *realm.MsgTrip) { m.Secret = salts[0][:] },
		"another land":  func(m *realm.MsgTrip) { m.Start++ },
	} {
		bad := *trip
		change(&bad)
		require.NotZero(t, w.send(player, &bad).Code, what)
	}
	w.must(player, trip)
	require.Len(t, w.lands(), 1)
	require.True(t, w.settingOut(player).Used)
	trip.Number = 2
	require.NotZero(t, w.send(player, trip).Code)
	require.NotZero(t, w.send(player, one).Code, "the way is over")
}
