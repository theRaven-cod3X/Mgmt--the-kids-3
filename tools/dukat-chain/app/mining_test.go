package app

import (
	"context"
	"encoding/json"
	"math/rand"
	"os"
	"os/exec"
	"runtime"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"cosmossdk.io/math"
	abci "github.com/cometbft/cometbft/abci/types"
	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	simtestutil "github.com/cosmos/cosmos-sdk/testutil/sims"
	sdk "github.com/cosmos/cosmos-sdk/types"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

const sendFee = 25_000 // what chain.send pays

type miners struct {
	*chain
	t *testing.T
}

func (m miners) world(id string) *mining.QueryWorldResponse {
	m.t.Helper()
	req, err := (&mining.QueryWorldRequest{Id: id}).Marshal()
	require.NoError(m.t, err)
	got, err := m.Query(context.Background(), &abci.RequestQuery{Path: "/pip.mining.v1.Query/World", Data: req})
	require.NoError(m.t, err)
	require.Zero(m.t, got.Code, got.Log)
	var res mining.QueryWorldResponse
	require.NoError(m.t, res.Unmarshal(got.Value))
	return &res
}

func (m miners) must(who *secp256k1.PrivKey, msg sdk.Msg) *abci.ExecTxResult {
	m.t.Helper()
	res := m.send(who, msg)
	require.Zero(m.t, res.Code, res.Log)
	return res
}

// rolled waits for the block that gives a world's round its chance.
func (m miners) rolled(id string) *mining.QueryWorldResponse {
	m.t.Helper()
	if len(m.world(id).World.Round.Chance) == 0 {
		m.block(5*time.Second, nil)
	}
	w := m.world(id)
	require.NotEmpty(m.t, w.World.Round.Chance)
	return w
}

// answers finds the first number that solves a world's round for a player, and the first that does not.
func (m miners) answers(id string, who sdk.AccAddress) (good, bad uint64) {
	m.t.Helper()
	w := m.rolled(id)
	p := w.World.Puzzle("dukat-workshop-test", who.String(), w.Board)
	var haveGood, haveBad bool
	for n := uint64(0); n < 400 && !(haveGood && haveBad); n++ {
		if p.Try(n) {
			if !haveGood {
				good, haveGood = n, true
			}
		} else if !haveBad {
			bad, haveBad = n, true
		}
	}
	require.True(m.t, haveGood)
	if !haveBad {
		bad = 1 << 63
	}
	return good, bad
}

func (m miners) held() int64 { return m.balance(authtypes.NewModuleAddress(mining.ModuleName)) }
func (m miners) supply() int64 {
	return m.Bank.GetSupply(m.ctx(), dukat.Denom).Amount.Int64()
}

func game() (small, big string) { // an r-pentomino in each drawing
	put := func(n int) string {
		cells := []byte(strings.Repeat("0", n*n))
		for _, at := range [][2]int{{3, 2}, {4, 2}, {2, 3}, {3, 3}, {3, 4}} {
			cells[at[1]*n+at[0]] = '1'
		}
		return string(cells)
	}
	return put(8), put(16)
}

func TestAWorldIsPlayedMinedAndPaid(t *testing.T) {
	owner, solver, rival := secp256k1.GenPrivKey(), secp256k1.GenPrivKey(), secp256k1.GenPrivKey()
	m := miners{newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		for _, p := range []*secp256k1.PrivKey{owner, solver, rival} {
			give(account(p), 50)(state, a)
		}
	}), t}
	small, big := game()

	// Playing. The prophecy goes in before anyone knows Pip's squares, and the next block settles it.
	play := &mining.MsgPlayPip{Player: account(owner).String(), Small: small, Big: big, Color: 3, Guess: "more"}
	for _, change := range []func(*mining.MsgPlayPip){
		func(p *mining.MsgPlayPip) { p.Guess = "maybe" }, func(p *mining.MsgPlayPip) { p.Color = 4 },
		func(p *mining.MsgPlayPip) { p.Small = small[1:] }, func(p *mining.MsgPlayPip) { p.Big = "2" + big[1:] },
		func(p *mining.MsgPlayPip) { p.Small, p.Big = strings.Repeat("0", 64), strings.Repeat("0", 256) },
	} {
		bad := *play
		change(&bad)
		require.NotZero(t, m.send(owner, &bad).Code)
	}
	before, supply := m.balance(account(owner)), m.supply()
	res := m.must(owner, play)
	require.Equal(t, before-sendFee-10_000, m.balance(account(owner)), "the fee for the NFT")
	require.LessOrEqual(t, m.supply(), supply-10_000, "is burned")
	var id string
	{
		var data sdk.TxMsgData
		require.NoError(t, data.Unmarshal(res.Data))
		var got mining.MsgPlayPipResponse
		require.NoError(t, got.Unmarshal(data.MsgResponses[0].Value))
		id = got.Id
	}
	w := m.world(id).World
	require.Zero(t, w.Generations, "not settled in the same block")
	require.Empty(t, w.Match.PipSmall)
	open := &mining.MsgOpenWorld{Owner: account(owner).String(), Id: id, MaxFee: "10000000"}
	m.block(5e9, nil)
	w = m.world(id).World
	require.NotZero(t, w.Generations)
	require.Equal(t, strings.Repeat("0", 64), w.Match.PipSmall, "the board of the present is the player's alone")
	require.Equal(t, 10, strings.Count(w.Match.PipBig, "1"), "Pip answers both drawings on the next one")
	require.Contains(t, []string{"player", "pip", "draw"}, w.Match.Winner)
	require.Equal(t, account(owner).String(), w.Owner)
	require.Zero(t, m.held(), "no coin rides on a match")
	// The same drawings and guess again: another NFT, and Pip answers with other squares.
	m.must(owner, play)
	m.block(5e9, nil)
	list, err := m.Query(context.Background(), &abci.RequestQuery{Path: "/pip.mining.v1.Query/Worlds"})
	require.NoError(t, err)
	var worlds mining.QueryWorldsResponse
	require.NoError(t, worlds.Unmarshal(list.Value))
	require.Len(t, worlds.Worlds, 2)
	require.NotEqual(t, worlds.Worlds[0].Match.PipBig, worlds.Worlds[1].Match.PipBig)

	// Asking for a bigger board.
	stolen := *open
	stolen.Owner = account(rival).String()
	require.Contains(t, m.send(rival, &stolen).Log, "only the world's owner")
	cheap := *open
	cheap.MaxFee = "1"
	require.Contains(t, m.send(owner, &cheap).Log, "costs")
	before = m.balance(account(owner))
	m.must(owner, open)
	round := m.world(id).World.Round
	require.Equal(t, w.Generations*9, round.Target)
	require.Equal(t, uint32(64), round.Side)
	fee := m.held()
	require.Equal(t, round.Fee, math.NewInt(fee).String())
	require.Equal(t, before-sendFee-fee, m.balance(account(owner)))
	require.Contains(t, m.send(owner, open).Log, "open already")
	give := &mining.MsgTransferWorld{Owner: account(owner).String(), Id: id, To: account(rival).String()}
	require.Contains(t, m.send(owner, give).Log, "close the round first")
	m.must(owner, &mining.MsgCloseWorld{Owner: account(owner).String(), Id: id})
	require.Zero(t, m.held(), "the owner has the fee back")
	m.must(owner, open)

	// Nobody solves without a stake.
	good, _ := m.answers(id, account(solver))
	solve := &mining.MsgSolveWorld{Solver: account(solver).String(), Id: id, Revision: 1, Target: round.Target, Nonce: good}
	require.Contains(t, m.send(solver, solve).Log, "behind this world")
	require.Contains(t, m.send(solver, &mining.MsgJoinWorld{Player: account(solver).String(), Id: id, Stake: "999999"}).Log, "at least")
	for _, p := range []*secp256k1.PrivKey{solver, rival} {
		m.must(p, &mining.MsgJoinWorld{Player: account(p).String(), Id: id, Stake: "1000000"})
	}
	require.Equal(t, fee+2_000_000, m.held())
	require.Equal(t, uint32(2), m.world(id).World.Players)

	// What the owner set aside is shared in nine parts: six for the solver, two for the validators and one for the
	// contributor pool. Nobody's stake moves.
	before, supply = m.balance(account(solver)), m.supply()
	pool := m.Bank.GetBalance(m.ctx(), authtypes.NewModuleAddress(dukat.ContributorsName), dukat.Denom).Amount.Int64()
	rewards := func() int64 {
		all, err := m.Distr.GetValidatorOutstandingRewards(m.ctx(), sdk.ValAddress(account(m.operators[0])))
		require.NoError(t, err)
		return all.Rewards.AmountOf(dukat.Denom).TruncateInt64()
	}
	m.block(time.Second, nil)
	earned := rewards()
	m.must(solver, solve)
	require.Equal(t, before-sendFee+fee-fee*2/9-fee/9, m.balance(account(solver)))
	require.Equal(t, pool+fee/9, m.Bank.GetBalance(m.ctx(), authtypes.NewModuleAddress(dukat.ContributorsName), dukat.Denom).Amount.Int64())
	m.block(time.Second, nil)
	require.GreaterOrEqual(t, rewards()-earned, fee*2/9, "the validators' part goes out with their pay")
	require.GreaterOrEqual(t, supply, m.supply(), "no new coins")
	require.Equal(t, int64(2_000_000), m.held())
	got := m.world(id)
	require.Equal(t, w.Generations*9, got.World.Generations)
	require.Nil(t, got.World.Round)
	require.Len(t, got.Revisions, 1)
	require.Equal(t, account(solver).String(), got.Revisions[0].Solver)
	require.Equal(t, got.World.Head, got.Revisions[0].Head)
	require.Len(t, got.Board, 64*64/8)
	require.Contains(t, m.send(solver, solve).Log, "nobody is asking", "one answer is paid once")

	// The next board is bigger, dearer and harder. A false answer costs a twentieth of the stake, and the round goes on.
	// Its owner draws on it, on new ground and with few squares.
	drawn := *open
	drawn.Drawing = make([]byte, 512)
	drawn.Drawing[0] = 1
	require.Contains(t, m.send(owner, &drawn).Log, "where the world lives already")
	drawn.Drawing[0], drawn.Drawing[4], drawn.Drawing[300] = 0, 7, 7
	m.must(owner, &drawn)
	drawing := mining.Drawn(drawn.Drawing)
	next := m.world(id).World.Round
	require.Equal(t, uint32(128), next.Side)
	require.Equal(t, w.Generations*81, next.Target)
	require.Greater(t, m.held()-2_000_000, fee)
	good, bad := m.answers(id, account(rival))
	stale := &mining.MsgSolveWorld{Solver: account(rival).String(), Id: id, Revision: 2, Target: round.Target, Nonce: bad}
	require.Contains(t, m.send(rival, stale).Log, "nobody is asking")
	if bad != 1<<63 {
		held := m.held()
		false_ := &mining.MsgSolveWorld{Solver: account(rival).String(), Id: id, Revision: 2, Target: next.Target, Nonce: bad}
		require.Contains(t, m.send(rival, false_).Log, "nobody is asking", "an answer to another drawing costs nothing")
		false_.Drawn = drawing
		m.must(rival, false_)
		require.Equal(t, held-50_000, m.held())
		require.NotNil(t, m.world(id).World.Round)
		require.Contains(t, m.send(rival, false_).Log, "behind this world", "with less than the least, the rival tops up first")
		m.must(rival, &mining.MsgJoinWorld{Player: account(rival).String(), Id: id, Stake: "50000"})
	}
	// An answer belongs to who found it: the solver cannot hand in the rival's as their own and be sure of it.
	m.must(rival, &mining.MsgSolveWorld{Solver: account(rival).String(), Id: id, Revision: 2, Target: next.Target, Nonce: good, Drawn: drawing})
	require.Equal(t, uint32(2), m.world(id).World.Revision)
	require.Equal(t, drawn.Drawing, m.world(id).Revisions[1].Drawing, "the drawing is part of its history")

	// The Assembly changes the numbers within bounds. Then the third board.
	rules := mining.DefaultRules()
	rules.Times = 2
	own := &mining.MsgSetRules{Authority: account(owner).String(), Rules: rules}
	require.Contains(t, m.send(owner, own).Log, "only the Assembly")
	own.Authority = m.assembly.Authority
	own.Rules.Times = 1
	require.Error(t, m.decide(own))
	own.Rules.Times = 2
	require.NoError(t, m.decide(own))
	m.must(owner, open)
	third := m.world(id).World.Round
	require.Equal(t, uint32(256), third.Side)
	good, _ = m.answers(id, account(solver))
	used := m.must(solver, &mining.MsgSolveWorld{Solver: account(solver).String(), Id: id, Revision: 3, Target: third.Target, Nonce: good}).GasUsed
	require.Less(t, used, int64(third.ReplayGas()), "what dukatd world mine asks for is enough")

	// Its whole life can be watched again from what the chain keeps, and a changed history is not shown.
	got = m.world(id)
	played := w.Match.Boards()
	first := played[len(played)-1]
	var known mining.Known
	grown, err := got.World.Growths(t.Context(), "dukat-workshop-test", first, got.Revisions, 50, 1, 4, &known)
	require.NoError(t, err)
	require.Len(t, grown, 3)
	for i, g := range grown {
		require.Equal(t, 64<<i, g.Side)
		require.Len(t, g.Boards, len(g.Generations))
		require.LessOrEqual(t, len(g.Boards), 51)
		require.Zero(t, g.Generations[0])
		require.False(t, g.Own)
		require.NotZero(t, mining.Living(g.Solvers[0]), "the solver's squares have a colour of their own")
		require.Equal(t, got.Revisions[i].Generations, g.Generations[len(g.Generations)-1])
	}
	require.Equal(t, got.Board, grown[2].Boards[len(grown[2].Boards)-1])
	for i := range got.Board {
		end := len(grown[2].Boards) - 1
		require.Zero(t, grown[2].Pip[end][i]&grown[2].Solvers[end][i], "a cell has one owner")
		require.Zero(t, (grown[2].Pip[end][i]|grown[2].Solvers[end][i])&^got.Board[i], "and is alive")
	}
	_, err = got.World.Growths(t.Context(), "another-chain", first, got.Revisions, 50, 1, 4, &mining.Known{})
	require.Error(t, err)
	_, err = got.World.Growths(t.Context(), "dukat-workshop-test", first, got.Revisions[:2], 50, 1, 4, &known)
	require.Error(t, err)

	// The Assembly can ban a solver, and nobody else can. A banned one cannot put a stake behind a world.
	ban := &mining.MsgBanSolver{Authority: account(owner).String(), Solver: account(owner).String(), Banned: true}
	require.Contains(t, m.send(owner, ban).Log, "only the Assembly")
	ban.Authority = m.assembly.Authority
	require.NoError(t, m.decide(ban))
	require.Contains(t, m.send(owner, &mining.MsgJoinWorld{Player: account(owner).String(), Id: id, Stake: "1000000"}).Log, "banned")
	ban.Banned = false
	require.NoError(t, m.decide(ban))
	m.must(owner, &mining.MsgJoinWorld{Player: account(owner).String(), Id: id, Stake: "1000000"})

	// Everyone takes their stake from behind the world. It waits seven days, and then nothing is left behind.
	had := map[string]int64{}
	held := m.held()
	for _, p := range []*secp256k1.PrivKey{solver, rival, owner} {
		m.must(p, &mining.MsgLeaveWorld{Player: account(p).String(), Id: id})
		require.Contains(t, m.send(p, &mining.MsgLeaveWorld{Player: account(p).String(), Id: id}).Log, "has not joined")
		had[account(p).String()] = m.balance(account(p))
	}
	require.Equal(t, held, m.held(), "the stakes wait")
	require.Zero(t, m.world(id).World.Players)
	var standing mining.QuerySolverResponse
	asked, err := (&mining.QuerySolverRequest{Address: account(solver).String()}).Marshal()
	require.NoError(t, err)
	answer, err := m.Query(context.Background(), &abci.RequestQuery{Path: "/pip.mining.v1.Query/Solver", Data: asked})
	require.NoError(t, err)
	require.NoError(t, standing.Unmarshal(answer.Value))
	require.Len(t, standing.Leaving, 1)
	require.Equal(t, "1000000", standing.Leaving[0].Amount)
	m.block(mining.LeaveWait-time.Hour, nil)
	require.Equal(t, held, m.held(), "not before seven days")
	m.block(time.Hour, nil)
	require.Zero(t, m.held())
	require.Equal(t, had[account(solver).String()]+1_000_000, m.balance(account(solver)))
	m.must(owner, give)
	require.Equal(t, account(rival).String(), m.world(id).World.Owner)
	require.Contains(t, m.send(owner, give).Log, "only the world's owner")
}

