package mining

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"math/bits"

	"cosmossdk.io/core/store"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// The lantern game on the boards after the sixth, from 512 by 512 to a planet. It is the same game with the same moves
// (moves.go): lanterns, a drawing, Pip and Beep, half a round, the same again, and what it came to. Only the ground comes
// from elsewhere. A computer has to find it, and the validators check it (wide.go), before there is a board to play on, and
// the next bigger board can be asked for only when this one is played.
//
// Nobody can draw on 268 million squares. So a round is played on 512 by 512 squares of the world, which chance picks where
// the new ground is. Their edges are closed for that time, as on every board, and afterwards they go back into the world.

const (
	// planetBoards is how many boards lead from 8 by 8 to a planet.
	planetBoards = 12
	roundSide    = testSide
	// roundTries is how often a lantern looks for a place when there is little room left.
	roundTries = 4_000
)

// roundStep is a round on a wide board. Half of it takes as much work as half of the sixth board.
var roundStep = lanternStep{side: roundSide, generations: 4096, ink: 768, many: 10, near: 8, wait: 512, tries: 8, spots: 16}

// boardOfSide is the number of the board that is so wide, from 0.
func boardOfSide(side int) uint32 { return uint32(bits.Len(uint(side/firstLantern))) - 1 }

// RoundDue says whether this world waits for its owner to play the lanterns of its board, and which board that is. A
// world that did not begin with a lantern game never does.
func (w World) RoundDue() (board uint32, due bool) {
	if !w.tinted() || w.Width() < roundSide || w.Round != nil {
		return 0, false
	}
	board = boardOfSide(w.Width())
	return board, len(w.WideRounds) <= int(board-lanternBoards)
}

// roundBoard is the board of a wide round while it is played.
func roundBoard(g LanternGame) *lanternBoard {
	lamps := make([]int, len(g.Lamps))
	for k, i := range g.Lamps {
		lamps[k] = int(i)
	}
	s := roundStep
	s.many = len(lamps)
	return &lanternBoard{s, int(g.Board), lamps, closedBy(lamps, s), byte(g.Color), g.Beep, readSides(g.Squares, s.side, byte(g.Color)), make([]byte, len(lamps)), 0}
}

// roundPlace picks the squares of a wide board to play on, as the piece in their top left corner. Some of them lie on the
// ground that is new on this board.
func roundPlace(side int, roll *lanternDice) (x, y int) {
	n := side / pieceSide
	for n > 2 {
		if x, y = roll.below(n-1), roll.below(n-1); x+1 >= n/2 || y+1 >= n/2 {
			break
		}
	}
	return x, y
}

// roundLamps says where the lanterns stand among what lives there: near none of it, and far from one another.
func roundLamps(board []byte, s lanternStep, roll *lanternDice) (lamps []int) {
	n := s.side
	empty := func(i int) bool {
		for y := -s.near; y <= s.near; y++ {
			for x := -s.near; x <= s.near; x++ {
				if board[mod(i/n+y, n)*n+mod(i%n+x, n)] != 0 {
					return false
				}
			}
		}
		return true
	}
	apart := func(a, b int) int {
		x, y := max(a%n-b%n, b%n-a%n), max(a/n-b/n, b/n-a/n)
		return max(min(x, n-x), min(y, n-y))
	}
	least := 2*s.near + 1
	for room := n / 2; len(lamps) < s.many && room >= least; room-- {
		looks := 40
		if room == least {
			looks = roundTries
		}
		for ; looks > 0 && len(lamps) < s.many; looks-- {
			i := roll.below(n * n)
			free := empty(i)
			for _, other := range lamps {
				free = free && apart(i, other) >= room
			}
			if free {
				lamps = append(lamps, i)
			}
		}
	}
	return lamps
}

// roundWorld is the world of a wide round, if its player may play it now.
func (k Keeper) roundWorld(ctx context.Context, player sdk.AccAddress, id string) (w World, board uint32, err error) {
	if w, err = k.world(ctx, id); err != nil {
		return w, 0, err
	}
	if w.Owner != player.String() {
		return w, 0, sdkerrors.ErrUnauthorized.Wrap("only its owner plays the lanterns of a world")
	}
	board, due := w.RoundDue()
	if !due {
		return w, 0, sdkerrors.ErrInvalidRequest.Wrap("this world has no board whose lanterns wait")
	}
	return w, board, nil
}

