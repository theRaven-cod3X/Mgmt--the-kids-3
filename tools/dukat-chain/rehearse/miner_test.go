package rehearse

import (
	"bufio"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"
)

// TestTheAppMinesByItself lets the desktop app's wallet program find, hand in and be paid for boards that owners ask for,
// over a restart, and give everything back.
func TestTheAppMinesByItself(t *testing.T) {
	fixtures, err := exec.Command("node", "../../../scripts/world-chain.mjs", "--fixtures").Output()
	require.NoError(t, err, "Node.js makes the synthetic worlds")
	var saved []answers
	require.NoError(t, json.Unmarshal(fixtures, &saved))
	v := network(t, 1)[0]
	v.start()
	v.reach(2)
	program := openWallet(t, v)
	me := v.operator
	mine := sdk.AccAddress(me.PubKey().Address()).String()
	do := func(what answers) {
		t.Helper()
		_, problem := carry(t, me, what)
		require.Empty(t, problem)
	}
	file, err := json.Marshal(saved[:1])
	require.NoError(t, err)
	do(answers{"do": "bring_world", "file": string(file)})
	id := saved[0]["id"].(string)
	world := func(address string) answers {
		seen, problem := visit(t, "/api/game?address="+address, nil)
		require.Empty(t, problem)
		return seen["worlds"].([]any)[0].(answers)
	}

	home := t.TempDir()
	list, err := json.Marshal(map[string]string{"first": mine})
	require.NoError(t, err)
	require.NoError(t, os.WriteFile(filepath.Join(home, "addresses.json"), list, 0o600))
	open := func() (ask func(do string, mining answers) answers, end func()) {
		app := exec.Command(program, "desktop", "--node", "http://"+v.rpc, "--home", home)
		in, err := app.StdinPipe()
		require.NoError(t, err)
		out, err := app.StdoutPipe()
		require.NoError(t, err)
		app.Stderr = os.Stderr
		require.NoError(t, app.Start())
		read := bufio.NewReader(out)
		return func(do string, mining answers) answers {
				t.Helper()
				require.NoError(t, json.NewEncoder(in).Encode(answers{"id": 1, "do": do, "with": answers{"mining": mining}}))
				line, err := read.ReadBytes('\n')
				require.NoError(t, err)
				var got struct {
					Out   answers
					Error string
				}
				require.NoError(t, json.Unmarshal(line, &got))
				require.Empty(t, got.Error)
				return got.Out
			}, func() {
				_ = in.Close()
				require.NoError(t, app.Wait())
			}
	}
	ask, end := open()
	until := func(why string, right func(is answers) bool) answers {
		t.Helper()
		var is answers
		if !assertWithin(3*time.Minute, func() bool { is = ask("mining", nil); return right(is) }) {
			require.Fail(t, why, "%v", is)
		}
		return is
	}
	state := func(want string) func(answers) bool {
		return func(is answers) bool { return is["state"] == want }
	}

	is := ask("mining_set", answers{"on": true, "home": mine})
	miner := is["address"].(string)
	until("nobody asks", state("nothing"))
	do(answers{"do": "open_world", "world": id, "maxFee": world(mine)["next"].(answers)["maxFee"]})
	until("it is empty", state("coins"))
	do(answers{"do": "send", "to": miner, "amount": "2"})
	revision := world(mine)["revision"].(float64)
	is = until("it finds the board and is paid", func(is answers) bool { return is["found"] == float64(1) })
	require.Equal(t, revision+1, world(mine)["revision"])
	t.Log("paid", is["paid"], "for the first board, and has", is["balance"])
	until("it takes its stake back", func(is answers) bool { return is["state"] == "nothing" && world(miner)["stake"] == nil })
	t.Log("with its stake it has", ask("mining", nil)["balance"])

	// The app is closed and opened, and goes on.
	end()
	do(answers{"do": "open_world", "world": id, "maxFee": world(mine)["next"].(answers)["maxFee"]})
	ask, end = open()
	defer func() { end() }()
	until("it goes on after a restart", func(is answers) bool { return is["found"] == float64(2) })
	require.Equal(t, miner, ask("mining", nil)["address"])

	// Everything comes back, also what stands behind a world.
	before := balanceOf(t, mine)
	is = ask("mining_empty", nil)
	require.Equal(t, false, is["on"])
	require.Equal(t, "off", is["state"])
	require.True(t, strings.HasPrefix(is["balance"].(string), "0.000"), is["balance"])
	require.Nil(t, world(miner)["stake"])
	t.Log("the owner had", before, "and has", balanceOf(t, mine), "while", is["balance"], "stay behind")
}
