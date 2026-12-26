package mining

import (
	"fmt"
	"math/rand"
	"slices"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
)

// sketch is what a player draws on the two boards.
type sketch struct{ small, big []byte }

func (s sketch) count() (small, big int) {
	return strings.Count(string(s.small), "1"), strings.Count(string(s.big), "1")
}
func (s sketch) fits() bool {
	return Match{Small: string(s.small), Big: string(s.big), Color: 1, Guess: "same"}.validate() == nil
}
func (s sketch) copy() sketch { return sketch{slices.Clone(s.small), slices.Clone(s.big)} }
func (s sketch) String() string {
	var out strings.Builder
	for _, b := range []struct {
		cells []byte
		n     int
	}{{s.small, smallSide}, {s.big, bigSide}} {
		for row := range slices.Chunk(b.cells, b.n) {
			out.WriteString(strings.NewReplacer("0", ".", "1", "#").Replace(string(row)) + "\n")
		}
		out.WriteString("\n")
	}
	return out.String()
}
func empty() sketch {
	return sketch{[]byte(strings.Repeat("0", 64)), []byte(strings.Repeat("0", 256))}
}

// What a beginner taps, and some more shapes for the search.
var (
	menu = [][]string{{"##", "##"}, {"###"}, {".#.", "..#", "###"}, {".##", "##.", ".#."}}
	more = append(slices.Clone(menu), []string{"###", ".#."}, []string{"###", "#.."}, []string{"#.", "##"}, []string{".#.....", "...#...", "##..###"},
		[]string{".###", "###."}, []string{"#####"}, []string{"##########"})
)

// lay puts a shape on a board of n by n, turned by chance. What reaches over the edge is left out.
func lay(board []byte, n int, shape []string, r *rand.Rand) {
	left, top, turns := r.Intn(n), r.Intn(n), r.Intn(4)
	for y, row := range shape {
		for x, c := range row {
			high, wide := len(shape), len(row)
			dx, dy := x, y
			for range turns {
				dx, dy, high, wide = high-1-dy, dx, wide, high
			}
			if c == '#' && left+dx < n && top+dy < n {
				board[(top+dy)*n+left+dx] = '1'
			}
		}
	}
}

func until(from sketch, draw func(sketch)) sketch {
	for {
		s := from.copy()
		draw(s)
		if s.fits() {
			return s
		}
	}
}

// beginner taps a few shapes down on both boards.
func beginner(r *rand.Rand) sketch {
	return until(empty(), func(s sketch) {
		for range 1 + r.Intn(3) {
			lay(s.small, smallSide, menu[r.Intn(len(menu))], r)
		}
		for range 2 + r.Intn(6) {
			lay(s.big, bigSide, menu[r.Intn(len(menu))], r)
		}
	})
}

func anything(r *rand.Rand) sketch {
	return until(empty(), func(s sketch) {
		if r.Intn(3) == 0 {
			for _, board := range [][]byte{s.small, s.big} {
				full := r.Intn(45)
				for i := range board {
					if r.Intn(100) < full {
						board[i] = '1'
					}
				}
			}
			return
		}
		for range r.Intn(4) {
			lay(s.small, smallSide, more[r.Intn(len(more))], r)
		}
		for range r.Intn(7) {
			lay(s.big, bigSide, more[r.Intn(len(more))], r)
		}
	})
}

// changed is nearly the same drawing: a square more or less, another shape, or everything moved.
func changed(from sketch, r *rand.Rand) sketch {
	return until(from, func(s sketch) {
		for range 1 + r.Intn(4) {
			board, n := s.big, bigSide
			if r.Intn(3) == 0 {
				board, n = s.small, smallSide
			}
			switch r.Intn(4) {
			case 0, 1:
				board[r.Intn(len(board))] ^= 1
			case 2:
				lay(board, n, more[r.Intn(len(more))], r)
			case 3:
				by := 1 + r.Intn(len(board)-1)
				copy(board, append(slices.Clone(board[by:]), board[:by]...))
			}
		}
	})
}

var guesses = []string{"few", "same", "more"}

// tried is a drawing and how often it won with each prophecy.
type tried struct {
	sketch
	won    [3]int
	played int
}

func (t *tried) best() (rate float64, guess string) {
	for i, n := range t.won {
		if now := float64(n) / float64(t.played); guess == "" || now > rate {
			rate, guess = now, guesses[i]
		}
	}
	return
}

