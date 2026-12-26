package mining

import (
	"testing"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"
)

func TestTheChainChoosesTheWorldOfAGame(t *testing.T) {
	k, ctx, w := wideWorld(t)
	s := server{k}
	player := sdk.AccAddress(make([]byte, 20))
	begin := func(tx, block string) uint32 {
		got, err := s.OpenLanterns(ctx.WithTxBytes([]byte(tx)).WithHeaderHash([]byte(block)), &MsgOpenLanterns{Player: player.String()})
		require.NoError(t, err)
		require.Less(t, got.World, uint32(lanternWorlds))
		return got.World
	}
	one := begin("a", "x")
	require.Equal(t, one, begin("a", "x"), "every validator finds the same")
	require.NotEqual(t, one, begin("b", "x"), "the transaction counts")
	last := begin("a", "y")
	require.NotEqual(t, one, last, "and its block, which the sender does not know")

	open, err := s.LanternGame(ctx, &QueryLanternGameRequest{Player: player.String()})
	require.NoError(t, err)
	require.Equal(t, LanternGame{World: last, Height: ctx.BlockHeight(), Beep: open.Game.Beep}, open.Game, "the newest takes the place of the others")
	_, err = k.begun(ctx, player, one)
	require.Error(t, err)
	way, err := k.begun(ctx, player, last)
	require.NoError(t, err)
	require.Equal(t, open.Game.Beep, way)
	_, err = k.begun(ctx, player, last)
	require.Error(t, err, "each is handed in once")

	r := nextWide(w)
	w.Round = &r
	board, err := k.test(ctx, w)
	require.NoError(t, err)
	p := w.Puzzle("dukat-workshop-test", "dukat1someone", board)
	p.Beep, p.Drawing = true, onField([][2]int{{40, 8}, {10, 45}, {50, 50}}, pipShapes[2])
	pip, beep := p.answers(7)
	p.Chance = rolled(ctx, w.Id)
	pip2, beep2 := p.answers(7)
	require.NotEqual(t, pip, pip2)
	require.NotEqual(t, beep, beep2)
}
