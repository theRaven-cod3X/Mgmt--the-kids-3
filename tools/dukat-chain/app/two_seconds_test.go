package app

import (
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

// A running chain that takes the faster blocks gives a validator as much time to be away as before, and an old lie can be
// punished for as long.
func TestFasterBlocksCountMoreOfThem(t *testing.T) {
	c := newChain(t, 1, nil)
	asGenesis := func() {
		t.Helper()
		away, err := c.Slashing.GetParams(c.ctx())
		require.NoError(t, err)
		require.InDelta(t, 14, (time.Duration(away.SignedBlocksWindow) * BlockEvery).Hours(), 0.2)
		rules, err := c.Consensus.ParamsStore.Get(c.ctx())
		require.NoError(t, err)
		require.Equal(t, rules.Evidence.MaxAgeDuration, time.Duration(rules.Evidence.MaxAgeNumBlocks)*BlockEvery)
	}
	asGenesis()

	ctx := c.ctx()
	away, err := c.Slashing.GetParams(ctx)
	require.NoError(t, err)
	fraction := away.MinSignedPerWindow
	away.SignedBlocksWindow = 10_000
	require.NoError(t, c.Slashing.SetParams(ctx, away))
	rules, err := c.Consensus.ParamsStore.Get(ctx)
	require.NoError(t, err)
	most := rules.Block.MaxGas
	rules.Evidence.MaxAgeNumBlocks = int64(rules.Evidence.MaxAgeDuration / (5 * time.Second))
	require.NoError(t, c.Consensus.ParamsStore.Set(ctx, rules))
	require.NoError(t, countMoreBlocks(ctx, c.App))

	away, err = c.Slashing.GetParams(ctx)
	require.NoError(t, err)
	require.EqualValues(t, signedWindow, away.SignedBlocksWindow)
	require.Equal(t, fraction, away.MinSignedPerWindow)
	rules, err = c.Consensus.ParamsStore.Get(ctx)
	require.NoError(t, err)
	require.Equal(t, rules.Evidence.MaxAgeDuration, time.Duration(rules.Evidence.MaxAgeNumBlocks)*BlockEvery)
	require.Equal(t, most, rules.Block.MaxGas)
}
