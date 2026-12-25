package main

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	abci "github.com/cometbft/cometbft/abci/types"
	coretypes "github.com/cometbft/cometbft/rpc/core/types"
	cmttypes "github.com/cometbft/cometbft/types"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// oldNode stands in for a node. Block 1 has the first time in the list.
type oldNode struct {
	times  []int64
	events map[int64]*coretypes.ResultBlockResults
	lost   int64 // blocks up to this one are gone
}

func (o oldNode) Header(_ context.Context, h *int64) (*coretypes.ResultHeader, error) {
	if *h <= o.lost {
		return nil, errors.New("gone")
	}
	return &coretypes.ResultHeader{Header: &cmttypes.Header{Time: time.Unix(o.times[*h-1], 0)}}, nil
}

func (o oldNode) BlockResults(_ context.Context, h *int64) (*coretypes.ResultBlockResults, error) {
	if res := o.events[*h]; res != nil {
		return res, nil
	}
	return &coretypes.ResultBlockResults{}, nil
}

func emitted(kind string, pairs ...string) abci.Event {
	e := abci.Event{Type: kind}
	for i := 0; i < len(pairs); i += 2 {
		e.Attributes = append(e.Attributes, abci.EventAttribute{Key: pairs[i], Value: pairs[i+1]})
	}
	return e
}

func TestTheNewsCountsOnlyWhatHappenedThatDay(t *testing.T) {
	const day = int64(20_000)
	at := func(d, s int64) int64 { return d*dukat.Day + s }
	trip, vote := emitted("trip", "player", "someone"), func(who string) abci.Event {
		return emitted("wasm", "_contract_address", who, "action", "vote")
	}
	node := oldNode{
		times: []int64{at(day-1, 5), at(day-1, 9), at(day, 0), at(day, 7), at(day+1, 0), at(day+1, 3)},
		events: map[int64]*coretypes.ResultBlockResults{
			2: {TxsResults: []*abci.ExecTxResult{{Events: []abci.Event{trip}}}}, // the day before
			3: {FinalizeBlockEvents: []abci.Event{emitted("match_settled")},
				TxsResults: []*abci.ExecTxResult{{Events: []abci.Event{trip, emitted("message", "action", "/pip.realm.v1.MsgBuild")}}, {Code: 5, Events: []abci.Event{trip}}}},
			4: {TxsResults: []*abci.ExecTxResult{{Events: []abci.Event{vote("assembly"), vote("another"), trip}}}},
			5: {TxsResults: []*abci.ExecTxResult{{Events: []abci.Event{trip}}}}, // the day after
		},
	}
	got, err := dayOf(t.Context(), node, "assembly", day, 6)
	require.NoError(t, err)
	require.Equal(t, &news{Day: day, Blocks: 2, Counts: []int64{1, 0, 2, 1, 0, 1, 0}}, got)

	quiet, err := dayOf(t.Context(), node, "", day-5, 6) // before the chain began
	require.NoError(t, err)
	require.Zero(t, quiet.Blocks)
	_, err = dayOf(t.Context(), node, "", day+1, 6)
	require.ErrorContains(t, err, "not over")
	node.lost = 4
	_, err = dayOf(t.Context(), node, "", day, 6)
	require.ErrorContains(t, err, "no longer has block")
}

func TestTheStorytellerSaysOnlyApprovedSentences(t *testing.T) {
	for _, one := range append([]string{"quiet", "blocks"}, func() (names []string) {
		for _, h := range happenings {
			names = append(names, h.name)
		}
		return names
	}()...) {
		for _, language := range []string{"en", "sk", "cs"} {
			lines := piece{one, 7}.lines(language)
			require.Len(t, lines, len(voices), "%s %s", one, language)
			for _, line := range lines {
				require.NotContains(t, line, "{")
				require.Equal(t, one != "quiet", strings.Contains(line, "7"), line)
			}
		}
	}
	quiet := &news{Day: 3, Blocks: 12, Counts: make([]int64, len(happenings))}
	require.Equal(t, []piece{{"quiet", 0}, {"blocks", 12}}, quiet.pieces())
	require.Equal(t, []string{"Pip as the cat: Dnes sa nič nestalo. Niet za čo.", "Pip: Bloky od posledných správ: 12."}, quiet.told(quiet.facts()+"bc", "sk"))
	for _, wrong := range []string{"", quiet.facts(), quiet.facts() + "b", quiet.facts() + "bd", strings.Repeat("0", 64) + "bc"} {
		require.Nil(t, quiet.told(wrong, "en"), wrong)
	}
	busy := &news{Day: 3, Blocks: 12, Counts: []int64{1, 2, 3, 4, 5, 6, 7}}
	told := busy.pieces()
	require.Len(t, told, mostPiece+1)
	require.Equal(t, piece{"blocks", 12}, told[mostPiece])
	require.Equal(t, told, busy.pieces())
	other := *busy
	other.Counts = []int64{1, 2, 3, 4, 5, 6, 8}
	require.NotEqual(t, busy.facts(), other.facts())
}
