package app

import (
	"context"
	"encoding/json"
	"fmt"
	"math/rand"
	"testing"
	"time"

	"cosmossdk.io/math"
	abci "github.com/cometbft/cometbft/abci/types"
	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	simtestutil "github.com/cosmos/cosmos-sdk/testutil/sims"
	sdk "github.com/cosmos/cosmos-sdk/types"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	"github.com/cosmos/cosmos-sdk/x/authz"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/envelope"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

// post is a chain with a payer, a receiver and owners of worlds.
type post struct {
	miners
	payer, shop, owner, solver *secp256k1.PrivKey
	ids                        []string
}

func newPost(t *testing.T) *post {
	p := &post{payer: secp256k1.GenPrivKey(), shop: secp256k1.GenPrivKey(), owner: secp256k1.GenPrivKey(), solver: secp256k1.GenPrivKey()}
	p.miners = miners{newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		give(account(p.payer), 100_000)(state, a)
		for _, who := range []*secp256k1.PrivKey{p.shop, p.owner, p.solver} {
			give(account(who), 50)(state, a)
		}
	}), t}
	return p
}

func (p *post) ask(path string, req, res interface {
	Marshal() ([]byte, error)
	Unmarshal([]byte) error
}) {
	p.t.Helper()
	data, err := req.Marshal()
	require.NoError(p.t, err)
	got, err := p.Query(context.Background(), &abci.RequestQuery{Path: "/pip.envelope.v1.Query/" + path, Data: data})
	require.NoError(p.t, err)
	require.Zero(p.t, got.Code, got.Log)
	require.NoError(p.t, res.Unmarshal(got.Value))
}

func (p *post) carries(id string) (res envelope.QueryWorldResponse) {
	p.t.Helper()
	p.ask("World", &envelope.QueryWorldRequest{Id: id}, &res)
	return res
}

func (p *post) totals() (res envelope.QueryTotalsResponse) {
	p.t.Helper()
	p.ask("Totals", &envelope.QueryTotalsRequest{}, &res)
	return res
}

// play makes a new world for the owner and lets the next block settle it.
func (p *post) play() string {
	p.t.Helper()
	small, big := game()
	res := p.must(p.owner, &mining.MsgPlayPip{Player: account(p.owner).String(), Small: small, Big: big, Color: 3, Guess: "lives"})
	var data sdk.TxMsgData
	require.NoError(p.t, data.Unmarshal(res.Data))
	var got mining.MsgPlayPipResponse
	require.NoError(p.t, got.Unmarshal(data.MsgResponses[0].Value))
	p.block(5*time.Second, nil)
	p.ids = append(p.ids, got.Id)
	return got.Id
}

func whole(text string) int64 {
	if text == "" {
		return 0
	}
	n, ok := math.NewIntFromString(text)
	if !ok {
		panic(text)
	}
	return n.Int64()
}

// books checks that the chain holds exactly what it owes to owners and to waiting payments.
func (p *post) books() {
	p.t.Helper()
	owed, waiting, credit := int64(0), uint64(0), int64(0)
	for _, id := range p.ids {
		c := p.carries(id).Carrier
		owed += whole(c.Earned) + whole(c.Deposit)
		credit += whole(c.PurseCredit)
		for _, l := range c.Line {
			owed += whole(l.Fees)
			waiting += l.Payments
		}
		w := p.world(id).World
		require.Equal(p.t, mining.Size(w.Revision), c.Level)
	}
	t := p.totals()
	require.Equal(p.t, owed, p.balance(authtypes.NewModuleAddress(envelope.ModuleName)), "every coin held belongs to someone")
	require.Equal(p.t, waiting, t.Totals.Waiting)
	require.LessOrEqual(p.t, credit, whole(t.Purse))
}

