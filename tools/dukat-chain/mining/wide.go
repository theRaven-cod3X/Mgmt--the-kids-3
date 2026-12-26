package mining

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"errors"
	"fmt"
	"math/bits"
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
// A board as wide as a planet is finished. It stays as it is, and the player can begin another world.

const (
	// Each step is this many doublings harder than the one before: four times as many tries.
	stepHarder = 2
	// stepPlays is how many generations the chain plays after an answer, and keepPlays how many between two boards that it
	// writes down meanwhile. A node that starts again plays no more than those.
	stepPlays = 2_000
	keepPlays = 400
	// blockWork is how many cells the chain plays in one block: 4 generations of the widest board. The shared planet plays
	// one in the same block, so a node has to compute about half a second of one processor for both.
	blockWork = 1 << 30
	// tintWork is the same for a board whose colours the chain keeps, which takes about seven times as long.
	tintWork = blockWork / 4
)

var (
	widePrefix = []byte{0x0f} // a wide board in pieces: world, side, row, column
	playPrefix = []byte{0x10} // boards the chain is playing: the block it began, world
)

// Width is how wide a world's board is now.
func (w World) Width() int {
	if w.Side > 0 {
		return int(w.Side)
	}
	return Side(w.Revision)
}

// wide says that this round makes a board that the chain plays by itself.
func (r Round) wide() bool { return r.Play > 0 }

// Playing says that nobody has to look for anything: the chain is playing this board.
func (r Round) Playing() bool { return r.wide() && r.Solver != "" }

// wideTarget is what an answer has to reach for a board of this side.
func wideTarget(side int) uint64 {
	return roundTarget + roundHarder*stepHarder*uint64(bits.Len(uint(side/testSide))-1)
}

// nextWide is the round after 512 by 512, for a board twice as wide.
func nextWide(w World) Round {
	side := 2 * w.Width()
	r := Round{Revision: w.Revision + 1, Side: uint32(side), Payer: w.Owner, Target: wideTarget(side), Play: stepPlays}
	r.Work = (r.Target + checkSides*testSide) * testSide * testSide
	return r
}

// playWork is what the chain plays by itself after an answer, in cells. The fee counts it too.
func (r Round) playWork() uint64 { return r.Play * uint64(r.Side) * uint64(r.Side) }

// window is where in a wide board the 512 by 512 cells of the next answer lie. It follows from the world's
// history.
func (w World) window() (x, y int) {
	places := w.Width()/pieceSide - 1
	sum := sha256.Sum256(fmt.Appendf(nil, "pip-window/1\n%s", w.Head))
	return int(binary.BigEndian.Uint32(sum[:]) % uint32(places)), int(binary.BigEndian.Uint32(sum[4:]) % uint32(places))
}

// ---------- Pieces ----------

// widePieces is where a world's board of this side lies. While the chain plays the next board, the last one stays.
func widePieces(id string, side uint32) []byte {
	return binary.BigEndian.AppendUint32(key(widePrefix, id), side)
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
	return piece(k.store.OpenKVStore(ctx), widePieces(id, w.Side), int(x), int(y))
}

// WholeBoard is a world's owner and the hash of its board, once that is as wide as a planet.
func (k Keeper) WholeBoard(ctx context.Context, id string) (owner, hash string, err error) {
	w, err := k.world(ctx, id)
	if err != nil {
		return "", "", err
	}
	if w.Width() < planetSide {
		return "", "", sdkerrors.ErrInvalidRequest.Wrap("this world has to grow to 16,384 by 16,384 squares first")
	}
	var last Revision
	if found, err := k.load(ctx, key(revisionPrefix, id, binary.BigEndian.AppendUint32(nil, w.Revision)...), &last); err != nil {
		return "", "", err
	} else if !found {
		return "", "", sdkerrors.ErrLogic.Wrap("this world has no last revision")
	}
	return w.Owner, last.BoardHash, nil
}

// WholePiece is one land of such a board. It always comes from the store, so it costs the same on every node.
func (k Keeper) WholePiece(ctx context.Context, id string, x, y int) ([]byte, error) {
	return k.Piece(ctx, id, uint32(x), uint32(y))
}

// open reads a world's board and lays it in the top left corner of one of side n.
func (k Keeper) open(ctx context.Context, w World, n int) (*board, error) {
	kv := k.store.OpenKVStore(ctx)
	if w.Side > 0 {
		return openPieces(kv, widePieces(w.Id, w.Side), n)
	}
	packed, err := kv.Get(key(boardPrefix, w.Id))
	if err != nil {
		return nil, err
	}
	if len(packed) != testSide*testSide/8 {
		return nil, sdkerrors.ErrLogic.Wrap("this world has no board")
	}
	b := newBoard(n)
	b.lay(packed, testSide, 0, 0)
	return b, nil
}

