package realm

import (
	"fmt"
	"math/rand/v2"
	"os"
	"slices"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
)

func settledShape(f *field) string {
	for range 8 {
		f.step()
	}
	before := slices.Clone(f.cells)
	f.step()
	cells := f.living()
	if !slices.Equal(before, f.cells) || len(cells) == 0 {
		return ""
	}
	if h, ok := meet(cells); !ok || h.Kind != Animal {
		return ""
	}
	return name(cells)
}

// REALM_PUZZLES=1 go test ./realm -run TestMakePuzzles writes puzzles.txt anew. Animals that somebody was about to
// win over then have other puzzles, so a running chain must not get a new file.
func TestMakePuzzles(t *testing.T) {
	if os.Getenv("REALM_PUZZLES") == "" {
		t.Skip("puzzles.txt is written on purpose only")
	}
	missing := []int{1, 1, 2, 2, 2, 2, 3, 3, 3}
	const each = 60
	dice := rand.New(rand.NewPCG(1, 2))
	lines := make([][]string, len(AllSpecies))
	left := len(AllSpecies)
	for try := 0; left > 0 && try < 60_000_000; try++ {
		f := newField(PuzzleSide, PuzzleSide)
		w, h, few := 3+dice.IntN(4), 3+dice.IntN(4), 4+dice.IntN(7)
		for range few {
			f.set(3+dice.IntN(w), 3+dice.IntN(h))
		}
		cells := f.living()
		target := settledShape(f)
		if target == "" || len(cells) < 4 {
			continue
		}
		s := raven
		for i, x := range AllSpecies {
			if slices.Contains(x.Shapes, target) {
				s = i
			}
		}
		if len(lines[s]) == each || len(cells)-missing[s] < 3 || name(cells) == target {
			continue
		}
		dice.Shuffle(len(cells), func(i, j int) { cells[i], cells[j] = cells[j], cells[i] })
		p := Puzzle{Cells: cells[missing[s]:], Missing: missing[s], Target: target}
		solvedByFewer := false // the puzzle has to need every one of its squares
		if p.Missing == 1 {
			solvedByFewer = p.Solved(nil)
		} else {
			q := p
			for i := -1; i < PuzzleSide*PuzzleSide && !solvedByFewer; i++ {
				var one [][2]int
				if i >= 0 {
					one = [][2]int{{i % PuzzleSide, i / PuzzleSide}}
				}
				solvedByFewer = q.Solved(one)
			}
		}
		if solvedByFewer {
			continue
		}
		text := ""
		slices.SortFunc(p.Cells, func(a, b [2]int) int { return (a[1]-b[1])*100 + a[0] - b[0] })
		for _, c := range p.Cells {
			text += fmt.Sprintf("%x%x", c[0], c[1])
		}
		line := fmt.Sprintf("%d %d %s %s", s, p.Missing, target, text)
		if !slices.Contains(lines[s], line) {
			if lines[s] = append(lines[s], line); len(lines[s]) == each {
				left--
			}
		}
	}
	var out strings.Builder
	for i, some := range lines {
		t.Log(AllSpecies[i].Name, len(some))
		for _, line := range some {
			out.WriteString(line + "\n")
		}
	}
	require.NoError(t, os.WriteFile("puzzles.txt", []byte(out.String()), 0o644))
}

func TestEveryPuzzleHasAnAnswer(t *testing.T) {
	t.Parallel()
	all := allPuzzles()
	require.Len(t, all, len(AllSpecies))
	for species, some := range all {
		require.GreaterOrEqual(t, len(some), 50, AllSpecies[species].Name)
		for _, p := range some {
			require.False(t, p.Solved(nil), "a puzzle that solves itself")
			if p.Missing < 3 { // three squares take too many tries for a test, and the maker took them out itself
				require.NotEmpty(t, answer(p), "%s %v", AllSpecies[species].Name, p)
			}
		}
	}
	p := all[tortoise][0]
	good := answer(p)
	require.True(t, p.Solved(good))
	require.False(t, p.Solved(append(good, [2]int{0, 0})), "more squares than are missing")
	require.False(t, p.Solved([][2]int{p.Cells[0]}), "a square that lives already")
	require.False(t, p.Solved([][2]int{{-1, 0}}))
}

// answer tries every way to put back at most two squares.
func answer(p Puzzle) [][2]int {
	at := func(i int) [2]int { return [2]int{i % PuzzleSide, i / PuzzleSide} }
	for i := range PuzzleSide * PuzzleSide {
		if one := [][2]int{at(i)}; p.Solved(one) {
			return one
		}
		if p.Missing > 1 {
			for j := range i {
				if two := [][2]int{at(i), at(j)}; p.Solved(two) {
					return two
				}
			}
		}
	}
	return nil
}
