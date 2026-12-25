package mining

import "sync"

// run plays a board on and leaves out what stands still. Most of an old world is still lifes and blinkers, which look
// as they did two generations ago. The board that is written next holds exactly that generation, so a tile whose
// surroundings have not changed since then is already right.
type run struct {
	now, next *board
	moved     []bool // for each tile of now: it differs from two generations ago
	moves     []bool // the same for next, while it is written
}

const tileRows = 16 // a tile is one word wide

// everyTile says that everything moves: at first the other board holds no earlier generation.
func everyTile(b *board) []bool {
	all := make([]bool, b.w*b.n/tileRows)
	for i := range all {
		all[i] = true
	}
	return all
}

func newRun(b *board) *run { return &run{b, newBoard(b.n), everyTile(b), everyTile(b)} }

func (r *run) step() {
	if r.now.n >= 2048 {
		var all sync.WaitGroup
		for part := range split(r.now.n) {
			all.Go(func() {
				r.now.tilesOf(part, r.moved, r.moves, func(x, left, right, top int) bool { return r.now.stepTile(r.next, x, left, right, top) })
			})
		}
		all.Wait()
		r.now, r.next = r.next, r.now
		r.moved, r.moves = r.moves, r.moved
		return
	}
	r.now.tiles(r.moved, r.moves, func(x, left, right, top int) bool { return r.now.stepTile(r.next, x, left, right, top) })
	r.now, r.next = r.next, r.now
	r.moved, r.moves = r.moves, r.moved
}

// tiles steps every tile that has moved or lies beside one that has.
func (b *board) tiles(moved, moves []bool, step func(x, left, right, top int) bool) {
	b.tilesOf(rows{0, b.n}, moved, moves, step)
}

func (b *board) tilesOf(part rows, moved, moves []bool, step func(x, left, right, top int) bool) {
	w, down := b.w, b.n/tileRows
	for y := part.from / tileRows; y < part.to/tileRows; y++ {
		up, at, below := moved[(y+down-1)%down*w:][:w], moved[y*w:][:w], moved[(y+1)%down*w:][:w]
		for x := range w {
			l, r := x-1, x+1
			if l < 0 {
				l = w - 1
			}
			if r == w {
				r = 0
			}
			near := at[x] || at[l] || at[r] || up[x] || up[l] || up[r] || below[x] || below[l] || below[r]
			moves[y*w+x] = near && step(x, l, r, y*tileRows)
		}
	}
}

// stepTile writes the next generation of one tile, and says whether that differs from what stood there.
func (b *board) stepTile(next *board, x, l, r, top int) bool {
	n, w := b.n, b.w
	c := b.cells
	above := (top + n - 1) % n * w
	row := top * w
	// Each row is needed three times, so its cells are lined up once: left and right neighbours in place.
	u := c[above+x]
	ul, ur := u<<1|c[above+l]>>63, u>>1|c[above+r]<<63
	m := c[row+x]
	ml, mr := m<<1|c[row+l]>>63, m>>1|c[row+r]<<63
	var differs uint64
	for y := top; y < top+tileRows; y++ {
		below := row + w
		if y == n-1 {
			below = 0
		}
		d := c[below+x]
		dl, dr := d<<1|c[below+l]>>63, d>>1|c[below+r]<<63
		s1, c1 := ul^u^ur, ul&u|ur&(ul^u)
		s2, c2 := dl^d^dr, dl&d|dr&(dl^d)
		s3, c3 := ml^mr, ml&mr
		ones, c4 := s1^s2^s3, s1&s2|s3&(s1^s2)
		one := (c1 ^ c2 ^ c3 ^ c4) &^ (c1&c2 | c3&c4)
		out := one & (ones | m)
		differs |= out ^ next.cells[row+x]
		next.cells[row+x] = out
		u, ul, ur, m, ml, mr, row = m, ml, mr, d, dl, dr, below
	}
	return differs != 0
}
