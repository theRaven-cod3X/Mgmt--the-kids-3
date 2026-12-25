package mining

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"math/bits"
	"runtime"
	"sync"

	"cosmossdk.io/core/store"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// After 512 by 512 a world goes on doubling until it is as wide as a planet. Nobody could check such a board inside one
// transaction, so finding and playing are two things there:
//
//   - The search stays on 512 by 512 cells of the world, as before: a drawing joins them, and they have to live long
//     enough. One check is quick, and each step asks for more, so the search takes about four times as long.
//   - What was found is planted in the wider board. Then the chain plays that board by itself, a little in every block.
//
// Once a day the chain also moves every wide board on, so the ground of a planet lives.

const (
	testSide   = 512
	planetSide = 16_384
	// pieceSide is one land of ../realm. The chain keeps a wide board in such pieces.
	pieceSide = 256
	pieceSize = pieceSide * pieceSide / 8

	// Each step is this many doublings harder than the one before: four times as many tries.
	stepHarder = 2
	// stepPlays is how many generations the chain plays after an answer, and dayPlays how many it plays every day.
	stepPlays = 2_000
	dayPlays  = 100
	// blockWork is how many cells the chain plays in one block: 16 generations of a planet, about a third of a second.
	blockWork = 1 << 32

	day = 24 * 60 * 60
)

var (
	piecePrefix = []byte{0x08} // a wide board's pieces: world, row, column. One without life is left out
	playPrefix  = []byte{0x09} // boards the chain is playing: the block it began, world
	dayPrefix   = []byte{0x0a} // wide worlds by the day they last moved: day, world
)

// Width is how wide a world's board is now.
func (w World) Width() int {
	if w.Side > 0 {
		return int(w.Side)
	}
	return Side(w.Revision)
}

// wide says that this round makes or keeps a board that the chain plays by itself.
func (r Round) wide() bool { return r.Play > 0 }

// Playing says that nobody has to look for anything: the chain is playing this board.
func (r Round) Playing() bool { return r.wide() && (r.Solver != "" || r.Target == 0) }

// wideTarget is what an answer has to reach for a board of this side.
func wideTarget(side int) uint64 {
	return roundTarget + roundHarder*stepHarder*uint64(bits.Len(uint(side/testSide))-1)
}

// nextWide is the round after 512 by 512, for a board twice as wide. A planet keeps its width.
func nextWide(w World) Round {
	side := min(2*w.Width(), planetSide)
	r := Round{Revision: w.Revision + 1, Side: uint32(side), Payer: w.Owner, Target: wideTarget(side), Play: stepPlays}
	r.Work = (r.Target + checkSides*testSide) * testSide * testSide
	return r
}

// playWork is what the chain plays by itself after an answer, in cells. The fee counts it too.
func (r Round) playWork() uint64 { return r.Play * uint64(r.Side) * uint64(r.Side) }

// window is where in a wide board the 512 by 512 cells of the next answer lie. It follows the world's history, so every
// round plants its find somewhere else.
func (w World) window() (x, y int) {
	places := w.Width()/pieceSide - 1
	sum := sha256.Sum256(fmt.Appendf(nil, "pip-window/1\n%s", w.Head))
	return int(binary.BigEndian.Uint32(sum[:]) % uint32(places)), int(binary.BigEndian.Uint32(sum[4:]) % uint32(places))
}

// ---------- Pieces ----------

func pieceKey(id string, x, y int) []byte {
	return binary.BigEndian.AppendUint16(binary.BigEndian.AppendUint16(key(piecePrefix, id), uint16(y)), uint16(x))
}

// Piece is one land's part of a wide board, packed as in QueryWorldResponse.
func (k Keeper) Piece(ctx context.Context, id string, x, y uint32) ([]byte, error) {
	w, err := k.world(ctx, id)
	if err != nil {
		return nil, err
	}
	if most := uint32(w.Width() / pieceSide); w.Side == 0 || x >= most || y >= most {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this board has no such piece")
	}
	return piece(k.store.OpenKVStore(ctx), id, int(x), int(y))
}

func piece(kv store.KVStore, id string, x, y int) ([]byte, error) {
	data, err := kv.Get(pieceKey(id, x, y))
	if data == nil {
		data = make([]byte, pieceSize)
	}
	return data, err
}

// lay puts a packed board of side n on b, with its corner at left and top. All three are multiples of 64.
func (b *board) lay(packed []byte, n, left, top int) {
	for y := range n {
		for x := range n / 64 {
			b.cells[(top+y)*b.w+left/64+x] = binary.LittleEndian.Uint64(packed[(y*n/64+x)*8:])
		}
	}
}

// cut is the reverse of lay.
func (b *board) cut(n, left, top int) []byte {
	out := make([]byte, 0, n*n/8)
	for y := range n {
		for x := range n / 64 {
			out = binary.LittleEndian.AppendUint64(out, b.cells[(top+y)*b.w+left/64+x])
		}
	}
	return out
}

