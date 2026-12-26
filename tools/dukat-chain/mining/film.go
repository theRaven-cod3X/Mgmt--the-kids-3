package mining

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"math"
	"sync"
)

// Growth is one time a world grew, as pictures to watch. All of them are packed as in QueryWorldResponse.
type Growth struct {
	Number      uint32   `json:"number"`
	Side        int      `json:"side"`
	Generations []uint64 `json:"generations"` // which generation each picture shows; the first is 0
	Boards      [][]byte `json:"boards"`      // every living cell
	Pip         [][]byte `json:"pip"`         // those of them that are Pip's
	Solvers     [][]byte `json:"solvers"`     // and those that came with another solver's drawing. The rest are the player's
	Target      uint64   `json:"target"`      // the generation the solver's answer had to reach. After it the board went on, one generation for each payment
	Own         bool     `json:"own"`         // the player solved this one, so its new cells that are not Pip's are the player's
}

// Known keeps the boards a replay has checked, so that the next one need not begin at the beginning. A world on the
// widest board goes on for ever, and its history with it.
type Known struct {
	mu     sync.Mutex
	boards map[string][3][]byte // by the head after each growth: every living cell, Pip's and the solvers'
}

const mostKnown = 512 // boards, at most 96 KB each

func (k *Known) get(head string) (b [3][]byte, ok bool) {
	k.mu.Lock()
	defer k.mu.Unlock()
	b, ok = k.boards[head]
	return b, ok
}

func (k *Known) add(head string, b [3][]byte) {
	k.mu.Lock()
	defer k.mu.Unlock()
	if k.boards == nil || len(k.boards) >= mostKnown {
		k.boards = map[string][3][]byte{}
	}
	k.boards[head] = b
}

// Growths replays the growths "from" to "to" of a world, in colours. "first" is the last board of the game it began
// with. It takes about "most" steps of the same length on each board, and half as many on the widest, for a big one
// lives far too long to show every generation. Which cells live is the history the chain has checked: the hashes of all of it
// have to lead to the world's own. Whose they are is no part of it. That follows from the game's rule of
// colours, with everyone else who solved a board as a third side. Pip draws a part of every new board (pipDraws). A world that was brought does not say who played it,
// so there the owner counts as the player.
func (w World) Growths(ctx context.Context, chain string, first []byte, revisions []Revision, most uint64, from, to int, known *Known) ([]Growth, error) {
	pip := make([]byte, len(first))
	for i, c := range first {
		if c == pipCell {
			pip[i] = 1
		}
	}
	now := [3][]byte{pack(first), pack(pip), make([]byte, len(first)/8)}
	heads, player := []string{w.Id}, w.Owner
	if w.Match != nil {
		heads[0], player = matchHead(w.Id, w.Match.Seed, now[0]), w.Match.Player
	} else if w.Lanterns != nil {
		heads[0], player = lanternHead(w.Id, now[0]), w.Lanterns.Player
		for i, c := range first {
			if c == beepCell { // Beep's squares are those of another side
				now[2][i/8] |= 1 << (i % 8)
			}
		}
	}
	begins := int(w.Begins())
	for i, r := range revisions {
		if r.Number != uint32(begins+i+1) {
			return nil, errHistory
		}
		head := grownHead(heads[i], r)
		if round := w.roundOn(r); round != nil {
			head = roundHead(head, *round)
		}
		heads = append(heads, head)
	}
	if heads[len(revisions)] != w.Head {
		return nil, errHistory
	}
	for to = min(to-begins, len(revisions)); to > 0 && revisions[to-1].Side > 0; to-- { // the chain's Picture shows the wide ones
	}
	from = max(from, begins+1)
	begin := 0
	for i := from - begins - 1; i > 0 && i <= len(revisions); i-- {
		if b, ok := known.get(heads[i]); ok {
			begin, now = i, b
			break
		}
	}
	all := []Growth{} // a list even when nothing has grown: the page counts it
	for i := begin; i < to; i++ {
		r := revisions[i]
		now = walkColored(Side(r.Number-1), now, r.Walked)
		walked := w.Walked // how far this board went on, until the next one or until now
		if i+1 < len(revisions) {
			walked = revisions[i+1].Walked
		}
		round, later := w.roundOn(r), uint64(0) // a world walks on only when its lanterns were played
		if round != nil {
			walked, later = 0, walked
		}
		if r.Number < uint32(from) {
			walked, later = 0, 0 // nobody watches this one
		}
		p := Puzzle{Chain: chain, World: w.Id, Head: heads[i], Solver: r.Solver, Revision: r.Number, Target: r.Generations, Board: now[0], Drawing: r.Drawing, Chance: r.Chance, Beep: w.Lanterns != nil}
		if err := p.check(); err != nil {
			return nil, err
		}
		g := Growth{Number: r.Number, Side: Side(r.Number), Target: p.Target, Own: r.Solver == player}
		most := most
		if r.Number >= topRevision {
			most = (most + 1) / 2
		}
		every := (p.Target + most - 1) / most
		b := p.colored(r.Nonce, now, g.Own)
		for t := uint64(0); ; t++ {
			if t == p.Target {
				if b.now.all.hash() != r.BoardHash {
					return nil, errors.New("this replay does not end as the chain says")
				}
				// Kept without the generations after it, because those go on while the world carries payments.
				now = [3][]byte{b.now.all.bytes(), b.now.pip.bytes(), b.now.solver.bytes()}
				if round == nil {
					known.add(heads[i+1], now)
				}
			}
			if r.Number >= uint32(from) && (t%every == 0 || t == p.Target || t == p.Target+walked) {
				g.Generations, g.Boards = append(g.Generations, t), append(g.Boards, b.now.all.bytes())
				g.Pip, g.Solvers = append(g.Pip, b.now.pip.bytes()), append(g.Solvers, b.now.solver.bytes())
			}
			if t == p.Target+walked {
				break
			}
			b.step()
		}
		if r.Number >= uint32(from) {
			all = append(all, g)
		}
		if round != nil {
			end, parts, err := round.play(boardOfParts(now, byte(w.Lanterns.Color)), w.Lanterns.Color)
			if err != nil {
				return nil, err
			}
			now = partsOf(end)
			known.add(heads[i+1], now)
			if r.Number >= uint32(from) {
				g := LanternFilm(parts, most)[0]
				g.Number = r.Number
				if later > 0 {
					on := walkColored(roundSide, now, later)
					g.Generations, g.Boards = append(g.Generations, g.Target+later), append(g.Boards, on[0])
					g.Pip, g.Solvers = append(g.Pip, on[1]), append(g.Solvers, on[2])
				}
				all = append(all, g)
			}
		}
		if err := ctx.Err(); err != nil {
			return nil, err
		}
	}
	return all, nil
}

