package mining

import (
	"math/bits"
	"slices"
	"strings"
)

// Pip's answer in a match, the same as pipAnswers in public/duel.js for the same drawings and seed.
//
// Pip wants a close match, whatever the player draws. He has 24 ideas, many of them borrowed from the player's own shapes,
// and plays each to its end in his head. He takes the one that ends nearest to a small lead for one side or the other;
// which side and how small is up to chance. His prophecy is what came out most often in his first three ideas, so he can be
// wrong about the one he takes. So no drawing beats him nearly every time, and a beginner is not lost against him.

const (
	pipCell    = 4 // after red, green and blue
	pipIdeas   = 24
	pipTrusted = 3 // his prophecy comes from the first ones
	pipClose   = 4 // how far from even he aims at most
	bigSide    = 16
	smallSide  = 8
)

// dice is the small repeatable random source of public/duel.js (mulberry32). pick is Math.floor(roll() * n) there.
type dice uint32

func (d *dice) pick(n int) int {
	*d += 0x6D2B79F5
	a := uint32(*d)
	x := (a ^ a>>15) * (1 | a)
	x = (x + (x^x>>7)*(61|x)) ^ x
	return int(uint64(x^x>>14) * uint64(n) >> 32)
}

// The shapes he knows: a block, a blinker, a glider and the r-pentomino, as steps right and down. He also draws them when a
// world grows (hand.go), so a change here changes which boards the searches find.
var pipShapes = [][][2]int{
	{{0, 0}, {1, 0}, {0, 1}, {1, 1}},
	{{0, 0}, {1, 0}, {2, 0}},
	{{1, 0}, {2, 1}, {0, 2}, {1, 2}, {2, 2}},
	{{1, 0}, {2, 0}, {0, 1}, {1, 1}, {1, 2}},
}

// In a match he knows a T too, which grows and then stands still.
var matchShapes = append(slices.Clone(pipShapes), [][2]int{{0, 0}, {1, 0}, {2, 0}, {1, 1}})

// pipAnswers gives his squares on the bigger board and his prophecy. Both follow from the drawings and the seed alone.
func pipAnswers(small, big string, seed uint32) (string, string) {
	mix, used := seed, 0
	for i, c := range small + big {
		if c == '1' {
			mix = (mix ^ uint32(i+1)) * 16777619
			used++
		}
	}
	roll := dice(mix)
	budget := min(strings.Count(big, "0"), used-roll.pick(used/20+1))
	aim := roll.pick(2*pipClose) - pipClose // the lead he would like, never none: a draw is dull
	if aim >= 0 {
		aim++
	}
	seen := map[string]int{}
	best, least := "", 0
	for i := range pipIdeas {
		his := digits(roll.idea(small, big, budget, i%4 < 3))
		mine, theirs := lastSquares(small, big, his)
		if i < pipTrusted {
			seen[ending(used+budget, mine+theirs)]++
		}
		points, pipPoints := squarePoints(mine, theirs, used, budget)
		if off := max(pipPoints-points-aim, aim-pipPoints+points); best == "" || off < least {
			best, least = his, off
		}
	}
	guess := "few"
	for _, count := range []string{"same", "more"} {
		if seen[count] > seen[guess] {
			guess = count
		}
	}
	return best, guess
}

// idea is one of his answers: so many squares, all where nobody drew. He borrows the player's shapes first if he is to,
// turned and moved, and goes on with his own.
func (d *dice) idea(small, big string, left int, borrows bool) []bool {
	his := make([]bool, len(big))
	free := func(i int) bool { return big[i] != '1' && !his[i] }
	if borrows {
		for _, from := range []struct {
			drawing string
			wide    int
		}{{big, bigSide}, {small, smallSide}} {
			turns, flipped, right, down := d.pick(4), d.pick(2) == 1, d.pick(bigSide), d.pick(bigSide)
			for i, c := range from.drawing {
				if c != '1' || left == 0 {
					continue
				}
				x, y := i%from.wide, i/from.wide
				if flipped {
					x = from.wide - 1 - x
				}
				for range turns {
					x, y = y, from.wide-1-x
				}
				if at := (y+down)%bigSide*bigSide + (x+right)%bigSide; free(at) {
					his[at] = true
					left--
				}
			}
		}
	}
	for turn := 40; left > 0 && turn > 0; turn-- {
		shape := matchShapes[d.pick(len(matchShapes))]
		x, y := d.pick(bigSide), d.pick(bigSide)
		spots := make([]int, len(shape))
		for i, at := range shape {
			spots[i] = (y+at[1])%bigSide*bigSide + (x+at[0])%bigSide
		}
		if len(shape) > left || slices.ContainsFunc(spots, func(i int) bool { return !free(i) }) {
			continue
		}
		for _, i := range spots {
			his[i] = true
		}
		left -= len(shape)
	}
	// What is left over goes on single squares, so a crowded board still gets an answer.
	var open []int
	for i := range his {
		if free(i) {
			open = append(open, i)
		}
	}
	for ; left > 0; left-- {
		i := d.pick(len(open))
		his[open[i]] = true
		open = slices.Delete(open, i, i+1)
	}
	return his
}

// grid is the first board as one number for each row, a bit for each square.
type grid [firstSide]uint32

func (r *grid) lay(drawing string, n, left, top int) {
	for i, c := range drawing {
		if c == '1' {
			r[top+i/n] |= 1 << (left + i%n)
		}
	}
}

func (r *grid) held() (n int) {
	for _, row := range r {
		n += bits.OnesCount32(row)
	}
	return n
}

// lastSquares says how many squares each side holds when these drawings have been played to their end. It is what Boards
// ends with (a test compares them), but 32 squares at a time, because Pip plays 24 boards for one answer.
func lastSquares(small, big, hisBig string) (int, int) {
	var mine, his grid
	mine.lay(small, smallSide, 3, 12)
	mine.lay(big, bigSide, 13, 8)
	his.lay(hisBig, bigSide, 13, 8)
	var seen []grid
	for {
		var all grid
		for y := range all {
			all[y] = mine[y] | his[y]
		}
		if len(seen) >= gameLimit || all == (grid{}) || slices.Contains(seen, all) {
			return mine.held(), his.held()
		}
		seen = append(seen, all)
		var nextMine, nextHis grid
		for y := range all {
			// One, two and four count the living neighbours of each square; "some" and "most" are one and at least two of Pip's.
			var one, two, four, some, most uint32
			for k := range 9 {
				if k == 4 {
					continue // the square itself
				}
				near, by := (y+firstSide-1+k/3)%firstSide, 1-k%3
				a, p := bits.RotateLeft32(all[near], by), bits.RotateLeft32(his[near], by)
				carry := one & a
				one ^= a
				four |= two & carry
				two ^= carry
				most |= some & p
				some ^= p
			}
			stays := two &^ four // two or three neighbours
			born := one & stays &^ all[y]
			nextMine[y] = mine[y]&stays | born&^most
			nextHis[y] = his[y]&stays | born&most
		}
		mine, his = nextMine, nextHis
	}
}
