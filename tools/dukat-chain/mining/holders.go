package mining

// Whoever holds the ground of a lantern game decides what grows there. The player's lands become meadows with animals, Pip's
// forests and temples, and Beep's rock and swamp with guards and monsters (../realm/nature.go). A planet has 64 by 64 lands, and
// each of them comes from 4 by 4 squares of the game's ground. public/world-seed.js works out the same, and a test compares
// the two.

const (
	holderReach = 8  // so many lands far a square is felt, less with each step
	lampHolds   = 12 // a lantern counts as so many squares of the side that lit it
)

// holding adds up whose life has been on each land: the player's, Pip's and Beep's.
type holding [3][shapeSide * shapeSide]int

func landOn(k int) int {
	const fine = groundSide / shapeSide
	return k/groundSide/fine*shapeSide + k%groundSide/fine
}

func (h *holding) add(cell byte, at, much int) {
	if cell != 0 {
		h[max(1, sideOf(cell))-1][landOn(at)] += much
	}
}

// holders says who holds each land: 0 nobody, 1 the player, 2 Pip and 3 Beep. Life nearby counts, and the nearest most.
func (h *holding) holders() []byte {
	out := make([]byte, shapeSide*shapeSide)
	for i := range out {
		x, y, most := i%shapeSide, i/shapeSide, 0
		var felt [3]int
		for v := max(0, y-holderReach+1); v <= min(shapeSide-1, y+holderReach-1); v++ {
			for u := max(0, x-holderReach+1); u <= min(shapeSide-1, x+holderReach-1); u++ {
				near := holderReach - max(x-u, u-x, y-v, v-y)
				for side := range felt {
					felt[side] += h[side][v*shapeSide+u] * near * near * near
				}
			}
		}
		for side, much := range felt {
			if much > most {
				out[i], most = byte(side+1), much
			}
		}
	}
	return out
}
