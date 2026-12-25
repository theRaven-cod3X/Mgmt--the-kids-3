package main

import (
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

func TestANewVersionIsTheProposalForExactlyThisProgram(t *testing.T) {
	a, b := strings.Repeat("a", 64), strings.Repeat("b", 64)
	about := func(id uint64, state, program string) proposalView {
		return proposalView{ID: id, State: state, Actions: []json.RawMessage{json.RawMessage(`{"upgrade":{"name":"next","program":"` + program + `"}}`)}}
	}
	all := []proposalView{about(1, "rejected", a), about(2, "voting", b), {ID: 3, State: "voting", Actions: []json.RawMessage{json.RawMessage(`{"spend":{}}`)}}}
	now, failed := ofVersion(all, "next", a)
	require.Nil(t, now)
	require.EqualValues(t, 1, failed.ID)
	now, failed = ofVersion(append(all, about(4, "gap", a)), "next", a)
	require.EqualValues(t, 4, now.ID)
	require.EqualValues(t, 1, failed.ID)
	now, _ = ofVersion(all, "other", b)
	require.Nil(t, now)
	more := about(5, "voting", a)
	more.Actions = append(more.Actions, json.RawMessage(`{"spend":{}}`))
	now, _ = ofVersion([]proposalView{more}, "next", a)
	require.Nil(t, now, "nobody votes unasked for something hidden beside a new version")
}

func TestTheScheduleOfANewVersion(t *testing.T) {
	zone := time.Local
	time.Local = time.UTC
	t.Cleanup(func() { time.Local = zone })
	start := uint64(time.Date(2099, 5, 1, 10, 0, 0, 0, time.UTC).Unix())
	at := func(minute uint64) uint64 { return start + minute*60 }
	p := &proposalView{ID: 7, Rounds: []round{{Opens: at(21), Closes: at(35), Yes: 9, No: 3}, {Opens: at(65), Closes: at(79)}}}
	for _, x := range []struct {
		state string
		round uint8
		says  string
		next  uint64
		later int
	}{
		{"deliberation", 0, "The first vote opens at 10:21 on 1 May", at(21), 3},
		{"voting", 1, "Vote 1 of 2 on proposal 7 is open until 10:35 on 1 May: 9 yes, 3 no", at(35), 2},
		{"gap", 0, "The second opens at 11:05 on 1 May", at(65), 2},
		{"voting", 2, "Vote 2 of 2", at(79), 0},
	} {
		p.State, p.Round = x.state, x.round
		says, next, later := schedule(p, 60, "the chain stops for the new program")
		require.Contains(t, says, x.says)
		require.Equal(t, x.next, next)
		require.Len(t, later, x.later)
		if x.later > 0 {
			require.Equal(t, "about 11:34 on 1 May  the chain stops for the new program", later[x.later-1])
		}
	}
	p.State, p.Wait = "queued", &waitingView{ReadyAt: at(93)}
	says, next, _ := schedule(p, 60, "the chain stops for the new program")
	require.Contains(t, says, "waits until 11:33 on 1 May")
	require.Equal(t, at(93), next)
}

func TestTheVoteThatFillsThePool(t *testing.T) {
	e, err := poolErrand("100")
	require.NoError(t, err)
	does, err := e.draft.actions()
	require.NoError(t, err)
	require.Len(t, does, 1)
	raw, err := json.Marshal(does[0])
	require.NoError(t, err)
	require.Equal(t, "Move 100 DUKT from the treasury to the pool for training work", inWords(raw))

	about := func(id uint64, state string, wait *waitingView, actions ...json.RawMessage) proposalView {
		return proposalView{ID: id, State: state, Wait: wait, Actions: actions}
	}
	other := json.RawMessage(strings.Replace(string(raw), "100000000", "200000000", 1))
	require.NotEqual(t, raw, other)
	now, failed := e.find([]proposalView{
		about(1, "queued", &waitingView{Done: true}, raw), // filled before, and may be again
		about(2, "rejected", nil, raw),
		about(3, "voting", nil, other),
		about(4, "voting", nil, raw, other),
	})
	require.Nil(t, now)
	require.EqualValues(t, 2, failed.ID)
	now, _ = e.find([]proposalView{about(5, "queued", &waitingView{}, raw)})
	require.EqualValues(t, 5, now.ID)

	for _, bad := range []string{"", "0", "-1", "a lot"} {
		_, err := poolErrand(bad)
		require.Error(t, err, bad)
	}
}