// play plays more matches, each on another hash.
func (t *tried) play(matches int, r *rand.Rand) {
	small, big := string(t.small), string(t.big)
	a, b := t.count()
	for range matches {
		his, guess := pipAnswers(small, big, r.Uint32())
		drew := strings.Count(his, "1")
		yours, theirs := lastSquares(small, big, his)
		points, pipPoints := squarePoints(yours, theirs, a+b, drew)
		truth := ending(a+b+drew, yours+theirs)
		if guess == truth {
			pipPoints += 10
		}
		for i, said := range guesses {
			mine := points
			if said == truth {
				mine += 10
			}
			if mine > pipPoints {
				t.won[i]++
			}
		}
	}
	t.played += matches
}

// strongest looks for the drawing that beats Pip most often: it plays many, changes the best ones a little, and goes on
// with whatever wins more. The best one of the last round then plays new matches, so its luck does not count.
func strongest(r *rand.Rand, rounds int) *tried {
	fresh := func(s sketch, matches int) *tried { t := &tried{sketch: s}; t.play(matches, r); return t }
	var pool []*tried
	order := func(keep int) {
		slices.SortStableFunc(pool, func(a, b *tried) int {
			x, _ := a.best()
			y, _ := b.best()
			switch {
			case x > y:
				return -1
			case x < y:
				return 1
			}
			return 0
		})
		pool = pool[:min(keep, len(pool))]
	}
	for range 40 {
		pool = append(pool, fresh(anything(r), 12))
	}
	for range rounds {
		order(16)
		for _, t := range pool {
			if t.played < 400 {
				t.play(12+t.played/4, r)
			}
		}
		order(10)
		for k := range 24 {
			if k%4 == 0 {
				pool = append(pool, fresh(anything(r), 12))
			} else {
				pool = append(pool, fresh(changed(pool[r.Intn(10)].sketch, r), 12))
			}
		}
	}
	order(6)
	for i, t := range pool {
		pool[i] = fresh(t.sketch, 100)
	}
	order(1)
	return fresh(pool[0].sketch, 600)
}

// No drawing beats Pip nearly every time, whatever its player foretells. The test looks for one by itself, so it also finds
// drawings nobody has thought of. "go test -run TestNoDrawing -v" shows the best ones.
func TestNoDrawingFoundBeatsPipForSure(t *testing.T) {
	for seed := range int64(4) {
		t.Run(fmt.Sprint(seed), func(t *testing.T) {
			t.Parallel()
			top := strongest(rand.New(rand.NewSource(100+seed)), 30)
			rate, guess := top.best()
			t.Logf("%.0f%% of %d matches with %q\n%s", 100*rate, top.played, guess, top)
			require.LessOrEqual(t, rate, 0.70)
		})
	}
}

// Somebody who puts a few shapes down and says what the next board shows is neither lost nor sure to win.
func TestABeginnerHasAFairChance(t *testing.T) {
	t.Parallel()
	const matches = 3000
	r := rand.New(rand.NewSource(3))
	won := 0
	for range matches {
		s := beginner(r)
		m := Match{Small: string(s.small), Big: string(s.big), Color: 2, Guess: "same"}
		seed := r.Uint32()
		his, _ := pipAnswers(m.Small, m.Big, seed)
		m.Guess = shown(m.Big, his)
		m.settle(seed)
		if m.Winner == "player" {
			won++
		}
	}
	t.Logf("a beginner wins %d of %d", won, matches)
	require.InDelta(t, 0.475, float64(won)/matches, 0.075, "between 40 and 55 of 100")
}

// shown is what the bigger board alone looks like after 12 generations, which is all a beginner goes by.
func shown(big, his string) string {
	board := make([]byte, len(big))
	for i := range board {
		if big[i] == '1' || his[i] == '1' {
			board[i] = 1
		}
	}
	from := held(board, 1)
	return ending(from, held(play(board, bigSide, 12), 1))
}