// beginRound lays out a wide round when the chance is there: where in the world it is played, its lanterns, and how Beep
// plays.
func (k Keeper) beginRound(ctx context.Context, player sdk.AccAddress, g *LanternGame, chance []byte) error {
	w, err := k.world(ctx, g.On)
	if err != nil {
		return err
	}
	if g.Beep, err = k.beepsWay(ctx, player, w.Lanterns.World, chance[8]); err != nil {
		return err
	}
	roll := lanternDice(binary.BigEndian.Uint32(chance))
	x, y := roundPlace(w.Width(), &roll)
	g.Place = uint32(y)<<16 | uint32(x)
	sides, err := k.roundGround(ctx, w, x, y)
	if err != nil {
		return err
	}
	board := boardOfParts(sides, byte(g.Color))
	for _, i := range roundLamps(board, roundStep, &roll) {
		g.Lamps = append(g.Lamps, uint32(i))
	}
	g.World, g.Next, g.Squares = w.Lanterns.World, nextDraw, writeSides(board)
	return nil
}

// roundGround reads 512 by 512 squares of a world with their colours.
func (k Keeper) roundGround(ctx context.Context, w World, left, top int) (sides [3][]byte, err error) {
	if w.Side == 0 {
		all, err := k.store.OpenKVStore(ctx).Get(key(boardPrefix, w.Id))
		if err != nil {
			return sides, err
		}
		return k.colours(ctx, w.Id, all)
	}
	return colourPart(k.store.OpenKVStore(ctx), w.Id, w.Side, left, top)
}

// putBack writes them down again.
func (k Keeper) putBack(ctx context.Context, w World, left, top int, sides [3][]byte) error {
	if w.Side == 0 {
		return k.keepColours(ctx, w.Id, sides)
	}
	kv, b := k.store.OpenKVStore(ctx), newColored(roundSide)
	b.lay(sides, roundSide, 0, 0)
	for i := range 4 {
		x, y := i%2*pieceSide, i/2*pieceSide
		all := b.all.cut(pieceSide, x, y)
		if err := putPiece(kv, pieceKey(widePieces(w.Id, w.Side), left+i%2, top+i/2), all, Living(all) == 0); err != nil {
			return err
		}
		tints := tint(all, b.pip.cut(pieceSide, x, y), b.solver.cut(pieceSide, x, y))
		if err := putPiece(kv, pieceKey(tintPieces(w.Id, w.Side), left+i%2, top+i/2), tints, len(tints) == 0); err != nil {
			return err
		}
	}
	return nil
}

// putPiece keeps a piece, or forgets one without life.
func putPiece(kv store.KVStore, at, data []byte, empty bool) error {
	if empty {
		return kv.Delete(at)
	}
	return kv.Set(at, data)
}

// endRound plays the last half of a wide round, puts its squares back into the world and writes on the NFT what it came to.
func (s server) endRound(ctx context.Context, player sdk.AccAddress, g LanternGame) (*MsgGrowLanternsResponse, error) {
	w, _, err := s.roundWorld(ctx, player, g.On)
	if err != nil {
		return nil, err
	}
	b := g.now()
	b.run(1, nil)
	round, stars := b.ended()
	sides := partsOf(b.board)
	if err := s.putBack(ctx, w, int(g.Place&0xffff), int(g.Place>>16), sides); err != nil {
		return nil, err
	}
	end := sha256.Sum256(sides[0])
	done := WideRound{Side: uint32(w.Width()), Place: g.Place, Lamps: g.Lamps, Drawing: *g.drawing(), Beep: g.Beep, Round: round, Stars: stars, BoardHash: hex.EncodeToString(end[:])}
	w.Head = roundHead(w.Head, done)
	w.WideRounds = append(w.WideRounds, done)
	if err := s.save(ctx, key(worldPrefix, w.Id), &w); err != nil {
		return nil, err
	}
	if err := s.store.OpenKVStore(ctx).Set(key(landPrefix, w.Id), heldAfter(b, w.Width(), g.Place).bytes()); err != nil { // its lands may change hands (holders.go)
		return nil, err
	}
	if _, err := s.leaveGame(ctx, player, g); err != nil {
		return nil, err
	}
	if err := s.carrier.Opened(ctx, w); err != nil { // it stood still for its lanterns, and may carry payments on again
		return nil, err
	}
	tell(ctx, "lanterns_round", player, g, sdk.NewAttribute("on", w.Id), sdk.NewAttribute("won", fmt.Sprint(round.Won)), sdk.NewAttribute("stars", fmt.Sprint(stars)))
	return &MsgGrowLanternsResponse{Round: round, Id: w.Id}, nil
}

