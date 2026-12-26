package mining

import (
	"testing"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"
)

func TestChanceComesFromTheTransactionAndTheNextBlock(t *testing.T) {
	k, ctx, _ := wideWorld(t)
	player := sdk.AccAddress(make([]byte, 20))
	begin := func(tx, block, next string) uint32 {
		require.NoError(t, k.keep(ctx, player, &LanternGame{Height: 1, Color: 1, Next: nextChance}))
		require.NoError(t, k.wait(ctx.WithTxBytes([]byte(tx)).WithHeaderHash([]byte(block)), gameWaits, player))
		require.NoError(t, k.rollChance(ctx.WithHeaderHash([]byte(next))))
		g, err := k.openGame(ctx, player)
		require.NoError(t, err)
		require.Equal(t, nextDraw, g.Next)
		require.Less(t, g.World, uint32(lanternWorlds))
		return g.World
	}
	one := begin("a", "x", "y")
	require.Equal(t, one, begin("a", "x", "y"), "every validator finds the same")
	require.NotEqual(t, one, begin("b", "x", "y"), "the transaction counts")
	require.NotEqual(t, one, begin("a", "x", "z"), "and the next block, which nobody knows yet")

	g, err := k.openGame(ctx, player)
	require.NoError(t, err)
	require.NoError(t, k.rollChance(ctx.WithHeaderHash([]byte("later"))))
	again, err := k.openGame(ctx, player)
	require.NoError(t, err)
	require.Equal(t, g, again, "chance is rolled once")
}

func TestAWorldKeepsTheChanceOfItsGrowth(t *testing.T) {
	k, ctx, w := wideWorld(t)
	ask := func(tx string) []byte {
		r := nextWide(w)
		require.NoError(t, k.chanceFor(ctx.WithTxBytes([]byte(tx)), w.Id, &r))
		w.Round = &r
		require.NoError(t, k.save(ctx, key(worldPrefix, w.Id), &w))
		require.NoError(t, k.rollChance(ctx.WithHeaderHash([]byte("after "+tx))))
		now, err := k.world(ctx, w.Id)
		require.NoError(t, err)
		return now.Round.Chance
	}
	first := ask("a")
	require.Len(t, first, 16)
	require.Equal(t, first, ask("b"), "closing the round and asking again brings no better one")
	w.Revision++
	require.NotEqual(t, first, ask("c"), "the next growth has its own")

	board, err := k.test(ctx, w)
	require.NoError(t, err)
	p := w.Puzzle("dukat-workshop-test", "dukat1someone", board)
	p.Beep, p.Drawing, p.Chance = true, onField([][2]int{{40, 8}, {10, 45}, {50, 50}}, pipShapes[2]), nil
	pip, beep := p.answers(7)
	p.Chance = first
	pip2, beep2 := p.answers(7)
	require.NotEqual(t, pip, pip2)
	require.NotEqual(t, beep, beep2)
}

func TestSidesOfABoardArePacked(t *testing.T) {
	board := []byte{0, 2, pipCell, beepCell, 0, 0, 2, 0}
	require.Equal(t, board, unpackSides(packSides(board), 2))
}

// How long each move takes the validators, for drawGas, decideGas and runGas.
func BenchmarkMoves(b *testing.B) {
	board := make([]byte, firstLantern*firstLantern)
	for step := range lanternBoards {
		now := boardOf(12345, step, 1, BeepsWay{Squares: mostBeeps}, board)
		drawn := []int(nil)
		if step == 0 {
			drawn = cellsOf(lanternStart(12345), 1)
		}
		for i := range now.board {
			if len(drawn) < now.ink && now.board[i] == 0 && !now.closed[i] && i*7919%5 == 0 && step > 0 {
				drawn = append(drawn, i)
			}
		}
		if err := now.lay(packSquares(drawn), 0); err != nil {
			b.Fatal(err)
		}
		time := func(name string, do func(*lanternBoard)) {
			b.Run(string(rune('1'+step))+name, func(b *testing.B) {
				for b.Loop() {
					one := *now
					do(&one)
				}
			})
			do(now)
		}
		time("load", func(b *lanternBoard) { boardOf(12345, step, 1, BeepsWay{}, b.board) })
		time("pip", func(b *lanternBoard) { b.decide(pipCell, 0, 7) })
		time("beep", func(b *lanternBoard) { b.decide(beepCell, 0, 7) })
		time("run", func(b *lanternBoard) { b.run(0, nil) })
		time("pipadds", func(b *lanternBoard) { b.decide(pipCell, 1, 9) })
		time("beepadds", func(b *lanternBoard) { b.decide(beepCell, 1, 9) })
		time("run2", func(b *lanternBoard) { b.run(1, nil) })
		board = now.grown()
	}
}