func TestAFinishedGameBecomesAnNFTOnce(t *testing.T) {
	data, err := exec.Command("node", "../../../scripts/world-chain.mjs", "--fixtures").Output()
	require.NoError(t, err, "Node.js makes the synthetic worlds")
	var games []json.RawMessage
	require.NoError(t, json.Unmarshal(data, &games))
	m := miners{newChain(t, 1, nil), t}
	who := m.operators[0]
	mint := func(i int) *mining.MsgMintWorld {
		return &mining.MsgMintWorld{Owner: account(who).String(), World: string(games[i])}
	}
	m.must(who, mint(0))
	var first struct {
		ID          string
		Generations uint64
	}
	require.NoError(t, json.Unmarshal(games[0], &first))
	w := m.world(first.ID)
	require.Equal(t, first.Generations, w.World.Generations)
	require.Nil(t, w.World.Match)
	require.Contains(t, m.send(who, mint(0)).Log, "duplicate")
	require.Contains(t, m.send(who, mint(1)).Log, "begins with a 32 by 32 game")
	forged := mint(0)
	forged.World = strings.Replace(forged.World, `"color":1`, `"color":2`, 1)
	require.NotZero(t, m.send(who, forged).Code)
}

const unknown = ^uint64(0) // an answer that has to be found first

