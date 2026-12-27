package app

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
	slashingtypes "github.com/cosmos/cosmos-sdk/x/slashing/types"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// doorOf is a made-up node of a validator.
func doorOf(who *secp256k1.PrivKey) string {
	return hex.EncodeToString(account(who)) + "@100.64.0.7:26656"
}

func offer(who *secp256k1.PrivKey, helper string, jobs ...string) *dukat.MsgOfferJobs {
	msg := &dukat.MsgOfferJobs{Sender: account(who).String(), Jobs: jobs, Helper: helper}
	if slices.ContainsFunc(jobs, dukat.HasDoor) {
		msg.Door = doorOf(who)
	}
	return msg
}

func (c *chain) workers() map[string]dukat.Worker {
	c.t.Helper()
	var got dukat.QueryJobsResponse
	c.query("Jobs", &dukat.QueryJobsRequest{}, &got)
	all := map[string]dukat.Worker{}
	for _, w := range got.Workers {
		all[w.Operator] = w
	}
	return all
}

// duties says what each of the first validators does today, in their order.
func (c *chain) duties() []string {
	c.t.Helper()
	var all []string
	for _, k := range c.operators {
		all = append(all, c.workers()[operator(k)].Duty)
	}
	return all
}

func count(all []string, one string) (n int) {
	for _, x := range all {
		if x == one {
			n++
		}
	}
	return n
}

func TestTheNetworkSharesOutTheJobs(t *testing.T) {
	c := newChain(t, 5, nil)
	stranger := secp256k1.GenPrivKey()
	ok := func(who *secp256k1.PrivKey, msg sdk.Msg) {
		t.Helper()
		res := c.send(who, msg)
		require.Zero(t, res.Code, res.Log)
	}
	first := c.operators[0]
	require.ErrorContains(t, c.decide(offer(stranger, "", "answer")), "only a validator's operator")
	require.Contains(t, c.send(first, offer(first, "", "mine")).Log, "the jobs are")
	require.Contains(t, c.send(first, offer(first, "", "answer", "answer")).Log, "each job once")
	require.Contains(t, c.send(first, offer(first, "somebody", "answer")).Log, "helper")
	report := func(who, of *secp256k1.PrivKey, answer, characters, worlds uint32) *dukat.MsgReportWaiting {
		return &dukat.MsgReportWaiting{Sender: account(who).String(), Operator: operator(of), Answer: answer, Characters: characters, Worlds: worlds}
	}
	require.Contains(t, c.send(first, report(first, first, 1, 1, 1)).Log, "offers no jobs")

	for _, k := range c.operators {
		ok(k, offer(k, "", "answer", "characters", "worlds"))
	}
	require.Equal(t, 5, count(c.duties(), ""), "the sharing waits for the next day")
	c.block(24*time.Hour, nil)
	day := c.duties()
	require.Equal(t, []int{2, 2, 1}, []int{count(day, "answer"), count(day, "characters"), count(day, "worlds")}, "a quiet day spreads them evenly")
	c.block(time.Hour, nil)
	require.Equal(t, day, c.duties(), "the jobs stay for the day")

	require.Contains(t, c.send(first, report(first, c.operators[1], 1, 1, 1)).Log, "only the operator or its helper")
	// Requests to the game's characters wait longest.
	for _, k := range c.operators {
		ok(k, report(k, k, 10, 1000, 10))
	}
	c.block(24*time.Hour, nil)
	day = c.duties()
	require.Equal(t, []int{1, 3, 1}, []int{count(day, "answer"), count(day, "characters"), count(day, "worlds")}, "no job is left alone, and the rest goes where the wait is")

	// One of those who play characters now invents an enormous wait, and the middle report is what counts.
	liar := -1
	for i, k := range c.operators {
		if liar < 0 && day[i] == "characters" {
			liar = i
			ok(k, report(k, k, 0, 1<<31, 0))
		} else {
			ok(k, report(k, k, 0, 0, 0))
		}
	}
	c.block(24*time.Hour, nil)
	require.Equal(t, 2, count(c.duties(), "characters"), "one lie among several changes nothing")
	// Yesterday's reports are not today's: without new ones it is a quiet day again.
	c.block(24*time.Hour, nil)
	require.Equal(t, 2, count(c.duties(), "answer"))

	// Everyone picks its jobs, and taking one back ends it at once.
	ok(first, offer(first, "", "worlds"))
	c.block(24*time.Hour, nil)
	require.Equal(t, "worlds", c.duties()[0])
	ok(first, offer(first, ""))
	require.Equal(t, "", c.duties()[0])
	c.block(24*time.Hour, nil)
	require.Equal(t, "", c.duties()[0])
}

