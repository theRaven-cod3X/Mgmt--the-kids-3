package mining

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
)

// Growth is one time a world grew, as pictures to watch. All of them are packed as in QueryWorldResponse.
type Growth struct {
	Side        int      `json:"side"`
	Generations []uint64 `json:"generations"` // which generation each picture shows; the first is 0
	Boards      [][]byte `json:"boards"`      // every living cell
	Pip         [][]byte `json:"pip"`         // those of them that are Pip's
	Solvers     [][]byte `json:"solvers"`     // and those that came with another solver's drawings. The rest are the player's
	Target      uint64   `json:"target"`      // the generation the solver's answer had to reach. After it the board went on, one generation for each payment
	Own         bool     `json:"own"`         // the player solved this one, so its new cells are the player's too
}

// Growths replays every time a world grew, from the board it began with, in colours. It takes at most "most" steps of
// the same length on each board, for a big one lives far too long to show every generation. Which cells live is the
// history the chain has checked: the hashes of all of it have to lead to the world's own. Whose they are the chain does
// not keep. That follows from the game's rule of colours, with everyone else who solved a board as a third side. A world
// that was brought does not say who played it, so there the owner counts as the player.
func (w World) Growths(chain string, first []byte, revisions []Revision, most uint64) ([]Growth, error) {
	head, board, player := w.Id, pack(first), w.Owner
	if w.Match != nil {
		player = w.Match.Player
		head = matchHead(w.Id, w.Match.Seed, board)
	}
	pip := make([]byte, len(first))
	for i, c := range first {
		if c == pipCell {
			pip[i] = 1
		}
	}
	whose := [2][]byte{pack(pip), make([]byte, len(board))}
	all := make([]Growth, 0, len(revisions)) // a list even when nothing has grown: the page counts it
	if len(revisions) > 0 {
		board, whose = walkColored(firstSide, board, whose, revisions[0].Walked)
	}
	for i, r := range revisions {
		walked := w.Walked // how far this board went on, until the next one or until now
		if i+1 < len(revisions) {
			walked = revisions[i+1].Walked
		}
		p := Puzzle{Chain: chain, World: w.Id, Head: head, Solver: r.Solver, Revision: r.Number, Target: r.Generations, Board: board}
		if err := p.check(); err != nil {
			return nil, err
		}
		g := Growth{Side: side(r.Number), Target: p.Target, Own: r.Solver == player}
		every := (p.Target + most - 1) / most
		now := p.colored(r.Nonce, whose, g.Own)
		next := colored{newBoard(g.Side), newBoard(g.Side), newBoard(g.Side)}
		hash := ""
		for t := uint64(0); ; t++ {
			if t == p.Target {
				hash = now.all.hash()
			}
			if t%every == 0 || t == p.Target || t == p.Target+walked {
				g.Generations, g.Boards = append(g.Generations, t), append(g.Boards, now.all.bytes())
				g.Pip, g.Solvers = append(g.Pip, now.pip.bytes()), append(g.Solvers, now.solver.bytes())
			}
			if t == p.Target+walked {
				break
			}
			now.step(next)
			now, next = next, now
		}
		if hash != r.BoardHash {
			return nil, errors.New("this replay does not end as the chain says")
		}
		all, board = append(all, g), now.all.bytes()
		whose = [2][]byte{now.pip.bytes(), now.solver.bytes()}
		head = grownHead(head, r)
	}
	if head != w.Head {
		return nil, errors.New("this is not the world's whole history")
	}
	return all, nil
}

// walkColored moves a packed board of any side on by n generations, with its colours.
func walkColored(n int, packed []byte, whose [2][]byte, generations uint64) ([]byte, [2][]byte) {
	if generations == 0 {
		return packed, whose
	}
	now := colored{unpack(n, packed), unpack(n, whose[0]), unpack(n, whose[1])}
	next := colored{newBoard(now.all.n), newBoard(now.all.n), newBoard(now.all.n)}
	for range generations {
		now.step(next)
		now, next = next, now
	}
	return now.all.packed(n), [2][]byte{now.pip.packed(n), now.solver.packed(n)}
}

