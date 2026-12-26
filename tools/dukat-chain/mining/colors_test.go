package mining

import (
	"bytes"
	"math/rand"
	"testing"

	"github.com/stretchr/testify/require"
)

func threeSides(seed int64, n int) [3][]byte {
	roll, cells := rand.New(rand.NewSource(seed)), [3][]byte{}
	for i := range cells {
		cells[i] = make([]byte, n*n/8)
	}
	for i := range n * n {
		if roll.Intn(3) > 0 {
			continue
		}
		cells[0][i/8] |= 1 << (i % 8)
		if whose := roll.Intn(3); whose > 0 {
			cells[whose][i/8] |= 1 << (i % 8)
		}
	}
	return cells
}

func TestColoursAreWrittenDownAndRead(t *testing.T) {
	was := threeSides(1, 64)
	tints := tint(was[0], was[1], was[2])
	require.Len(t, tints, (Living(was[0])+3)/4)
	pip, beep, err := untint(was[0], tints)
	require.NoError(t, err)
	require.Equal(t, was, [3][]byte{was[0], pip, beep})
	_, _, err = untint(was[0], tints[1:])
	require.Error(t, err)
}

// A world from a lantern game keeps its colours while it grows: over a node's restart, and with the same living squares
// as one that has none.
func TestAWideBoardKeepsItsColours(t *testing.T) {
	grown := func(tinted, restarts bool) (Keeper, colored) {
		k, ctx, w := wideWorld(t)
		if tinted {
			sides := threeSides(2, testSide)
			board, err := k.test(ctx, w)
			require.NoError(t, err)
			for i := range board {
				sides[1][i] &= board[i]
				sides[2][i] &= board[i]
			}
			sides[0] = board
			require.NoError(t, k.keepColours(ctx, w.Id, sides))
			w.Lanterns = &Lanterns{Color: 1}
		}
		for side := 1024; side <= 2048; side *= 2 {
			w = solved(t, k, ctx, w, uint64(side*3/4))
			w.Round.Drawing = nil // what Beep adds to a drawing would change life
			require.NoError(t, k.save(ctx, key(worldPrefix, w.Id), &w))
			for w.Round != nil {
				ctx = ctx.WithBlockHeight(ctx.BlockHeight() + 1)
				if restarts {
					k.player = &player{}
				}
				require.NoError(t, k.playOn(ctx))
				var err error
				w, err = k.world(ctx, w.Id)
				require.NoError(t, err)
			}
			require.EqualValues(t, side, w.Side)
		}
		b, err := k.openColours(ctx, w, w.Width())
		require.NoError(t, err)
		if tinted {
			seen, err := server{k}.Picture(ctx, &QueryPictureRequest{Id: w.Id})
			require.NoError(t, err)
			require.NotZero(t, bytes.Compare(seen.Pip, make([]byte, len(seen.Pip))))
			require.NotZero(t, bytes.Compare(seen.Beep, make([]byte, len(seen.Beep))))
			require.Equal(t, [3]uint64{uint64(Living(b.all.bytes())), uint64(Living(b.pip.bytes())), uint64(Living(b.solver.bytes()))}, [3]uint64{seen.Living, seen.Pips, seen.Beeps})
			land, err := server{k}.Piece(ctx, &QueryPieceRequest{Id: w.Id, X: 5, Y: 1})
			require.NoError(t, err)
			require.Equal(t, b.pip.cut(pieceSide, 5*pieceSide, pieceSide), land.Pip)
			require.Equal(t, b.solver.cut(pieceSide, 5*pieceSide, pieceSide), land.Beep)
			gone, err := k.store.OpenKVStore(ctx).Get(key(tintPrefix, w.Id))
			require.NoError(t, err)
			require.Nil(t, gone, "the colours of the last board make room")
		}
		return k, b
	}
	_, plain := grown(false, false)
	_, once := grown(true, false)
	_, again := grown(true, true)
	require.Nil(t, plain.pip)
	require.Equal(t, plain.all.hash(), once.all.hash(), "colours change nothing about life")
	require.Equal(t, once.packed(2048), again.packed(2048))
	sides := once.packed(2048)
	pips, beeps := Living(sides[1]), Living(sides[2])
	mine := Living(sides[0]) - pips - beeps
	t.Log("the player, Pip, Beep:", mine, pips, beeps)
	require.Greater(t, mine, pips)
	require.InDelta(t, 1, float64(mine+pips)/float64(beeps), 0.4, "Beep has about as many as the two together")
}

func TestDrawnByHandHasItsOwnColours(t *testing.T) {
	p := puzzle(5, 100)
	p.Side, p.Beep, p.Drawing = 1024, true, onField([][2]int{{40, 8}, {10, 45}, {50, 50}}, pipShapes[2])
	window := threeSides(3, testSide)
	p.Board = window[0]
	b := newColored(1024)
	b.lay(window, testSide, 0, 0)
	bare := newBoard(1024)
	bare.lay(window[0], testSide, 0, 0)
	p.plantColours(b, 512, 9, window)
	require.Equal(t, p.plant(bare, 512, 9).hash(), b.all.hash())
	pip, beep := p.answers(9)
	for i := range handSide * handSide {
		x, y := 512-handOld+i%handSide, 512-handOld+i/handSide
		at, bit := y*b.all.w+x/64, uint64(1)<<(x%64)
		switch {
		case cells(p.Drawing).on(i):
			require.Zero(t, (b.pip.cells[at]|b.solver.cells[at])&bit)
		case cells(pip).on(i):
			require.NotZero(t, b.pip.cells[at]&bit)
		case cells(beep).on(i):
			require.NotZero(t, b.solver.cells[at]&bit)
		}
	}
	for i := range b.all.cells {
		require.Zero(t, b.pip.cells[i]&b.solver.cells[i])
		require.Zero(t, (b.pip.cells[i]|b.solver.cells[i])&^b.all.cells[i])
	}
}

// A round on a wide board is played on 512 by 512 squares of it. New ground must not lie there for one side alone.
func TestNewGroundIsSharedOutWhereverARoundIsPlayed(t *testing.T) {
	p := puzzle(6, 100)
	p.Side, p.Beep = 2048, true
	window := threeSides(3, testSide)
	p.Board = window[0]
	b := newColored(2048)
	for i := range 4 {
		b.lay(window, testSide, i%2*testSide, i/2*testSide)
	}
	p.plantColours(b, 1024, 9, window)
	for y := range 7 {
		for x := range 7 {
			if x < 4 && y < 4 && x+y < 6 { // most of it is the world so far
				continue
			}
			left, top := x*pieceSide, y*pieceSide
			all, pips, beeps := Living(b.all.cut(roundSide, left, top)), Living(b.pip.cut(roundSide, left, top)), Living(b.solver.cut(roundSide, left, top))
			require.InDelta(t, 0.5, float64(beeps)/float64(all), 0.2, "%d %d", x, y)
			require.NotZero(t, pips, "%d %d", x, y)
		}
	}
}
