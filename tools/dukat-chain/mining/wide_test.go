package mining

import (
	"context"
	"math/rand"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/runtime"
	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	"github.com/cosmos/cosmos-sdk/testutil"
	sdk "github.com/cosmos/cosmos-sdk/types"
)

type quiet struct{}

func (quiet) Record(context.Context, string, string) error       { return nil }
func (quiet) MayPlay(context.Context) error                      { return nil }
func (quiet) Grew(context.Context, string, string, uint64) error { return nil }
func (quiet) Began(context.Context, string, string) error        { return nil }

// ground is a chain with nothing but one world of 512 by 512.
func ground(t *testing.T) (Keeper, sdk.Context, World) {
	at := storetypes.NewKVStoreKey(StoreKey)
	ctx := testutil.DefaultContext(at, storetypes.NewTransientStoreKey("t")).WithChainID("dukat-workshop-test").WithBlockHeight(1).WithBlockTime(time.Unix(1_800_000_000, 0))
	k := NewKeeper(runtime.NewKVStoreService(at), nil, quiet{}, "")
	r := newRun(puzzle(5, 0).start(1))
	for range 300 {
		r.step()
	}
	w := World{Id: strings.Repeat("a", 64), Owner: "dukat1owner", Revision: 4, Generations: 18_000, Head: strings.Repeat("b", 64)}
	require.NoError(t, k.store.OpenKVStore(ctx).Set(key(boardPrefix, w.Id), r.now.bytes()))
	require.NoError(t, k.save(ctx, key(worldPrefix, w.Id), &w))
	return k, ctx, w
}

// solved puts a round as it stands after somebody's answer.
func solved(t *testing.T, k Keeper, ctx sdk.Context, w World, play uint64) World {
	r := nextWide(w)
	r.Solver, r.Nonce, r.Play = "dukat1someone", 7, play
	w.Round = &r
	require.NoError(t, k.save(ctx, key(worldPrefix, w.Id), &w))
	require.NoError(t, k.store.OpenKVStore(ctx).Set(playKey(ctx.BlockHeight(), w.Id), []byte{1}))
	return w
}

func plainly(t *testing.T, k Keeper, ctx sdk.Context, w World) *board {
	cells, err := k.test(ctx, w)
	require.NoError(t, err)
	b, err := k.open(ctx, w, int(w.Round.Side))
	require.NoError(t, err)
	left, top := 0, 0
	if w.Side > 0 {
		left, top = w.window()
	}
	b = w.puzzle("dukat-workshop-test", w.Round.Solver, cells).plant(b, w.Width(), left, top, w.Round.Nonce)
	next := newBoard(b.n)
	for range w.Round.Play {
		b.step(next)
		b, next = next, b
	}
	return b
}

func TestABoardGrowsToAPlanet(t *testing.T) {
	k, ctx, w := ground(t)
	for side := 1024; side <= planetSide; side *= 2 {
		play := uint64(40)
		if side == 4096 {
			play = 600 // three blocks
		}
		w = solved(t, k, ctx, w, play)
		require.EqualValues(t, side, w.Round.Side)
		var want *board
		if side <= 2048 {
			want = plainly(t, k, ctx, w)
		}
		before, err := k.open(ctx, w, w.Width())
		require.NoError(t, err)
		blocks := 0
		for w.Round != nil {
			blocks++
			require.Less(t, blocks, 10)
			ctx = ctx.WithBlockHeight(ctx.BlockHeight() + 1)
			if blocks == 2 { // this node has just been started again
				k.player = &player{}
			}
			require.NoError(t, k.BeginBlock(ctx))
			w, err = k.world(ctx, w.Id)
			require.NoError(t, err)
		}
		require.EqualValues(t, side, w.Width())
		b, err := k.open(ctx, w, side)
		require.NoError(t, err)
		all, err := k.revisions(ctx, w.Id)
		require.NoError(t, err)
		require.Equal(t, all[len(all)-1].BoardHash, b.hash())
		if want != nil {
			require.Equal(t, want.hash(), b.hash(), "as if one processor had played it cell by cell")
		}
		// Every land has life, the old ones too, and what the queries show is the same board.
		require.NotZero(t, Living(before.bytes()))
		lands := 0
		require.NoError(t, eachPiece(k.store.OpenKVStore(ctx), w.Id, func(int, int, []byte) { lands++ }))
		require.Greater(t, lands, side/pieceSide*side/pieceSide*9/10)
		x, y := uint32(side/pieceSide-1), uint32(side/pieceSide/2)
		one, err := k.Piece(ctx, w.Id, x, y)
		require.NoError(t, err)
		require.Equal(t, b.cut(pieceSide, int(x)*pieceSide, int(y)*pieceSide), one)
		_, err = k.Piece(ctx, w.Id, x+1, y)
		require.Error(t, err)
		shown, err := server{k}.Picture(ctx, &QueryPictureRequest{Id: w.Id})
		require.NoError(t, err)
		require.EqualValues(t, side, shown.Side)
		require.Len(t, shown.Points, pictureSide*pictureSide)
	}

	// A planet keeps its width. The next find is planted where its cells came from, and all the rest stays.
	w = solved(t, k, ctx, w, 1)
	require.EqualValues(t, planetSide, w.Round.Side)
	require.EqualValues(t, 30_000, w.Round.Target)
	left, top := w.window()
	before, err := k.open(ctx, w, planetSide)
	require.NoError(t, err)
	cells, err := k.test(ctx, w)
	require.NoError(t, err)
	require.Equal(t, before.cut(testSide, left*pieceSide, top*pieceSide), cells)
	after := w.puzzle("dukat-workshop-test", "dukat1someone", cells).plant(before, planetSide, left, top, 7)
	was, err := k.open(ctx, w, planetSide)
	require.NoError(t, err)
	changed := 0
	for y := range planetSide {
		for x := range planetSide / 64 {
			if was.cells[y*was.w+x] != after.cells[y*was.w+x] {
				changed++
				require.True(t, x/4 >= left && x/4 < left+2 && y/pieceSide >= top && y/pieceSide < top+2)
			}
		}
	}
	require.NotZero(t, changed)
}

