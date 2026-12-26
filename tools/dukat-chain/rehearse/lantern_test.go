package rehearse

import (
	"encoding/json"
	"os/exec"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"
)

// TestALanternGameBecomesAWorldAndGrows hands in a whole game of the website, as the wallet's page and the app do. The
// chain plays it again, and the world it leaves grows as any other.
func TestALanternGameBecomesAWorldAndGrows(t *testing.T) {
	play := exec.Command("node", "--input-type=module", "-e", `import { playLanterns } from './mining/testdata/lantern-game.js';
		const { drawings, rounds, land, stars, boards } = playLanterns(7654321, 2, 5);
		console.log(JSON.stringify({ drawings, rounds, land, stars, end: Array.from(boards.at(-1)).join('') }));`)
	play.Dir = ".."
	out, err := play.Output()
	require.NoError(t, err, "Node.js plays the game")
	var game struct {
		Drawings    []answers
		Rounds      []struct{ Won bool }
		Land, Stars int
		End         string
	}
	require.NoError(t, json.Unmarshal(out, &game))

	all := network(t, 2)
	for _, v := range all {
		v.start()
	}
	v := all[0]
	v.reach(2)
	openWallet(t, v)
	me := v.operator
	mine := sdk.AccAddress(me.PubKey().Address()).String()
	world := func() answers {
		seen, problem := visit(t, "/api/game?address="+mine, nil)
		require.Empty(t, problem)
		return seen["worlds"].([]any)[0].(answers)
	}

	handIn := answers{"do": "lanterns", "number": 7654321, "color": 2, "drawings": game.Drawings}
	_, problem := carry(t, me, answers{"do": "lanterns", "number": 7654321, "color": 2, "drawings": game.Drawings[:5]})
	require.Contains(t, problem, "six boards")
	other := answers{"do": "lanterns", "number": 7654322, "color": 2, "drawings": game.Drawings}
	_, problem = carry(t, me, other)
	require.NotEmpty(t, problem, "these drawings do not fit another world")
	got, problem := carry(t, me, handIn)
	require.Empty(t, problem)
	id := got["world"].(string)
	_, problem = carry(t, me, handIn)
	require.Contains(t, problem, "on the chain already")

	w := world()
	require.Equal(t, id, w["id"])
	require.Equal(t, mine, w["owner"])
	require.Equal(t, true, w["settled"])
	require.EqualValues(t, 256, w["side"])
	require.EqualValues(t, 17496, w["generations"])
	came, won := w["lanterns"].(answers), 0
	for i, r := range came["rounds"].([]any) {
		require.Equal(t, game.Rounds[i].Won, r.(answers)["won"])
		if game.Rounds[i].Won {
			won++
		}
	}
	require.EqualValues(t, won, came["won"])
	require.EqualValues(t, game.Land, came["land"])
	require.EqualValues(t, game.Stars, came["stars"])
	require.Nil(t, came["drawings"], "a list of worlds stays short")

	one, problem := visit(t, "/api/world?id="+id, nil)
	require.Empty(t, problem)
	require.Equal(t, game.End, one["now"], "every square, and whose it is")
	film, problem := visit(t, "/api/film?id="+id, nil)
	require.Empty(t, problem)
	boards := film["grown"].([]any)
	require.Len(t, boards, 6, "the six boards of the game")
	for i, b := range boards {
		require.EqualValues(t, 8<<i, b.(answers)["side"])
	}
	require.Equal(t, one["board"], boards[5].(answers)["boards"].([]any)[len(boards[5].(answers)["boards"].([]any))-1])

	// It grows on from there.
	next := w["next"].(answers)
	require.EqualValues(t, 512, next["side"])
	_, problem = carry(t, me, answers{"do": "open_world", "world": id, "maxFee": next["maxFee"], "amount": "1"})
	require.Empty(t, problem)
	_, problem = visit(t, "/api/search", answers{"address": mine, "world": id})
	require.Empty(t, problem)
	var search answers
	require.True(t, assertWithin(3*time.Minute, func() bool {
		seen, _ := visit(t, "/api/game?address="+mine, nil)
		search, _ = seen["search"].(answers)
		return search["found"] == true
	}), "no answer")
	result, problem := carry(t, me, answers{"do": "solve_world", "world": id, "nonce": search["nonce"]})
	require.Empty(t, problem)
	require.Equal(t, true, result["accepted"])
	require.EqualValues(t, 512, world()["side"])
	film, problem = visit(t, "/api/film?id="+id, nil)
	require.Empty(t, problem)
	require.Len(t, film["grown"], 7, "the game, and the board it grew to")
	one, problem = visit(t, "/api/world?id="+id, nil)
	require.Empty(t, problem)
	require.Contains(t, one["now"], "5", "Beep's squares live on")

	// The other validator has played the same game and agrees.
	height := v.height()
	all[1].reach(height)
	require.Equal(t, v.run("query", "mining", "world", id, "--output", "json"), all[1].run("query", "mining", "world", id, "--output", "json"))
}
