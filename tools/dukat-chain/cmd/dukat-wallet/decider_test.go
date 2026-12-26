package main

import (
	"context"
	"errors"
	"testing"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

func TestADeciderHelpsOnlyGamesThatWait(t *testing.T) {
	anna, ben := mining.WaitingLantern{Player: "anna", Board: 2, Who: "pip"}, mining.WaitingLantern{Player: "ben", Board: 1, Half: 1, Who: "beep"}
	var list []mining.WaitingLantern
	jobs := []string{"answer"}
	refused := ""
	sent := map[string][]string{}
	d := &decider{who: "helper", say: t.Logf,
		waiting: func(context.Context) ([]mining.WaitingLantern, error) { return list, nil },
		jobs: func(context.Context) (*dukat.QueryJobsResponse, error) {
			return &dukat.QueryJobsResponse{Workers: []dukat.Worker{{Helper: "helper", Jobs: jobs}, {Helper: "other", Jobs: []string{"beep"}}}}, nil
		},
		send: func(_ context.Context, msgs []sdk.Msg) error {
			for _, m := range msgs {
				m := m.(*mining.MsgDecideLanterns)
				require.Equal(t, "helper", m.Sender)
				if m.Player == refused {
					return errors.New("not the next move")
				}
				sent[m.Player] = append(sent[m.Player], m.Who)
			}
			return nil
		}}
	step := func() error { t.Helper(); return d.step(context.Background()) }

	require.NoError(t, step(), "nobody waits")
	list = []mining.WaitingLantern{anna}
	require.NoError(t, step())
	require.NoError(t, step())
	require.Empty(t, sent, "this computer did not take the job")

	jobs, d.seen = []string{"answer", "beep"}, nil
	require.NoError(t, step())
	require.Empty(t, sent, "the player's own program comes first")
	list = []mining.WaitingLantern{anna, ben}
	require.NoError(t, step())
	require.Equal(t, map[string][]string{"anna": {"pip", "beep"}}, sent)

	refused = "anna"
	require.ErrorContains(t, step(), "not the next move")
	require.Equal(t, []string{"beep"}, sent["ben"], "one refusal does not stop the others")

	anna.Half, list = 1, []mining.WaitingLantern{{Player: "anna", Board: 2, Half: 1, Who: "pip"}}
	refused, sent = "", map[string][]string{}
	require.NoError(t, step())
	require.Empty(t, sent, "the next half has only begun to wait")
}
