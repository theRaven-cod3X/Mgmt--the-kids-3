package main

import (
	"context"
	"errors"
	"sort"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

// The match against Beep is played on a piece of a player's wide world (page/beep.js). This finds that piece and reads it.
// It asks the chain two questions and sends nothing.

const (
	groundSide  = 64  // squares of the piece
	groundsKept = 32  // how many pieces a player can choose from
	pointsSide  = 512 // of the chain's small picture
	landSide    = 256 // of what the chain gives at once
)

type groundView struct {
	X     int    `json:"x"`
	Y     int    `json:"y"`
	Board []byte `json:"board"` // one bit a square, row by row, the lowest bit of each byte first
}

// calmest gives the pieces of a wide board whose life is nearest to a few squares in a hundred, by its picture. Where much
// more moves, it eats both drawings and nobody can play well. Equal ones stay in the order of the board, so everybody
// finds the same.
func calmest(points []byte, side int) [][2]int {
	scale := side / pointsSide // squares behind one point
	wide := groundSide / scale // points behind one piece
	across := pointsSide / wide
	want := wide * wide * 255 * 3 / 100
	type piece struct{ x, y, off int }
	all := make([]piece, 0, across*across)
	for y := range across {
		for x := range across {
			life := 0
			for i := range wide * wide {
				life += int(points[(y*wide+i/wide)*pointsSide+x*wide+i%wide])
			}
			all = append(all, piece{x * groundSide, y * groundSide, max(life-want, want-life)})
		}
	}
	sort.SliceStable(all, func(a, b int) bool { return all[a].off < all[b].off })
	out := make([][2]int, 0, groundsKept)
	for _, p := range all[:min(groundsKept, len(all))] {
		out = append(out, [2]int{p.x, p.y})
	}
	return out
}

func (c *chain) ground(ctx context.Context, id string, place int) (*groundView, error) {
	ask := mining.NewQueryClient(c)
	got, err := ask.World(ctx, &mining.QueryWorldRequest{Id: id})
	if err != nil {
		return nil, plain(err)
	}
	if got.World.Width() <= pointsSide {
		return nil, errors.New("this world is not wide enough for a match against Beep yet")
	}
	if got.World.Round != nil && got.World.Round.Playing() {
		return nil, errors.New("the chain is playing this world's next board. Beep waits until it is done")
	}
	picture, err := ask.Picture(ctx, &mining.QueryPictureRequest{Id: id})
	if err != nil {
		return nil, plain(err)
	}
	all := calmest(picture.Points, int(picture.Side))
	at := all[((place%len(all))+len(all))%len(all)]
	land, err := ask.Piece(ctx, &mining.QueryPieceRequest{Id: id, X: uint32(at[0] / landSide), Y: uint32(at[1] / landSide)})
	if err != nil {
		return nil, plain(err)
	}
	out := &groundView{X: at[0], Y: at[1], Board: make([]byte, 0, groundSide*groundSide/8)}
	for y := range groundSide {
		from := ((at[1]%landSide+y)*landSide + at[0]%landSide) / 8
		out.Board = append(out.Board, land.Board[from:from+groundSide/8]...)
	}
	return out, nil
}