// The drawings that beat Pip before the version "close-matches", up to 100 times in 100, and other simple ones.
func TestNoKnownDrawingBeatsPipForSure(t *testing.T) {
	t.Parallel()
	const matches = 400
	r := rand.New(rand.NewSource(1))
	line := func(n, count int) string { // in rows that begin at the edge, from the middle down
		at := min(n/2, n-(count+n-1)/n) * n
		return strings.Repeat("0", at) + strings.Repeat("1", count) + strings.Repeat("0", n*n-at-count)
	}
	scattered := func(n, count int) string {
		cells := []byte(strings.Repeat("0", n*n))
		for _, i := range r.Perm(n * n)[:count] {
			cells[i] = '1'
		}
		return string(cells)
	}
	at := func(n int, squares ...[2]int) string { // column and row
		cells := []byte(strings.Repeat("0", n*n))
		for _, s := range squares {
			cells[s[1]*n+s[0]] = '1'
		}
		return string(cells)
	}
	shapes := func(count int, shape [][2]int) string {
		cells := []byte(strings.Repeat("0", 256))
	next:
		for tries := 0; count > 0 && tries < 400; tries++ {
			x, y := r.Intn(16), r.Intn(16)
			for _, at := range shape {
				if cells[(y+at[1])%16*16+(x+at[0])%16] == '1' {
					continue next
				}
			}
			for _, at := range shape {
				cells[(y+at[1])%16*16+(x+at[0])%16] = '1'
			}
			count--
		}
		return string(cells)
	}
	blocks := strings.Repeat("0", 8) + strings.Repeat("11011000", 2) + strings.Repeat("0", 8) + strings.Repeat("11011000", 2) + strings.Repeat("0", 16)
	require.Equal(t, strings.Repeat("0", 32)+"11100000"+strings.Repeat("0", 24), line(8, 3), "a line lies in one row")
	for _, kind := range []struct {
		name       string
		small, big func() string
	}{
		{"three squares in a corner of the first board", func() string { return at(8, [2]int{0, 0}, [2]int{1, 0}, [2]int{0, 1}) }, func() string { return line(16, 0) }},
		{"an r-pentomino and two more", func() string { return at(8, [2]int{4, 3}, [2]int{5, 3}, [2]int{3, 4}, [2]int{4, 4}, [2]int{4, 5}) }, func() string { return shapes(2, pipShapes[3]) }},
		{"lines of 3 and 3", func() string { return line(8, 3) }, func() string { return line(16, 3) }},
		{"a line of 3", func() string { return line(8, 0) }, func() string { return line(16, 3) }},
		{"a line of 5", func() string { return line(8, 0) }, func() string { return line(16, 5) }},
		{"a line of 7", func() string { return line(8, 0) }, func() string { return line(16, 7) }},
		{"a line of 10", func() string { return line(8, 0) }, func() string { return line(16, 10) }},
		{"a line of 12", func() string { return line(8, 0) }, func() string { return line(16, 12) }},
		{"a line of 15", func() string { return line(8, 0) }, func() string { return line(16, 15) }},
		{"a line of 16", func() string { return line(8, 0) }, func() string { return line(16, 16) }},
		{"lines of 3 and 9", func() string { return line(8, 3) }, func() string { return line(16, 9) }},
		{"lines of 6 and 24", func() string { return line(8, 6) }, func() string { return line(16, 24) }},
		{"96 in rows", func() string { return line(8, 0) }, func() string { return line(16, 96) }},
		{"a block", func() string { return line(8, 0) }, func() string { return shapes(1, pipShapes[0]) }},
		{"eight blocks", func() string { return line(8, 0) }, func() string { return shapes(8, pipShapes[0]) }},
		{"an r-pentomino", func() string { return line(8, 0) }, func() string { return shapes(1, pipShapes[3]) }},
		{"three r-pentominoes", func() string { return line(8, 0) }, func() string { return shapes(3, pipShapes[3]) }},
		{"three gliders", func() string { return line(8, 0) }, func() string { return shapes(3, pipShapes[2]) }},
		{"12 scattered", func() string { return line(8, 0) }, func() string { return scattered(16, 12) }},
		{"77 scattered", func() string { return line(8, 0) }, func() string { return scattered(16, 77) }},
		{"96 scattered", func() string { return line(8, 0) }, func() string { return scattered(16, 96) }},
		{"32 on the first board", func() string { return scattered(8, 32) }, func() string { return scattered(16, 1) }},
		{"12 on the first board", func() string { return scattered(8, 12) }, func() string { return line(16, 3) }},
		{"four blocks on the first board", func() string { return blocks }, func() string { return line(16, 3) }},
		{"four blocks beside a line of 12", func() string { return blocks }, func() string { return line(16, 12) }},
		{"four blocks and four more", func() string { return blocks }, func() string { return shapes(4, pipShapes[0]) }},
		{"12 and 24 scattered", func() string { return scattered(8, 12) }, func() string { return scattered(16, 24) }},
		{"32 and 96 scattered", func() string { return scattered(8, 32) }, func() string { return scattered(16, 96) }},
		{"32 and 48 scattered", func() string { return scattered(8, 32) }, func() string { return scattered(16, 48) }},
	} {
		var all tried
		for range matches {
			s := sketch{[]byte(kind.small()), []byte(kind.big())}
			require.True(t, s.fits(), kind.name)
			one := tried{sketch: s}
			one.play(1, r)
			for i := range guesses {
				all.won[i] += one.won[i]
			}
			all.played++
		}
		rate, guess := all.best()
		t.Logf("%s: %.0f%% with %q", kind.name, 100*rate, guess)
		require.LessOrEqual(t, rate, 0.70, "%s with %q", kind.name, guess)
	}
}
