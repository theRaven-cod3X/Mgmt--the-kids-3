package mining

import "strings"

// Matches from before the version "fairer-pip" foretell only whether anything lives. A chain that still has one waiting
// settles it by the rules it was played for.
const (
	oldTries = 6 // how many ideas Pip compared
	oldLook  = 4 // and how many generations he looked ahead
)

// oldDraws answers on one board where the player drew, with up to a quarter fewer squares.
func oldDraws(mine string, n int, seed uint32) []bool {
	mix := seed
	for i, c := range mine {
		if c == '1' {
			mix = (mix ^ uint32(i+1)) * 16777619
		}
	}
	roll := dice(mix ^ uint32(n))
	drawn := strings.Count(mine, "1")
	budget := min(len(mine)-drawn, drawn-roll.pick(drawn/4+1))
	best := make([]bool, len(mine))
	if budget == 0 {
		return best
	}
	bestLead := -len(mine)
	for range oldTries {
		his, left := make([]bool, len(mine)), budget
	shapes:
		for miss := 0; left > 0 && miss < 40; miss++ {
			shape := pipShapes[roll.pick(len(pipShapes))]
			x, y := roll.pick(n), roll.pick(n)
			if len(shape) > left {
				continue
			}
			spots := make([]int, len(shape))
			for i, at := range shape {
				spots[i] = (y+at[1])%n*n + (x+at[0])%n
				if mine[spots[i]] == '1' || his[spots[i]] {
					continue shapes
				}
			}
			for _, i := range spots {
				his[i] = true
			}
			left -= len(shape)
		}
		var open []int
		for i := range mine {
			if mine[i] != '1' && !his[i] {
				open = append(open, i)
			}
		}
		for ; left > 0; left-- {
			i := roll.pick(len(open))
			his[open[i]] = true
			open = append(open[:i], open[i+1:]...)
		}
		board := make([]byte, len(mine))
		for i := range board {
			if mine[i] == '1' {
				board[i] = 1
			} else if his[i] {
				board[i] = pipCell
			}
		}
		board = play(board, n, oldLook)
		if lead := held(board, pipCell) - held(board, 1); lead > bestLead {
			best, bestLead = his, lead
		}
	}
	return best
}

func (m *Match) settleOld(seed uint32) ([]byte, uint64) {
	m.PipSmall, m.PipBig = digits(oldDraws(m.Small, 8, seed)), digits(oldDraws(m.Big, 16, seed))
	all := m.Boards()
	m.PipGuess = "dies"
	if ahead := play(append([]byte{}, all[0]...), firstSide, oldLook); len(ahead)-held(ahead, 0) > 8 {
		m.PipGuess = "lives"
	}
	board := all[len(all)-1]
	yours, his := held(board, byte(m.Color)), held(board, pipCell)
	m.Lived = yours+his > 0
	truth := "dies"
	points, pipPoints := 0, 0
	if m.Lived {
		truth = "lives"
		points = share(yours, yours+his, 10)
		pipPoints = 10 - points
	}
	drawn := strings.Count(m.Small+m.Big, "1")
	points += share(min(100, share(yours, drawn, 100)), 100, 5) // how much of the player's own life survived
	if m.Guess == truth {
		points += 10
	}
	if m.PipGuess == truth {
		pipPoints += 10
	}
	m.decide(points, pipPoints)
	return board, uint64(len(all) - 1)
}