// search looks for a number that solves a world's round, with FIND_ANSWERS=1, and writes it down.
func (m miners) search(id, who string) uint64 {
	m.t.Helper()
	require.NotEmpty(m.t, os.Getenv("FIND_ANSWERS"), "an answer is missing")
	w := m.world(id)
	var tries atomic.Uint64
	nonce, err := w.World.Puzzle("dukat-workshop-test", who, w.Board).Search(m.t.Context(), runtime.NumCPU(), &tries)
	require.NoError(m.t, err)
	m.t.Logf("the answer for %d by %d is %d, one of %d tries", w.World.Round.Side, w.World.Round.Side, nonce, tries.Load())
	return nonce
}

// grownWorld grows a world once for each answer. Its squares follow the transactions, which are the same in every run, so its answers can be found once and written
// down: the search takes minutes on the wide boards. FIND_ANSWERS=1 looks for them again after a change to the rules.
func grownWorld(t *testing.T, answers ...uint64) (m miners, owner *secp256k1.PrivKey, id string, first []byte) {
	data, err := exec.Command("node", "../../../scripts/world-chain.mjs", "--fixtures").Output()
	require.NoError(t, err, "Node.js makes the synthetic worlds")
	var games []json.RawMessage
	require.NoError(t, json.Unmarshal(data, &games))
	owner = secp256k1.GenPrivKeyFromSecret([]byte("an owner of worlds"))
	m = miners{newChain(t, 1, func(state map[string]json.RawMessage, a *App) { give(account(owner), 100)(state, a) }), t}
	me := account(owner).String()
	m.must(owner, &mining.MsgMintWorld{Owner: me, World: string(games[0])})
	var game struct {
		ID, End string
	}
	require.NoError(t, json.Unmarshal(games[0], &game))
	first = []byte(game.End)
	for i := range first {
		first[i] -= '0'
	}
	m.must(owner, &mining.MsgJoinWorld{Player: me, Id: game.ID, Stake: "1000000"})
	fees := []string{"613", "7380", "148217", "740295", "1012925", "1704985"}
	for i, nonce := range answers {
		before := m.world(game.ID)
		m.must(owner, &mining.MsgOpenWorld{Owner: me, Id: game.ID, MaxFee: "20000000"})
		round := m.rolled(game.ID).World.Round
		if nonce == unknown {
			nonce = m.search(game.ID, me)
		}
		var res mining.MsgSolveWorldResponse
		tx := m.must(owner, &mining.MsgSolveWorld{Solver: me, Id: game.ID, Revision: round.Revision, Target: round.Target, Nonce: nonce})
		var all sdk.TxMsgData
		require.NoError(t, all.Unmarshal(tx.Data))
		require.NoError(t, res.Unmarshal(all.MsgResponses[0].Value))
		require.True(t, res.Accepted, "answer %d. If the rules have changed, make it unknown and run this test with FIND_ANSWERS=1 -v", i+1)
		require.Less(t, tx.GasUsed, int64(round.ReplayGas()))
		require.Equal(t, fees[i], round.Fee, "the fee follows what the validators play")
		require.Equal(t, uint32(64<<i), round.Side)

		after := m.world(game.ID).World
		if i < 3 {
			require.Equal(t, before.World.Generations*9, after.Generations)
			continue
		}
		if i > 3 { // found. Now the chain plays the wide board
			require.True(t, after.Round.Playing())
			require.Equal(t, before.World.Side, after.Side)
			if round.Side > 1024 { // one block is enough for a smaller one
				require.Contains(t, m.send(owner, &mining.MsgCloseWorld{Owner: me, Id: game.ID}).Log, "playing this board")
			}
			for range 18 {
				m.block(5*time.Second, nil)
			}
			after = m.world(game.ID).World
			require.Equal(t, round.Side, after.Side)
			require.Equal(t, before.World.Generations+round.Play, after.Generations)
			continue
		}
		require.Equal(t, before.World.Generations+round.Target, after.Generations, "from here on the generations come on top")
	}
	return m, owner, game.ID, first
}