// open reads a world's board and lays it in the top left corner of one of side n.
func (k Keeper) open(ctx context.Context, w World, n int) (*board, error) {
	kv := k.store.OpenKVStore(ctx)
	b := newBoard(n)
	if w.Side == 0 {
		packed, err := kv.Get(key(boardPrefix, w.Id))
		if err != nil {
			return nil, err
		}
		if len(packed) != testSide*testSide/8 {
			return nil, sdkerrors.ErrLogic.Wrap("this world has no board")
		}
		b.lay(packed, testSide, 0, 0)
		return b, nil
	}
	return b, eachPiece(kv, w.Id, func(x, y int, data []byte) { b.lay(data, pieceSide, x*pieceSide, y*pieceSide) })
}

func eachPiece(kv store.KVStore, id string, see func(x, y int, data []byte)) error {
	prefix := key(piecePrefix, id)
	it, err := kv.Iterator(prefix, storetypes.PrefixEndBytes(prefix))
	if err != nil {
		return err
	}
	defer it.Close()
	for ; it.Valid(); it.Next() {
		at := it.Key()[len(prefix):]
		if len(at) != 4 || len(it.Value()) != pieceSize {
			return sdkerrors.ErrLogic.Wrap("a piece of a board is damaged")
		}
		see(int(binary.BigEndian.Uint16(at[2:])), int(binary.BigEndian.Uint16(at)), it.Value())
	}
	return nil
}

// keepBoard writes the pieces that have changed.
func (k Keeper) keepBoard(ctx context.Context, id string, b *board) error {
	kv := k.store.OpenKVStore(ctx)
	for y := range b.n / pieceSide {
		for x := range b.n / pieceSide {
			at, now := pieceKey(id, x, y), b.cut(pieceSide, x*pieceSide, y*pieceSide)
			was, err := kv.Get(at)
			if err != nil {
				return err
			}
			switch {
			case Living(now) == 0:
				if was != nil {
					err = kv.Delete(at)
				}
			case !bytes.Equal(was, now):
				err = kv.Set(at, now)
			}
			if err != nil {
				return err
			}
		}
	}
	return nil
}

// middle is the middle of a wide board, packed.
func (b *board) middle(side int) []byte {
	out, edge := make([]byte, side*side/8), (b.n-side)/2
	for i := range side * side {
		x, y := i%side+edge, i/side+edge
		if b.cells[y*b.w+x/64]>>(x%64)&1 == 1 {
			out[i/8] |= 1 << (i % 8)
		}
	}
	return out
}

// test is the part of a world's board that an answer is played on: all of it up to 512 by 512.
func (k Keeper) test(ctx context.Context, w World) ([]byte, error) {
	kv := k.store.OpenKVStore(ctx)
	if w.Side == 0 {
		return kv.Get(key(boardPrefix, w.Id))
	}
	left, top := w.window()
	b := newBoard(testSide)
	for i := range 4 {
		data, err := piece(kv, w.Id, left+i%2, top+i/2)
		if err != nil {
			return nil, err
		}
		b.lay(data, pieceSide, i%2*pieceSide, i/2*pieceSide)
	}
	return b.bytes(), nil
}

// ---------- Playing ----------

// plant makes the board that the chain plays after an answer. A world that gets wider keeps its board in the top left
// quarter, and hashed drawings fill the other three. What was found takes its place in the middle of the new ground. On a
// planet it goes back to where its cells came from.
func (p Puzzle) plant(old *board, before int, left, top int, nonce uint64) *board {
	found := p.start(nonce)
	if old.n > before {
		seed := p.seed(nonce)
		var filled sync.WaitGroup
		for part := range split(old.n) {
			filled.Go(func() {
				for y := part.from; y < part.to; y++ {
					row := old.cells[y*old.w:][:old.w]
					var hashed [96]byte // 256 cells need three hashes, because three cells in eight live
					for x := range row {
						if x%4 == 0 {
							for i := range 3 {
								at := binary.BigEndian.AppendUint32(append(seed[:], 'w', byte(i)), uint32(y*old.w+x))
								sum := sha256.Sum256(at)
								copy(hashed[i*32:], sum[:])
							}
						}
						if y >= before || x >= before/64 {
							one := func(i int) uint64 { return binary.LittleEndian.Uint64(hashed[i*32+x%4*8:]) }
							row[x] = (one(0) | one(1)) & one(2)
						}
					}
				}
			})
		}
		filled.Wait()
		left, top = before+(before-testSide)/2, before+(before-testSide)/2
	} else {
		left, top = left*pieceSide, top*pieceSide
	}
	old.lay(found.bytes(), testSide, left/64*64, top)
	return old
}

type rows struct{ from, to int }