func TestTheGroundMovesOnceADay(t *testing.T) {
	k, ctx, w := ground(t)
	w = solved(t, k, ctx, w, 10)
	block := func(later time.Duration) {
		t.Helper()
		ctx = ctx.WithBlockHeight(ctx.BlockHeight() + 1).WithBlockTime(ctx.BlockTime().Add(later))
		require.NoError(t, k.BeginBlock(ctx))
		var err error
		w, err = k.world(ctx, w.Id)
		require.NoError(t, err)
	}
	block(5 * time.Second)
	require.EqualValues(t, 1024, w.Side)
	was, err := k.open(ctx, w, 1024)
	require.NoError(t, err)
	block(5 * time.Second)
	require.Zero(t, w.Walked, "not on the day it grew")
	for day := uint64(1); day <= 3; day++ {
		block(24 * time.Hour)
		block(5 * time.Second)
		require.Equal(t, day*dayPlays, w.Walked)
	}
	r := newRun(was)
	for range 3 * dayPlays {
		r.step()
	}
	now, err := k.open(ctx, w, 1024)
	require.NoError(t, err)
	require.Equal(t, r.now.hash(), now.hash())

	// While its owner asks for an answer it stands still.
	round := nextWide(w)
	w.Round = &round
	require.NoError(t, k.save(ctx, key(worldPrefix, w.Id), &w))
	block(24 * time.Hour)
	require.Equal(t, uint64(3*dayPlays), w.Walked)
	require.False(t, w.Round.Playing())
}

func TestTheSearchGetsHarderWithEveryStep(t *testing.T) {
	w := World{Revision: 11, Owner: "dukat1owner", Generations: 60_000} // it had rounds at 512 before boards grew wider
	fees := []string{"1012925", "1704985", "4284482", "14413726", "54741959", "54741959"}
	for i, want := range []uint64{20_400, 22_800, 25_200, 27_600, 30_000, 30_000} {
		r, err := NextRound(w, DefaultRules())
		require.NoError(t, err)
		require.Equal(t, want, r.Target)
		require.Equal(t, fees[i], r.Fee)
		require.EqualValues(t, min(1024<<i, planetSide), r.Side)
		require.Less(t, r.ReplayGas()*13/10+20_000, uint64(40_000_000), "a wallet's gas limit fits in a block")
		w.Revision, w.Side = r.Revision, r.Side
	}
	p := Puzzle{Revision: 12, Side: 1024, Target: 20_400, Board: make([]byte, testSide*testSide/8)}
	require.NoError(t, p.check())
	p.Board = p.Board[1:]
	require.Error(t, p.check())
}

func TestHashedGroundIsAsFullAsADrawing(t *testing.T) {
	old := newBoard(1024)
	p := puzzle(5, 100)
	p.Side = 1024
	b := p.plant(old, 512, 0, 0, uint64(rand.New(rand.NewSource(3)).Int63()))
	require.InDelta(t, 0.375, float64(Living(b.cut(512, 512, 0)))/(512*512), 0.01)
	require.InDelta(t, 0.375, float64(Living(b.cut(512, 0, 512)))/(512*512), 0.01)
}
