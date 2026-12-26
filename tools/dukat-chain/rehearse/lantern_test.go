package rehearse

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"math"
	"os/exec"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"cosmossdk.io/log/v2"
	dbm "github.com/cosmos/cosmos-db"
	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	simtestutil "github.com/cosmos/cosmos-sdk/testutil/sims"
	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/app"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// TestALanternGameIsPlayedOnTheChain begins a game as the wallet's page and the app do, and plays all six boards of it. The
// wallet signs once. Every drawing, every answer of Pip and Beep and every new board is a transaction, and the world that is
// left grows as any other.
func TestALanternGameIsPlayedOnTheChain(t *testing.T) {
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
	_, problem := visit(t, "/api/lanterns", answers{"address": mine, "move": answers{}})
	require.Contains(t, problem, "no open game")

	// A game that is ended early gives back what it has not used.
	had := func() float64 {
		n, err := strconv.ParseFloat(strings.TrimSuffix(balanceOf(t, mine), " DUKT"), 64)
		require.NoError(t, err)
		return n
	}
	first, before := beginLanterns(t, me, 2), had()
	_, problem = carry(t, me, answers{"do": "leave_lanterns"})
	require.Empty(t, problem)
	require.Greater(t, had(), before+0.24)
	require.Nil(t, begun())

	second := beginLanterns(t, me, 2)
	require.NotEqual(t, number(first), number(second), "every game rolls the dice again")
	require.Equal(t, second, begun())
	_, problem = visit(t, "/api/lanterns", answers{"address": mine, "move": answers{"do": "grow", "board": 0}})
	require.NotEmpty(t, problem, "the round has not been played")
	_, problem = visit(t, "/api/lanterns", answers{"address": mine, "move": answers{"do": "draw", "board": 0, "half": 0, "squares": strings.Repeat("AAEA", 20)}})
	require.NotEmpty(t, problem, "squares twice")
	game, id := playLanterns(t, mine, second, 2)
	require.Nil(t, begun())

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

	w := world()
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
	require.Equal(t, 2, strings.Count(place["seed"].(string), "~"), "its land is the land of the game, and its nature follows who held the ground")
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
	playLanterns(t, yours, beginLanterns(t, you, 3), 3)
	require.EqualValues(t, 1, apart(place, atlas(yours)), "neighbours in the chain are neighbours on the map")
	require.Greater(t, atlas(yours)["block"], place["block"])

	// It grows on from there, with a search between the boards.
	grow := func(side int, stake string) {
		next := world()["next"].(answers)
		require.EqualValues(t, side, next["side"])
		_, problem = carry(t, me, answers{"do": "open_world", "world": id, "maxFee": next["maxFee"], "amount": stake})
		require.Empty(t, problem)
		_, problem = visit(t, "/api/search", answers{"address": mine, "world": id})
		require.Empty(t, problem)
		var search answers
		began := time.Now()
		require.True(t, assertWithin(8*time.Minute, func() bool {
			seen, _ := visit(t, "/api/game?address="+mine, nil)
			search, _ = seen["search"].(answers)
			return search["found"] == true
		}), "no answer")
		t.Logf("found %d by %d after %s", side, side, time.Since(began).Round(time.Second))
		result, problem := carry(t, me, answers{"do": "solve_world", "world": id, "nonce": search["nonce"]})
		require.Empty(t, problem)
		require.Equal(t, true, result["accepted"])
		require.True(t, assertWithin(3*time.Minute, func() bool { return world()["side"] == float64(side) }), "the chain plays the board")
	}
	grow(512, "1")
	film, problem = visit(t, "/api/film?id="+id, nil)
	require.Empty(t, problem)
	require.Len(t, film["grown"], 7, "the game, and the board it grew to")
	one, problem = visit(t, "/api/world?id="+id, nil)
	require.Empty(t, problem)
	require.Contains(t, one["now"], "5", "Beep's squares live on")

	// The same game goes on there: no next board before this one is played, and its price is on the paper that is signed.
	playRound(t, me, world, 6, 512)
	// The lands it was played for went to whoever held them at its end, and the coasts stayed.
	parts, held := strings.Split(place["seed"].(string), "~"), []string{}
	require.True(t, assertWithin(time.Minute, func() bool {
		held = strings.Split(atlas(mine)["seed"].(string), "~")
		return held[2] != parts[2]
	}), "the planet changes hands with the next block")
	require.Equal(t, parts[:2], held[:2])
	film, problem = visit(t, "/api/film?id="+id, nil)
	require.Empty(t, problem)
	require.Len(t, film["grown"], 8, "and the round on it")
	one, problem = visit(t, "/api/world?id="+id, nil)
	require.Empty(t, problem)
	last := film["grown"].([]any)[7].(answers)["boards"].([]any)
	require.Equal(t, one["board"], last[len(last)-1], "its picture is what the chain has")
	grow(1024, "")
	playRound(t, me, world, 7, 1024)
	require.EqualValues(t, 2048, world()["next"].(answers)["side"])

	// The other validator has played the same game and agrees.
	height := v.height()
	all[1].reach(height)
	require.Equal(t, v.run("query", "mining", "world", id, "--output", "json"), all[1].run("query", "mining", "world", id, "--output", "json"))
	show(t, "lanterns", me.Bytes())
}

