package rehearse

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/puzzle"
)

// TestAMinerFindsThePuzzleAndAPlayerProvesIt lets the desktop app's miner find the puzzle of the day while no owner asks
// for a board. A player solves it on the page and proves it, and the miner is paid.
func TestAMinerFindsThePuzzleAndAPlayerProvesIt(t *testing.T) {
	v := network(t, 1)[0]
	v.start()
	v.reach(2)
	program := openWallet(t, v)
	me := v.operator
	player := sdk.AccAddress(me.PubKey().Address()).String()
	look := func(address string) answers {
		t.Helper()
		seen, problem := visit(t, "/api/puzzle?address="+address, nil)
		require.Empty(t, problem)
		return seen
	}
	require.Nil(t, look(player)["open"])
	require.Equal(t, true, look(player)["wanted"])

	home := t.TempDir()
	list, err := json.Marshal(map[string]string{"first": player})
	require.NoError(t, err)
	require.NoError(t, os.WriteFile(filepath.Join(home, "addresses.json"), list, 0o600))
	desk, end := openDesk(t, program, v, home)
	defer func() { end() }()
	miner := desk("mining_set", answers{"mining": answers{"on": true, "half": true, "home": player}})["address"].(string)
	require.Empty(t, signAndSend(t, me, answers{"do": "send", "to": miner, "amount": "1"}))
	began := time.Now()
	require.True(t, assertWithin(4*time.Minute, func() bool {
		time.Sleep(time.Second)
		require.Nil(t, desk("mining", nil)["trouble"])
		return look(player)["open"] != nil
	}), "the miner finds a puzzle: %v", desk("mining", nil))
	t.Log("found after", time.Since(began))
	open := look(player)["open"].(answers)
	require.Equal(t, false, look(player)["wanted"])
	require.Equal(t, true, look(miner)["open"].(answers)["mine"])

	read := func(name string) puzzle.Board {
		packed := make([]byte, puzzle.Side*puzzle.Side/8)
		for _, n := range open[name].([]any) {
			packed[int(n.(float64))/8] |= 1 << (int(n.(float64)) % 8)
		}
		b, ok := puzzle.Unpack(packed)
		require.True(t, ok)
		return b
	}
	answer := puzzle.Found{Given: read("given"), End: read("end")}.Answer()
	require.Len(t, answer, puzzle.Missing)
	require.Contains(t, signAndSend(t, me, answers{"do": "solve_puzzle"}), "solve the puzzle on the page first")
	_, problem := visit(t, "/api/puzzle/prove", answers{"address": player, "day": open["day"], "squares": []int{answer[0], 0}})
	require.Contains(t, problem, "not the answer")
	_, problem = visit(t, "/api/puzzle/prove", answers{"address": miner, "day": open["day"], "squares": answer})
	require.Contains(t, problem, "this wallet found the puzzle")
	began = time.Now()
	require.True(t, assertWithin(2*time.Minute, func() bool {
		made, problem := visit(t, "/api/puzzle/prove", answers{"address": player, "day": open["day"], "squares": answer})
		require.Empty(t, problem)
		if made["making"] == true {
			time.Sleep(200 * time.Millisecond)
		}
		return made["making"] == false
	}), "the proof is made")
	t.Log("proved after", time.Since(began))
	before := balanceOf(t, miner)
	require.Empty(t, signAndSend(t, me, answers{"do": "solve_puzzle"}))
	t.Log("the miner had", before, "and has", balanceOf(t, miner))
	require.NotEqual(t, before, balanceOf(t, miner))
	seen := look(player)
	require.Equal(t, true, seen["done"])
	require.EqualValues(t, 1, seen["count"])
	require.EqualValues(t, 1, seen["open"].(answers)["solved"])
	require.NotEmpty(t, signAndSend(t, me, answers{"do": "solve_puzzle"}), "only once")
}