// split shares the rows of a board among this computer's processors, in whole tiles. The result never depends on how many
// there are.
func split(n int) func(yield func(rows) bool) {
	parts, tiles := 1, n/tileRows
	if n >= 2048 {
		parts = max(1, min(runtime.GOMAXPROCS(0), 8))
	}
	return func(yield func(rows) bool) {
		for i := range parts {
			if !yield(rows{tiles * i / parts * tileRows, tiles * (i + 1) / parts * tileRows}) {
				return
			}
		}
	}
}

// player keeps the board that is being played in memory, because it is far too big to write down in every block. A node
// that has just started plays it again from what the chain has kept.
type player struct {
	mu   sync.Mutex
	id   string
	head string
	done uint64
	run  *run
}

// play brings the world's round to so many generations, and gives the board there.
func (k Keeper) play(ctx context.Context, w World, to uint64) (*board, error) {
	p, r := k.player, w.Round
	name := fmt.Sprintf("%s\n%d\n%s\n%d", w.Head, w.Walked, r.Solver, r.Nonce)
	if p.run == nil || p.id != w.Id || p.head != name || p.done > to {
		b, err := k.open(ctx, w, int(r.Side))
		if err != nil {
			return nil, err
		}
		if r.Solver != "" {
			cells, err := k.test(ctx, w)
			if err != nil {
				return nil, err
			}
			left, top := 0, 0
			if w.Side > 0 {
				left, top = w.window()
			}
			b = w.puzzle(sdk.UnwrapSDKContext(ctx).ChainID(), r.Solver, cells).plant(b, w.Width(), left, top, r.Nonce)
		}
		p.id, p.head, p.done, p.run = w.Id, name, 0, newRun(b)
	}
	for ; p.done < to; p.done++ {
		p.run.step()
	}
	return p.run.now, nil
}

// puzzle is what a solver of the open round works on.
func (w World) puzzle(chain, solver string, cells []byte) Puzzle {
	return Puzzle{Chain: chain, World: w.Id, Head: w.Head, Solver: solver, Revision: w.Round.Revision, Side: w.Round.Side, Target: w.Round.Target, Board: cells}
}

func playKey(height int64, id string) []byte {
	return append(binary.BigEndian.AppendUint64(append([]byte{}, playPrefix...), uint64(height)), id...)
}

func dayKey(day uint64, id string) []byte {
	return append(binary.BigEndian.AppendUint64(append([]byte{}, dayPrefix...), day), id...)
}

func (k Keeper) firstOf(ctx context.Context, prefix []byte) ([]byte, error) {
	it, err := k.store.OpenKVStore(ctx).Iterator(prefix, storetypes.PrefixEndBytes(prefix))
	if err != nil {
		return nil, err
	}
	defer it.Close()
	if !it.Valid() {
		return nil, nil
	}
	return bytes.Clone(it.Key()), nil
}

// playOn plays the wide board whose turn it is, as far as one block allows. The others wait.
func (k Keeper) playOn(ctx context.Context) error {
	kv, now := k.store.OpenKVStore(ctx), sdk.UnwrapSDKContext(ctx)
	at, err := k.firstOf(ctx, playPrefix)
	if err != nil {
		return err
	}
	if at == nil {
		if at, err = k.newDay(ctx); err != nil || at == nil {
			return err
		}
	}
	w, err := k.world(ctx, string(at[len(playPrefix)+8:]))
	if err != nil {
		return err
	}
	r := w.Round
	if r == nil || !r.Playing() {
		return sdkerrors.ErrLogic.Wrap("this board is not being played")
	}
	k.player.mu.Lock()
	defer k.player.mu.Unlock()
	r.Done = min(r.Play, r.Done+max(1, blockWork/(uint64(r.Side)*uint64(r.Side))))
	b, err := k.play(ctx, w, r.Done)
	if err != nil {
		return err
	}
	if r.Done < r.Play {
		return k.save(ctx, key(worldPrefix, w.Id), &w)
	}
	if err := kv.Delete(at); err != nil {
		return err
	}
	if err := k.keepBoard(ctx, w.Id, b); err != nil {
		return err
	}
	today := uint64(now.BlockTime().Unix() / day)
	w.Round = nil
	if r.Solver == "" {
		w.Walked += r.Play
		now.EventManager().EmitEvent(sdk.NewEvent("world_moved", sdk.NewAttribute("world", w.Id), sdk.NewAttribute("generations", fmt.Sprint(r.Play))))
	} else {
		if w.Side == 0 { // its board was one piece until now
			if err := kv.Delete(key(boardPrefix, w.Id)); err != nil {
				return err
			}
			if err := kv.Set(dayKey(today, w.Id), []byte{1}); err != nil {
				return err
			}
		}
		done := Revision{Number: r.Revision, Solver: r.Solver, Nonce: r.Nonce, Generations: r.Play, BoardHash: b.hash(), Walked: w.Walked, Side: r.Side, Target: r.Target}
		done.Head = grownHead(w.Head, done)
		if err := k.save(ctx, key(revisionPrefix, w.Id, binary.BigEndian.AppendUint32(nil, done.Number)...), &done); err != nil {
			return err
		}
		w.Revision, w.Side, w.Head, w.Walked = r.Revision, r.Side, done.Head, 0
		w.Generations += r.Play
		now.EventManager().EmitEvent(sdk.NewEvent("world_grew", sdk.NewAttribute("world", w.Id), sdk.NewAttribute("solver", r.Solver),
			sdk.NewAttribute("generations", fmt.Sprint(w.Generations)), sdk.NewAttribute("side", fmt.Sprint(w.Side))))
	}
	k.player.run = nil // it holds up to 64 MB
	if err := k.save(ctx, key(worldPrefix, w.Id), &w); err != nil {
		return err
	}
	if r.Solver != "" {
		if err := k.games.Grew(ctx, w.Id, r.Solver, r.Play); err != nil {
			return err
		}
	}
	return k.carrier.Checked(ctx, w, r.Play)
}

