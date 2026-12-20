package worldchain

// Matching public/life.js means that only occupancy determines a repeated
// shape. A surviving cell keeps its colour, including on the terminal step.
type shape struct {
	classic     [16]uint64
	alive, a, b uint32
}

func shapeOf(board []byte) shape {
	s := shape{a: 0x811c9dc5, b: 0x01000193}
	for i, cell := range board {
		if cell == 0 {
			continue
		}
		s.alive++
		if len(board) == 32*32 {
			s.classic[i/64] |= 1 << (i % 64)
		} else {
			// Uint32 overflow corresponds to JavaScript Math.imul followed by >>> 0.
			j := uint32(i)
			s.a = (s.a ^ (j & 0xffff)) * 16777619
			s.a = (s.a ^ (j >> 16)) * 16777619
			s.b = (s.b ^ (j * 2654435761)) * 2246822519
		}
	}
	return s
}

func step(board, next []byte, n int) {
	for y := 0; y < n; y++ {
		above, row, below := ((y+n-1)%n)*n, y*n, ((y+1)%n)*n
		for x := 0; x < n; x++ {
			left, right := (x+n-1)%n, (x+1)%n
			var parents [8]byte
			count := 0
			for _, i := range [8]int{
				above + left, above + x, above + right, row + left,
				row + right, below + left, below + x, below + right,
			} {
				if board[i] != 0 {
					parents[count] = board[i]
					count++
				}
			}
			i := row + x
			next[i] = 0
			if board[i] != 0 && (count == 2 || count == 3) {
				next[i] = board[i]
			} else if count == 3 {
				// A majority wins. Three distinct parents use the first in reading order.
				next[i] = parents[0]
				if parents[1] == parents[2] {
					next[i] = parents[1]
				}
			}
		}
	}
}

// replay accepts only validated drawings and a parent end board loaded by the keeper.
func replay(b Block, parentEnd string) (int, string, string) {
	n, cap := 32<<b.Level, 33<<b.Level
	board, next := make([]byte, n*n), make([]byte, n*n)
	place := func(drawing string, width, x, y int) {
		for i := 0; i < len(drawing); i++ {
			if drawing[i] == '1' {
				board[(y+i/width)*n+x+i%width] = byte(b.Color)
			}
		}
	}
	if b.Level == 0 {
		place(b.Small, 8, 3, 12)
		place(b.Big, 16, 13, 8)
	} else {
		half := n / 2
		for i := 0; i < len(parentEnd); i++ {
			board[(i/half)*n+i%half] = parentEnd[i] - '0'
		}
		place(b.Small, n/4, half+n/8, n/8)
		place(b.Big, half, half, half)
	}
	seen := make(map[shape]int)
	for gen := 0; ; gen++ {
		key := shapeOf(board)
		prev, repeated := seen[key]
		if key.alive == 0 || repeated || gen == cap {
			ending := "restless"
			switch {
			case key.alive == 0:
				ending = "empty"
			case repeated && gen-prev == 1:
				ending = "still"
			case repeated:
				ending = "loop"
			}
			for i := range board {
				board[i] += '0'
			}
			return gen, ending, string(board)
		}
		seen[key] = gen
		step(board, next, n)
		board, next = next, board
	}
}