// Begins is the revision of a world's first board: 0 for 32 by 32, and 3 for the 256 by 256 that a lantern game ends with.
func (w World) Begins() uint32 {
	if w.Lanterns != nil {
		return lanternRevision
	}
	return 0
}

var errHistory = errors.New("this is not the world's whole history")

// walkColored moves a board of any side on by n generations, with its colours.
func walkColored(n int, before [3][]byte, generations uint64) [3][]byte {
	if generations == 0 {
		return before
	}
	r := newColoredRun(colored{unpack(n, before[0]), unpack(n, before[1]), unpack(n, before[2])})
	for range generations {
		r.step()
	}
	return r.now.packed(n)
}

// WalkFirst moves a world's first board on, in the numbers of Match.Boards. Nobody has solved it, so the third side is Beep's.
func WalkFirst(first []byte, generations uint64) []byte {
	pip, beep, own := make([]byte, len(first)), make([]byte, len(first)), byte(1)
	for i, c := range first {
		if c == pipCell {
			pip[i] = 1
		} else if c == beepCell {
			beep[i] = 1
		} else if c != 0 {
			own = c
		}
	}
	now := walkColored(int(math.Sqrt(float64(len(first)))), [3][]byte{pack(first), pack(pip), pack(beep)}, generations)
	out := make([]byte, len(first))
	for i := range out {
		if now[1][i/8]>>(i%8)&1 == 1 {
			out[i] = pipCell
		} else if now[2][i/8]>>(i%8)&1 == 1 {
			out[i] = beepCell
		} else if now[0][i/8]>>(i%8)&1 == 1 {
			out[i] = own
		}
	}
	return out
}

// colored is a board that also knows whose its living cells are. A cell in neither of the last two is the player's.
type colored struct{ all, pip, solver *board }

func newColored(n int) colored { return colored{newBoard(n), newBoard(n), newBoard(n)} }