// newDay finds a wide world that has not moved today and lets it. One whose owner asks for an answer stands still until
// that is over, because the solvers work on its board.
func (k Keeper) newDay(ctx context.Context) ([]byte, error) {
	kv, now := k.store.OpenKVStore(ctx), sdk.UnwrapSDKContext(ctx)
	today := uint64(now.BlockTime().Unix() / day)
	at, err := k.firstOf(ctx, dayPrefix)
	if err != nil || at == nil {
		return nil, err
	}
	if binary.BigEndian.Uint64(at[len(dayPrefix):]) >= today {
		return nil, nil
	}
	id := string(at[len(dayPrefix)+8:])
	if err := kv.Delete(at); err != nil {
		return nil, err
	}
	if err := kv.Set(dayKey(today, id), []byte{1}); err != nil {
		return nil, err
	}
	w, err := k.world(ctx, id)
	if err != nil || w.Round != nil {
		return nil, err
	}
	w.Round = &Round{Revision: w.Revision, Side: w.Side, Payer: w.Owner, Fee: "0", Play: dayPlays}
	begun := playKey(now.BlockHeight(), id)
	if err := kv.Set(begun, []byte{1}); err != nil {
		return nil, err
	}
	return begun, k.save(ctx, key(worldPrefix, id), &w)
}

// ---------- Showing ----------

const pictureSide = 512

// picture shrinks a wide board to 512 by 512 points.
func (b *board) picture() []byte {
	out, scale := make([]byte, pictureSide*pictureSide), b.n/pictureSide
	for y := range pictureSide {
		for x := range pictureSide {
			alive := 0
			for row := range scale {
				line := b.cells[(y*scale+row)*b.w:][:b.w]
				if scale >= 64 {
					for _, word := range line[x*scale/64 : (x+1)*scale/64] {
						alive += bits.OnesCount64(word)
					}
				} else {
					alive += bits.OnesCount64(line[x*scale/64] >> (x * scale % 64) & (1<<scale - 1))
				}
			}
			out[y*pictureSide+x] = byte((alive*255 + scale*scale - 1) / (scale * scale))
		}
	}
	return out
}

func (s server) Piece(ctx context.Context, req *QueryPieceRequest) (*QueryPieceResponse, error) {
	data, err := s.Keeper.Piece(ctx, req.Id, req.X, req.Y)
	return &QueryPieceResponse{Board: data}, err
}

// Picture shows a board while it is played too, if this node has it in memory.
func (s server) Picture(ctx context.Context, req *QueryPictureRequest) (*QueryPictureResponse, error) {
	w, err := s.world(ctx, req.Id)
	if err != nil {
		return nil, err
	}
	if p := s.player; w.Round != nil && w.Round.Playing() {
		p.mu.Lock()
		defer p.mu.Unlock()
		if p.run != nil && p.id == w.Id {
			return &QueryPictureResponse{Side: w.Round.Side, Points: p.run.now.picture(), Done: p.done}, nil
		}
	}
	if w.Side == 0 {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this board is not wider than 512 by 512")
	}
	b, err := s.open(ctx, w, w.Width())
	if err != nil {
		return nil, err
	}
	return &QueryPictureResponse{Side: w.Side, Points: b.picture()}, nil
}

func (b *board) hash() string {
	sum := sha256.New()
	line := make([]byte, 0, b.w*8)
	for y := range b.n {
		line = line[:0]
		for _, word := range b.cells[y*b.w:][:b.w] {
			line = binary.LittleEndian.AppendUint64(line, word)
		}
		sum.Write(line)
	}
	return hex.EncodeToString(sum.Sum(nil))
}
