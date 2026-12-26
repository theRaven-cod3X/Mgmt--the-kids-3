package mining

import (
	"crypto/sha256"
	"math/bits"

	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// An owner who asks for a bigger board can draw on it. The board now is theirs already, and the next one is where both
// play: Pip answers there with as many squares or up to 5% fewer, near the owner's. Both drawings join the hashed ones,
// so any drawing can be solved, and the best one makes the search about a third shorter.
//
// A world from a lantern game goes on as it was played: Pip draws half as many squares as the owner, and Beep as many as
// the two of them together (lantern.go).
//
// They draw on a field of 64 by 64 squares around the corner where the old board ends, whatever the size of the board.
// The old board lies in the field's top left quarter, where nobody draws. The wallet's page has the same field (page/hand.js).

const (
	handSide  = 64
	handOld   = handSide / 2
	handMost  = 48
	handBytes = handSide * handSide / 8
	handReach = 7 // how far from the owner's squares Pip begins
)

type cells []byte

func (c cells) on(i int) bool { return c[i/8]>>(i%8)&1 == 1 }

// newGround says whether a square of the field lies outside the old board.
func newGround(i int) bool { return i%handSide >= handOld || i/handSide >= handOld }

func validDrawing(drawing []byte) error {
	if len(drawing) == 0 {
		return nil
	}
	if len(drawing) != handBytes {
		return sdkerrors.ErrInvalidRequest.Wrapf("a drawing has %d squares, one bit each", handSide*handSide)
	}
	if n := Living(drawing); n == 0 || n > handMost {
		return sdkerrors.ErrInvalidRequest.Wrapf("a drawing on the next board has 1 to %d squares", handMost)
	}
	for i := range handSide * handSide {
		if cells(drawing).on(i) && !newGround(i) {
			return sdkerrors.ErrInvalidRequest.Wrap("nobody draws where the world lives already")
		}
	}
	return nil
}

// Drawn is the part of a drawing's hash that an answer names (MsgSolveWorld).
func Drawn(drawing []byte) []byte {
	if len(drawing) == 0 {
		return nil
	}
	sum := sha256.Sum256(drawing)
	return sum[:8]
}

// answers are Pip's squares in the field, and Beep's where he plays. They follow the answer's number as the hashed
// drawings do, so the owner cannot know them while drawing.
func (p Puzzle) answers(nonce uint64) (pip, beep []byte) {
	used, seed := Living(p.Drawing), p.seed(nonce)
	rolls := func(who byte) *dice {
		sum := sha256.Sum256(append(seed[:], who))
		roll := dice(uint32(sum[0]) | uint32(sum[1])<<8 | uint32(sum[2])<<16 | uint32(sum[3])<<24)
		return &roll
	}
	if roll := rolls('p'); p.Beep {
		pip = squares(roll, (used+1)/2, p.Drawing)
	} else {
		pip = squares(roll, used-roll.pick(used/20+1), p.Drawing)
	}
	if p.Beep {
		both := make([]byte, handBytes)
		for i := range both {
			both[i] = p.Drawing[i] | pip[i]
		}
		beep = squares(rolls('b'), Living(both), both)
	}
	return pip, beep
}

// squares puts so many squares on free new ground of the field, near those that are there already.
func squares(roll *dice, left int, there cells) []byte {
	his := make(cells, handBytes)
	var theirs []int
	for i := range handSide * handSide {
		if there.on(i) {
			theirs = append(theirs, i)
		}
	}
	// Where many squares crowd together he moves further out, so he always finds room for all of them.
	for tries := 0; left > 0; tries++ {
		shape, near, reach := pipShapes[roll.pick(len(pipShapes))], theirs[roll.pick(len(theirs))], handReach+tries/64
		if len(shape) > left || tries >= 200 {
			shape = pipShapes[0][:1]
		}
		x, y := near%handSide+roll.pick(2*reach+1)-reach, near/handSide+roll.pick(2*reach+1)-reach
		free := func(at [2]int) bool {
			i := (y+at[1])*handSide + x + at[0]
			return x+at[0] >= 0 && x+at[0] < handSide && y+at[1] >= 0 && y+at[1] < handSide && newGround(i) && !there.on(i) && !his.on(i)
		}
		fits := true
		for _, at := range shape {
			fits = fits && free(at)
		}
		if !fits {
			continue
		}
		for _, at := range shape {
			i := (y+at[1])*handSide + x + at[0]
			his[i/8] |= 1 << (i % 8)
		}
		left -= len(shape)
	}
	return his
}

// drawn lays what everybody drew by hand on a board. "old" is how wide the board before it was.
func (p Puzzle) drawn(b *board, nonce uint64, old int) {
	if len(p.Drawing) == 0 {
		return
	}
	pip, beep := p.answers(nonce)
	b.draw(p.Drawing, old)
	b.draw(pip, old)
	b.draw(beep, old)
}

// draw lays squares of the field on a board. "old" is how wide the board before it was.
func (b *board) draw(field []byte, old int) {
	for i, eight := range field {
		for ; eight != 0; eight &= eight - 1 {
			at := i*8 + bits.TrailingZeros8(eight)
			b.set(old-handOld+at%handSide, old-handOld+at/handSide)
		}
	}
}
