package mining

import (
	"testing"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"
)

func TestBeepAdaptsToEachPlayer(t *testing.T) {
	k, ctx, _ := wideWorld(t)
	good, new := sdk.AccAddress(make([]byte, 20)), sdk.AccAddress([]byte("somebody else comes."))
	squares := func(who sdk.AccAddress) uint32 {
		w, err := k.beepsWay(ctx, who, 1, 0)
		require.NoError(t, err)
		return w.Squares
	}
	play := func(who sdk.AccAddress, won int) uint32 {
		w, err := k.beepsWay(ctx, who, 1, 0)
		require.NoError(t, err)
		require.NoError(t, k.adapts(ctx, who, w, won))
		return squares(who)
	}
	require.EqualValues(t, 8, squares(good))
	require.EqualValues(t, 8, play(good, 4), "a close game changes nothing")
	require.EqualValues(t, 9, play(good, 5))
	require.EqualValues(t, 10, play(good, 6))
	require.EqualValues(t, 10, play(good, 6), "and no more")
	require.EqualValues(t, 8, squares(new), "everybody has an own number")
	require.EqualValues(t, 7, play(new, 2))
	require.EqualValues(t, 6, play(new, 0))
	require.EqualValues(t, 6, play(new, 0))
	require.EqualValues(t, 7, play(new, 6))
	require.EqualValues(t, 8, play(new, 6))
}
