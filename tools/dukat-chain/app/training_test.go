package app

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

func TestTrainingWorkIsPaidOnlyWhenTrainersAgree(t *testing.T) {
	const pocket = 10
	people := make([]*secp256k1.PrivKey, 6)
	for i := range people {
		people[i] = secp256k1.GenPrivKey()
	}
	ana, ben, cid, eve, auditor, stranger := people[0], people[1], people[2], people[3], people[4], people[5]
	c := newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		for _, p := range people {
			give(account(p), pocket)(state, a)
		}
	})
	good, bad := strings.Repeat("a1", 32), strings.Repeat("b2", 32)
	task := func(id string, reward string, trainers uint32) *dukat.MsgPostTask {
		return &dukat.MsgPostTask{Authority: c.assembly.Authority, Id: id, Reward: reward, SpecHash: good,
			Auditor: account(auditor).String(), TrainersNeeded: trainers}
	}
	submit := func(who *secp256k1.PrivKey, id, seal string) string {
		return c.send(who, &dukat.MsgSubmitWork{Trainer: account(who).String(), Id: id, Seal: seal}).Log
	}
	accept := func(who *secp256k1.PrivKey, id, result string) string {
		return c.send(who, &dukat.MsgAcceptWork{Auditor: account(who).String(), Id: id, ResultHash: result}).Log
	}
	pool := func() (balance, promised string) {
		var got dukat.QueryTrainingResponse
		c.query("Training", &dukat.QueryTrainingRequest{}, &got)
		return got.Balance, got.Promised
	}

	require.ErrorContains(t, c.decide(task("faq-1", "1000000", 2)), "cannot pay this task", "the pool starts empty")
	fund := &dukat.MsgFundPool{Sender: account(c.operators[0]).String(), Pool: "training", Amount: "2000001"}
	res := c.send(c.operators[0], fund)
	require.Zero(t, res.Code, res.Log)
	fund.Pool = "treasury"
	require.Contains(t, c.send(c.operators[0], fund).Log, "the pools are")

	own := task("faq-1", "1000000", 2)
	own.Authority = account(ana).String()
	require.Contains(t, c.send(ana, own).Log, "only the Assembly decides this")
	require.ErrorContains(t, c.decide(task("faq 1", "1000000", 2)), "a task's name")
	require.ErrorContains(t, c.decide(task("faq-1", "-5", 2)), "above nothing")
	require.ErrorContains(t, c.decide(task("faq-1", "1000000", 1)), "independent trainers")
	require.NoError(t, c.decide(task("faq-1", "1000001", 2)))
	require.ErrorContains(t, c.decide(task("faq-1", "1000000", 2)), "taken")
	require.ErrorContains(t, c.decide(task("faq-2", "1000001", 2)), "cannot pay this task", "a promise is kept aside")
	require.NoError(t, c.decide(task("faq", "1000000", 2)))

	seal := func(who *secp256k1.PrivKey, id, result string) string { return dukat.Seal(id, account(who), result) }
	require.Contains(t, submit(ana, "faq-1", seal(ana, "faq-1", good)), "no member list yet")
	c.assembly.IsMember = func(_ context.Context, who sdk.AccAddress) (bool, error) { return !who.Equals(account(stranger)), nil }
	require.Contains(t, submit(stranger, "faq-1", seal(stranger, "faq-1", good)), "trainers are members")
	require.Contains(t, submit(auditor, "faq-1", seal(auditor, "faq-1", good)), "auditor cannot also train")
	require.Contains(t, submit(ana, "nothing", good), "no such task")
	require.Contains(t, submit(ana, "faq-1", "good"), "SHA-256")
	require.Empty(t, submit(ana, "faq-1", seal(ana, "faq-1", good)))
	require.Contains(t, submit(ana, "faq-1", seal(ana, "faq-1", good)), "hands in once")
	// Eve copies what Ana handed in. It holds Ana's address, so it pays Eve nothing.
	require.Empty(t, submit(eve, "faq-1", seal(ana, "faq-1", good)))
	require.Empty(t, submit(cid, "faq-1", seal(cid, "faq-1", bad)))

	require.Contains(t, accept(ana, "faq-1", good), "only the task's auditor")
	require.Contains(t, accept(auditor, "faq-1", good), "not enough independent trainers")
	require.Empty(t, submit(ben, "faq-1", seal(ben, "faq-1", good)))
	before := map[*secp256k1.PrivKey]int64{}
	for _, p := range people {
		before[p] = c.balance(account(p))
	}
	require.Empty(t, accept(auditor, "faq-1", good))
	for _, p := range []*secp256k1.PrivKey{ana, ben} {
		require.Equal(t, before[p]+500_000, c.balance(account(p)))
	}
	for _, p := range []*secp256k1.PrivKey{cid, eve, stranger} {
		require.Equal(t, before[p], c.balance(account(p)))
	}
	balance, promised := pool()
	require.Equal(t, "1000001", balance, "the odd micro-dukát stays in the pool")
	require.Equal(t, "1000000", promised)
	require.Contains(t, accept(auditor, "faq-1", good), "closed")
	var got dukat.QueryTaskResponse
	c.query("Task", &dukat.QueryTaskRequest{Id: "faq-1"}, &got)
	require.True(t, got.Task.Closed)
	require.Equal(t, good, got.Task.ResultHash)
	require.Equal(t, uint32(4), got.Task.Submissions)

	// A task whose name begins another's sees none of its results. The Assembly may cancel it.
	require.Contains(t, accept(auditor, "faq", good), "not enough independent trainers")
	require.NoError(t, c.decide(&dukat.MsgCancelTask{Authority: c.assembly.Authority, Id: "faq"}))
	_, promised = pool()
	require.Equal(t, "0", promised)
	require.Contains(t, submit(ana, "faq", seal(ana, "faq", good)), "closed")
	require.Equal(t, int64(1_000_001), c.balance(authtypes.NewModuleAddress(dukat.ContributorsName)))
}