// part reads 512 by 512 cells of a wide board, from the piece at left and top.
func part(kv store.KVStore, id string, side uint32, left, top int) ([]byte, error) {
	b := newBoard(testSide)
	for i := range 4 {
		data, err := piece(kv, widePieces(id, side), left+i%2, top+i/2)
		if err != nil {
			return nil, err
		}
		b.lay(data, pieceSide, i%2*pieceSide, i/2*pieceSide)
	}
	return b.bytes(), nil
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
	return part(kv, w.Id, w.Side, left, top)
}

// ---------- Playing ----------

// plant makes the board that the chain plays after an answer. The world keeps its board in the top left quarter, and hashed
// drawings fill the other three. What was found takes its place in the middle of the bottom right one, and what
// the owner and Pip drew by hand comes on top.
func (p Puzzle) plant(old *board, before int, nonce uint64) *board {
	seed := p.seed(nonce)
	var filled sync.WaitGroup
	for some := range split(old.n) {
		filled.Go(func() {
			for y := some.from; y < some.to; y++ {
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
	at := before + (before-testSide)/2
	old.lay(p.start(nonce).bytes(), testSide, at, at)
	p.drawn(old, nonce, before)
	return old
}

// player keeps the board that is being played in memory, because it is far too big to write down in every block. A node
// that has just started plays on from what the chain has kept.
type player struct {
	mu   sync.Mutex
	id   string
	head string
	done uint64
	run  interface {
		step()
		board() colored // without colours where the chain keeps none
	}

	picture   *QueryPictureResponse // of the finished board of the world with this head
	pictureOf string
}

// play brings the world's round to so many generations, and gives the board there.
func (k Keeper) play(ctx context.Context, w World, to uint64) (colored, error) {
	p, r := k.player, w.Round
	if p.run == nil || p.id != w.Id || p.head != w.Head || p.done > to {
		var b colored
		var err error
		if r.Kept > 0 && r.Kept <= to {
			half := w
			half.Side = r.Side
			b, err = k.openColours(ctx, half, int(r.Side))
		} else if b, err = k.openColours(ctx, w, int(r.Side)); err == nil {
			err = k.plantWide(ctx, w, b)
		}
		if err != nil {
			return colored{}, err
		}
		p.id, p.head, p.done = w.Id, w.Head, r.Kept
		if w.tinted() {
			p.run = newColoredRun(b)
		} else {
			p.run = newRun(b.all)
		}
	}
	for ; p.done < to; p.done++ {
		p.run.step()
	}
	return p.run.board(), nil
}

// plantWide plants the answer of a world's round on its board, which is laid out in the corner of the wider one.
func (k Keeper) plantWide(ctx context.Context, w World, b colored) error {
	chain, r := sdk.UnwrapSDKContext(ctx).ChainID(), w.Round
	if w.tinted() {
		window, err := k.testColours(ctx, w)
		if err == nil {
			w.Puzzle(chain, r.Solver, window[0]).plantColours(b, w.Width(), r.Nonce, window)
		}
		return err
	}
	cells, err := k.test(ctx, w)
	if err == nil {
		w.Puzzle(chain, r.Solver, cells).plant(b.all, w.Width(), r.Nonce)
	}
	return err
}

// Puzzle is what a solver of the open round works on.
func (w World) Puzzle(chain, solver string, cells []byte) Puzzle {
	return Puzzle{Chain: chain, World: w.Id, Head: w.Head, Solver: solver, Revision: w.Round.Revision, Side: w.Round.Side, Target: w.Round.Target, Board: cells, Drawing: w.Round.Drawing, Chance: w.Round.Chance, Beep: w.Lanterns != nil}
}

func playKey(height int64, id string) []byte {
	return append(binary.BigEndian.AppendUint64(append([]byte{}, playPrefix...), uint64(height)), id...)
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

// playOn plays the wide board whose turn it is, as far as one block allows. The others wait. All of them wait for a block in
// which the planet was written down, because two boards of 32 MB in one block need too much memory.
func (k Keeper) playOn(ctx context.Context) error {
	kv, now := k.store.OpenKVStore(ctx), sdk.UnwrapSDKContext(ctx)
	at, err := k.firstOf(ctx, playPrefix)
	if err != nil || at == nil {
		return err
	}
	if p, found, err := k.planet(ctx); err != nil || found && p.Kept == p.Generation {
		return err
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
	work := uint64(blockWork)
	if w.tinted() {
		work = tintWork
	}
	r.Done = min(r.Play, r.Done+max(1, work/(uint64(r.Side)*uint64(r.Side))))
	b, err := k.play(ctx, w, r.Done)
	if err != nil {
		return err
	}
	if r.Done == r.Play || r.Done >= r.Kept+keepPlays {
		if err := b.keepWide(kv, w.Id, r.Side); err != nil {
			return err
		}
		r.Kept = r.Done
	}
	if r.Done < r.Play {
		return k.save(ctx, key(worldPrefix, w.Id), &w)
	}
	if err := errors.Join(kv.Delete(at), forget(kv, w)); err != nil {
		return err
	}
	done := Revision{Number: r.Revision, Solver: r.Solver, Nonce: r.Nonce, Generations: r.Play, BoardHash: b.all.hash(), Walked: w.Walked, Side: r.Side, Target: r.Target, Drawing: r.Drawing, Chance: r.Chance}
	done.Head = grownHead(w.Head, done)
	if err := k.save(ctx, key(revisionPrefix, w.Id, binary.BigEndian.AppendUint32(nil, done.Number)...), &done); err != nil {
		return err
	}
	w.Revision, w.Side, w.Head, w.Walked, w.Round = r.Revision, r.Side, done.Head, 0, nil
	w.Generations += r.Play
	k.player.run = nil // it holds up to 64 MB
	if err := k.save(ctx, key(worldPrefix, w.Id), &w); err != nil {
		return err
	}
	now.EventManager().EmitEvent(sdk.NewEvent("world_grew", sdk.NewAttribute("world", w.Id), sdk.NewAttribute("solver", r.Solver),
		sdk.NewAttribute("generations", fmt.Sprint(w.Generations)), sdk.NewAttribute("side", fmt.Sprint(w.Side))))
	if err := k.games.Grew(ctx, w.Id, r.Solver, r.Play); err != nil {
		return err
	}
	return k.carrier.Checked(ctx, w, r.Play)
}

// forget removes the board that a wider one has replaced.
func forget(kv store.KVStore, w World) error {
	if w.Side == 0 {
		return errors.Join(kv.Delete(key(boardPrefix, w.Id)), kv.Delete(key(tintPrefix, w.Id)))
	}
	for y := range w.Width() / pieceSide {
		for x := range w.Width() / pieceSide {
			if err := errors.Join(kv.Delete(pieceKey(widePieces(w.Id, w.Side), x, y)), kv.Delete(pieceKey(tintPieces(w.Id, w.Side), x, y))); err != nil {
				return err
			}
		}
	}
	return nil
}

// ---------- Showing ----------

func (s server) Piece(ctx context.Context, req *QueryPieceRequest) (*QueryPieceResponse, error) {
	data, err := s.Keeper.Piece(ctx, req.Id, req.X, req.Y)
	if err != nil {
		return nil, err
	}
	w, err := s.world(ctx, req.Id)
	if err != nil || !w.tinted() {
		return &QueryPieceResponse{Board: data}, err
	}
	sides, err := colourPiece(s.store.OpenKVStore(ctx), w.Id, w.Side, int(req.X), int(req.Y))
	return &QueryPieceResponse{Board: data, Pip: sides[1], Beep: sides[2]}, err
}

// Picture shows a board while it is played too, if this node has it in memory.
func (s server) Picture(ctx context.Context, req *QueryPictureRequest) (*QueryPictureResponse, error) {
	w, err := s.world(ctx, req.Id)
	if err != nil {
		return nil, err
	}
	p := s.player
	p.mu.Lock()
	defer p.mu.Unlock()
	if w.Round != nil && w.Round.Playing() && p.run != nil && p.id == w.Id {
		seen := p.run.board().seen()
		seen.Side, seen.Done = w.Round.Side, p.done
		return seen, nil
	}
	if w.Side == 0 {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this board is not wider than 512 by 512")
	}
	if p.pictureOf != w.Head { // the widest one is read from 32 MB
		b, err := s.openColours(ctx, w, w.Width())
		if err != nil {
			return nil, err
		}
		p.picture, p.pictureOf = b.seen(), w.Head
	}
	p.picture.Side = w.Side
	return p.picture, nil
}

func (b colored) seen() *QueryPictureResponse {
	res := &QueryPictureResponse{Points: b.all.picture(), Living: b.all.living()}
	if b.pip != nil {
		res.Pip, res.Beep, res.Pips, res.Beeps = b.pip.picture(), b.solver.picture(), b.pip.living(), b.solver.living()
	}
	return res
}

func (b *board) living() (n uint64) {
	for _, word := range b.cells {
		n += uint64(bits.OnesCount64(word))
	}
	return n
}
