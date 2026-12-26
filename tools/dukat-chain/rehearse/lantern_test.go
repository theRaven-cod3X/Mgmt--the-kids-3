package rehearse

import (
	"encoding/json"
	"fmt"
	"math"
	"os/exec"
	"strconv"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// TestALanternGameBecomesAWorldAndGrows begins a game of the website, as the wallet's page and the app do, in the world
// that the chain chooses, and hands it in. The chain plays it again, and the world it leaves grows as any other.
func TestALanternGameBecomesAWorldAndGrows(t *testing.T) {
	all := network(t, 2)
	for _, v := range all {
		v.start()
	}
	v := all[0]
	v.reach(2)
	openWallet(t, v)
	me := v.operator
	mine := sdk.AccAddress(me.PubKey().Address()).String()
	begun := func() any {
		seen, problem := visit(t, "/api/game?address="+mine, nil)
		require.Empty(t, problem)
		return seen["begun"]
	}
	number := func(game any) int { return int(game.(answers)["number"].(float64)) }
	require.Nil(t, begun())
	_, problem := carry(t, me, answers{"do": "lanterns", "number": 7654321, "color": 2, "drawings": make([]answers, 6)})
	require.Contains(t, problem, "begin a game on the chain first")
	first, problem := carry(t, me, answers{"do": "begin_lanterns"})
	require.Empty(t, problem)
	second, problem := carry(t, me, answers{"do": "begin_lanterns"})
	require.Empty(t, problem)
	require.NotEqual(t, number(first["begun"]), number(second["begun"]), "every transaction rolls the dice again")
	open := number(second["begun"])
	require.Equal(t, second["begun"], begun())
	beep, err := json.Marshal(second["begun"].(answers)["beep"])
	require.NoError(t, err)

	play := exec.Command("node", "--input-type=module", "-e", `import { playLanterns } from './mining/testdata/lantern-game.js';
		const { drawings, rounds, land, stars, boards } = playLanterns(`+strconv.Itoa(open)+`, 2, 5, `+string(beep)+`);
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

	world := func() answers {
		seen, problem := visit(t, "/api/game?address="+mine, nil)
		require.Empty(t, problem)
		for _, w := range seen["worlds"].([]any) { // the other player's world is in the list too
			if w := w.(answers); w["owner"] == mine {
				return w
			}
		}
		require.Fail(t, "no world of this player")
		return nil
	}

	handIn := answers{"do": "lanterns", "number": open, "color": 2, "drawings": game.Drawings}
	_, problem = carry(t, me, answers{"do": "lanterns", "number": open, "color": 2, "drawings": game.Drawings[:5]})
	require.Contains(t, problem, "six boards")
	_, problem = carry(t, me, answers{"do": "lanterns", "number": number(first["begun"]), "color": 2, "drawings": game.Drawings})
	require.Contains(t, problem, "not the world of your open game")
	got, problem := carry(t, me, handIn)
	require.Empty(t, problem)
	id := got["world"].(string)
	_, problem = carry(t, me, handIn)
	require.Contains(t, problem, "begin a game on the chain first")
	require.Nil(t, begun())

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

	// The world lies on the one map at once, beside Slovjacko, because it is the first. The next one lies beside it.
	atlas := func(who string) (own answers) {
		require.True(t, assertWithin(time.Minute, func() bool {
			all, problem := visit(t, "/api/map?address="+who, nil)
			require.Empty(t, problem)
			for _, one := range all["spots"].([]any) {
				if one := one.(answers); one["mine"] == true {
					own = one
				}
			}
			return own != nil
		}), "no place on the map")
		return own
	}
	apart := func(a, b answers) float64 {
		return math.Abs(a["e"].(float64)-b["e"].(float64)) + math.Abs(a["s"].(float64)-b["s"].(float64))
	}
	place := atlas(mine)
	require.EqualValues(t, 1, apart(place, answers{"e": 0.0, "s": 0.0}))
	require.Equal(t, []any{id, realm.ReadyName(id), "player"}, []any{place["world"], place["name"], place["kind"]})
	require.Contains(t, place["seed"], "~", "its land is the land of the game")
	near := world()["map"].(answers)
	require.Equal(t, answers{"e": place["e"], "s": place["s"]}, near["here"])
	// Not a name that ReadyName makes: "Borovo" is one, and a world that has it already may be named again.
	_, problem = carry(t, me, answers{"do": "join_map", "world": id, "name": "Javorie"})
	require.Empty(t, problem)
	require.Equal(t, "Javorie", atlas(mine)["name"])
	_, problem = carry(t, me, answers{"do": "join_map", "world": id, "name": "Tarn"})
	require.NotEmpty(t, problem, "a name is given once")

	you := all[1].operator
	yours := sdk.AccAddress(you.PubKey().Address()).String()
	begins, problem := carry(t, you, answers{"do": "begin_lanterns"})
	require.Empty(t, problem)
	_, problem = carry(t, you, answers{"do": "lanterns", "number": number(begins["begun"]), "color": 3, "drawings": playedIn(t, begins["begun"], 3)})
	require.Empty(t, problem)
	require.EqualValues(t, 1, apart(place, atlas(yours)), "neighbours in the chain are neighbours on the map")
	require.Greater(t, atlas(yours)["block"], place["block"])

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
	show(t, "lanterns", me.Bytes())
}

// playedIn is a whole game in a world, drawn by a program.
func playedIn(t *testing.T, game any, color int) (drawings []answers) {
	begun, err := json.Marshal(game)
	require.NoError(t, err)
	play := exec.Command("node", "--input-type=module", "-e", fmt.Sprintf(`import { playLanterns } from './mining/testdata/lantern-game.js';
		const { number, beep } = %s;
		console.log(JSON.stringify(playLanterns(number, %d, 5, beep).drawings));`, begun, color))
	play.Dir = ".."
	out, err := play.Output()
	require.NoError(t, err, "Node.js plays the game")
	require.NoError(t, json.Unmarshal(out, &drawings))
	return drawings
}
