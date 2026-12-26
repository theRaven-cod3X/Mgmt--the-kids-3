package mining

import (
	"context"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// Whoever holds the ground of a lantern game decides what grows there. The player's lands become meadows with animals, Pip's
// forests and temples, and Beep's rock and swamp with guards and monsters (../realm/nature.go). A planet has 64 by 64 lands, and
// each of them comes from 4 by 4 squares of the game's ground. public/world-seed.js works out the same, and a test compares
// the two.

const (
	holderReach = 8  // so many lands far a square is felt, less with each step
	lampHolds   = 12 // a lantern counts as so many squares of the side that lit it
)

// landPrefix has the lands that changed hands in a wide round, by the world, until its planet knows (Held).
var landPrefix = []byte{0x24}

// holding adds up whose life has been on each land: the player's, Pip's and Beep's.
type holding [3][shapeSide * shapeSide]int

func landOn(k int) int {
	const fine = groundSide / shapeSide
	return k/groundSide/fine*shapeSide + k%groundSide/fine
}

func (h *holding) add(cell byte, at, much int) {
	if cell != 0 {
		h[max(1, sideOf(cell))-1][landOn(at)] += much
	}
}

// holders says who holds each land: 0 nobody, 1 the player, 2 Pip and 3 Beep. Life nearby counts, and the nearest most.
func (h *holding) holders() []byte {
	out := make([]byte, shapeSide*shapeSide)
	for i := range out {
		x, y, most := i%shapeSide, i/shapeSide, 0
		var felt [3]int
		for v := max(0, y-holderReach+1); v <= min(shapeSide-1, y+holderReach-1); v++ {
			for u := max(0, x-holderReach+1); u <= min(shapeSide-1, x+holderReach-1); u++ {
				near := holderReach - max(x-u, u-x, y-v, v-y)
				for side := range felt {
					felt[side] += h[side][v*shapeSide+u] * near * near * near
				}
			}
		}
		for side, much := range felt {
			if much > most {
				out[i], most = byte(side+1), much
			}
		}
	}
	return out
}

// A wide board covers the whole planet, and a round on it is played for a part of that (rounds.go): for all of it at 512 squares,
// and for 2 by 2 lands at 16,384. That ground goes to whoever holds it when the round ends, and nothing else changes hands.
// The ground that nobody played for does not count, because chance gave it its colours.

// Held says who holds the lands of a part of a planet, Side of them each way, from X and Y on.
type Held struct {
	X, Y, Side int
	Holders    []byte // as in holding.holders, row by row
}

// heldAfter counts the squares of a round and the lanterns that were lit, as in the first six boards.
func heldAfter(b *lanternBoard, side int, place uint32) Held {
	fine := side / shapeSide // so many squares of the board each way are one land
	n := roundSide / fine
	var h holding
	land := func(i int) int { return i/roundSide/fine*shapeSide + i%roundSide/fine }
	for i, cell := range b.board {
		if cell != 0 {
			h[max(1, sideOf(cell))-1][land(i)]++
		}
	}
	for k, cell := range b.lit {
		if cell != 0 {
			h[max(1, sideOf(cell))-1][land(b.lamps[k])] += lampHolds
		}
	}
	out, all := Held{X: int(place&0xffff) * pieceSide / fine, Y: int(place>>16) * pieceSide / fine, Side: n}, h.holders()
	for y := range n {
		out.Holders = append(out.Holders, all[y*shapeSide:y*shapeSide+n]...)
	}
	return out
}

func (h Held) bytes() []byte { return append([]byte{byte(h.X), byte(h.Y), byte(h.Side)}, h.Holders...) }

// Held takes the next world of which a part changes hands, and that part. Without one the world is empty.
func (k Keeper) Held(ctx context.Context) (world string, h Held, err error) {
	kv := k.store.OpenKVStore(ctx)
	it, err := kv.Iterator(landPrefix, storetypes.PrefixEndBytes(landPrefix))
	if err != nil {
		return "", h, err
	}
	if !it.Valid() {
		return "", h, it.Close()
	}
	at, data := it.Key(), it.Value()
	if err := it.Close(); err != nil {
		return "", h, err
	}
	if len(data) < 3 || len(data) != 3+int(data[2])*int(data[2]) {
		return "", h, sdkerrors.ErrLogic.Wrap("the lands of a round are damaged")
	}
	return string(at[len(landPrefix):]), Held{int(data[0]), int(data[1]), int(data[2]), data[3:]}, kv.Delete(at)
}
