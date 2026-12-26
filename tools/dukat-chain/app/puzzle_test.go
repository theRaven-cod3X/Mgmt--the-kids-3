package app

import (
	"encoding/json"
	"runtime"
	"testing"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/puzzle"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/puzzle/prove"
)

func TestAPuzzleIsFoundAndSolvedInSecret(t *testing.T) {
	finder, player, other := secp256k1.GenPrivKey(), secp256k1.GenPrivKey(), secp256k1.GenPrivKey()
	m := miners{newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		for _, p := range []*secp256k1.PrivKey{finder, player, other} {
			give(account(p), 50)(state, a)
		}
	}), t}
	today := func(who *secp256k1.PrivKey) (res puzzle.QueryTodayResponse) {
		m.ask("/pip.puzzle.v1.Query/Today", &puzzle.QueryTodayRequest{Player: account(who).String()}, &res)
		return res
	}
	first := today(player)
	require.Nil(t, first.Open)
	search := func() (*puzzle.Puzzle, uint64) {
		w := today(player).Wanted
		require.NotNil(t, w)
		nonce, ok := w.Asked(account(finder).String()).Find(t.Context(), runtime.NumCPU())
		require.True(t, ok)
		return w, nonce
	}
	w, nonce := search()
	find := &puzzle.MsgFindPuzzle{Finder: account(finder).String(), Day: w.Day, Nonce: nonce}
	stolen := *find
	stolen.Finder = account(other).String()
	require.Contains(t, m.send(other, &stolen).Log, "no puzzle with exactly one answer")
	late := *find
	late.Day--
	require.Contains(t, m.send(finder, &late).Log, "nobody searches")
	res := m.must(finder, find)
	t.Log("gas to find", res.GasUsed)
	require.Contains(t, m.send(finder, find).Log, "somebody else was faster")

	got := today(player)
	require.Nil(t, got.Wanted)
	f, ok := got.Open.Boards()
	require.True(t, ok)
	proof := func(who *secp256k1.PrivKey, day uint32) []byte {
		out, err := prove.Prove(f, f.Answer(), puzzle.Bind("dukat-workshop-test", account(who).String(), day))
		require.NoError(t, err)
		return out
	}
	solve := &puzzle.MsgSolvePuzzle{Player: account(player).String(), Day: w.Day, Proof: proof(player, w.Day)}
	borrowed := &puzzle.MsgSolvePuzzle{Player: account(other).String(), Day: w.Day, Proof: solve.Proof}
	require.Contains(t, m.send(other, borrowed).Log, "does not show that you know")
	borrowed.Proof = make([]byte, puzzle.ProofSize)
	require.Contains(t, m.send(other, borrowed).Log, "does not show that you know")
	borrowed.Proof = nil
	require.Contains(t, m.send(other, borrowed).Log, "does not show that you know")
	require.Contains(t, m.send(finder, &puzzle.MsgSolvePuzzle{Player: account(finder).String(), Day: w.Day, Proof: proof(finder, w.Day)}).Log, "you found this puzzle")

	pool := authtypes.NewModuleAddress(dukat.ContributorsName)
	poolBefore, finderBefore, playerBefore := m.balance(pool), m.balance(account(finder)), m.balance(account(player))
	res = m.must(player, solve)
	t.Log("gas to solve", res.GasUsed)
	require.EqualValues(t, 10_000/9, m.balance(pool)-poolBefore)
	require.EqualValues(t, 10_000-10_000*2/9-10_000/9, m.balance(account(finder))-finderBefore)
	require.GreaterOrEqual(t, playerBefore-m.balance(account(player)), int64(10_000))
	require.Contains(t, m.send(player, solve).Log, "solved this puzzle already")
	got = today(player)
	require.True(t, got.Done)
	require.EqualValues(t, 1, got.Solved)
	require.EqualValues(t, 1, got.Open.Solved)
	require.False(t, today(other).Done)

	// The next day asks for another one, and yesterday's stays until somebody finds it.
	m.hour(30)
	got = today(player)
	require.Equal(t, w.Day+1, got.Wanted.Day)
	require.Equal(t, w.Day, got.Open.Day)
	require.NotEqual(t, w.Seed, got.Wanted.Seed)
	m.must(other, &puzzle.MsgSolvePuzzle{Player: account(other).String(), Day: w.Day, Proof: proof(other, w.Day)})
	require.Contains(t, m.send(finder, find).Log, "nobody searches")
	w, nonce = search()
	m.must(finder, &puzzle.MsgFindPuzzle{Finder: account(finder).String(), Day: w.Day, Nonce: nonce})
	got = today(player)
	require.False(t, got.Done)
	require.EqualValues(t, 1, got.Solved)
	require.Contains(t, m.send(player, solve).Log, "this puzzle is over")
}
