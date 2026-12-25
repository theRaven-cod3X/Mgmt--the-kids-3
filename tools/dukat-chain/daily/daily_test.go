package daily

import (
	"bytes"
	"crypto/sha256"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	cmtproto "github.com/cometbft/cometbft/proto/tendermint/types"

	"github.com/cosmos/cosmos-sdk/runtime"
	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	"github.com/cosmos/cosmos-sdk/testutil"
)

func TestADaysWorld(t *testing.T) {
	seed := sha256.Sum256([]byte("a day"))
	start := Start(seed[:])
	for color := byte(1); color <= 3; color++ {
		require.InDelta(t, 96, bytes.Count(start, []byte{color}), 40)
	}
	seen := 0
	board, settled := Play(seed[:], Generations, func(g int, b []byte) {
		require.Equal(t, seen, g)
		seen++
	})
	require.Equal(t, Generations+1, seen)
	half, _ := Play(seed[:], Generations/2, nil)
	require.NotEqual(t, start, half)
	again, same := Play(seed[:], Generations, nil)
	require.Equal(t, board, again)
	require.Equal(t, settled, same)
}

func TestEachDayBeginsOneWorldAndEndsTheOneBefore(t *testing.T) {
	key, transient := storetypes.NewKVStoreKey(StoreKey), storetypes.NewTransientStoreKey("t")
	base := testutil.DefaultContextWithDB(t, key, transient).Ctx.WithChainID("daily-test")
	k := NewKeeper(runtime.NewKVStoreService(key))
	block := func(height int64, at time.Time) {
		ctx := base.WithBlockHeader(cmtproto.Header{ChainID: "daily-test", Height: height, Time: at, AppHash: []byte{byte(height)}})
		require.NoError(t, k.BeginBlock(ctx))
	}
	_, err := server{k}.Day(base, &QueryDayRequest{})
	require.Error(t, err)

	noon := time.Date(2026, 12, 25, 12, 0, 0, 0, time.UTC)
	today := uint32(noon.Unix() / daySeconds)
	block(5, noon)
	block(6, noon.Add(11*time.Hour))
	one, err := server{k}.Day(base, &QueryDayRequest{})
	require.NoError(t, err)
	require.Equal(t, today, one.Day.Number)
	require.EqualValues(t, 5, one.Day.Height, "the second block of a day changes nothing")
	require.False(t, one.Day.Finished)

	// The chain stands still for a day, which then has no world.
	block(7, noon.Add(48*time.Hour))
	next, err := server{k}.Day(base, &QueryDayRequest{})
	require.NoError(t, err)
	require.Equal(t, today+2, next.Day.Number)
	require.Equal(t, today, next.First)
	require.NotEqual(t, one.Day.Seed, next.Day.Seed)
	_, err = server{k}.Day(base, &QueryDayRequest{Number: today + 1})
	require.Error(t, err)

	old, err := server{k}.Day(base, &QueryDayRequest{Number: today})
	require.NoError(t, err)
	require.True(t, old.Day.Finished)
	board, settled := Play(old.Day.Seed, Generations, nil)
	sum := sha256.Sum256(board)
	require.Equal(t, sum[:], old.Day.BoardHash)
	require.EqualValues(t, settled, old.Day.Settled)
	require.EqualValues(t, len(board)-bytes.Count(board, []byte{0}), old.Day.Red+old.Day.Green+old.Day.Blue)
}

// Every validator plays a whole day inside one block.
func BenchmarkADay(b *testing.B) {
	for b.Loop() {
		d := Day{Seed: []byte("a day")}
		d.finish()
	}
}