// pay sends n payments of the same amount, at most 100 in a block.
func (p *post) pay(n int, amount int64) []*abci.ExecTxResult {
	p.t.Helper()
	var all []*abci.ExecTxResult
	for n > 0 {
		who := p.Accounts.GetAccount(p.ctx(), account(p.payer))
		var txs [][]byte
		for i := range min(n, 100) {
			tx, err := simtestutil.GenSignedMockTx(rand.New(rand.NewSource(1)), p.TxConfig(),
				[]sdk.Msg{banktypes.NewMsgSend(account(p.payer), account(p.shop), sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, amount)))},
				sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, 5_000)), 200_000, "dukat-workshop-test",
				[]uint64{who.GetAccountNumber()}, []uint64{who.GetSequence() + uint64(i)}, p.payer)
			require.NoError(p.t, err)
			data, err := p.TxConfig().TxEncoder()(tx)
			require.NoError(p.t, err)
			txs = append(txs, data)
		}
		n -= len(txs)
		for _, r := range p.block(5*time.Second, nil, txs...).TxResults {
			require.Zero(p.t, r.Code, r.Log)
			all = append(all, r)
		}
	}
	p.books()
	return all
}

func how(r *abci.ExecTxResult) (world, how, fee string) {
	for _, e := range r.Events {
		if e.Type == "payment_carried" {
			for _, a := range e.Attributes {
				switch a.Key {
				case "world":
					world = a.Value
				case "how":
					how = a.Value
				case "fee":
					fee = a.Value
				}
			}
		}
	}
	return world, how, fee
}

// untilSettled uses worlds up until one of them has settled.
func (p *post) untilSettled(id string) {
	p.t.Helper()
	for range 200 {
		if p.carries(id).Carrier.Settled {
			return
		}
		p.pay(int(max(1, p.carries(id).Carrier.Room)), 1)
		p.block(5*time.Second, nil)
	}
	p.t.Fatal("this world lives very long")
}

func TestPaymentsWithoutAWorldGoToTheCommonOne(t *testing.T) {
	p := newPost(t)
	for i, c := range []struct{ amount, fee int64 }{{1, 100}, {10 * udukat, 100}, {10*udukat + 1, 200}, {100 * udukat, 200},
		{1000 * udukat, 400}, {1000*udukat + 1, 800}} {
		had, purse, supply := p.balance(account(p.shop)), whole(p.totals().Purse), p.supply()
		_, where, fee := how(p.pay(1, c.amount)[0])
		require.Equal(t, "common", where)
		require.Equal(t, fmt.Sprint(c.fee), fee)
		require.Equal(t, had+c.amount, p.balance(account(p.shop)), "the coins arrive whole")
		require.Equal(t, purse+c.fee/5, whole(p.totals().Purse), "a fifth is Pip's")
		require.Equal(t, supply-200-c.fee/2, p.supply(), "the base fee and the owner's half are burned")
		require.EqualValues(t, i+1, p.totals().Totals.Common)
	}
	// The purse takes no plain payments, and a fee that is too small is refused before it is paid.
	purse := authtypes.NewModuleAddress(envelope.PurseName)
	require.NotZero(t, p.send(p.payer, banktypes.NewMsgSend(account(p.payer), purse, sdk.NewCoins(coin(1)))).Code)
	had := p.balance(account(p.operators[0]))
	res := p.block(0, nil, p.payment(p.operators[0], 0, 200_000, 299))
	require.Contains(t, res.TxResults[0].Log, "carrying these payments costs 100udukat")
	require.Equal(t, had, p.balance(account(p.operators[0])))
}