// playRound plays the lanterns of a wide board, and compares what the wallet's page works out with what the chain wrote down.
func playRound(t *testing.T, who *secp256k1.PrivKey, world func() answers, board, side int) {
	t.Helper()
	w, player := world(), sdk.AccAddress(who.PubKey().Address()).String()
	require.Nil(t, w["next"], "no bigger board before this one is played")
	price := float64(board+1) / 100
	require.Equal(t, answers{"board": float64(board), "cost": fmt.Sprintf("%.2f DUKT", price), "aside": fmt.Sprintf("%.2f DUKT", price+0.05)}, w["waits"])
	before := len(w["lanterns"].(answers)["rounds"].([]any))
	had := balanceOf(t, player)
	_, problem := carry(t, who, answers{"do": "begin_lanterns", "world": w["id"], "board": board})
	require.Empty(t, problem)
	move := func(what answers) answers {
		now, problem := visit(t, "/api/lanterns", answers{"address": player, "move": what})
		require.Empty(t, problem, "%v", what)
		return now
	}
	works := func(says string, input any, into any) {
		data, err := json.Marshal(input)
		require.NoError(t, err)
		play := exec.Command("node", "--input-type=module", "-e", `import { drawRound, playRound } from './mining/testdata/lantern-game.js';
			let text = ''; for await (const part of process.stdin) text += part;
			const input = JSON.parse(text); console.log(JSON.stringify(`+says+`));`)
		play.Dir, play.Stdin = "..", bytes.NewReader(data)
		out, err := play.Output()
		require.NoError(t, err)
		require.NoError(t, json.Unmarshal(out, into))
	}
	first := move(answers{})
	require.Equal(t, []any{w["id"], float64(board), "draw", true}, []any{first["on"], first["board"], first["next"], first["here"]})
	require.Len(t, first["lamps"], 10)
	var drawn, added string
	works("drawRound(input, 5)", first, &drawn)
	half := move(answers{"do": "draw", "board": board, "half": 0, "squares": drawn})
	require.True(t, assertWithin(time.Minute, func() bool { half = move(answers{}); return half["half"] == 1.0 }), "Pip and Beep have answered")
	works("drawRound(input, 6)", half, &added)
	move(answers{"do": "draw", "board": board, "half": 1, "squares": added})
	last := move(answers{})
	done := move(answers{"do": "grow", "board": board})
	require.Equal(t, w["id"], done["world"])
	d := last["drawings"].([]any)[0].(answers)
	d["half_seed"] = d["halfSeed"]
	var page struct {
		Yours, Pips, Beeps float64
		Won                bool
		Lit                float64
	}
	works("playRound(input.game, input.drawing).round", answers{"game": first, "drawing": d}, &page)
	w = world()
	rounds := w["lanterns"].(answers)["rounds"].([]any)
	require.Len(t, rounds, before+1)
	require.Equal(t, answers{"yours": page.Yours, "pips": page.Pips, "beeps": page.Beeps, "won": page.Won, "lit": page.Lit}, rounds[before])
	require.Nil(t, w["waits"])
	require.EqualValues(t, side, w["side"])
	t.Logf("round on %d by %d: %v, from %s to %s", side, side, rounds[before], had, balanceOf(t, player))
}

