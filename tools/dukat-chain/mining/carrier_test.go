package mining

import (
	"bytes"
	"math/rand"
	"testing"
)

// A board of 32 by 32 is played as four copies side by side. This plays it alone, cell by cell.
func TestASmallBoardGoesOnAsItWouldAlone(t *testing.T) {
	random := rand.New(rand.NewSource(7))
	const n = firstSide
	cells := make([]byte, n*n)
	for i := range cells {
		if random.Intn(3) == 0 {
			cells[i] = 1
		}
	}
	now := unpack(n, pack(cells))
	if !bytes.Equal(now.packed(n), pack(cells)) {
		t.Fatal("unpack and packed are no pair")
	}
	next := newBoard(now.n)
	for range 200 {
		after := make([]byte, n*n)
		for i := range cells {
			near := 0
			for dy := -1; dy <= 1; dy++ {
				for dx := -1; dx <= 1; dx++ {
					if dx != 0 || dy != 0 {
						near += int(cells[(i/n+dy+n)%n*n+(i%n+dx+n)%n])
					}
				}
			}
			if near == 3 || near == 2 && cells[i] == 1 {
				after[i] = 1
			}
		}
		cells = after
		now.step(next)
		now, next = next, now
	}
	if !bytes.Equal(now.packed(n), pack(cells)) {
		t.Fatal("the copies went another way")
	}
}
