package app

import (
	"encoding/binary"
	"encoding/json"
	"slices"
	"strings"
	"testing"
	"time"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

type stores interface {
	GetStoreByName(string) storetypes.Store
}

// A finished board of 16,384 squares becomes a planet on the one map. Ships go from there to its neighbours, and only who
// has freed a land on all eight around the base moves on. The board, the ship and most of the freed lands are put into the
// store here instead of waiting for them.
func TestAllPlanetsLieOnOneMap(t *testing.T) {
	owner, captain := secp256k1.GenPrivKey(), secp256k1.GenPrivKey()
	w := walkers{miners{newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		give(account(owner), 50)(state, a)
		give(account(captain), 50)(state, a)
	}), t}}
	me, them := account(owner).String(), account(captain).String()
	in := func(store string) storetypes.KVStore {
		return w.CommitMultiStore().(stores).GetStoreByName(store).(storetypes.KVStore)
	}
	put := func(store string, key []byte, one interface{ Marshal() ([]byte, error) }) {
		data, err := one.Marshal()
		require.NoError(t, err)
		in(store).Set(key, data)
	}
	number := func(prefix byte, n uint32) []byte { return binary.BigEndian.AppendUint32([]byte{prefix}, n) }

	id, small := strings.Repeat("a", 64), strings.Repeat("b", 64)
	put(mining.StoreKey, append([]byte{0x01}, small...), &mining.World{Id: small, Owner: me, Revision: 9, Side: 8192, Generations: 1})
	put(mining.StoreKey, append([]byte{0x01}, id...), &mining.World{Id: id, Owner: me, Revision: 9, Side: 16_384, Generations: 1})
	put(mining.StoreKey, binary.BigEndian.AppendUint32(append([]byte{0x03}, id...), 9), &mining.Revision{Number: 9, Side: 16_384, BoardHash: "68e6677d63f9"})
	here, piece, pieces := stored{}, calm(), binary.BigEndian.AppendUint32(append([]byte{0x0f}, id...), 16_384)
	for y := range realm.Lands {
		for x := range realm.Lands {
			here[[2]int{x, y}] = piece
			in(mining.StoreKey).Set(binary.BigEndian.AppendUint16(binary.BigEndian.AppendUint16(slices.Clone(pieces), uint16(y)), uint16(x)), piece)
		}
	}
	map_ := func(who string) (res realm.QueryTravellerResponse) {
		w.ask("Traveller", &realm.QueryTravellerRequest{Address: who}, &res)
		return res
	}
	planets := func() []realm.Planet {
		var res realm.QueryPlanetsResponse
		w.ask("Planets", &realm.QueryPlanetsRequest{}, &res)
		return res.Planets
	}

	// The board becomes a planet, and its owner picks one of three places.
	require.Contains(t, w.send(owner, &realm.MsgJoinMap{Owner: me, World: small, Name: "Borovo"}).Log, "16,384 by 16,384")
	require.Contains(t, w.send(captain, &realm.MsgJoinMap{Owner: them, World: id, Name: "Borovo"}).Log, "only the owner")
	had := w.balance(account(owner))
	w.must(owner, &realm.MsgJoinMap{Owner: me, World: id, Name: " Borovo "})
	require.Equal(t, int64(10_000+sendFee), had-w.balance(account(owner)), "a hundredth for the first land's NFT")
	blocks := 0
	for ; len(map_(me).Joining[0].Offers) == 0; blocks++ {
		require.Less(t, blocks, 200)
		w.block(5*time.Second, nil)
	}
	t.Logf("three places came after %d blocks", blocks)
	three := map_(me).Joining[0].Offers
	require.Len(t, three, 3)
	place := three[1].Place
	take := &realm.MsgTakePlace{Owner: me, World: id, Offer: 2, East: place.East, South: place.South}
	require.NotZero(t, w.send(captain, &realm.MsgTakePlace{Owner: them, World: id, Offer: 2, East: place.East, South: place.South}).Code)
	t.Logf("taking a place took %d gas", w.must(owner, take).GasUsed)
	p := planets()[1]
	require.Equal(t, []any{"Borovo", me, id, place, true}, []any{p.Name, p.Founder, p.World, p.Spot(), p.Joined})
	require.Equal(t, place, map_(me).Traveller.Base)

	// The founder walks there, and meets what lived on the board.
	first := p.First
	var lands realm.QueryLandsResponse
	w.ask("Lands", &realm.QueryLandsRequest{Planet: p.Id}, &lands)
	home := realm.Start{World: realm.World{Seed: p.Seed, Herds: here}, Player: me, Number: 1, X: int(lands.Lands[0].X), Y: int(lands.Lands[0].Y), Friend: -1, Room: 3, Owns: func(n int) bool { return n == int(first) }}
	walk, err := pilot.New(home)
	require.NoError(t, err)
	l := home.World.MakeLand(int(first)%realm.Lands, int(first)/realm.Lands)
	require.GreaterOrEqual(t, len(l.Habitats), 28)
	require.NoError(t, walk.Gather(l))
	require.NoError(t, walk.Go(func(x, y int) bool { return x == home.X && y == home.Y }))
	require.NoError(t, walk.Act(realm.Home))
	w.must(owner, &realm.MsgTrip{Player: me, Planet: p.Id, Number: 1, Start: first, Log: walk.Log})

	// A captain begins on Slovjacko and sees the eight places around it.
	put(realm.StoreKey, number(0x0a, 1), &realm.ShipNFT{Id: 1, Name: "Argo", Owner: them, BuiltBy: them})
	voyage := uint64(0)
	sail := func(from, to realm.Place, msg realm.MsgSail) *realm.MsgSail {
		a, b, length := realm.Crossing(realm.Planet{Joined: true, MapEast: from.East, MapSouth: from.South}, realm.Planet{Joined: true, MapEast: to.East, MapSouth: to.South})
		_, log, err := pilot.Cross(realm.Passage{From: a, To: b, Length: length, Player: them, Ship: 1, Number: voyage + 1})
		require.NoError(t, err)
		msg.Player, msg.Ship, msg.Number, msg.Log = them, 1, voyage+1, log
		return &msg
	}
	at := realm.Place{}
	cross := func(edge uint32) {
		t.Helper()
		next := at.Beside(edge)
		w.must(captain, sail(at, next, realm.MsgSail{Beyond: edge}))
		at, voyage = next, voyage+1
	}
	// North, then around: every corner by way of a side.
	for _, edge := range []uint32{1, 2, 3, 3, 4, 4, 1, 1} {
		cross(edge)
	}
	require.Equal(t, realm.Place{East: -1, South: -1}, at)
	require.Contains(t, w.send(captain, sail(at, at.Beside(4), realm.MsgSail{Beyond: 4})).Log, "out of reach")
	now := map_(them)
	require.Equal(t, realm.Place{}, now.Traveller.Base)
	require.Len(t, now.Around, 8)
	for i, n := range now.Around {
		require.True(t, n.Known && !n.Conquered, i)
		if n.Place == place {
			require.Equal(t, p.Id, n.Planet)
		}
	}
	require.Len(t, planets(), 9, "Slovjacko, Borovo and seven that the ship found")
	for _, one := range planets()[2:] {
		require.Equal(t, []any{"", them, ""}, []any{one.Founder, one.Finder, one.World})
	}

	// One land is freed by a real trip, and the others are put into the store.
	corner := planets()[slices.IndexFunc(planets(), func(p realm.Planet) bool { return p.Spot() == at })]
	gate := realm.Gates(corner.Seed)[0]
	trip, err := pilot.Trip(realm.Start{World: realm.World{Seed: corner.Seed}, Player: them, Number: 1, X: gate.X, Y: gate.Y, Friend: -1, Room: realm.LandsEach})
	require.NoError(t, err)
	w.must(captain, &realm.MsgTrip{Player: them, Planet: corner.Id, Number: 1, Start: landOf(gate.X, gate.Y), Log: trip.Log})
	require.True(t, map_(them).Around[0].Conquered)
	on := func(to realm.Place) *realm.MsgMoveOn {
		return &realm.MsgMoveOn{Player: them, East: to.East, South: to.South}
	}
	require.Contains(t, w.send(captain, on(at)).Log, "7 are left")
	for _, n := range now.Around[1:] {
		put(realm.StoreKey, append(number(0x04, n.Planet), account(captain)...), &realm.Player{Landed: true, Freed: 1, Lands: 1})
	}
	require.Contains(t, w.send(captain, on(realm.Place{East: 2})).Log, "none of the eight")
	w.must(captain, on(at))
	now = map_(them)
	require.Equal(t, at, now.Traveller.Base)
	seen := 0
	for _, n := range now.Around {
		if n.Known {
			seen++
		}
	}
	require.Equal(t, 3, seen, "Slovjacko and two sides, and five new places")
	require.False(t, slices.ContainsFunc(now.Around, func(n realm.Neighbour) bool { return n.Place == realm.Place{} && n.Conquered }), "nobody freed a land on Slovjacko")

	// The next places can be reached now, and so can every planet where the captain has been. The way home is open too.
	cross(4)
	far := realm.Place{East: 1, South: 1}
	last := planets()[slices.IndexFunc(planets(), func(p realm.Planet) bool { return p.Spot() == far })]
	w.must(captain, sail(at, far, realm.MsgSail{To: last.Id}))
	w.must(captain, on(realm.Place{}))
	require.Equal(t, realm.Place{}, map_(them).Traveller.Base)
}