func TestEveryKindOfPaymentIsCarried(t *testing.T) {
	p := newPost(t)
	id := p.play()
	before := p.carries(id).Carrier
	require.NotZero(t, before.Room)
	some := func(n int64) sdk.Coins { return sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, n)) }

	p.must(p.payer, banktypes.NewMsgMultiSend(banktypes.NewInput(account(p.payer), some(3)),
		[]banktypes.Output{banktypes.NewOutput(account(p.shop), some(1)), banktypes.NewOutput(account(p.owner), some(2))}))
	require.EqualValues(t, 2, p.carries(id).Carrier.Carried, "one for each receiver")

	later := p.now.Add(time.Hour)
	grant, err := authz.NewMsgGrant(account(p.payer), account(p.shop), banktypes.NewSendAuthorization(some(100), nil), &later)
	require.NoError(t, err)
	p.must(p.payer, grant)
	exec := authz.NewMsgExec(account(p.shop), []sdk.Msg{banktypes.NewMsgSend(account(p.payer), account(p.shop), some(5))})
	p.must(p.shop, &exec)
	require.EqualValues(t, 3, p.carries(id).Carrier.Carried, "one that somebody else was allowed to make")

	// Stakes, fees for worlds and the Assembly's coins are not payments.
	p.must(p.solver, &mining.MsgJoinWorld{Player: account(p.solver).String(), Id: id, Stake: "1000000"})
	p.must(p.solver, &mining.MsgLeaveWorld{Player: account(p.solver).String(), Id: id})
	p.must(p.payer, banktypes.NewMsgSend(account(p.payer), assemblyAddress(), some(5)))
	got := p.carries(id).Carrier
	require.EqualValues(t, 3, got.Carried)
	require.Equal(t, before.Room-3, got.Room)
	require.EqualValues(t, 3*20, whole(got.Earned), "a young world's owner has a fifth")
	p.books()

	// Only the owner collects, and once.
	collect := &envelope.MsgCollect{Owner: account(p.shop).String(), Id: id}
	require.Contains(t, p.send(p.shop, collect).Log, "only the world's owner")
	collect.Owner = account(p.owner).String()
	had := p.balance(account(p.owner))
	p.must(p.owner, collect)
	require.Equal(t, had-sendFee+60, p.balance(account(p.owner)))
	require.Contains(t, p.send(p.owner, collect).Log, "earned nothing")
	p.books()
}

// In one block a world can use up all that was checked. The fees after that wait one block for it to move on.
func TestAFeeWaitsForALivingWorldToMoveOn(t *testing.T) {
	p := newPost(t)
	id := p.play()
	room := p.carries(id).Carrier.Room
	where := map[string]int{}
	for _, r := range p.pay(int(room)+10, 5) {
		_, h, _ := how(r)
		where[h]++
	}
	require.Equal(t, map[string]int{"carried": int(room), "waits": 10}, where)
	_, h, _ := how(p.pay(1, 50*udukat)[0]) // too big for this board, whether it lives on or waits to grow
	p.block(5*time.Second, nil)
	c := p.carries(id)
	if c.Carrier.Settled {
		require.EqualValues(t, 11, c.Waiting)
		require.Equal(t, "waits", h)
	} else {
		require.Zero(t, c.Waiting)
		require.EqualValues(t, room+10, c.Carrier.Carried)
		require.Equal(t, "common", h)
	}
	p.books()
}

func TestWorldsTakeTurnsAndBigPaymentsNeedBigWorlds(t *testing.T) {
	var p *post
	var a, b string
	for p == nil || min(p.carries(a).Carrier.Room, p.carries(b).Carrier.Room) < 10 { // some games end early
		p = newPost(t)
		a, b = p.play(), p.play()
	}
	p.pay(10, 5)
	require.EqualValues(t, 5, p.carries(a).Carrier.Carried)
	require.EqualValues(t, 5, p.carries(b).Carrier.Carried)
	_, where, _ := how(p.pay(1, 50*udukat)[0])
	require.Equal(t, "common", where, "too much for a board of 32 by 32, and none of them may grow yet")
	// A settled world may still get the next size, so the fee waits for it. The coins do not.
	p.untilSettled(a)
	had := p.balance(account(p.shop))
	world, where, _ := how(p.pay(1, 50*udukat)[0])
	require.Equal(t, "waits", where)
	require.Equal(t, had+50*udukat, p.balance(account(p.shop)))
	require.EqualValues(t, 1, p.carries(world).Waiting)
	_, where, _ = how(p.pay(1, 500*udukat)[0])
	require.Equal(t, "common", where)
}

