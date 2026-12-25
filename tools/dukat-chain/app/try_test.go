package app

import (
	"context"
	"encoding/json"
	"strconv"
	"testing"
	"time"

	abci "github.com/cometbft/cometbft/abci/types"
	"github.com/stretchr/testify/require"
)

func (d *dao) try(t Trial) (*Tried, string) {
	d.t.Helper()
	data, err := json.Marshal(t)
	require.NoError(d.t, err)
	res, err := d.Query(context.Background(), &abci.RequestQuery{Path: TryPath, Data: data})
	require.NoError(d.t, err)
	if res.Code != 0 {
		return nil, res.Log
	}
	var out Tried
	require.NoError(d.t, json.Unmarshal(res.Value, &out))
	return &out, ""
}

func (d *dao) tryActions(kind string, actions ...object) *Tried {
	d.t.Helper()
	data, err := json.Marshal(actions)
	require.NoError(d.t, err)
	out, why := d.try(Trial{Kind: kind, Actions: data})
	require.Empty(d.t, why)
	return out
}

func changed(t *testing.T, out *Tried) map[string][2]string {
	t.Helper()
	require.True(t, out.Works, out.Why)
	all := map[string][2]string{}
	for _, c := range out.Changes {
		all[c.What] = [2]string{c.Before, c.After}
	}
	return all
}

func TestAProposalOnACopyOfTheChain(t *testing.T) {
	d := newDAO(t, 4)
	d.block(5*time.Second, nil)
	ana, outsider := account(d.ana), account(d.outsider)
	pay := object{"spend": object{"to": ana.String(), "amount": object{"denom": "udukat", "amount": "25000000"}}}
	had, treasury := d.balance(ana), d.balance(assemblyAddress())
	hash := d.LastCommitID().Hash

	// Not written yet: the actions alone.
	out := d.tryActions("ordinary", pay)
	require.Equal(t, map[string][2]string{
		"treasury":              {strconv.FormatInt(treasury, 10), strconv.FormatInt(treasury-25_000_000, 10)},
		"coins " + ana.String(): {strconv.FormatInt(had, 10), strconv.FormatInt(had+25_000_000, 10)},
	}, changed(t, out))
	require.Positive(t, out.Wait)

	// The proposal before the Assembly, by its number.
	d.ok(d.propose("ordinary", object{"update_members": object{"add": []string{outsider.String()}, "remove": []string{}}}))
	out, why := d.try(Trial{Proposal: 1})
	require.Empty(t, why)
	all := changed(t, out)
	require.Equal(t, [2]string{"3", "4"}, all["members members"])
	require.Contains(t, all, "member "+outsider.String()+" joined_at")

	// A rule, and nothing else.
	require.Equal(t, map[string][2]string{"members maturity_days": {"30", "40"}}, changed(t, d.tryActions("charter", object{"set_maturity": object{"days": 40}})))

	// A licence, with the promise that the chain itself keeps.
	granted := changed(t, d.tryActions("ordinary", object{"grant_licence": object{"operator": operator(d.ana), "until": start.AddDate(2, 0, 0).Unix()}}))
	require.Equal(t, strconv.FormatInt(start.AddDate(2, 0, 0).Unix(), 10), granted["licence "+operator(d.ana)][1])

	// What the contracts or the chain refuse, in their words.
	out = d.tryActions("ordinary", object{"spend": object{"to": ana.String(), "amount": object{"denom": "udukat", "amount": "999999999999999999"}}})
	require.False(t, out.Works)
	require.Contains(t, out.Why, "The treasury does not hold")
	require.Empty(t, out.Changes)
	out = d.tryActions("ordinary", object{"grant_licence": object{"operator": operator(d.outsider), "until": start.AddDate(2, 0, 0).Unix()}})
	require.False(t, out.Works)
	require.Contains(t, d.tryActions("ordinary", object{"no_such_action": object{}}).Why, "no_such_action")
	_, why = d.try(Trial{Proposal: 99})
	require.Contains(t, why, "no proposal 99")
	d.ok(d.propose("ordinary"))
	_, why = d.try(Trial{Proposal: 2})
	require.Contains(t, why, "a statement")

	// The chain itself has not moved.
	require.Equal(t, had, d.balance(ana))
	require.Equal(t, treasury, d.balance(assemblyAddress()))
	require.NotEqual(t, hash, d.LastCommitID().Hash) // only the two proposals moved it
	hash = d.LastCommitID().Hash
	d.tryActions("ordinary", pay)
	require.Equal(t, hash, d.LastCommitID().Hash)
	var queue []any
	require.NoError(t, d.read(d.ctx(), timelockCode, object{"list": object{}}, &queue))
	require.Empty(t, queue)
}

// What the copy foretells is what the chain then does.
func TestTheCopyTellsTheTruth(t *testing.T) {
	d := newDAO(t, 4)
	d.block(5*time.Second, nil)
	pay := object{"spend": object{"to": account(d.outsider).String(), "amount": object{"denom": "udukat", "amount": "7000000"}}}
	foretold := changed(t, d.tryActions("ordinary", pay))["coins "+account(d.outsider).String()]
	d.decideByVote(7*day, "ordinary", pay)
	before, err := strconv.ParseInt(foretold[0], 10, 64)
	require.NoError(t, err)
	after, err := strconv.ParseInt(foretold[1], 10, 64)
	require.NoError(t, err)
	require.EqualValues(t, 7_000_000, after-before)
	fees := before - (d.balance(account(d.outsider)) - 7_000_000) // for sending the carrying out, twice
	require.GreaterOrEqual(t, fees, int64(0))
	require.Less(t, fees, int64(1_000_000))
}
