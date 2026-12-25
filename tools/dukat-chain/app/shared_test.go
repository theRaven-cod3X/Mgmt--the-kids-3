package app

import (
	"encoding/binary"
	"encoding/json"
	"math/rand"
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

// calm is a land as Life leaves it behind, with more than 300 shapes: blocks and blinkers.
func calm() []byte {
	piece, dice := make([]byte, 256*256/8), rand.New(rand.NewSource(1))
	for y := 4; y < 248; y += 12 {
		for x := 4; x < 248; x += 12 {
			cells := [][2]int{{0, 0}, {1, 0}, {0, 1}, {1, 1}}
			if dice.Intn(3) == 0 {
				cells = [][2]int{{0, 0}, {1, 0}, {2, 0}}
			}
			for _, c := range cells {
				at := (y+c[1])*256 + x + c[0]
				piece[at/8] |= 1 << (at % 8)
			}
		}
	}
	return piece
}

type stored map[[2]int][]byte

func (s stored) Piece(x, y int) []byte { return s[[2]int{x, y}] }

// The board that all validators grew has no land. When it is ready the chain draws one from it, and everybody may walk
// there. This test puts a finished board into the store instead of waiting for it.
func TestTheSharedPlanetGetsItsLand(t *testing.T) {
	player := secp256k1.GenPrivKey()
	w := walkers{miners{newChain(t, 1, func(state map[string]json.RawMessage, a *App) { give(account(player), 50)(state, a) }), t}}
	planets := func() []realm.Planet {
		var res realm.QueryPlanetsResponse
		w.ask("Planets", &realm.QueryPlanetsRequest{}, &res)
		return res.Planets
	}
	w.block(5*time.Second, nil)
	require.Len(t, planets(), 1, "the board is not ready")

	const hash = "68e6677d63f9"
	kv := w.CommitMultiStore().(interface {
		GetStoreByName(string) storetypes.Store
	}).GetStoreByName(mining.StoreKey).(storetypes.KVStore)
	done := mining.Planet{Number: 1, Generation: mining.PlanetReady, Side: 16_384, BoardHash: hash, Kept: mining.PlanetReady}
	data, err := done.Marshal()
	require.NoError(t, err)
	kv.Set([]byte{0x08, 0, 0, 0, 1}, data)
	kv.Set([]byte{0x0e}, []byte{0, 0, 0, 1})
	here, piece := stored{}, calm()
	for y := range realm.Lands {
		for x := range realm.Lands {
			here[[2]int{x, y}] = piece
			kv.Set(binary.BigEndian.AppendUint16(binary.BigEndian.AppendUint16([]byte{0x09, 0, 0, 0, 1}, uint16(y)), uint16(x)), piece)
		}
	}

	blocks := 0
	for ; len(planets()) == 1; blocks++ {
		require.Less(t, blocks, 200)
		w.block(5*time.Second, nil)
	}
	p := planets()[1]
	require.Equal(t, realm.Planet{Id: 1, Seed: realm.SharedSeed("dukat-workshop-test", hash, p.Nonce), Nonce: p.Nonce, Height: p.Height, Born: w.now.Unix(), Board: hash, Shared: 1}, p)
	require.True(t, realm.Good(p.Seed))
	for n := range p.Nonce {
		require.False(t, realm.Good(realm.SharedSeed("dukat-workshop-test", hash, n)), "the first good one")
	}
	t.Logf("the land came %d blocks after the board, with seed %d", blocks, p.Nonce)
	ids, err := w.Realm.SharedPlanets(w.ctx())
	require.NoError(t, err)
	require.Equal(t, []uint32{1}, ids)
	w.block(5*time.Second, nil)
	require.Len(t, planets(), 2, "only once")

	// The player has never sailed, and walks there with the animals of the board.
	gate := realm.Gates(p.Seed)[0]
	begin := realm.Start{World: realm.World{Seed: p.Seed, Herds: here}, Player: account(player).String(), Number: 1, X: gate.X, Y: gate.Y, Friend: -1, Room: realm.LandsEach}
	walked, err := pilot.Trip(begin)
	require.NoError(t, err)
	res := w.send(player, &realm.MsgTrip{Player: begin.Player, Number: 1, Start: landOf(gate.X, gate.Y), Log: walked.Log, Planet: 1})
	require.Zero(t, res.Code, res.Log)
	t.Logf("gas for the trip: %d", res.GasUsed)
	var lands realm.QueryLandsResponse
	w.ask("Lands", &realm.QueryLandsRequest{Planet: 1}, &lands)
	require.NotEmpty(t, lands.Lands)
	var animals realm.QueryAnimalsResponse
	w.ask("Animals", &realm.QueryAnimalsRequest{Planet: 1}, &animals)
	require.NotEmpty(t, animals.Animals)
}

// A land keeps 28 to 52 of its animals, from all over it, and always the same ones while the sea rises.
func TestALandKeepsSomeOfItsAnimals(t *testing.T) {
	seed := strings.Repeat("a", 64)
	here := stored{}
	for y := range 64 {
		for x := range 64 {
			here[[2]int{x, y}] = calm()
		}
	}
	sum, lands, low := 0, 0, 0
	for y := 8; y < 56; y += 3 {
		for x := 8; x < 56; x += 3 {
			l := realm.World{Seed: seed, Herds: here}.MakeLand(x, y)
			if len(l.Habitats) == 0 { // open sea
				continue
			}
			require.GreaterOrEqual(t, len(l.Habitats), 28)
			require.LessOrEqual(t, len(l.Habitats), 52)
			later := realm.World{Seed: seed, Herds: here, Tide: 30}.MakeLand(x, y)
			for i, h := range later.Habitats {
				h.Drowned = l.Habitats[i].Drowned
				require.Equal(t, l.Habitats[i], h)
			}
			for _, h := range l.Habitats {
				if h.Y >= 192 {
					low++
				}
			}
			sum, lands = sum+len(l.Habitats), lands+1
		}
	}
	require.Greater(t, lands, 50)
	require.InDelta(t, 40, float64(sum)/float64(lands), 3)
	require.InDelta(t, 0.23, float64(low)/float64(sum), 0.05, "the lowest quarter is not cut off")
}