func TestAWorldGrowsByItselfWhenItsLineCoversTheCost(t *testing.T) {
	var p *post
	var id string
	var c envelope.QueryWorldResponse
	// Worlds live as long as they like. This wants one that has not brought Pip all that its growth costs.
	for c.Carrier.Carried < 24 || c.Carrier.Carried > 400 {
		p = newPost(t)
		id = p.play()
		rules := envelope.DefaultRules()
		rules.Pip = 1
		require.NoError(t, p.decide(&envelope.MsgSetRules{Authority: assemblyAddress().String(), Rules: rules}))
		p.untilSettled(id)
		c = p.carries(id)
	}
	me := account(p.owner).String()
	require.Equal(t, "off", c.Holds)
	require.Greater(t, c.Carrier.Carried, uint64(0))
	require.Equal(t, min(3*c.Carrier.Carried, c.NextRoom), c.MostWaiting)
	require.NotZero(t, whole(c.Carrier.PurseCredit))

	// Without a deposit the owner sees what is missing.
	require.Contains(t, p.send(p.shop, &envelope.MsgAutomate{Owner: account(p.shop).String(), Id: id, Deposit: "5"}).Log, "only the world's owner")
	require.NotZero(t, p.send(p.owner, &envelope.MsgAutomate{Owner: me, Id: id, Deposit: "-5"}).Code)
	p.must(p.owner, &envelope.MsgAutomate{Owner: me, Id: id, Deposit: "0"})
	require.Equal(t, "waiting", p.carries(id).Holds)
	for range 100 {
		if c = p.carries(id); c.Holds != "waiting" || c.Waiting == c.MostWaiting {
			break
		}
		p.pay(5, 5)
	}
	require.Equal(t, "deposit", c.Holds)
	require.GreaterOrEqual(t, whole(c.WaitingWorth), whole(c.NextCost))
	require.Nil(t, p.world(id).World.Round)

	// With one, the round opens at once. Pip's purse pays what this world has brought it.
	purse, credit := whole(p.totals().Purse), whole(c.Carrier.PurseCredit)
	p.must(p.owner, &envelope.MsgAutomate{Owner: me, Id: id, Deposit: "5000"})
	round := p.world(id).World.Round
	require.NotNil(t, round)
	require.Equal(t, min(credit, whole(c.NextCost)), whole(round.Helped))
	require.Equal(t, purse-whole(round.Helped), whole(p.totals().Purse))
	p.books()
	left := whole(p.carries(id).Carrier.Deposit)
	require.Equal(t, 5000-whole(round.Fee)+whole(round.Helped), left)

	// Closed again, everything is back where it came from.
	p.must(p.owner, &mining.MsgCloseWorld{Owner: me, Id: id})
	require.EqualValues(t, 5000, whole(p.carries(id).Carrier.Deposit))
	require.Equal(t, purse, whole(p.totals().Purse))
	require.Zero(t, p.held())
	p.books()
	p.pay(1, 5)
	round = p.world(id).World.Round
	require.NotNil(t, round, "the next payment asks again")

	// Pausing gives the unused deposit back. The round goes on.
	left, had := whole(p.carries(id).Carrier.Deposit), p.balance(account(p.owner))
	p.must(p.owner, &envelope.MsgPause{Owner: me, Id: id})
	require.Equal(t, had-sendFee+left, p.balance(account(p.owner)))
	require.NotNil(t, p.world(id).World.Round)
	require.Contains(t, p.send(p.owner, &envelope.MsgPause{Owner: me, Id: id}).Log, "does not grow by itself")

	// Its board stands still, and somebody solves it. Then everything that waited is carried.
	before := p.carries(id)
	good, _ := p.answers(id, account(p.solver))
	p.must(p.solver, &mining.MsgJoinWorld{Player: account(p.solver).String(), Id: id, Stake: "1000000"})
	supply := p.supply()
	p.must(p.solver, &mining.MsgSolveWorld{Solver: account(p.solver).String(), Id: id, Revision: 1, Target: round.Target, Nonce: good})
	after := p.carries(id)
	require.Zero(t, after.Waiting)
	require.EqualValues(t, 1, after.Carrier.Level)
	require.Equal(t, before.Carrier.Carried+before.Waiting, after.Carrier.Carried)
	require.Equal(t, round.Target-before.Waiting, after.Carrier.Room)
	require.Equal(t, whole(before.Carrier.Earned)+whole(before.WaitingWorth), whole(after.Carrier.Earned), "what the owner was shown")
	require.Less(t, p.supply(), supply)
	p.books()

	// It takes payments of the next size now. Whoever gives the world away takes what it earned.
	world, where, _ := how(p.pay(1, 50*udukat)[0])
	require.Equal(t, id, world)
	require.Equal(t, "carried", where)
	p.must(p.owner, &envelope.MsgAutomate{Owner: me, Id: id, Deposit: "700"})
	earned := whole(p.carries(id).Carrier.Earned)
	had = p.balance(account(p.owner))
	p.must(p.owner, &mining.MsgTransferWorld{Owner: me, Id: id, To: account(p.shop).String()})
	require.Equal(t, had-sendFee+earned+700, p.balance(account(p.owner)))
	got := p.carries(id).Carrier
	require.False(t, got.Automatic)
	require.Zero(t, whole(got.Earned)+whole(got.Deposit))
	p.pay(1, 5)
	require.NotZero(t, whole(p.carries(id).Carrier.Earned), "the new owner earns from here on")

	// Its history still replays, with the generations it went on between its answers.
	full := p.world(id)
	require.NotNil(t, full.World.Match)
	boards := full.World.Match.Boards()
	grown, err := full.World.Growths(t.Context(), "dukat-workshop-test", boards[len(boards)-1], full.Revisions, 50, 1, 1, &mining.Known{})
	require.NoError(t, err)
	require.Equal(t, full.Board, grown[0].Boards[len(grown[0].Boards)-1])
}

