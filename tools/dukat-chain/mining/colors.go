package mining

import (
	"bytes"
	"context"
	"encoding/binary"

	"cosmossdk.io/core/store"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// In a world from a lantern game the chain also keeps whose each square is: the player's, Pip's or Beep's. It writes two
// bits for each living square, in the order of the board, so the colours of a board take little room beside it.

var (
	tintPrefix     = []byte{0x12} // the colours of a board up to 512 by 512
	tintWidePrefix = []byte{0x13} // those of a wide board, in pieces as widePrefix has them
)

// tint writes the colours of a packed board down.
func tint(all, pip, beep []byte) []byte {
	out := make([]byte, (Living(all)+3)/4)
	k := 0
	for i := range len(all) * 8 {
		if all[i/8]>>(i%8)&1 == 1 {
			out[k/4] |= (pip[i/8]>>(i%8)&1 | beep[i/8]>>(i%8)&1<<1) << (k % 4 * 2)
			k++
		}
	}
	return out
}

// untint is the reverse of tint.
func untint(all, tints []byte) (pip, beep []byte, err error) {
	if len(tints) != (Living(all)+3)/4 {
		return nil, nil, sdkerrors.ErrLogic.Wrap("the colours of a board are damaged")
	}
	pip, beep = make([]byte, len(all)), make([]byte, len(all))
	k := 0
	for i := range len(all) * 8 {
		if all[i/8]>>(i%8)&1 == 1 {
			whose := tints[k/4] >> (k % 4 * 2)
			pip[i/8] |= whose & 1 << (i % 8)
			beep[i/8] |= whose >> 1 & 1 << (i % 8)
			k++
		}
	}
	return pip, beep, nil
}

// tinted says that the chain keeps the colours of this world.
func (w World) tinted() bool { return w.Lanterns != nil }

func tintPieces(id string, side uint32) []byte {
	return binary.BigEndian.AppendUint32(key(tintWidePrefix, id), side)
}

// colours of a world's board up to 512 by 512.
func (k Keeper) colours(ctx context.Context, id string, all []byte) (sides [3][]byte, err error) {
	tints, err := k.store.OpenKVStore(ctx).Get(key(tintPrefix, id))
	if err != nil {
		return sides, err
	}
	sides[0] = all
	sides[1], sides[2], err = untint(all, tints)
	return sides, err
}

// keepColours writes a board up to 512 by 512 down, with its colours.
func (k Keeper) keepColours(ctx context.Context, id string, sides [3][]byte) error {
	kv := k.store.OpenKVStore(ctx)
	if err := kv.Set(key(boardPrefix, id), sides[0]); err != nil {
		return err
	}
	return kv.Set(key(tintPrefix, id), tint(sides[0], sides[1], sides[2]))
}

// colourPiece is one land's part of a wide board, with its colours.
func colourPiece(kv store.KVStore, id string, side uint32, x, y int) (sides [3][]byte, err error) {
	if sides[0], err = piece(kv, widePieces(id, side), x, y); err != nil {
		return sides, err
	}
	tints, err := kv.Get(pieceKey(tintPieces(id, side), x, y))
	if err != nil {
		return sides, err
	}
	sides[1], sides[2], err = untint(sides[0], tints)
	return sides, err
}

// testColours is what test reads, with its colours.
func (k Keeper) testColours(ctx context.Context, w World) (sides [3][]byte, err error) {
	if w.Side == 0 {
		all, err := k.test(ctx, w)
		if err != nil {
			return sides, err
		}
		return k.colours(ctx, w.Id, all)
	}
	left, top := w.window()
	return colourPart(k.store.OpenKVStore(ctx), w.Id, w.Side, left, top)
}

// colourPart is part with its colours.
func colourPart(kv store.KVStore, id string, side uint32, left, top int) (sides [3][]byte, err error) {
	b := newColored(testSide)
	for i := range 4 {
		one, err := colourPiece(kv, id, side, left+i%2, top+i/2)
		if err != nil {
			return sides, err
		}
		b.lay(one, pieceSide, i%2*pieceSide, i/2*pieceSide)
	}
	return b.packed(testSide), nil
}

// openColours is open with the colours, if the chain has them.
func (k Keeper) openColours(ctx context.Context, w World, n int) (b colored, err error) {
	if b.all, err = k.open(ctx, w, n); err != nil || !w.tinted() {
		return b, err
	}
	b.pip, b.solver = newBoard(n), newBoard(n)
	if w.Side > 0 {
		return b, b.openTints(k.store.OpenKVStore(ctx), w.Id, w.Side)
	}
	sides, err := k.colours(ctx, w.Id, b.all.cut(testSide, 0, 0))
	if err == nil {
		b.lay(sides, testSide, 0, 0)
	}
	return b, err
}

// openTints reads the colours of a wide board whose squares lie there already.
func (b colored) openTints(kv store.KVStore, id string, side uint32) error {
	prefix := tintPieces(id, side)
	it, err := kv.Iterator(prefix, storetypes.PrefixEndBytes(prefix))
	if err != nil {
		return err
	}
	defer it.Close()
	for ; it.Valid(); it.Next() {
		at := it.Key()[len(prefix):]
		if len(at) != 4 {
			return sdkerrors.ErrLogic.Wrap("a piece of a board is damaged")
		}
		x, y := int(binary.BigEndian.Uint16(at[2:]))*pieceSide, int(binary.BigEndian.Uint16(at))*pieceSide
		pip, beep, err := untint(b.all.cut(pieceSide, x, y), it.Value())
		if err != nil {
			return err
		}
		b.pip.lay(pip, pieceSide, x, y)
		b.solver.lay(beep, pieceSide, x, y)
	}
	return nil
}

func (b colored) lay(sides [3][]byte, n, left, top int) {
	b.all.lay(sides[0], n, left, top)
	b.pip.lay(sides[1], n, left, top)
	b.solver.lay(sides[2], n, left, top)
}

func (b colored) packed(n int) [3][]byte {
	return [3][]byte{b.all.packed(n), b.pip.packed(n), b.solver.packed(n)}
}

// keepWide writes the pieces of a wide board that have changed, with their colours if it has any.
func (b colored) keepWide(kv store.KVStore, id string, side uint32) error {
	if err := b.all.keep(kv, widePieces(id, side)); err != nil || b.pip == nil {
		return err
	}
	for y := range b.all.n / pieceSide {
		for x := range b.all.n / pieceSide {
			at, left, top := pieceKey(tintPieces(id, side), x, y), x*pieceSide, y*pieceSide
			now := tint(b.all.cut(pieceSide, left, top), b.pip.cut(pieceSide, left, top), b.solver.cut(pieceSide, left, top))
			was, err := kv.Get(at)
			if err == nil && len(now) == 0 && was != nil {
				err = kv.Delete(at)
			} else if err == nil && len(now) > 0 && !bytes.Equal(was, now) {
				err = kv.Set(at, now)
			}
			if err != nil {
				return err
			}
		}
	}
	return nil
}

// plantColours is plant with whose each square is. What is filled by chance goes to them in pieces of 64 by 64: every other
// one is Beep's, and of the rest two in three are the player's and one is Pip's. So it is on the smaller boards too (pipDraws
// and beepDraws), and so it is wherever a round is played there (roundPlace). What was found keeps its own colours.
func (p Puzzle) plantColours(b colored, before int, nonce uint64, window [3][]byte) colored {
	p.plant(b.all, before, nonce)
	w, half := b.all.w, before/64
	for i, cells := range b.all.cells {
		x, y := i%w, i/w
		if x < half && y < before { // the world so far
			continue
		}
		switch piece := (x + 3*(y/64)) % 6; {
		case piece%2 == 1:
			b.solver.cells[i] = cells
		case piece == 0:
			b.pip.cells[i] = cells
		}
	}
	at := before + (before-testSide)/2
	b.lay(p.tinted(nonce, window, true).packed(testSide), testSide, at, at)
	b.drawnBy(p, nonce, before)
	return b
}

// drawnBy lays what everybody drew by hand, each in their own colour. "old" is how wide the board before it was.
func (b colored) drawnBy(p Puzzle, nonce uint64, old int) {
	if len(p.Drawing) == 0 {
		return
	}
	pip, beep := p.answers(nonce)
	for i := range handSide * handSide {
		hers, his, beeps := cells(p.Drawing).on(i), cells(pip).on(i), beep != nil && cells(beep).on(i)
		if !hers && !his && !beeps {
			continue
		}
		x, y := old-handOld+i%handSide, old-handOld+i/handSide
		at, bit := y*b.all.w+x/64, uint64(1)<<(x%64)
		b.all.cells[at] |= bit
		b.pip.cells[at] &^= bit
		b.solver.cells[at] &^= bit
		if his {
			b.pip.cells[at] |= bit
		} else if beeps {
			b.solver.cells[at] |= bit
		}
	}
}
