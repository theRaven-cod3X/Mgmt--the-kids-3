package rehearse

import (
	"encoding/base64"
	"encoding/json"
	"math/rand"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"time"

	"cosmossdk.io/log/v2"
	dbm "github.com/cosmos/cosmos-db"
	"github.com/stretchr/testify/require"

	simtestutil "github.com/cosmos/cosmos-sdk/testutil/sims"
	sdk "github.com/cosmos/cosmos-sdk/types"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/app"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

type minedWorld struct {
	World struct {
		ID          string `json:"id"`
		Owner       string `json:"owner"`
		Revision    int    `json:"revision"`
		Generations string `json:"generations"`
		Head        string `json:"head"`
		Round       *struct {
			Side   int    `json:"side"`
			Target string `json:"target"`
			Fee    string `json:"fee"`
		} `json:"round"`
		Match struct {
			Guess     string `json:"guess"`
			PipGuess  string `json:"pip_guess"`
			Points    int    `json:"points"`
			PipPoints int    `json:"pip_points"`
			Winner    string `json:"winner"`
		} `json:"match"`
	} `json:"world"`
	Board string `json:"board"`
}

var noNewFields = regexp.MustCompile(`,\s*"(drawing|drawn)":\s*(""|null)`)

// player signs what "dukatd world" prints with a throwaway key, as a wallet would, and sends it.
type player struct {
	*node
	sequence uint64
	number   uint64
	a        *app.App
}

func plays(v *node, a *app.App) *player {
	v.t.Helper()
	var info struct {
		Account struct {
			Number   string `json:"account_number"`
			Sequence string `json:"sequence"`
		} `json:"info"`
	}
	out := v.run("query", "auth", "account-info", v.card.Operator, "--output", "json")
	require.NoError(v.t, json.Unmarshal([]byte(out), &info), out)
	number, _ := strconv.ParseUint(info.Account.Number, 10, 64)
	sequence, _ := strconv.ParseUint(info.Account.Sequence, 10, 64)
	return &player{node: v, number: number, sequence: sequence, a: a}
}

func (p *player) do(args ...string) {
	p.t.Helper()
	if args[0] == "mine" { // the block after the one that opened this board gives it its chance
		p.reach(p.height() + 2)
	}
	cmd := p.command(append([]string{"world", args[0], p.card.Operator}, args[1:]...)...)
	var notes strings.Builder
	cmd.Stderr = &notes
	unsigned, err := cmd.Output()
	require.NoError(p.t, err, notes.String())
	if notes.Len() > 0 {
		p.t.Log(strings.TrimSpace(notes.String()))
	}
	tx, err := p.a.TxConfig().TxJSONDecoder()(unsigned)
	require.NoError(p.t, err, string(unsigned))
	fee := tx.(sdk.FeeTx)
	p.landed(p.send(tx.GetMsgs(), fee.GetFee(), fee.GetGas()))
}

// pay sends n payments of one micro-dukát without waiting for each, and then waits for the last.
func (p *player) pay(to string, n int) {
	p.t.Helper()
	msg := &banktypes.MsgSend{FromAddress: p.card.Operator, ToAddress: to, Amount: sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, 1))}
	last := ""
	for range n {
		last = p.send([]sdk.Msg{msg}, sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, 400)), 200_000)
	}
	p.landed(last)
}

// send signs and sends messages, and gives the transaction's hash.
func (p *player) send(msgs []sdk.Msg, fee sdk.Coins, gas uint64) string {
	p.t.Helper()
	signed, err := simtestutil.GenSignedMockTx(rand.New(rand.NewSource(1)), p.a.TxConfig(), msgs, fee, gas,
		chainID, []uint64{p.number}, []uint64{p.sequence}, p.operator)
	require.NoError(p.t, err)
	data, err := p.a.TxConfig().TxJSONEncoder()(signed)
	require.NoError(p.t, err)
	// An older program does not know these fields, and empty they are not part of what is signed.
	data = noNewFields.ReplaceAll(data, nil)
	path := filepath.Join(p.t.TempDir(), "signed.json")
	require.NoError(p.t, os.WriteFile(path, data, 0o600))
	var sent sentTx
	out := p.run("broadcast", path, "--output", "json")
	require.NoError(p.t, json.Unmarshal([]byte(out), &sent), out)
	require.Zero(p.t, sent.Code, sent.Log)
	p.sequence++
	return sent.Hash
}

type sentTx struct {
	Code int    `json:"code"`
	Hash string `json:"txhash"`
	Log  string `json:"raw_log"`
}

func (p *player) landed(hash string) {
	p.t.Helper()
	var sent sentTx
	require.True(p.t, assertWithin(20*time.Second, func() bool {
		out, err := p.command("query", "tx", hash, "--output", "json").Output()
		if err != nil {
			return false
		}
		require.NoError(p.t, json.Unmarshal(out, &sent), string(out))
		return true
	}), "the transaction did not reach a block")
	require.Zero(p.t, sent.Code, sent.Log)
}

func (v *node) mined(id string) (w minedWorld) {
	v.t.Helper()
	out, err := v.command("query", "mining", "world", id, "--output", "json").Output()
	require.NoError(v.t, err)
	require.NoError(v.t, json.Unmarshal(out, &w), string(out))
	return w
}

// One operator plays Pip and asks for a bigger board, another computer mines it, and all four nodes agree.
func TestPlayAndMineAcrossFourNodes(t *testing.T) {
	nodes := network(t, 4)
	for _, v := range nodes {
		v.start()
	}
	for _, v := range nodes {
		v.reach(3)
	}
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
	require.Len(t, list.Worlds, 1)
	id := list.Worlds[0].ID
	owner.reach(owner.height() + 2)
	w := owner.mined(id)
	m := w.World.Match
	require.NotEmpty(t, m.Winner)
	t.Logf("the player said %s and has %d points, Pip said %s and has %d: %s. The world ran %s generations", m.Guess, m.Points, m.PipGuess, m.PipPoints, m.Winner, w.World.Generations)

	// More payments than the match made room for. The world lives on for them, or it settles and their fees wait.
	owner.pay(solver.card.Operator, 60)
	t.Logf("after 60 payments: %s", owner.run("query", "envelope", "world", id, "--output", "json"))

	solver.do("join", id, "1000000")
	for revision, side := range []int{64, 128} {
		owner.do("open", id, "1000000")
		require.Equal(t, side, owner.mined(id).World.Round.Side)
		solver.do("mine", id)
		require.Equal(t, revision+1, solver.mined(id).World.Revision)
	}
	solver.do("leave", id)
	owner.pay(solver.card.Operator, 20)

	at := solver.height() + 2
	var first minedWorld
	var payments string
	for i, v := range nodes {
		v.reach(at + 1)
		got := v.mined(id)
		require.Equal(t, 2, got.World.Revision)
		board, err := base64.StdEncoding.DecodeString(got.Board)
		require.NoError(t, err)
		require.Len(t, board, 128*128/8)
		if i == 0 {
			first = got
		}
		require.Equal(t, first, got, "every node has the same world")
		carried := v.run("query", "envelope", "world", id, "--output", "json") + v.run("query", "envelope", "totals", "--output", "json")
		if i == 0 {
			payments = carried
			t.Log(payments)
		}
		require.Equal(t, payments, carried, "and carried the same payments in it")
		require.Equal(t, nodes[0].appHash(at), v.appHash(at))
	}
	t.Logf("the world now has a 128 by 128 board and %s generations", first.World.Generations)
}