func TestAWorldOf512Lives(t *testing.T) {
	m, owner, id, first := grownWorld(t, 2, 1, 1515, 1227)
	carriesOnTheWidestBoard(t, m, owner, id, first)
}

func TestAWorldGetsWiderThan512(t *testing.T) {
	m, owner, id, first := grownWorld(t, 2, 1, 1515, 1227, 2607, 23040)
	got := m.world(id)
	require.EqualValues(t, 2048, got.World.Side)
	require.EqualValues(t, 6, got.World.Revision)
	require.Len(t, got.Board, 512*512/8, "what the next answer is played on")

	// Its life can be watched up to 512 by 512, and the wide boards as a picture.
	grown, err := got.World.Growths(t.Context(), "dukat-workshop-test", first, got.Revisions, 40, 1, 9, &mining.Known{})
	require.NoError(t, err)
	require.Len(t, grown, 4)
	got.Revisions[5].Side = 4096
	_, err = got.World.Growths(t.Context(), "dukat-workshop-test", first, got.Revisions, 40, 1, 9, &mining.Known{})
	require.Error(t, err, "the history says how wide it became")

	// What every validator has played gives room for payments.
	p := &post{miners: m, owner: owner, ids: []string{id}}
	require.Greater(t, p.carries(id).Carrier.Room, uint64(2_000))
	require.Zero(t, got.World.Walked)
}

