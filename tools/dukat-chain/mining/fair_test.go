package mining

import (
	"math/rand"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
)

// Nobody finds one drawing that beats Pip nearly every time, whatever they foretell. The kinds of drawings below are
// the ones that beat him before the version "fairer-pip", up to 99 times in 100, and some more.
func TestNoDrawingBeatsPipForSure(t *testing.T) {
	const matches = 150
	r := rand.New(rand.NewSource(1))
	line := func(n, count int) string {
		cells := strings.Repeat("0", n*n/2-(count+1)/2) + strings.Repeat("1", count)
		return cells + strings.Repeat("0", n*n-len(cells))
	}
	scattered := func(n, count int) string {
		cells := []byte(strings.Repeat("0", n*n))
		for _, i := range r.Perm(n * n)[:count] {
			cells[i] = '1'
		}
		return string(cells)
	}
	shapes := func(count int, shape [][2]int) string {
		const n = 16
		cells := []byte(strings.Repeat("0", n*n))
	next:
		for tries := 0; count > 0 && tries < 400; tries++ {
			x, y := r.Intn(n), r.Intn(n)
			for _, at := range shape {
				if cells[(y+at[1])%n*n+(x+at[0])%n] == '1' {
					continue next
				}
			}
			for _, at := range shape {
				cells[(y+at[1])%n*n+(x+at[0])%n] = '1'
			}
			count--
		}
		return string(cells)
	}
	kinds := []struct {
		name string
		draw func() (small, big string)
	}{
		{"lines of 3 and 3", func() (string, string) { return line(8, 3), line(16, 3) }},
		{"a line of 3", func() (string, string) { return line(8, 0), line(16, 3) }},
		{"a line of 5", func() (string, string) { return line(8, 0), line(16, 5) }},
		{"a line of 7", func() (string, string) { return line(8, 0), line(16, 7) }},
		{"a line of 10", func() (string, string) { return line(8, 0), line(16, 10) }},
		{"a line of 12", func() (string, string) { return line(8, 0), line(16, 12) }},
		{"a line of 15", func() (string, string) { return line(8, 0), line(16, 15) }},
		{"a line of 16", func() (string, string) { return line(8, 0), line(16, 16) }},
		{"lines of 3 and 9", func() (string, string) { return line(8, 3), line(16, 9) }},
		{"lines of 6 and 24", func() (string, string) { return line(8, 6), line(16, 24) }},
		{"96 in rows", func() (string, string) { return line(8, 0), line(16, 96) }},
		{"a block", func() (string, string) { return line(8, 0), shapes(1, pipShapes[0]) }},
		{"eight blocks", func() (string, string) { return line(8, 0), shapes(8, pipShapes[0]) }},
		{"an r-pentomino", func() (string, string) { return line(8, 0), shapes(1, pipShapes[3]) }},
		{"three r-pentominoes", func() (string, string) { return line(8, 0), shapes(3, pipShapes[3]) }},
		{"three gliders", func() (string, string) { return line(8, 0), shapes(3, pipShapes[2]) }},
		{"12 scattered", func() (string, string) { return line(8, 0), scattered(16, 12) }},
		{"77 scattered", func() (string, string) { return line(8, 0), scattered(16, 77) }},
		{"96 scattered", func() (string, string) { return line(8, 0), scattered(16, 96) }},
		{"32 on the first board", func() (string, string) { return scattered(8, 32), scattered(16, 1) }},
		{"12 on the first board", func() (string, string) { return scattered(8, 12), line(16, 3) }},
		{"a full row of blocks on the first board", func() (string, string) {
			return strings.Repeat("0", 8) + strings.Repeat("11011000", 2) + strings.Repeat("0", 8) + strings.Repeat("11011000", 2) + strings.Repeat("0", 16), line(16, 3)
		}},
		{"four blocks beside a line of 12", func() (string, string) {
			return strings.Repeat("0", 8) + strings.Repeat("11011000", 2) + strings.Repeat("0", 8) + strings.Repeat("11011000", 2) + strings.Repeat("0", 16), line(16, 12)
		}},
		{"four blocks and four more", func() (string, string) {
			return strings.Repeat("0", 8) + strings.Repeat("11011000", 2) + strings.Repeat("0", 8) + strings.Repeat("11011000", 2) + strings.Repeat("0", 16), shapes(4, pipShapes[0])
		}},
		{"12 and 24 scattered", func() (string, string) { return scattered(8, 12), scattered(16, 24) }},
		{"32 and 96 scattered", func() (string, string) { return scattered(8, 32), scattered(16, 96) }},
		{"32 and 48 scattered", func() (string, string) { return scattered(8, 32), scattered(16, 48) }},
	}
	guesses := []string{"few", "same", "more"}
	right := map[string]int{}
	for _, kind := range kinds {
		won := map[string]int{}
		for range matches {
			small, big := kind.draw()
			seed := r.Uint32()
			for _, guess := range guesses {
				m := Match{Small: small, Big: big, Color: 3, Guess: guess}
				require.NoError(t, m.validate(), kind.name)
				m.settle(seed)
				if m.Winner == "player" {
					won[guess]++
				}
				all := m.Boards()
				if ending(all[0], all[len(all)-1]) == guess {
					right[guess]++
				}
			}
		}
		t.Log(kind.name, won)
		for guess, n := range won {
			require.LessOrEqual(t, n, matches*70/100, "%s with %q wins %d of %d", kind.name, guess, n, matches)
		}
	}
	t.Log("the right prophecy", right, "of", len(kinds)*matches)
	for guess, n := range right {
		require.Less(t, n, len(kinds)*matches/2, guess)
	}
}