// beginLanterns signs for a game and waits for the block that chooses its world.
func beginLanterns(t *testing.T, who *secp256k1.PrivKey, color int) answers {
	t.Helper()
	_, problem := carry(t, who, answers{"do": "begin_lanterns", "color": color})
	require.Empty(t, problem)
	game, problem := visit(t, "/api/lanterns", answers{"address": sdk.AccAddress(who.PubKey().Address()).String(), "move": answers{}})
	require.Empty(t, problem)
	require.Equal(t, "draw", game["next"])
	require.Equal(t, true, game["here"])
	return game
}

// drawnGame is a game as a program draws it.
type drawnGame struct {
	Drawings []struct {
		Drawn, Added string
	}
	Rounds      []struct{ Won bool }
	Land, Stars int
	End         string
}

// drawn lets a program play a game with the seeds that are known.
func drawn(t *testing.T, game answers, color int, seeds []uint32) (d drawnGame) {
	t.Helper()
	beep, err := json.Marshal(game["beep"])
	require.NoError(t, err)
	known, err := json.Marshal(seeds)
	require.NoError(t, err)
	play := exec.Command("node", "--input-type=module", "-e", fmt.Sprintf(`import { playLanterns } from './mining/testdata/lantern-game.js';
		const { drawings, rounds, land, stars, boards } = playLanterns(%v, %d, 5, %s, %s);
		console.log(JSON.stringify({ drawings, rounds, land, stars, end: Array.from(boards.at(-1)).join('') }));`, game["number"], color, beep, known))
	play.Dir = ".."
	out, err := play.Output()
	require.NoError(t, err, "Node.js plays the game")
	require.NoError(t, json.Unmarshal(out, &d))
	return d
}

// playLanterns plays a whole game, move by move. A program draws, and it knows only the seeds that the chain has given so far.
func playLanterns(t *testing.T, player string, game answers, color int) (drawnGame, string) {
	t.Helper()
	seeds, waits := make([]uint32, 12), map[string][]time.Duration{}
	draws := func() drawnGame { return drawn(t, game, color, seeds) }
	move := func(what answers) answers {
		began := time.Now()
		now, problem := visit(t, "/api/lanterns", answers{"address": player, "move": what})
		require.Empty(t, problem, "%v", what)
		kind := what["do"].(string)
		waits[kind] = append(waits[kind], time.Since(began))
		return now
	}
	for board := range 6 {
		for half := range 2 {
			d := draws().Drawings[board]
			squares, name := d.Drawn, "seed"
			if half == 1 {
				squares, name = d.Added, "halfSeed"
			}
			what := answers{"do": "draw", "board": board, "half": half, "squares": squares}
			now := move(what)
			seeds[2*board+half] = uint32(now["drawings"].([]any)[board].(answers)[name].(float64))
			if board == 0 { // the page asks again when it did not hear the answer. Nothing changes
				again, problem := visit(t, "/api/lanterns", answers{"address": player, "move": what})
				require.Empty(t, problem)
				require.Equal(t, now["drawings"], again["drawings"])
			}
		}
		if now := move(answers{"do": "grow", "board": board}); board == 5 {
			for kind, all := range waits {
				slices.Sort(all)
				t.Logf("%s: %d times, in the middle %s, at most %s", kind, len(all), all[len(all)/2].Round(100*time.Millisecond), all[len(all)-1].Round(100*time.Millisecond))
			}
			return draws(), now["world"].(string)
		}
	}
	return drawnGame{}, ""
}