// carriesOnTheWidestBoard uses up everything that was checked in a world of 512 by 512, one payment for each generation.
func carriesOnTheWidestBoard(t *testing.T, m miners, owner *secp256k1.PrivKey, id string, first []byte) {
	p := &post{miners: m, owner: owner, ids: []string{id}}
	c := p.carries(id).Carrier
	require.EqualValues(t, 4, c.Level, "a size, not the number of rounds")
	var all uint64
	for _, r := range m.world(id).Revisions {
		all += r.Generations
	}
	require.Greater(t, c.Room, all)

	const some = 400
	out := make([]banktypes.Output, some)
	for i := range out {
		out[i] = banktypes.NewOutput(account(m.operators[0]), sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, 1)))
	}
	pay := banktypes.NewMsgMultiSend(banktypes.NewInput(account(owner), sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, some))), out)
	key, slowest := owner, time.Duration(0)
	for blocks := 0; !p.carries(id).Carrier.Settled && m.world(id).World.Walked < 3*2048; blocks++ {
		require.Less(t, blocks, 400)
		who := m.Accounts.GetAccount(m.ctx(), account(key))
		tx, err := simtestutil.GenSignedMockTx(rand.New(rand.NewSource(1)), m.TxConfig(), []sdk.Msg{pay}, sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, 120_000)),
			20_000_000, "dukat-workshop-test", []uint64{who.GetAccountNumber()}, []uint64{who.GetSequence()}, key)
		require.NoError(t, err)
		data, err := m.TxConfig().TxEncoder()(tx)
		require.NoError(t, err)
		began := time.Now()
		res := m.block(5*time.Second, nil, data).TxResults[0]
		slowest = max(slowest, time.Since(began))
		require.Zero(t, res.Code, res.Log)
	}
	p.books()
	got, now := m.world(id), p.carries(id)
	t.Logf("carried %d payments, moved on by %d generations, settled %v, slowest block %s", now.Carrier.Carried, got.World.Walked, now.Carrier.Settled, slowest)
	require.EqualValues(t, 4, now.Carrier.Level)
	require.Greater(t, now.Carrier.Carried, all)
	require.EqualValues(t, 50, now.Share)
	require.NotZero(t, now.NextRoom, "it can always grow again")
	if now.Carrier.Settled {
		for range 10 { // the blocks before were full enough to make gas dearer
			m.block(5*time.Second, nil)
		}
		m.must(owner, banktypes.NewMsgSend(account(owner), account(m.operators[0]), sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, 1))))
		require.NotZero(t, p.carries(id).Waiting, "and fees wait for that")
	}
	// The replay of its last growth ends where the board is now.
	grown, err := got.World.Growths(t.Context(), "dukat-workshop-test", first, got.Revisions, 40, 4, 4, &mining.Known{})
	require.NoError(t, err)
	require.Equal(t, got.Board, grown[0].Boards[len(grown[0].Boards)-1])
}
