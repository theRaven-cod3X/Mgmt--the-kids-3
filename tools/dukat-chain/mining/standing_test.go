package mining

import (
	"testing"
	"time"

	"cosmossdk.io/math"
	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/stretchr/testify/require"
)

// Three false answers in 30 days put a solver to rest for 30 days. An older one is forgotten.
func TestASolverRestsAfterThreeFalseAnswers(t *testing.T) {
	k, ctx, _ := wideWorld(t)
	solver, other := sdk.AccAddress("a solver's address!!"), sdk.AccAddress("another one's addres")
	later := func(d time.Duration) { ctx = ctx.WithBlockTime(ctx.BlockTime().Add(d)) }

	require.NoError(t, k.noteFalse(ctx, solver))
	later(29 * 24 * time.Hour)
	require.NoError(t, k.noteFalse(ctx, solver))
	later(2 * 24 * time.Hour) // the first is 31 days ago
	require.NoError(t, k.noteFalse(ctx, solver))
	require.NoError(t, k.maySolve(ctx, solver), "two in 30 days are not three")
	times, err := k.falseTimes(ctx, solver)
	require.NoError(t, err)
	require.Len(t, times, 2)

	later(time.Hour)
	require.NoError(t, k.noteFalse(ctx, solver))
	require.ErrorContains(t, k.maySolve(ctx, solver), "rests until")
	require.NoError(t, k.maySolve(ctx, other), "nobody else rests")
	until, err := k.pausedUntil(ctx, solver)
	require.NoError(t, err)
	require.Equal(t, ctx.BlockTime().Add(pauseDays).Unix(), until)
	later(pauseDays - time.Second)
	require.Error(t, k.maySolve(ctx, solver))
	later(time.Second)
	require.NoError(t, k.maySolve(ctx, solver), "after 30 days it may answer again")
	times, err = k.falseTimes(ctx, solver)
	require.NoError(t, err)
	require.Empty(t, times, "and the count has begun again")
}

// A stake that left a world is listed until its wait is over, by the moment it is free.
func TestAStakeWaitsAfterItsPlayerLeft(t *testing.T) {
	k, ctx, w := wideWorld(t)
	player := sdk.AccAddress("a solver's address!!")
	freeAt, err := k.leave(ctx, w.Id, player, math.NewInt(1_000_000))
	require.NoError(t, err)
	require.Equal(t, ctx.BlockTime().Add(LeaveWait).Unix(), freeAt)
	_, err = k.leave(ctx, w.Id, player, math.NewInt(500_000))
	require.NoError(t, err)
	_, mine, err := k.leaving(ctx, 0, player.String())
	require.NoError(t, err)
	require.Equal(t, []Leaving{{World: w.Id, Player: player.String(), Amount: "1500000", FreeAt: freeAt}}, mine)
	// A part of it goes behind the next world at once, and the rest waits on.
	used, err := k.restake(ctx, player, math.NewInt(1_200_000))
	require.NoError(t, err)
	require.Equal(t, "1200000", used.String())
	_, mine, err = k.leaving(ctx, 0, player.String())
	require.NoError(t, err)
	require.Equal(t, "300000", mine[0].Amount)
	used, err = k.restake(ctx, sdk.AccAddress("another one's addres"), math.NewInt(5))
	require.NoError(t, err)
	require.True(t, used.IsZero(), "nobody stakes another player's coins")
	_, due, err := k.leaving(ctx, freeAt-1, "")
	require.NoError(t, err)
	require.Empty(t, due)
	_, due, err = k.leaving(ctx, freeAt, "")
	require.NoError(t, err)
	require.Len(t, due, 1)
}
