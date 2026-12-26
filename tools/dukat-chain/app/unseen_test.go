package app

import (
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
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
		require.Zero(t, c.send(k, offer(k, "", "maps", "proofs")).Code)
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

	// Two walks to the nearest find, or as far towards it as they go.
	salts := []hidden.Number{hidden.Fresh(), hidden.Fresh()}
	finds := world.Finds()
	next := func(i int) hidden.Walk {
		var way []hidden.Place
		for _, f := range finds.Places {
			for _, d := range [][2]int{{0, 0}, {-hidden.Near, 0}, {hidden.Near, 0}, {0, -hidden.Near}, {0, hidden.Near}} {
				to := hidden.Place{X: f.X + d[0], Y: f.Y + d[1]}
				if max(to.X-at.X, at.X-to.X, to.Y-at.Y, at.Y-to.Y) > hidden.Steps {
					continue
				}
				if one := hidden.Way(world.Open, at, to); one != nil && (way == nil || len(one) < len(way)) {
					way = one
				}
			}
		}
		require.NotNil(t, way, "a find in reach")
		way = hidden.Within(way)
		walk := hidden.Walk{Path: way, NewSalt: salts[i][:]}
		if i == 0 {
			walk.Secret, walk.Chance = secret[:], out.Chance
		} else {
			walk.Salt = salts[i-1][:]
		}
		at = way[len(way)-1]
		return walk
	}
	bound := func(i int) hidden.Number { return hidden.Bind("dukat-workshop-test", me, 0, uint32(i+1)) }
	step := func(i int) *realm.MsgWalkHidden {
		walk := next(i)
		began := time.Now()
		proof, public, err := prove.Prove(ground, starts, walk, bound(i))
		require.NoError(t, err)
		t.Log("walk", i+1, "of", len(walk.Path)-1, "steps, proved in", time.Since(began))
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

	// A validator's computer makes the second one.
	helper, other := c.operators[0], c.operators[1]
	operator := func(k *secp256k1.PrivKey) string { return sdk.ValAddress(account(k)).String() }
	key, err := prove.NewLetterKey()
	require.NoError(t, err)
	hiddenWalk := next(1)
	letter, err := prove.Write(hiddenWalk, bound(1), key.Public())
	require.NoError(t, err)
	end, err := hidden.Note(at, salts[1][:])
	require.NoError(t, err)
	asks := &realm.MsgAskProof{Player: me, Operator: operator(helper), To: end[:], Tide: uint32(world.Tide), Letter: letter}
	require.Contains(t, w.send(player, asks).Log, "not ready")
	require.NotZero(t, w.send(rival, &realm.MsgOfferProofs{Sender: account(rival).String(), Operator: operator(helper), Key: key.Public()}).Code)
	w.must(helper, &realm.MsgOfferProofs{Sender: account(helper).String(), Operator: operator(helper), Key: key.Public()})
	short := *asks
	short.Letter = letter[1:]
	require.NotZero(t, w.send(player, &short).Code)
	had = w.balance(account(player))
	w.must(player, asks)
	require.Equal(t, int64(realm.WalkFee+realm.HelpFee+sendFee), had-w.balance(account(player)))
	drop := &realm.MsgDropProof{Player: me}
	require.Contains(t, w.send(player, asks).Log, "is making the proof")
	require.Contains(t, w.send(player, open(salts[0])).Log, "is making the proof")
	require.Contains(t, w.send(player, drop).Log, "10 more minutes")
	c.block(realm.HelpWait*time.Second, nil)
	had = w.balance(account(player))
	w.must(player, drop) // nobody came, so everything comes back
	require.Equal(t, int64(realm.WalkFee+realm.HelpFee-sendFee), w.balance(account(player))-had)
	require.NotZero(t, w.send(player, drop).Code)
	w.must(player, asks)
	var asked realm.QueryProofsResponse
	w.ask("Proofs", &realm.QueryProofsRequest{Operator: operator(other)}, &asked)
	require.Equal(t, []realm.ProofHelper{{Operator: operator(helper), Key: key.Public()}}, asked.Helpers)
	require.Empty(t, asked.Wishes)
	w.ask("Proofs", &realm.QueryProofsRequest{Operator: operator(helper)}, &asked)
	require.Len(t, asked.Wishes, 1)
	var later realm.QueryProofsResponse
	w.ask("Proofs", &realm.QueryProofsRequest{Operator: operator(helper), From: 1}, &later)
	require.Empty(t, later.Wishes, "the next page")
	read, err := key.Read(asked.Wishes[0].Letter, bound(1))
	require.NoError(t, err)
	proof, _, err := prove.Prove(ground, starts, read, bound(1))
	require.NoError(t, err)
	hand := func(k *secp256k1.PrivKey) *realm.MsgHandProof {
		return &realm.MsgHandProof{Sender: account(k).String(), Operator: operator(k), Player: me, Proof: proof}
	}
	require.NotZero(t, w.send(player, &realm.MsgWalkHidden{Player: me, To: end[:], Tide: uint32(world.Tide), Proof: proof}).Code, "the helper keeps its pay")
	require.Contains(t, w.send(other, hand(other)).Log, "nobody waits")
	wrong := hand(helper)
	wrong.Proof = one.Proof
	require.NotZero(t, w.send(helper, wrong).Code)
	had = w.balance(account(helper))
	w.must(helper, hand(helper))
	require.Equal(t, int64(realm.HelpFee-sendFee), w.balance(account(helper))-had)
	require.NotZero(t, w.send(helper, hand(helper)).Code)
	require.Equal(t, end[:], w.settingOut(player).Note)
	require.EqualValues(t, 2, w.settingOut(player).Walks)

	// What lies there goes into a store that only the player can look into, and comes out again.
	require.NotEqual(t, -1, finds.Beside(at))
	store := func() []byte {
		var res realm.QueryPlayerResponse
		w.ask("Player", &realm.QueryPlayerRequest{Address: me}, &res)
		return res.SecretStore
	}
	goods := func() realm.Goods {
		var res realm.QueryPlayerResponse
		w.ask("Player", &realm.QueryPlayerRequest{Address: me}, &res)
		return res.Player.Goods
	}
	took, opened := hidden.Fresh(), hidden.Fresh()
	proof, found, has, err := prove.Find(finds, hidden.Find{At: at, Salt: salts[1][:], Secret: secret[:], Chance: out.Chance,
		StoreSalt: make([]byte, 32), AfterSalt: took[:]}, hidden.BindFind("dukat-workshop-test", me, 0))
	require.NoError(t, err)
	find := &realm.MsgTakeFind{Player: me, Spent: found.Spent[:], After: found.After[:], Proof: proof}
	for what, change := range map[string]func(*realm.MsgTakeFind){
		"another mark":    func(m *realm.MsgTakeFind) { m.Spent = salts[0][:] },
		"another store":   func(m *realm.MsgTakeFind) { m.After = salts[0][:] },
		"no proof":        func(m *realm.MsgTakeFind) { m.Proof = nil },
		"a changed proof": func(m *realm.MsgTakeFind) { m.Proof = append([]byte{m.Proof[0] ^ 1}, m.Proof[1:]...) },
	} {
		bad := *find
		change(&bad)
		require.NotZero(t, w.send(player, &bad).Code, what)
	}
	theirs := *find
	theirs.Player = account(rival).String()
	require.NotZero(t, w.send(rival, &theirs).Code)
	require.Contains(t, w.send(player, &realm.MsgOpenStore{Player: me, Goods: realm.Goods{Wood: 1}, After: opened[:], Proof: proof}).Log, "is empty")
	had = w.balance(account(player))
	w.must(player, find)
	require.Equal(t, int64(sendFee), had-w.balance(account(player)), "only the network's fee")
	require.Equal(t, found.After[:], store())
	require.Contains(t, w.send(player, find).Log, "taken this find already")
	find.Fresh = true
	require.Contains(t, w.send(player, find).Log, "taken this find already")
	require.Zero(t, goods())

	some := hidden.Goods{}
	for i, n := range has {
		some[i] = min(n, 2)
	}
	proof, opens, left, err := prove.Take(has, some, took[:], opened[:], hidden.BindTake("dukat-workshop-test", me, 0))
	require.NoError(t, err)
	opening := &realm.MsgOpenStore{Player: me, Goods: realm.Unsealed(some), After: opens.After[:], Proof: proof}
	more := *opening
	more.Goods.Wood++
	require.NotZero(t, w.send(player, &more).Code, "more than was proved")
	nothing := *opening
	nothing.Goods = realm.Goods{}
	require.NotZero(t, w.send(player, &nothing).Code)
	w.must(player, opening)
	require.Equal(t, realm.Unsealed(some), goods())
	require.Equal(t, opens.After[:], store())
	require.NotZero(t, w.send(player, opening).Code, "a proof is good once")
	require.Equal(t, uint32(hidden.FindSize-2), left[0]+left[1]+left[2]+left[3])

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
