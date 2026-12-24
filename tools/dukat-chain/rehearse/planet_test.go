package rehearse

import (
	"encoding/json"
	"os/exec"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"
)

// TestAGameOpensItsPlanet grows a finished game to 256 by 256 on the page, opens its planet and walks on it.
func TestAGameOpensItsPlanet(t *testing.T) {
	v := network(t, 1)[0]
	v.start()
	v.reach(2)
	openWallet(t, v)
	opensPlanet(t, v)
}

// opensPlanet plays the operator's part of it. The planet is number 1, and the operator owns its first land.
func opensPlanet(t *testing.T, v *node) {
	t.Helper()
	data, err := exec.Command("node", "../../../scripts/world-chain.mjs", "--fixtures").Output()
	require.NoError(t, err, "Node.js makes the synthetic worlds")
	var games []json.RawMessage
	require.NoError(t, json.Unmarshal(data, &games))
	key := v.operator
	me := sdk.AccAddress(key.PubKey().Address()).String()
	do := func(intent answers) answers {
		t.Helper()
		out, problem := carry(t, key, intent)
		require.Empty(t, problem, intent["do"])
		return out
	}
	game := func() (all, world answers) {
		t.Helper()
		all, problem := visit(t, "/api/game?address="+me, nil)
		require.Empty(t, problem)
		return all, all["worlds"].([]any)[0].(answers)
	}
	// search lets the page look for an answer until it has one.
	search := func(ask answers) any {
		t.Helper()
		ask["address"] = me
		_, problem := visit(t, "/api/search", ask)
		require.Empty(t, problem)
		var nonce any
		require.True(t, assertWithin(4*time.Minute, func() bool {
			all, _ := game()
			s := all["search"].(answers)
			nonce = s["nonce"]
			if s["found"] == true {
				t.Logf("found after %v tries in %v seconds", s["tries"], s["seconds"])
			}
			return s["found"] == true
		}))
		return nonce
	}

	file, err := json.Marshal(games[:1])
	require.NoError(t, err)
	id := do(answers{"do": "bring_world", "file": string(file)})["world"]
	do(answers{"do": "join_world", "world": id, "amount": "1"})
	for range 3 {
		_, world := game()
		require.Nil(t, world["opens"])
		require.NotEmpty(t, signAndSend(t, key, answers{"do": "ask_planet", "world": id, "name": "Too soon"}))
		do(answers{"do": "open_world", "world": id, "maxFee": "20000000"})
		require.Equal(t, true, do(answers{"do": "solve_world", "world": id, "nonce": search(answers{"world": id})})["accepted"])
	}

	all, world := game()
	require.EqualValues(t, 256, world["side"])
	require.Equal(t, true, world["opens"])
	require.Equal(t, []any{"1 DUKT", "0.01 DUKT"}, []any{all["planetFee"], all["landFee"]})
	require.Contains(t, signAndSend(t, key, answers{"do": "ask_planet", "world": id, "name": "?"}), "name")
	do(answers{"do": "ask_planet", "world": id, "name": "Ithaca"})
	_, world = game()
	require.Equal(t, answers{"name": "Ithaca", "fee": "1 DUKT", "mine": true}, world["sought"])
	do(answers{"do": "drop_planet", "world": id})
	_, problem := visit(t, "/api/search", answers{"address": me, "world": id, "planet": true})
	require.Contains(t, problem, "nobody asks")
	do(answers{"do": "ask_planet", "world": id, "name": "New Ithaca"})
	found := do(answers{"do": "find_planet", "world": id, "nonce": search(answers{"world": id, "planet": true})})
	require.Equal(t, []any{1.0, "1 DUKT"}, []any{found["planet"], found["paid"]})
	_, world = game()
	require.Equal(t, "New Ithaca", world["planet"].(answers)["name"])

	sea, problem := visit(t, "/api/planets?address="+me, nil)
	require.Empty(t, problem)
	require.Len(t, sea["planets"], 2)
	piece, problem := visit(t, "/api/realm/map?planet=1&x=0&y=0&step=64&tide=0", nil)
	require.Empty(t, problem)
	require.NotEmpty(t, piece["tiles"])
	_, problem = visit(t, "/api/realm?planet=2", nil)
	require.Contains(t, problem, "no such planet")
	here, problem := visit(t, "/api/realm?planet=1&address="+me, nil)
	require.Empty(t, problem)
	require.Equal(t, []any{"New Ithaca", true}, []any{here["name"], here["founded"]})
	land := here["lands"].([]any)[0].(answers)
	require.Equal(t, []any{here["first"], true}, []any{land["number"], land["mine"]})

	// A trip on one planet leaves the other alone.
	trip, problem := visit(t, "/api/realm/begin", answers{"address": me, "planet": 1, "start": land["number"]})
	require.Empty(t, problem)
	require.EqualValues(t, 1, trip["number"])
	other, _ := visit(t, "/api/realm?address="+me, nil)
	require.EqualValues(t, 1, other["away"])
	require.Nil(t, other["trip"])
	_, problem = visit(t, "/api/realm/do", answers{"address": me, "act": 13, "times": 1})
	require.Empty(t, problem)
	do(answers{"do": "trip"})
	here, _ = visit(t, "/api/realm?planet=1&address="+me, nil)
	require.EqualValues(t, 1, here["trips"])
	other, _ = visit(t, "/api/realm?address="+me, nil)
	require.EqualValues(t, 0, other["trips"])
}