func TestTheOwnerGrowsByHandWithPipsHelp(t *testing.T) {
	p := newPost(t)
	id := p.play()
	me := account(p.owner).String()
	p.untilSettled(id)
	p.pay(3, 5)
	c := p.carries(id)
	had := p.balance(account(p.owner))
	p.must(p.owner, &mining.MsgOpenWorld{Owner: me, Id: id, MaxFee: "1000000"})
	require.Equal(t, had-sendFee-whole(c.NextCost)+whole(c.PursePays), p.balance(account(p.owner)))
	require.NotZero(t, whole(c.PursePays))
	p.pay(3, 5)
	require.EqualValues(t, 6, p.carries(id).Waiting, "fees may wait while it grows")
	had = p.balance(account(p.owner))
	p.must(p.owner, &mining.MsgCloseWorld{Owner: me, Id: id})
	require.Equal(t, had-sendFee+whole(c.NextCost)-whole(c.PursePays), p.balance(account(p.owner)))
	p.books()
}

func TestAFeeWaitsNoLongerThanItsDays(t *testing.T) {
	p := newPost(t)
	id := p.play()
	p.untilSettled(id)
	p.pay(4, 5)
	p.block(24*time.Hour, nil)
	p.pay(2, 5)
	require.EqualValues(t, 6, p.carries(id).Waiting)
	common, purse := p.totals().Totals.Common, whole(p.totals().Purse)
	p.block(30*24*time.Hour, nil)
	require.EqualValues(t, 2, p.carries(id).Waiting, "those of the first day are gone")
	require.Equal(t, common+4, p.totals().Totals.Common)
	require.Equal(t, purse+4*20, whole(p.totals().Purse))
	p.block(24*time.Hour, nil)
	require.Zero(t, p.carries(id).Waiting)
	p.books()
	// The line has a longest length.
	most := p.carries(id).MostWaiting
	var last string
	for _, r := range p.pay(int(most)+1, 5) {
		_, last, _ = how(r)
	}
	require.Equal(t, most, p.carries(id).Waiting)
	require.Equal(t, "common", last)
}

func TestOnlyTheAssemblyChangesTheCarryingRules(t *testing.T) {
	p := newPost(t)
	rules := envelope.DefaultRules()
	rules.Groups[0].Fee = "50"
	require.NotZero(t, p.send(p.owner, &envelope.MsgSetRules{Authority: account(p.owner).String(), Rules: rules}).Code)
	require.NoError(t, p.decide(&envelope.MsgSetRules{Authority: assemblyAddress().String(), Rules: rules}))
	_, _, fee := how(p.pay(1, 5)[0])
	require.Equal(t, "50", fee)
	for _, change := range []func(*envelope.Rules){
		func(r *envelope.Rules) { r.Validators = 31 }, func(r *envelope.Rules) { r.Groups[0].Fee = "100001" },
		func(r *envelope.Rules) { r.Groups[1].UpTo = "5" }, func(r *envelope.Rules) { r.Groups[3].UpTo = "5" },
		func(r *envelope.Rules) { r.Steps[0].From = 1 }, func(r *envelope.Rules) { r.WaitDays = 0 },
	} {
		bad := envelope.DefaultRules()
		change(&bad)
		require.Error(t, bad.Validate())
	}
	require.NoError(t, envelope.DefaultRules().Validate())
}