// roundHead commits to a round and to everything before it.
func roundHead(before string, r WideRound) string {
	d := r.Drawing
	sum := sha256.Sum256(fmt.Appendf(nil, "pip-wide-round/1\n%s\n%d\n%d\n%v\n%d\n%d\n%x\n%x\n%d\n%d\n%s", before, r.Side, r.Place, r.Lamps, r.Beep.Plan, r.Beep.Squares,
		d.Drawn, d.Added, d.Seed, d.HalfSeed, r.BoardHash))
	return hex.EncodeToString(sum[:])
}

// roundOn is the round that was played on the board of 512 by 512 that an answer brought, or nil. Wider ones are not played again
// from their beginning.
func (w World) roundOn(r Revision) *WideRound {
	if w.Lanterns != nil && r.Side == 0 && Side(r.Number) == roundSide && len(w.WideRounds) > 0 {
		return &w.WideRounds[0]
	}
	return nil
}

// play plays a round again from the squares it began with.
func (r WideRound) play(board []byte, color uint32) (end []byte, parts []LanternPart, err error) {
	b := roundBoard(LanternGame{Board: boardOfSide(int(r.Side)), Color: color, Beep: r.Beep, Lamps: r.Lamps})
	b.board = board
	for half, packed := range [][]byte{r.Drawing.Drawn, r.Drawing.Added} {
		if err := b.lay(packed, half); err != nil {
			return nil, nil, err
		}
		for _, cell := range []byte{pipCell, beepCell} {
			b.decide(cell, half, []uint32{r.Drawing.Seed, r.Drawing.HalfSeed}[half])
		}
		parts = append(parts, LanternPart{b.side, b.generations / 2, b.board, b.lit})
		b.run(half, nil)
	}
	if sum := sha256.Sum256(partsOf(b.board)[0]); hex.EncodeToString(sum[:]) != r.BoardHash {
		return nil, nil, errors.New("this round does not end as the chain says")
	}
	return b.board, parts, nil
}

// boardOfParts is partsOf the other way round.
func boardOfParts(sides [3][]byte, color byte) []byte {
	board := make([]byte, 8*len(sides[0]))
	for i := range board {
		if at, bit := i/8, byte(1)<<(i%8); sides[0][at]&bit == 0 {
			continue
		} else if sides[1][at]&bit != 0 {
			board[i] = pipCell
		} else if sides[2][at]&bit != 0 {
			board[i] = beepCell
		} else {
			board[i] = color
		}
	}
	return board
}

// partsOf packs a board: all that lives, Pip's and Beep's.
func partsOf(board []byte) (sides [3][]byte) {
	for k := range sides {
		sides[k] = make([]byte, len(board)/8)
	}
	for i, v := range board {
		if v == 0 {
			continue
		}
		at, bit := i/8, byte(1)<<(i%8)
		sides[0][at] |= bit
		switch v {
		case pipCell:
			sides[1][at] |= bit
		case beepCell:
			sides[2][at] |= bit
		}
	}
	return sides
}

// A wide board is mostly empty, so an open round keeps only what lives: how many squares lie before it since the last one,
// times three, plus whose it is. A crowded one would need more room than two bits for each square, so it is written in those.
// The number of bytes tells which way it is, because the first way always takes fewer.

func writeSides(board []byte) (out []byte) {
	gap := uint64(0)
	for _, v := range board {
		if len(out) >= len(board)/4 {
			return packSides(board)
		}
		if v == 0 {
			gap++
			continue
		}
		out, gap = binary.AppendUvarint(out, gap*3+uint64(sideOf(v))-1), 0
	}
	if len(out) >= len(board)/4 {
		return packSides(board)
	}
	return out
}

func readSides(packed []byte, side int, color byte) []byte {
	if len(packed) == side*side/4 {
		return unpackSides(packed, color)
	}
	board, i := make([]byte, side*side), 0
	for len(packed) > 0 {
		v, n := binary.Uvarint(packed)
		if n <= 0 || i+int(v/3) >= len(board) {
			break
		}
		i += int(v / 3)
		board[i] = [3]byte{color, pipCell, beepCell}[v%3]
		i, packed = i+1, packed[n:]
	}
	return board
}
