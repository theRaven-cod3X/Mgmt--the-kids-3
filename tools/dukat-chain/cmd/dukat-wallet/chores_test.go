package main

import (
	"context"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"
)

func TestTheAppDoesTheJobsOfItsOwnValidatorOnly(t *testing.T) {
	c := &chores{program: program{dir: t.TempDir(), node: "tcp://127.0.0.1:1"}}
	helper, err := makeHelper(c.helperDir(), sdk.ValAddress(someone()).String())
	require.NoError(t, err)
	c.say(true, "Pip does not run")
	mine := func(helper string, jobs ...string) *jobsNow {
		return c.tell(&jobsNow{Mine: &jobMine{Jobs: jobs, helper: helper}})
	}
	require.Equal(t, "Pip does not run", mine(helper, "beep").Snag)
	c.say(false, "Sealed the answer of the day")
	now := mine(helper, "beep")
	require.True(t, now.Self)
	require.Empty(t, now.Snag)
	require.False(t, mine(helper).Self, "no job, no work")
	require.False(t, mine("dukat1another", "beep").Self, "another computer does them")
	require.False(t, c.tell(&jobsNow{}).Self)

	// Where "dukat-wallet work" runs already, the app leaves the work to it.
	lock, err := alone(filepath.Join(c.helperDir(), "working"))
	require.NoError(t, err)
	require.ErrorContains(t, c.work(context.Background(), c.say), "does the jobs already")
	require.NoError(t, lock.Close())
	ctx, stop := context.WithTimeout(context.Background(), 300*time.Millisecond)
	defer stop()
	began := time.Now()
	c.whileOpen(ctx)()
	require.Less(t, time.Since(began), 5*time.Second, "it ends with the app")
	require.NotEmpty(t, mine(helper, "beep").Snag, "no node runs here")
}
