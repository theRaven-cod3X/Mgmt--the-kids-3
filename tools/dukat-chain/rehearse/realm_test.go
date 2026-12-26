package rehearse

import (
	"fmt"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

// aTrip is one that a new player can walk from a gate, bringing a land and an animal home.
func aTrip(t *testing.T, player string) (start int, log realm.Log) {
	t.Helper()
	gate := realm.Gates("Pip")[2]
	p, err := pilot.Trip(realm.Start{World: realm.World{Seed: "Pip"}, Player: player, Number: 1, X: gate.X, Y: gate.Y, Friend: -1, Room: realm.LandsEach})
	require.NoError(t, err)
	return gate.Land(), p.Log
}

// walk does on the page what a log says.
func walk(t *testing.T, player string, log realm.Log) (last answers) {
	t.Helper()
	do := func(act, times int, added [][2]int) {
		t.Helper()
		var problem string
		last, problem = visit(t, "/api/realm/do", answers{"address": player, "act": act, "times": times, "added": added})
		require.Empty(t, problem)
		require.Empty(t, last["why"])
	}
	for i := 0; i < len(log); i++ {
		act, times := int(log[i]&15), int(log[i]>>4)+1
		if log[i] == realm.Stay|0xf0 {
			continue
		}
		if act == realm.Befriend {
			added := [][2]int{}
			for range log[i+1] {
				i++
				added = append(added, [2]int{int(log[i+1] & 15), int(log[i+1] >> 4)})
			}
			i++
			do(act, 1, added)
			continue
		}
		do(act, min(times, 10), nil)
		if times > 10 {
			do(act, times-10, nil)
		}
	}
	return last
}

// TestTheBigWorld walks a whole trip on the page, hands it in, and gives away what it brought home.
func TestTheBigWorld(t *testing.T) {
	v := network(t, 1)[0]
	v.start()
	v.reach(2)
	openWallet(t, v)
	key, friend := v.operator, secp256k1.GenPrivKey()
	me, other := sdk.AccAddress(key.PubKey().Address()).String(), sdk.AccAddress(friend.PubKey().Address()).String()
	look := func() answers {
		t.Helper()
		all, problem := visit(t, "/api/realm?address="+me, nil)
		require.Empty(t, problem)
		return all
	}

	all := look()
	require.Len(t, all["gates"], 15)
	require.Nil(t, all["trip"])
	piece, problem := visit(t, "/api/realm/map?x=0&y=0&step=64&tide=0", nil)
	require.Empty(t, problem)
	require.NotEmpty(t, piece["tiles"])
	_, problem = visit(t, "/api/realm/map?x=3&y=0&step=64&tide=0", nil)
	require.NotEmpty(t, problem)

	start, log := aTrip(t, me)
	_, problem = visit(t, "/api/realm/begin", answers{"address": me, "start": 100})
	require.Contains(t, problem, "temple")
	_, problem = visit(t, "/api/realm/begin", answers{"address": me, "start": start})
	require.Empty(t, problem)
	require.Contains(t, signAndSend(t, key, answers{"do": "trip"}), "under way")
	last := walk(t, me, log)
	require.Equal(t, true, last["over"])
	require.EqualValues(t, 2, last["new"])
	require.NotNil(t, look()["trip"], "it waits, also when the page is loaded again")

	result, problem := carry(t, key, answers{"do": "trip"})
	require.Empty(t, problem)
	require.EqualValues(t, 1, result["lands"])
	require.EqualValues(t, 1, result["animals"])
	all = look()
	require.Nil(t, all["trip"])
	require.EqualValues(t, 1, all["trips"])
	land, animal := all["lands"].([]any)[0].(answers), all["animals"].([]any)[0].(answers)
	require.Equal(t, true, land["mine"])
	require.Contains(t, signAndSend(t, key, answers{"do": "trip"}), "no trip")

	// The map room knows the land. Its first harvest takes most of a day, so nothing can be collected or built yet.
	require.Len(t, land["buildings"], 5)
	require.NotZero(t, land["daily"].(answers)["grain"])
	require.Contains(t, signAndSend(t, key, answers{"do": "harvest", "lands": []any{land["number"]}}), "ripe")
	require.Contains(t, signAndSend(t, key, answers{"do": "build", "land": land["number"], "building": 0}), "it takes")
	require.EqualValues(t, 2, land["defenders"])
	require.NotZero(t, land["peace"])
	require.Contains(t, signAndSend(t, key, answers{"do": "banner", "land": land["number"]}), "peace")
	require.Contains(t, signAndSend(t, key, answers{"do": "drill", "land": land["number"], "hoplites": 1}), "it takes")
	require.Empty(t, signAndSend(t, key, answers{"do": "drill", "land": land["number"], "formation": 1}))
	seals := answers{"do": "drill", "land": land["number"], "formation": 1, "orders": 3}
	require.Empty(t, signAndSend(t, key, seals))
	require.Contains(t, signAndSend(t, key, seals), "this changes nothing")
	require.Contains(t, signAndSend(t, key, answers{"do": "show_orders", "land": land["number"]}), "no sealed formation waits")
	sealed, problem := visit(t, "/api/realm?address="+me, nil)
	require.Empty(t, problem)
	require.EqualValues(t, 3, sealed["lands"].([]any)[0].(answers)["orders"])
	others, problem := visit(t, "/api/realm", nil)
	require.Empty(t, problem)
	require.Equal(t, true, others["lands"].([]any)[0].(answers)["sealed"])
	require.Nil(t, others["lands"].([]any)[0].(answers)["orders"], "nobody else learns which")
	_, problem = visit(t, "/api/realm/begin", answers{"address": me, "start": start, "attack": land["number"].(float64) + 1})
	require.Contains(t, problem, "somebody else")

	// The next one begins at the own camp, with the animal.
	first, problem := visit(t, "/api/realm/begin", answers{"address": me, "start": land["number"], "friend": animal["id"].(float64) + 1})
	require.Empty(t, problem)
	require.Equal(t, animal["species"], first["friend"])
	walk(t, me, realm.Log{realm.Home})
	require.Empty(t, signAndSend(t, key, answers{"do": "trip"}))
	require.EqualValues(t, 1, look()["animals"].([]any)[0].(answers)["trips"])

	// Somebody else meets the first trip as an echo. The second one was too short, and nobody meets their own.
	heard, problem := visit(t, fmt.Sprintf("/api/realm/echoes?address=%s&start=%d", other, start), nil)
	require.Empty(t, problem)
	require.Len(t, heard["echoes"], 1)
	require.Greater(t, len(heard["echoes"].([]any)[0].(answers)["path"].([]any)), 50)
	heard, problem = visit(t, fmt.Sprintf("/api/realm/echoes?address=%s&start=%d", me, start), nil)
	require.Empty(t, problem)
	require.Empty(t, heard["echoes"])

	require.Empty(t, signAndSend(t, key, answers{"do": "give_land", "land": land["number"], "to": other}))
	require.Empty(t, signAndSend(t, key, answers{"do": "give_animal", "animal": animal["id"], "to": other}))
	all = look()
	require.Empty(t, all["animals"])
	require.Equal(t, false, all["lands"].([]any)[0].(answers)["mine"])
	require.EqualValues(t, 1, all["lands"].([]any)[0].(answers)["formation"], "the defence goes with the land")
	_, problem = visit(t, "/api/realm/begin", answers{"address": me, "start": start, "attack": land["number"].(float64) + 1})
	require.Contains(t, problem, "challenge the owner")
	require.Contains(t, signAndSend(t, key, answers{"do": "challenge", "land": land["number"], "base": land["number"]}), "banner")
	require.NotEmpty(t, signAndSend(t, key, answers{"do": "give_land", "land": land["number"], "to": other}))
}
