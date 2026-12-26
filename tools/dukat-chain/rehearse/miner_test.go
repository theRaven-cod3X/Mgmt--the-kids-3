package rehearse

import (
	"bufio"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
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
		desk, end := openDesk(t, program, v, home)
		return func(do string, mining answers) answers { t.Helper(); return desk(do, answers{"mining": mining}) }, end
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

	// The stake that stood behind the world waits on the chain, and follows by itself.
	waits, _ := is["leaving"].([]any)
	require.NotEmpty(t, waits)
	last := waits[len(waits)-1].(answers)
	wait := time.Until(time.Unix(int64(last["until"].(float64)), 0))
	if wait > time.Minute { // a chain whose wait is shorter shows the rest: mining.LeaveWait
		require.InDelta(t, mining.LeaveWait.Hours(), wait.Hours(), 1)
		return
	}
	before = balanceOf(t, mine)
	is = until("the stake follows", func(is answers) bool {
		return is["leaving"] == nil && strings.HasPrefix(is["balance"].(string), "0.000")
	})
	t.Log("then the owner had", before, "and has", balanceOf(t, mine), "while", is["balance"], "stay behind")
}

// openDesk starts the program behind the desktop app, and asks it as the app does.
func openDesk(t *testing.T, program string, v *node, home string) (ask func(do string, with answers) answers, end func()) {
	t.Helper()
	app := exec.Command(program, "desktop", "--node", "http://"+v.rpc, "--home", home)
	in, err := app.StdinPipe()
	require.NoError(t, err)
	out, err := app.StdoutPipe()
	require.NoError(t, err)
	app.Stderr = os.Stderr
	require.NoError(t, app.Start())
	read := bufio.NewReader(out)
	return func(do string, with answers) answers {
			t.Helper()
			require.NoError(t, json.NewEncoder(in).Encode(answers{"id": 1, "do": do, "with": with}))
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

// Three machines that only mine join the node of the one validator, as deploy/dukat-miners.sh starts them. They sign no
// block, leave the board that the validator needs for its pay to its own wallet, and send home what they earn.
func TestMachinesMineForTheOneValidator(t *testing.T) {
	v := begins(t, nil, 1)[0] // as the laptop does: its validator earns only after a world and a board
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
	fixtures, err := exec.Command("node", "../../../scripts/world-chain.mjs", "--fixtures").Output()
	require.NoError(t, err, "Node.js makes the synthetic worlds")
	var saved []answers
	require.NoError(t, json.Unmarshal(fixtures, &saved))
	file, err := json.Marshal(saved[:1])
	require.NoError(t, err)
	do(answers{"do": "bring_world", "file": string(file)})
	id := saved[0]["id"].(string)
	world := func() answers {
		seen, problem := visit(t, "/api/game?address="+mine, nil)
		require.Empty(t, problem)
		for _, w := range seen["worlds"].([]any) {
			if w.(answers)["id"] == id {
				return w.(answers)
			}
		}
		require.Fail(t, "the world is not in the list")
		return nil
	}
	grow := func() {
		t.Helper()
		// The chain plays a new board for some blocks before the next one can be asked for.
		require.True(t, assertWithin(time.Minute, func() bool { return world()["next"] != nil }))
		do(answers{"do": "open_world", "world": id, "maxFee": world()["next"].(answers)["maxFee"]})
	}

	base := t.TempDir()
	home := func(n int) string { return filepath.Join(base, "miner-"+strconv.Itoa(n)) }
	args := func(n int, more ...string) []string {
		return append([]string{"miner", mine, "--home", home(n), "--node", "http://" + v.rpc}, more...)
	}
	var each []string
	for n := range 3 {
		out, err := exec.Command(program, args(n, "--address")...).Output()
		require.NoError(t, err)
		each = append(each, strings.TrimSpace(string(out)))
	}
	begin := func(n int, more ...string) *exec.Cmd {
		c := exec.Command(program, args(n, more...)...)
		c.Stderr = os.Stderr
		require.NoError(t, c.Start())
		t.Cleanup(func() { _ = c.Process.Kill() })
		return c
	}
	end := func(c *exec.Cmd) {
		t.Helper()
		require.NoError(t, c.Process.Signal(syscall.SIGTERM))
		require.NoError(t, c.Wait())
	}
	stands := func(n int) (is answers) {
		data, err := os.ReadFile(filepath.Join(home(n), "stand.json"))
		if err != nil || json.Unmarshal(data, &is) != nil {
			return answers{}
		}
		return is
	}
	all := func(why string, right func(is answers) bool) {
		t.Helper()
		require.True(t, assertWithin(6*time.Minute, func() bool { return right(stands(0)) && right(stands(1)) && right(stands(2)) }), "%s: %v %v %v", why, stands(0), stands(1), stands(2))
	}
	found := func() (n float64) {
		for i := range 3 {
			f, _ := stands(i)["found"].(float64)
			n += f
		}
		return n
	}
	machines := []*exec.Cmd{begin(0), begin(1), begin(2)}
	all("nobody asks", func(is answers) bool { return is["state"] == "nothing" })
	do(answers{"do": "supply", "each": each, "amount": "2"})

	// The validator's wallet has mined nothing yet, so its first board is its own.
	grow()
	time.Sleep(25 * time.Second)
	all("they leave it alone", func(is answers) bool { return is["state"] == "nothing" })
	require.Zero(t, found())
	do(answers{"do": "join_world", "world": id, "amount": "1"})
	_, problem := visit(t, "/api/search", answers{"address": mine, "world": id})
	require.Empty(t, problem)
	var search answers
	require.True(t, assertWithin(6*time.Minute, func() bool {
		seen, _ := visit(t, "/api/game?address="+mine, nil)
		search, _ = seen["search"].(answers)
		return search["found"] == true
	}), "no answer: %v", search)
	do(answers{"do": "solve_world", "world": id, "nonce": search["nonce"]})
	grow()
	require.True(t, assertWithin(6*time.Minute, func() bool { return found() == 1 }), "one of them finds the board: %v %v %v", stands(0), stands(1), stands(2))
	// What it earned is at home by itself, and the two test DUKT for the next board stay.
	has := func(i int) float64 {
		n, err := strconv.ParseFloat(strings.TrimSuffix(stands(i)["balance"].(string), " DUKT"), 64)
		require.NoError(t, err)
		return n
	}
	all("the fee goes home and the stake comes back", func(is answers) bool { return is["state"] == "nothing" })
	require.True(t, assertWithin(time.Minute, func() bool { return has(0) < 2.1 && has(1) < 2.1 && has(2) < 2.1 }))
	for i := range 3 {
		t.Log(each[i], "found", stands(i)["found"], "earned", stands(i)["paid"], "has", stands(i)["balance"], stands(i)["state"])
	}
	t.Log("the owner has", balanceOf(t, mine))

	// They have no part in the blocks.
	seen, problem := visit(t, "/api/look?address="+mine, nil)
	require.Empty(t, problem)
	require.Len(t, seen["validators"], 1)

	// One is stopped and goes on with the same wallet. Another brings everything home.
	end(machines[0])
	require.NoError(t, os.Remove(filepath.Join(home(0), "stand.json")))
	machines[0] = begin(0)
	all("it goes on", func(is answers) bool { return is["state"] == "nothing" })
	require.Equal(t, each[0], stands(0)["address"])
	end(machines[0])
	end(machines[1])
	last := begin(1, "--back")
	require.True(t, assertWithin(time.Minute, func() bool {
		return stands(1)["on"] == false && strings.HasPrefix(stands(1)["balance"].(string), "0.0")
	}), "%v", stands(1))
	end(last)
	end(machines[2])
}
