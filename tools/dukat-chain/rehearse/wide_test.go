package rehearse

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"math/bits"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"cosmossdk.io/log/v2"
	dbm "github.com/cosmos/cosmos-db"
	simtestutil "github.com/cosmos/cosmos-sdk/testutil/sims"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/app"
)

// wideWorld is what the chain says about a world that grows past 512 by 512.
type wideWorld struct {
	World struct {
		Revision int    `json:"revision"`
		Side     int    `json:"side"`
		Head     string `json:"head"`
		Round    *struct {
			Side   int    `json:"side"`
			Solver string `json:"solver"`
			Done   string `json:"done"`
			Kept   string `json:"kept"`
		} `json:"round"`
	} `json:"world"`
	Revisions []struct {
		Side      int    `json:"side"`
		BoardHash string `json:"board_hash"`
	} `json:"revisions"`
}

func (v *node) wide(id string) (w wideWorld) {
	v.t.Helper()
	out := v.run("query", "mining", "world", id, "--output", "json")
	require.NoError(v.t, json.Unmarshal([]byte(out), &w), out)
	return w
}

// A player's own board doubles until it is as wide as a planet, while the validators grow the shared one beside it. The
// searches past 256 by 256 are short here, and so is the playing. Everything else is as it is on the chain.
func TestAnOwnBoardGrowsAsWideAsAPlanet(t *testing.T) {
	quick := changed(t,
		[3]string{"../mining/life.go", "roundTarget = 18_000", "roundTarget = 300"},
		[3]string{"../mining/life.go", "roundHarder = 1_200", "roundHarder = 10"},
		[3]string{"../mining/wide.go", "stepPlays = 2_000", "stepPlays = 300"},
		[3]string{"../mining/wide.go", "keepPlays = 400", "keepPlays = 60"},
		[3]string{"../mining/planet.go", "step: 5_000", "step: 300"})
	before := program
	t.Cleanup(func() { program = before })
	program = quick
	nodes := network(t, 4)
	for _, v := range nodes {
		v.start()
	}
	nodes[1].reach(3)
	a := app.New(log.NewNopLogger(), dbm.NewMemDB(), true, simtestutil.EmptyAppOptions{})
	owner, solver := plays(nodes[0], a), plays(nodes[1], a)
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
	owner.reach(owner.height() + 2)
	solver.do("join", id, "1000000")

	for side := 64; side <= 16_384; side *= 2 {
		owner.do("open", id, "60000000")
		require.Equal(t, side, owner.wide(id).World.Round.Side)
		solver.do("mine", id)
		if side == 16_384 {
			// One of them is switched off without a word while the board is played, and then all of them as with a laptop's lid.
			require.True(t, assertWithin(3*time.Minute, func() bool { r := nodes[0].wide(id).World.Round; return r != nil && len(r.Kept) > 1 }))
			nodes[2].stop(syscall.SIGKILL)
			nodes[0].reachWithin(time.Minute, nodes[0].height()+5)
			nodes[2].start()
			nodes[2].reachWithin(time.Minute, nodes[0].height())
			for _, v := range nodes {
				v.stop(syscall.SIGTERM)
			}
			for _, v := range nodes {
				v.start()
			}
			nodes[0].reachWithin(time.Minute, nodes[0].lastSigned()+1)
			require.NotNil(t, nodes[0].wide(id).World.Round, "it is played on")
		}
		from := nodes[0].height()
		require.True(t, assertWithin(8*time.Minute, func() bool { return nodes[0].wide(id).World.Round == nil }), "%+v", nodes[0].wide(id).World)
		if to := nodes[0].height(); to > from {
			t.Logf("%d: a block every %.2f seconds", side, nodes[0].blockTime(to).Sub(nodes[0].blockTime(from)).Seconds()/float64(to-from))
		}
	}

	at := nodes[0].height()
	first := nodes[0].wide(id)
	require.Equal(t, 16_384, first.World.Side)
	require.Equal(t, 9, first.World.Revision)
	require.Len(t, first.Revisions, 9)
	planet := nodes[0].planet()
	t.Logf("the board %+v and the shared planet %+v", first.Revisions[8], planet.Planet)
	require.Greater(t, planet.generation(), 100, "the shared planet went on meanwhile")
	for _, v := range nodes {
		v.reachWithin(time.Minute, at+2)
		require.Equal(t, first, v.wide(id))
		require.Equal(t, nodes[0].appHash(at+1), v.appHash(at+1))
	}
	picture := []string{"query", "mining", "picture", id, "--output", "json"}
	require.Equal(t, nodes[0].run(picture...), nodes[2].run(picture...))

	// The wallet's page finds pieces of it for a match against Beep, each with some life on it, and the same ones every time.
	openWallet(t, nodes[0])
	seen := map[string]bool{}
	for _, place := range []string{"0", "1", "31"} {
		piece, problem := visit(t, "/api/ground?id="+id+"&place="+place, nil)
		require.Empty(t, problem)
		board, err := base64.StdEncoding.DecodeString(piece["board"].(string))
		require.NoError(t, err)
		require.Len(t, board, 64*64/8)
		alive := 0
		for _, b := range board {
			alive += bits.OnesCount8(b)
		}
		require.True(t, alive > 0 && alive < 64*64/4, "%d squares live on it", alive)
		seen[fmt.Sprint(piece["x"], piece["y"])] = true
	}
	require.Len(t, seen, 3)
	_, problem := visit(t, "/api/ground?id=none", nil)
	require.NotEmpty(t, problem)
}