func TestEveryJobEarnsAShareOfThePool(t *testing.T) {
	c := newChain(t, 5, nil)
	for _, k := range c.operators {
		require.Zero(t, c.send(k, offer(k, "", "answer", "worlds")).Code)
	}
	report := func(k *secp256k1.PrivKey, waited uint32) {
		t.Helper()
		res := c.send(k, &dukat.MsgReportWaiting{Sender: account(k).String(), Operator: operator(k), Answer: waited})
		require.Zero(t, res.Code, res.Log)
	}
	// Everybody answers the day's question alike, whichever job it is.
	answer := func(who ...*secp256k1.PrivKey) {
		t.Helper()
		c.hour(1)
		say := func(k *secp256k1.PrivKey) map[string]string {
			return map[string]string{c.workers()[operator(k)].Duty: "abcd"}
		}
		for _, k := range who {
			require.Empty(t, c.seal(k, say(k)))
		}
		c.hour(13)
		for _, k := range who {
			require.Empty(t, c.open(k, say(k)))
		}
	}
	pool := func() (balance string) {
		var got dukat.QueryTrainingResponse
		c.query("Training", &dukat.QueryTrainingRequest{}, &got)
		return got.Balance
	}
	c.block(24*time.Hour, nil)
	answer(c.operators...)
	for _, k := range c.operators {
		report(k, 0)
	}
	c.block(24*time.Hour, nil)
	require.Equal(t, []string{"", "", "", "", ""}, c.earned(), "an empty pool pays nobody")

	fund := &dukat.MsgFundPool{Sender: account(c.operators[0]).String(), Pool: "training", Amount: "50000000"}
	require.Zero(t, c.send(c.operators[0], fund).Code)
	require.NoError(t, c.decide(&dukat.MsgPostTask{Authority: c.assembly.Authority, Id: "kept", Reward: "10000000", SpecHash: strings.Repeat("a1", 32),
		Auditor: account(c.operators[0]).String(), TrainersNeeded: 2}))
	answer(c.operators...)
	// Four report, and a long wait earns no more than a short one. The fifth is silent.
	for i, k := range c.operators[:4] {
		report(k, uint32(i*1_000_000))
	}
	var had []int64
	for _, k := range c.operators {
		had = append(had, c.balance(account(k)))
	}
	c.block(24*time.Hour, nil)
	require.Equal(t, []string{"18265", "18265", "18265", "18265", ""}, c.earned(), "two thirds of a 365th of the 40 dukáty that no task was promised")
	require.Equal(t, "49926940", pool())
	for i, k := range c.operators[:4] {
		require.Equal(t, had[i]+18_265, c.balance(account(k)))
	}
	c.block(time.Hour, nil)
	c.block(24*time.Hour, nil)
	require.Equal(t, "49926940", pool(), "a day without reports pays nobody")

	// Offering something else keeps what was earned, and whoever offers nothing any more earns nothing.
	first := c.operators[0]
	answer(first)
	report(first, 0)
	require.Zero(t, c.send(first, offer(first, "")).Code)
	c.block(24*time.Hour, nil)
	require.Equal(t, "49926940", pool())
	require.Equal(t, "18265", c.earned()[0])
}