// WalkFirst moves a world's first board on, in the numbers of Match.Boards. Nobody has solved it, so it has no third side.
func WalkFirst(first []byte, generations uint64) []byte {
	pip, own := make([]byte, len(first)), byte(1)
	for i, c := range first {
		if c == pipCell {
			pip[i] = 1
		} else if c != 0 {
			own = c
		}
	}
	board, whose := walkColored(firstSide, pack(first), [2][]byte{pack(pip), make([]byte, len(first)/8)}, generations)
	out := make([]byte, len(first))
	for i := range out {
		if whose[0][i/8]>>(i%8)&1 == 1 {
			out[i] = pipCell
		} else if board[i/8]>>(i%8)&1 == 1 {
			out[i] = own
		}
	}
	return out
}

// colored is a board that also knows whose its living cells are. A cell in neither of the last two is the player's.
type colored struct{ all, pip, solver *board }

// colored is start with the colours of the world so far. Everything outside the old world is the solver's, or the
// player's own.
func (p Puzzle) colored(nonce uint64, whose [2][]byte, own bool) colored {
	b := colored{all: p.start(nonce)}
	old := b.all.n / 2
	lay := func(packed []byte) *board {
		on := newBoard(b.all.n)
		for i := range old * old {
			if packed[i/8]>>(i%8)&1 == 1 {
				on.set(i%old, i/old)
			}
		}
		return on
	}
	b.pip, b.solver = lay(whose[0]), lay(whose[1])
	if before := lay(p.Board); !own {
		for i := range before.cells {
			b.solver.cells[i] |= b.all.cells[i] &^ before.cells[i]
		}
	}
	return b
}

// step plays one generation, 64 cells at a time. A survivor keeps its colour. A new cell takes the colour of most of
// its three parents, or of the first in reading order when all three differ, as in the game (public/life.js).
func (b colored) step(next colored) {
	b.all.step(next.all)
	n, w := b.all.n, b.all.w
	for y := range n {
		rows := [3]int{(y + n - 1) % n * w, y * w, (y + 1) % n * w}
		for x := range w {
			at := rows[1] + x
			born := next.all.cells[at] &^ b.all.cells[at]
			stays := next.all.cells[at] & b.all.cells[at]
			var pips, solvers uint64
			if born != 0 {
				l, r := (x+w-1)%w, (x+1)%w
				var seen, firstPip, firstSolver uint64
				var onePip, twoPip, oneSolver, twoSolver uint64 // at least so many parents
				for i := range 9 {
					if i == 4 {
						continue
					}
					near := func(cells []uint64) uint64 {
						row := cells[rows[i/3]:][:w]
						switch i % 3 {
						case 0:
							return row[x]<<1 | row[l]>>63
						case 1:
							return row[x]
						}
						return row[x]>>1 | row[r]<<63
					}
					alive, pip, solver := near(b.all.cells), near(b.pip.cells), near(b.solver.cells)
					firstPip |= pip &^ seen
					firstSolver |= solver &^ seen
					seen |= alive
					twoPip |= onePip & pip
					onePip |= pip
					twoSolver |= oneSolver & solver
					oneSolver |= solver
				}
				differ := onePip &^ twoPip & (oneSolver &^ twoSolver)
				pips, solvers = twoPip|differ&firstPip, twoSolver|differ&firstSolver
			}
			next.pip.cells[at] = stays&b.pip.cells[at] | born&pips
			next.solver.cells[at] = stays&b.solver.cells[at] | born&solvers
		}
	}
}

// matchHead commits to a match and the board it ended with.
func matchHead(id string, seed uint32, packed []byte) string {
	end := sha256.Sum256(packed)
	head := sha256.Sum256(fmt.Appendf(nil, "pip-match-end/1\n%s\n%d\n%x", id, seed, end))
	return hex.EncodeToString(head[:])
}
