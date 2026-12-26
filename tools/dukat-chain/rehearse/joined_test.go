package rehearse

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"cosmossdk.io/log/v2"
	dbm "github.com/cosmos/cosmos-db"
	simtestutil "github.com/cosmos/cosmos-sdk/testutil/sims"
	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/app"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// A player's board grows as wide as a planet, gets a name, takes one of three places on the map of all planets, and can be
// walked on. The searches and the playing are short here. With KEEP_THE_MAP=10m the page then stays open that long, with
// the wallet's key beside it, so that a browser can look at it.
func TestAGrownBoardJoinsTheMap(t *testing.T) {
	quick := changed(t,
		[3]string{"../mining/life.go", "roundTarget = 18_000", "roundTarget = 300"},
		[3]string{"../mining/life.go", "roundHarder = 1_200", "roundHarder = 10"},
		[3]string{"../mining/wide.go", "stepPlays = 2_000", "stepPlays = 60"},
		[3]string{"../mining/wide.go", "keepPlays = 400", "keepPlays = 60"})
	before := program
	t.Cleanup(func() { program, quickly = before, nil })
	program, quickly = quick, []string{"-overlay", filepath.Join(filepath.Dir(quick), "overlay.json")}
	v := network(t, 1)[0]
	v.start()
	v.reach(3)
	a := app.New(log.NewNopLogger(), dbm.NewMemDB(), true, simtestutil.EmptyAppOptions{})
	owner := plays(v, a)
	small, big := []byte(strings.Repeat("0", 64)), []byte(strings.Repeat("0", 256))
	for _, i := range []int{19, 20, 26, 27, 35} {
		small[i] = '1'
	}
	for _, i := range []int{100, 101, 115, 116, 132} {
		big[i] = '1'
	}
	owner.do("play", string(small), string(big), "3", "more")
	var list struct {
		Worlds []struct {
			ID string `json:"id"`
		} `json:"worlds"`
	}
	require.NoError(t, json.Unmarshal([]byte(owner.run("query", "mining", "worlds", "--output", "json")), &list))
	id := list.Worlds[0].ID
	owner.do("join", id, "1000000")
	openWallet(t, v)
	key, me := v.operator, sdk.AccAddress(v.operator.PubKey().Address()).String()
	grown := false
	for side := 64; side <= realm.Side; side *= 2 {
		if side == realm.Side {
			require.Contains(t, signAndSend(t, key, answers{"do": "join_map", "world": id, "name": "Tarn"}), "16,384 by 16,384")
			owner = plays(v, a)
		}
		owner.do("open", id, "60000000")
		owner.do("mine", id)
		grown = assertWithin(5*time.Minute, func() bool { return v.wide(id).World.Round == nil })
		require.True(t, grown)
	}

	atlas := func() answers {
		t.Helper()
		all, problem := visit(t, "/api/map?address="+me, nil)
		require.Empty(t, problem)
		return all
	}
	require.Equal(t, []any{id}, atlas()["ready"])
	show(t, "ready", key.Bytes())
	require.Empty(t, signAndSend(t, key, answers{"do": "join_map", "world": id, "name": "Tarn"}))
	var offers []any
	require.True(t, assertWithin(2*time.Minute, func() bool {
		joining := atlas()["joining"].([]any)[0].(answers)
		offers, _ = joining["offers"].([]any)
		return len(offers) == 3
	}))
	t.Log("the three places", offers)
	place := offers[0].(answers)["place"].(answers)
	require.Contains(t, signAndSend(t, key, answers{"do": "take_place", "world": id, "offer": 1, "east": 99, "south": 99}), "place")
	require.Empty(t, signAndSend(t, key, answers{"do": "take_place", "world": id, "offer": 1, "east": place["e"], "south": place["s"]}))
	all := atlas()
	require.Empty(t, all["joining"])
	require.Empty(t, all["ready"])
	var own answers
	for _, one := range all["spots"].([]any) {
		if one := one.(answers); one["mine"] == true {
			own = one
		}
	}
	require.Equal(t, []any{"player", "Tarn", place["e"], place["s"]}, []any{own["kind"], own["name"], own["e"], own["s"]})
	planet, seed := uint32(own["planet"].(float64)), own["seed"].(string)
	there, problem := visit(t, fmt.Sprintf("/api/realm?planet=%d&address=%s", planet, me), nil)
	require.Empty(t, problem)
	first := there["lands"].([]any)[0].(answers)
	freeLand(t, key, planet, realm.Start{World: realm.World{Seed: seed, Herds: &grownBoard{node: v, world: id, known: map[string][]byte{}}}, Room: realm.LandsEach - 1,
		Owns: func(n int) bool { return n == int(first["number"].(float64)) }}, []realm.Gate{{X: int(first["x"].(float64)), Y: int(first["y"].(float64))}})
	for _, to := range []answers{{"e": 0, "s": 0}, place} { // to an earlier base and home, though nothing is conquered
		require.Empty(t, signAndSend(t, key, answers{"do": "move_on", "east": to["e"], "south": to["s"]}))
	}
	require.Equal(t, place, atlas()["base"])
	show(t, "joined", key.Bytes())
}

// show leaves the page open for a browser, until the file it writes is taken away.
func show(t *testing.T, name string, key []byte) {
	limit, _ := time.ParseDuration(os.Getenv("KEEP_THE_MAP"))
	if limit == 0 {
		return
	}
	at := filepath.Join(os.TempDir(), "map-"+name)
	require.NoError(t, os.WriteFile(at, key, 0o600))
	assertWithin(limit, func() bool { _, err := os.Stat(at); return err != nil })
}

// grownBoard reads the lands of a wide board from the node.
type grownBoard struct {
	node  *node
	world string
	known map[string][]byte
}

func (g *grownBoard) Piece(x, y int) []byte {
	at := fmt.Sprintf("%d %d", x, y)
	if g.known[at] == nil {
		var answer struct {
			Board []byte `json:"board"`
		}
		out := g.node.run("query", "mining", "piece", g.world, fmt.Sprint(x), fmt.Sprint(y), "--output", "json")
		require.NoError(g.node.t, json.Unmarshal([]byte(out), &answer))
		g.known[at] = answer.Board
	}
	return g.known[at]
}