func TestAnAwayValidatorGetsNoJob(t *testing.T) {
	c := newChain(t, 5, func(state map[string]json.RawMessage, a *App) {
		var g slashingtypes.GenesisState
		a.Codec().MustUnmarshalJSON(state[slashingtypes.ModuleName], &g)
		require.EqualValues(t, signedWindow, g.Params.SignedBlocksWindow)
		g.Params.SignedBlocksWindow = 100 // the real one takes a minute here
		state[slashingtypes.ModuleName] = a.Codec().MustMarshalJSON(&g)
	})
	for _, k := range c.operators {
		require.Zero(t, c.send(k, offer(k, "", "answer")).Code)
	}
	v, err := c.Staking.GetValidator(c.ctx(), sdk.ValAddress(account(c.operators[4])))
	require.NoError(t, err)
	signer, err := v.GetConsAddr()
	require.NoError(t, err)
	c.away = signer
	for range 200 {
		c.block(time.Second, nil)
		if v, err = c.Staking.GetValidator(c.ctx(), sdk.ValAddress(account(c.operators[4]))); v.Jailed {
			break
		}
	}
	require.NoError(t, err)
	require.True(t, v.Jailed)
	c.block(24*time.Hour, nil)
	require.Equal(t, []string{"answer", "answer", "answer", "answer", ""}, c.duties())
}

func TestALearningPhaseCallsItsTrainers(t *testing.T) {
	c := newChain(t, 4, nil)
	c.assembly.IsMember = func(context.Context, sdk.AccAddress) (bool, error) { return true, nil }
	require.Zero(t, c.send(c.operators[0], &dukat.MsgFundPool{Sender: account(c.operators[0]).String(), Pool: "training", Amount: "9000000"}).Code)
	for _, k := range c.operators {
		require.Zero(t, c.send(k, offer(k, "", "train", "answer")).Code)
	}
	good, auditor := strings.Repeat("a1", 32), c.operators[3]
	task := func(id string, trainers uint32) {
		require.NoError(t, c.decide(&dukat.MsgPostTask{Authority: c.assembly.Authority, Id: id, Reward: "1000000", SpecHash: good,
			Auditor: account(auditor).String(), TrainersNeeded: trainers}))
	}
	task("one", 2)
	c.block(24*time.Hour, nil)
	day := c.duties()
	require.Equal(t, 2, count(day, "train"))
	require.Equal(t, "answer", day[3], "the auditor does not train")
	c.block(24*time.Hour, nil)
	require.Equal(t, day, c.duties(), "whoever began goes on")
	for i, k := range c.operators {
		if w := c.workers()[operator(k)]; day[i] == "train" {
			require.Equal(t, "one", w.Task)
			require.Equal(t, uint32(2), w.Trained)
			require.Zero(t, c.send(k, &dukat.MsgSubmitWork{Trainer: account(k).String(), Id: "one", Seal: dukat.Seal("one", account(k), good)}).Code)
		}
	}
	c.block(24*time.Hour, nil)
	require.Equal(t, 4, count(c.duties(), "answer"), "the task has its results")

	// The next task takes the one who has not trained yet, and never the last one who answers for Pip.
	task("two", 9)
	require.Zero(t, c.send(auditor, offer(auditor, "")).Code)
	c.block(24*time.Hour, nil)
	now := c.duties()
	require.Equal(t, 2, count(now, "train"))
	require.Equal(t, 1, count(now, "answer"))
	for i := range 3 {
		if day[i] == "answer" {
			require.Equal(t, "train", now[i])
		}
	}
}

func TestAHelperReportsForFree(t *testing.T) {
	d, _ := quickDAO(t)
	keeper, helper := d.operators[0], secp256k1.GenPrivKey()
	report := func(who *secp256k1.PrivKey) *dukat.MsgReportWaiting {
		return &dukat.MsgReportWaiting{Sender: account(who).String(), Operator: operator(keeper), Answer: 7}
	}
	require.Nil(t, d.Accounts.GetAccount(d.ctx(), account(helper)))
	d.ok(d.send(keeper, offer(keeper, account(helper).String(), "answer")))
	treasury := d.balance(assemblyAddress())
	d.ok(d.free(helper, 1_000_000, 1_100, report(helper)))
	require.Equal(t, treasury-1_100, d.balance(assemblyAddress()))
	require.Zero(t, d.balance(account(helper)), "a helper holds nothing")
	require.Equal(t, uint32(7), d.workers()[operator(keeper)].Answer)
	// It may do nothing else for free, and nobody else reports.
	require.NotZero(t, d.free(helper, 1_000_000, 1_100, offer(helper, "", "answer")).Code)
	require.NotZero(t, d.free(helper, 1_000_000, 1_100, report(helper), report(helper)).Code)
	require.NotZero(t, d.free(d.ana, 1_000_000, 1_100, report(d.ana)).Code)
}
