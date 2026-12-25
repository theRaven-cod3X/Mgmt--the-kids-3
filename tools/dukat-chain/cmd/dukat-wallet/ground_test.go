package main

import "testing"

// The pieces for a match against Beep lie on the board, each once, and the ones where a little lives come first.
func TestCalmestPieces(t *testing.T) {
	for _, side := range []int{1024, 2048, 4096, 8192, 16384} {
		points := make([]byte, pointsSide*pointsSide)
		for i := range points {
			points[i] = 200 // crowded everywhere
		}
		wide := groundSide * pointsSide / side
		atX, atY := 3, 2
		for y := range wide {
			for x := range wide {
				points[(atY*wide+y)*pointsSide+atX*wide+x] = 8 // but here
			}
		}
		all := calmest(points, side)
		if all[0] != [2]int{atX * groundSide, atY * groundSide} {
			t.Errorf("%d: the first piece is %v", side, all[0])
		}
		seen := map[[2]int]bool{}
		for _, at := range all {
			if seen[at] || at[0]%groundSide != 0 || at[1]%groundSide != 0 || at[0] >= side || at[1] >= side {
				t.Errorf("%d: a piece at %v", side, at)
			}
			seen[at] = true
		}
		if len(all) != groundsKept {
			t.Errorf("%d: %d pieces", side, len(all))
		}
	}
}
