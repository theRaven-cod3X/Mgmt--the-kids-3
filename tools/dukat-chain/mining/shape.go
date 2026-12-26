package mining

import (
	"context"
	"encoding/binary"
	"math"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// A lantern game leaves land behind: ground that the world's number gives, the traces of life, and the lanterns. That land is
// the shape of the planet that the world opens (../realm/shape.go). It is worked out as on the website, by planetHeights in
// public/world-seed.js and shapedSeed in public/planet-map.js. A test compares the two.

const (
	shapeSide = 64 // so many heights each way, 0 to 15 each
	lampReach = 14 // how far a lantern of the last board makes dry ground
)

var (
	shapePrefix   = []byte{0x14} // the land that a world's lantern game made
	arrivalPrefix = []byte{0x15} // the worlds from lantern games, numbered as they came. The prefix itself counts them
)

// markedHeights is how high the ground lies with the marks of life on it. Those around a square count too. Deep ocean lies
// all around: near the edge the ground may not rise, so no land is cut off and only a ship comes to the next world.
func markedHeights(world uint32, marks []int) []int {
	out := groundHeights(world)
	for i, high := range out {
		x, y := i%groundSide, i/groundSide
		for v := max(0, y-1); v <= min(groundSide-1, y+1); v++ {
			for u := max(0, x-1); u <= min(groundSide-1, x+1); u++ {
				out[i] += marks[v*groundSide+u] * 2
			}
		}
		out[i] = min(out[i], max(0, min(x, y, groundSide-1-x, groundSide-1-y)*10+high/4-20))
	}
	return out
}

// planetHeights are the same as heights of a planet, 0 to 255, where the sea of the first age ends at 74.
func planetHeights(world uint32, marks []int) []int {
	out := markedHeights(world, marks)
	for i, h := range out {
		switch {
		case h < 120:
			out[i] = h / 3
		case h < groundShore:
			out[i] = 40 + (h-120)*42/100
		case h < 310:
			out[i] = 78 + (h-groundShore)*4/5
		default:
			out[i] = min(250, 166+(h-310)*3/5)
		}
	}
	for _, lamp := range lanternsOn(world, lanternBoards-1) {
		for i := range out {
			x, y := i%groundSide-lamp%groundSide, i/groundSide-lamp/groundSide
			if far := x*x + y*y; far < lampReach*lampReach {
				out[i] = max(out[i], 128-int(math.Sqrt(float64(16*far))))
			}
		}
	}
	return out
}

// shapeOf writes the land down: a hexadecimal digit for each 4 by 4 squares, row by row. A letter from h on repeats the
// digit before it, h twice and z twenty times.
func shapeOf(world uint32, marks []int) string {
	const fine = groundSide / shapeSide
	high, out := planetHeights(world, marks), make([]byte, shapeSide*shapeSide)
	for i := range out {
		all := 0
		for k := range fine * fine {
			all += high[(i/shapeSide*fine+k/fine)*groundSide+i%shapeSide*fine+k%fine]
		}
		out[i] = byte(all / (fine * fine * 16))
	}
	return packRuns(out)
}

// packRuns writes one hexadecimal digit for each value, and counts those that follow one another.
func packRuns(all []byte) string {
	const digits = "0123456789abcdef"
	out := []byte{}
	var last byte
	run := 0
	end := func() {
		for ; run > 0; run -= min(run, 20) {
			out = append(out, last)
			if n := min(run, 20); n > 1 {
				out = append(out, byte('f'+n))
			}
		}
	}
	for _, v := range all {
		if one := digits[v]; one != last {
			end()
			last = one
		}
		run++
	}
	end()
	return string(out)
}

// Shape is the land that a world's lantern game made, "~", and who holds it, or nothing for a world that began in another way.
func (k Keeper) Shape(ctx context.Context, id string) (string, error) {
	data, err := k.store.OpenKVStore(ctx).Get(key(shapePrefix, id))
	return string(data), err
}

// Arrival is a world from a lantern game as it came to the chain. It says where its continent goes (../realm/arrive.go).
type Arrival struct {
	World, Owner string
	Height       int64
	// Roll is the chance of the transaction that recorded it (chance.go).
	Roll []byte
}

// arrive numbers a world. The order is that of the blocks, and of the transactions in them.
func (k Keeper) arrive(ctx context.Context, id string) error {
	kv, n := k.store.OpenKVStore(ctx), uint32(1)
	if data, err := kv.Get(arrivalPrefix); err != nil {
		return err
	} else if data != nil {
		n = binary.BigEndian.Uint32(data) + 1
	}
	if err := kv.Set(arrivalPrefix, binary.BigEndian.AppendUint32(nil, n)); err != nil {
		return err
	}
	entry := binary.BigEndian.AppendUint64(nil, uint64(sdk.UnwrapSDKContext(ctx).BlockHeight()))
	if err := kv.Set(numbered(arrivalPrefix, n), append(append(entry, make([]byte, 16)...), id...)); err != nil {
		return err
	}
	return k.wait(ctx, landWaits, binary.BigEndian.AppendUint32(nil, n))
}

// landRolled gives an arrival its chance. The land is settled later in the same block.
func (k Keeper) landRolled(ctx context.Context, number uint32, chance []byte) error {
	kv, at := k.store.OpenKVStore(ctx), numbered(arrivalPrefix, number)
	data, err := kv.Get(at)
	if err != nil || len(data) <= 8+16 {
		return err
	}
	copy(data[8:], chance)
	return kv.Set(at, data)
}

// Arrival is one of them by its number from 1.
func (k Keeper) Arrival(ctx context.Context, number uint32) (a Arrival, found bool, err error) {
	data, err := k.store.OpenKVStore(ctx).Get(numbered(arrivalPrefix, number))
	if err != nil || data == nil {
		return a, false, err
	}
	const roll, id = 8, 8 + 16
	if len(data) <= id {
		return a, false, sdkerrors.ErrLogic.Wrap("an arrival is damaged")
	}
	w, err := k.world(ctx, string(data[id:]))
	return Arrival{World: w.Id, Owner: w.Owner, Height: int64(binary.BigEndian.Uint64(data)), Roll: data[roll:id]}, err == nil, err
}