// coloredRun plays a coloured board on, and leaves out what stands still as run does.
type coloredRun struct {
	now, next    colored
	moved, moves []bool
}

func newColoredRun(b colored) *coloredRun {
	r := &coloredRun{now: b, next: newColored(b.all.n), moved: everyTile(b.all), moves: everyTile(b.all)}
	return r
}

// pipDraws says which cells of a new drawing count as Pip's, 64 of them at a time: the small drawing while a world
// gets wider, and the left half of the one drawing in every later round. So Pip stays in a world however long it lives.
func (p Puzzle) pipDraws(b *board, word int) bool {
	x, y, half := word%b.w, word/b.w, b.w/2
	if Rounds(p.Revision) > 1 {
		return x%half < half/2
	}
	return x >= half && y < b.n/2
}

// beepDraws says the same for Beep, where he plays: as many new cells as the player and Pip have together.
func (p Puzzle) beepDraws(b *board, word int) bool {
	x, y, half := word%b.w, word/b.w, b.n/2
	if !p.Beep {
		return false
	}
	if Rounds(p.Revision) > 1 {
		return x%(b.w/2) >= b.w/4
	}
	return x >= b.w/2 && y >= half+half*3/8
}

// colored is start with the colours of the world so far, ready to play.
func (p Puzzle) colored(nonce uint64, before [3][]byte, own bool) *coloredRun {
	b := p.tinted(nonce, before, own)
	b.drawnBy(p, nonce, Side(p.Revision-1)) // each answer is of who gave it
	return newColoredRun(b)
}

// tinted gives the squares that chance has drawn their colours. Pip has his part of the new cells, and the solver the rest.
// They have the player's colour when the player solved it. Where Beep plays, the third side is his alone.
func (p Puzzle) tinted(nonce uint64, before [3][]byte, own bool) colored {
	b := colored{all: p.start(nonce)}
	old := Side(p.Revision - 1)
	lay := func(packed []byte) *board {
		on := newBoard(b.all.n)
		for i := range old * old {
			if packed[i/8]>>(i%8)&1 == 1 {
				on.set(i%old, i/old)
			}
		}
		return on
	}
	b.pip, b.solver = lay(before[1]), lay(before[2])
	for i, theirs := range lay(before[0]).cells {
		added := b.all.cells[i] &^ theirs
		if p.pipDraws(b.all, i) {
			b.pip.cells[i] |= added
		} else if p.beepDraws(b.all, i) || !p.Beep && !own {
			b.solver.cells[i] |= added
		}
	}
	return b
}

func (r *coloredRun) step() {
	r.now.all.eachPart(func(part rows) {
		r.now.all.tilesOf(part, r.moved, r.moves, func(x, left, right, top int) bool {
			differs := r.now.all.stepTile(r.next.all, x, left, right, top)
			return r.now.stepTile(r.next, x, left, right, top) || differs
		})
	})
	r.now, r.next = r.next, r.now
	r.moved, r.moves = r.moves, r.moved
}

func (r *coloredRun) board() colored { return r.now }

// stepTile colours the next generation of one tile, 64 cells at a time, and says whether that differs from what stood
// there. A survivor keeps its colour. A new cell takes the colour of most of its three parents, or of the first in reading
// order when all three differ, as in the game (public/life.js).
func (b colored) stepTile(next colored, x, l, r, top int) bool {
	n, w := b.all.n, b.all.w
	var differs uint64
	for y := top; y < top+tileRows; y++ {
		rows := [3]int{(y + n - 1) % n * w, y * w, (y + 1) % n * w}
		at := rows[1] + x
		born := next.all.cells[at] &^ b.all.cells[at]
		stays := next.all.cells[at] & b.all.cells[at]
		var pips, solvers uint64
		if born != 0 {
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
		pips, solvers = stays&b.pip.cells[at]|born&pips, stays&b.solver.cells[at]|born&solvers
		differs |= next.pip.cells[at] ^ pips | next.solver.cells[at] ^ solvers
		next.pip.cells[at], next.solver.cells[at] = pips, solvers
	}
	return differs != 0
}

// matchHead commits to a match and the board it ended with.
func matchHead(id string, seed uint32, packed []byte) string {
	end := sha256.Sum256(packed)
	head := sha256.Sum256(fmt.Appendf(nil, "pip-match-end/1\n%s\n%d\n%x", id, seed, end))
	return hex.EncodeToString(head[:])
}