// TestAGameGoesOnWithoutItsPlayer draws in a game whose player runs no program. A validator's computer that took the job
// "beep" sends what Pip and Beep decide, and the game pays for it.
func TestAGameGoesOnWithoutItsPlayer(t *testing.T) {
	all := network(t, 2)
	for _, v := range all {
		v.start()
	}
	all[0].reach(2)
	wallet, home := openWallet(t, all[0]), filepath.Join(t.TempDir(), "wallet")
	helps := all[1].operator
	out, err := exec.Command(wallet, "helper", sdk.ValAddress(helps.PubKey().Address()).String(), "--home", home).Output()
	require.NoError(t, err, string(out))
	helper := strings.TrimSpace(string(out))
	require.Empty(t, signAndSend(t, helps, answers{"do": "offer_jobs", "jobs": []string{"beep"}, "to": helper}))
	work, said := exec.Command(wallet, "work", "--node", "http://"+all[1].rpc, "--home", home), &bytes.Buffer{}
	work.Stdout, work.Stderr = said, said
	require.NoError(t, work.Start())
	rest := sync.OnceFunc(func() {
		_ = work.Process.Signal(syscall.SIGTERM)
		_ = work.Wait()
		t.Logf("the validator's computer said:\n%s", said)
	})
	t.Cleanup(rest)

	p := plays(all[0], app.New(log.NewNopLogger(), dbm.NewMemDB(), true, simtestutil.EmptyAppOptions{}))
	me := p.card.Operator
	fee := sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, 20_000))
	key := sdk.AccAddress(secp256k1.GenPrivKey().PubKey().Address()).String() // with a key a game sets fees aside
	stands := func() string {
		seen, problem := visit(t, "/api/game?address="+me, nil)
		require.Empty(t, problem)
		if g, ok := seen["begun"].(answers); ok {
			return fmt.Sprint(g["board"], g["half"], g["next"])
		}
		return ""
	}
	p.landed(p.send([]sdk.Msg{&mining.MsgOpenLanterns{Player: me, Color: 1, Key: key}}, fee, 1_000_000))
	require.True(t, assertWithin(time.Minute, func() bool { return stands() == fmt.Sprint(0.0, 0.0, "draw") }), "the chain chooses a world")
	seen, problem := visit(t, "/api/game?address="+me, nil)
	require.Empty(t, problem)
	first, err := base64.StdEncoding.DecodeString(drawn(t, seen["begun"].(answers), 1, make([]uint32, 12)).Drawings[0].Drawn)
	require.NoError(t, err)
	for half, squares := range [][]byte{first, nil} { // nothing is added at half-time
		p.landed(p.send([]sdk.Msg{&mining.MsgDrawLanterns{Sender: me, Player: me, Half: uint32(half), Squares: squares}}, fee, 1_000_000))
		then := fmt.Sprint(0.0, 1.0, []string{"draw", "grow"}[half])
		require.True(t, assertWithin(time.Minute, func() bool { return stands() == then }), "Pip and Beep have decided in half %d: %s", half, stands())
	}
	require.Equal(t, "0 DUKT", balanceOf(t, helper), "the game paid")

	// The desktop app does the same with that key, once the other program has stopped.
	ask, end := openDesk(t, wallet, all[1], home)
	defer end()
	operator := answers{"address": sdk.AccAddress(helps.PubKey().Address()).String()}
	require.True(t, assertWithin(time.Minute, func() bool { return ask("jobs", operator)["snag"] != nil }), "two programs do not work with one key")
	rest()
	require.True(t, assertWithin(time.Minute, func() bool { now := ask("jobs", operator); return now["self"] == true && now["snag"] == nil }), "%v", ask("jobs", operator))
	p.landed(p.send([]sdk.Msg{&mining.MsgGrowLanterns{Sender: me, Player: me}}, fee, 2_000_000))
	p.landed(p.send([]sdk.Msg{&mining.MsgDrawLanterns{Sender: me, Player: me, Board: 1}}, fee, 1_000_000))
	require.True(t, assertWithin(time.Minute, func() bool { return stands() == fmt.Sprint(1.0, 1.0, "draw") }), "the app sends the decisions: %s", stands())
}
