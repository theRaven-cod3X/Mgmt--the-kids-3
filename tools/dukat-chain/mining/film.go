package mining

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
)

// Growth is one time a world grew, as pictures to watch.
type Growth struct {
	Side        int      `json:"side"`
	Generations []uint64 `json:"generations"` // which generation each picture shows; the first is 0, the last the target
	Boards      [][]byte `json:"boards"`      // packed as in QueryWorldResponse
}

// Growths replays every time a world grew, from the board it began with. It takes at most "most" steps of the same
// length on each board, for a big one lives far too long to show every generation. What it returns is the history
// the chain has checked: the hashes of all of it have to lead to the world's own.
func (w World) Growths(chain string, first []byte, revisions []Revision, most uint64) ([]Growth, error) {
	head, board := w.Id, first
	if w.Match != nil {
		head = matchHead(w.Id, w.Match.Seed, first)
	}
	all := make([]Growth, 0, len(revisions)) // a list even when nothing has grown: the page counts it
	for _, r := range revisions {
		p := Puzzle{Chain: chain, World: w.Id, Head: head, Solver: r.Solver, Revision: r.Number, Target: r.Generations, Board: board}
		if err := p.check(); err != nil {
			return nil, err
		}
		g := Growth{Side: side(r.Number)}
		every := (p.Target + most - 1) / most
		now := p.start(r.Nonce)
		next := newBoard(now.n)
		for t := uint64(0); ; t++ {
			if t%every == 0 || t == p.Target {
				g.Generations, g.Boards = append(g.Generations, t), append(g.Boards, now.bytes())
			}
			if t == p.Target {
				break
			}
			now.step(next)
			now, next = next, now
		}
		if now.hash() != r.BoardHash {
			return nil, errors.New("this replay does not end as the chain says")
		}
		all, board = append(all, g), now.bytes()
		head = grownHead(head, r)
	}
	if head != w.Head {
		return nil, errors.New("this is not the world's whole history")
	}
	return all, nil
}

// matchHead commits to a match and the board it ended with.
func matchHead(id string, seed uint32, packed []byte) string {
	end := sha256.Sum256(packed)
	head := sha256.Sum256(fmt.Appendf(nil, "pip-match-end/1\n%s\n%d\n%x", id, seed, end))
	return hex.EncodeToString(head[:])
}
