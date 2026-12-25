// Package daily gives everybody on the chain the same world of the Game of Life, a new one each day. The chain draws it
// out of its own newest block, it lives one generation a minute, and at midnight every validator plays it once and writes
// down how it ended. Nobody pays, nobody owns it, and no transaction reaches it. docs/WORLD-OF-THE-DAY.md explains it.
package daily

import (
	"bytes"
	"crypto/sha256"
	"encoding/binary"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/worldchain"
)

const (
	// Side is how wide the board is. It has no edges.
	Side = 64
	// Generations is how many a day has: one a minute.
	Generations = 24 * 60
	drawing     = 16
	daySeconds  = 86_400
)

// corners are where the three drawings lie: red above, green and blue below it.
var corners = [3][2]int{{24, 14}, {14, 34}, {34, 34}}

// Start lays out the board of a seed, row by row. A cell is empty (0), red (1), green (2) or blue (3).
func Start(seed []byte) []byte {
	board := make([]byte, Side*Side)
	for d, at := range corners {
		var chunk [32]byte
		for i := range drawing * drawing {
			if i%32 == 0 {
				chunk = sha256.Sum256(binary.BigEndian.AppendUint32(append(bytes.Clone(seed), byte(d)), uint32(i/32)))
			}
			if chunk[i%32] < 96 { // three cells in eight live, as in mining
				board[(at[1]+i/drawing)*Side+at[0]+i%drawing] = byte(d + 1)
			}
		}
	}
	return board
}

// Play gives the board after so many generations, and the generation from which on it only repeated itself. That is 0
// while it still changes. "each" sees every board on the way, the first one too. It may be nil.
func Play(seed []byte, generations int, each func(generation int, board []byte)) (board []byte, settled int) {
	board = Start(seed)
	next, seen := make([]byte, len(board)), map[[sha256.Size]byte]int{}
	for g := 0; ; g++ {
		if each != nil {
			each(g, board)
		}
		if settled == 0 {
			sum := sha256.Sum256(board)
			if before, ok := seen[sum]; ok {
				settled = max(before, 1)
			} else {
				seen[sum] = g
			}
		}
		if g >= generations {
			return board, settled
		}
		worldchain.Step(board, next, Side)
		board, next = next, board
	}
}

// finish plays the whole day and writes down how it ended.
func (d *Day) finish() {
	board, settled := Play(d.Seed, Generations, nil)
	sum := sha256.Sum256(board)
	count := func(color byte) uint32 { return uint32(bytes.Count(board, []byte{color})) }
	d.Finished, d.Settled, d.BoardHash = true, uint32(settled), sum[:]
	d.Red, d.Green, d.Blue = count(1), count(2), count(3)
}
