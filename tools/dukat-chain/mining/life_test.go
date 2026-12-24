package mining

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math/rand"
	"os/exec"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/worldchain"
)

// js runs a small module next to the game's own code and reads what it prints.
func js(t *testing.T, script string, input, output any) {
	t.Helper()
	data, err := json.Marshal(input)
	require.NoError(t, err)
	cmd := exec.Command("node", "--input-type=module", "-e",
		"import { readFileSync } from 'node:fs'; const input = JSON.parse(readFileSync(0, 'utf8'));\n"+script)
	cmd.Dir = "../../../public"
	cmd.Stdin = bytes.NewReader(data)
	var problems strings.Builder
	cmd.Stderr = &problems
	out, err := cmd.Output()
	require.NoError(t, err, problems.String())
	require.NoError(t, json.Unmarshal(out, output))
}

func (b *board) text(left, top, size int) string {
	var s strings.Builder
	for i := range size * size {
		x, y := left+i%size, top+i/size
		s.WriteByte('0' + byte(b.cells[y*b.w+x/64]>>(x%64)&1))
	}
	return s.String()
}

func puzzle(revision uint32, target uint64) Puzzle {
	r := rand.New(rand.NewSource(int64(revision)))
	old := make([]byte, side(revision-1)*side(revision-1)/8)
	r.Read(old)
	for i := range old {
		old[i] &= byte(r.Intn(256))
	}
	return Puzzle{Chain: "dukat-workshop-test", World: strings.Repeat("a", 64), Head: strings.Repeat("b", 64), Solver: "dukat1someone",
		Revision: revision, Target: target, Board: old}
}

// The fast engine and the layout are the game's own: public/life.js is the judge.
func TestGrowingFollowsTheGame(t *testing.T) {
	t.Parallel()
	for revision := uint32(1); revision <= 2; revision++ { // the game itself stops at 128 by 128
		p := puzzle(revision, 60)
		now := p.start(7)
		n := now.n
		half, small := n/2, n/4
		var want [2]string
		js(t, `import { placeContinued, fromDigits, step } from './life.js';
			let b = placeContinued(fromDigits(input.old), fromDigits(input.small), fromDigits(input.big), input.level, 1);
			const out = [Array.from(b).join('')];
			for (let g = 0; g < 60; g++) b = step(b, input.n);
			console.log(JSON.stringify([...out, Array.from(b).join('')]));`,
			map[string]any{"old": now.text(0, 0, half), "small": now.text(half+small/2, small/2, small), "big": now.text(half, half, half), "level": revision, "n": n}, &want)
		require.Equal(t, want[0], now.text(0, 0, n), "the first board")
		packed, _, _, err := p.Replay(7)
		require.NoError(t, err)
		end := newBoard(n)
		for i := range n * n {
			if packed[i/8]>>(i%8)&1 == 1 {
				end.set(i%n, i/n)
			}
		}
		require.Equal(t, want[1], end.text(0, 0, n), "60 generations later")
	}
}

// Whose cells are whose follows the game's own rule, also with three sides on the board.
func TestColoursFollowTheGame(t *testing.T) {
	t.Parallel()
	const n = 128
	r := rand.New(rand.NewSource(5))
	now, next := colored{newBoard(n), newBoard(n), newBoard(n)}, colored{newBoard(n), newBoard(n), newBoard(n)}
	cells := make([]byte, n*n)
	for i := range cells {
		if r.Intn(3) > 0 {
			continue
		}
		cells[i] = byte(1 + r.Intn(3))
		now.all.set(i%n, i/n)
		if cells[i] == 2 {
			now.pip.set(i%n, i/n)
		} else if cells[i] == 3 {
			now.solver.set(i%n, i/n)
		}
	}
	for generation := range 300 {
		all, pip, solver := now.all.text(0, 0, n), now.pip.text(0, 0, n), now.solver.text(0, 0, n)
		for i, c := range cells {
			got := [3]byte{all[i] - '0', pip[i] - '0', solver[i] - '0'}
			require.Equal(t, [4][3]byte{{}, {1, 0, 0}, {1, 1, 0}, {1, 0, 1}}[c], got, "generation %d, cell %d", generation, i)
		}
		after := make([]byte, n*n)
		worldchain.Step(cells, after, n)
		cells = after
		now.step(next)
		now, next = next, now
	}
}

func drawn(n int, patterns ...string) *board {
	b := newBoard(n)
	for _, p := range patterns {
		var left, top int
		at, rows, _ := strings.Cut(p, " ")
		_, _ = fmt.Sscanf(at, "%d,%d", &left, &top)
		for y, row := range strings.Split(rows, "/") {
			for x, c := range row {
				if c == 'O' {
					b.set((left+x)%n, (top+y)%n)
				}
			}
		}
	}
	return b
}

// A world that only repeats itself is no answer, however long the whole board takes to come round.
func TestRepeatingWorldsAreNoAnswer(t *testing.T) {
	t.Parallel()
	const (
		block   = "OO/OO"
		blinker = "OOO"
		toad    = ".OOO/OOO."
		eight   = "OOO.../OOO.../OOO.../...OOO/...OOO/...OOO" // comes round after 8
		penta   = "OOOOOOOOOO"                                // becomes a pentadecathlon: 15
		glider  = ".O./..O/OOO"
		ship    = ".O..O/O..../O...O/OOOO."
		pulsar  = "..OOO...OOO../............./O....O.O....O/O....O.O....O/O....O.O....O/..OOO...OOO../............./..OOO...OOO../O....O.O....O/O....O.O....O/O....O.O....O/............./..OOO...OOO.."
	)
	for name, b := range map[string]*board{
		"empty":                       newBoard(64),
		"still":                       drawn(64, "3,3 "+block),
		"blinker":                     drawn(64, "3,3 "+blinker),
		"glider":                      drawn(64, "3,3 "+glider),
		"spaceship":                   drawn(128, "3,3 "+ship),
		"two gliders that never meet": drawn(64, "3,3 "+glider, "33,3 "+glider),
	} {
		require.False(t, developing(b, newBoard(b.n)), name)
	}

	// All of these together take 128 * 4 * 3 * 5 = 7,680 generations to come round.
	trick := drawn(128, "5,5 "+eight, "30,8 "+penta, "60,5 "+pulsar, "90,8 "+blinker, "100,8 "+toad, "10,64 "+glider)
	next := newBoard(128)
	for range 200 { // the ten in a row become the pentadecathlon
		trick.step(next)
		trick, next = next, trick
	}
	require.NotZero(t, trick.cells)
	first, came := trick.hash(), 0
	for g := 1; g <= 7_680; g++ {
		trick.step(next)
		trick, next = next, trick
		if trick.hash() == first {
			came = g
			break
		}
	}
	require.Equal(t, 7_680, came, "comparing whole boards would have called this alive for so long")
	require.False(t, developing(trick, next))

	// The r-pentomino develops for a long time and then settles. It never starts again.
	b, next := drawn(128, "60,60 .OO/OO./.O."), newBoard(128)
	settled := 0
	for g := 0; g <= 6_000; g += 100 {
		alive := developing(&board{b.n, b.w, append([]uint64{}, b.cells...)}, next)
		if !alive && settled == 0 {
			settled = g
		}
		require.Equal(t, settled == 0, alive, g)
		for range 100 {
			b.step(next)
			b, next = next, b
		}
	}
	t.Log("the r-pentomino settles before generation", settled)
	require.Greater(t, settled, 500)
}

func TestTheSolverAndTheValidatorsAgree(t *testing.T) {
	t.Parallel()
	yes, no := 0, 0
	p := puzzle(1, 2_500)
	for nonce := range uint64(60) {
		_, _, alive, err := p.Replay(nonce)
		require.NoError(t, err)
		require.Equal(t, alive, p.Try(nonce), nonce)
		if alive {
			yes++
		} else {
			no++
		}
	}
	require.NotZero(t, yes)
	require.NotZero(t, no)

	other := p
	other.Solver = "dukat1somebodyelse"
	require.NotEqual(t, p.start(1).cells, other.start(1).cells, "an answer is worth nothing to anyone else")
	other = p
	other.Board = other.Board[1:]
	_, _, _, err := other.Replay(1)
	require.Error(t, err)
	_, err = Work(3, 1<<62)
	require.Error(t, err)
	_, err = Work(3, 32_000)
	require.Error(t, err)
}

// How hard each step is, and what a check costs. Run with -v to see the numbers.
func TestHowHardItIs(t *testing.T) {
	t.Parallel()
	for _, step := range []struct {
		revision uint32
		target   uint64
		tries    uint64
	}{{1, 216, 100}, {2, 1_944, 100}, {3, 17_496, 60}} {
		p := puzzle(step.revision, step.target)
		good := 0
		for nonce := range step.tries {
			if p.Try(nonce) {
				good++
			}
		}
		work, err := Work(step.revision, step.target)
		require.NoError(t, err)
		took := testing.Benchmark(func(b *testing.B) {
			for range b.N {
				_, _, _, _ = p.Replay(1)
			}
		})
		t.Logf("%d by %d, %d generations: %d of %d tries work, one check takes %.1f ms, %d gas", side(step.revision), side(step.revision),
			step.target, good, step.tries, float64(took.NsPerOp())/1e6, work/stepsPerGas)
	}
}

func TestPipPlaysAsInTheGame(t *testing.T) {
	t.Parallel()
	r := rand.New(rand.NewSource(5))
	var in []Match
	draw := func(n, density int) string {
		s := make([]byte, n)
		for i := range s {
			s[i] = '0'
			if r.Intn(100) < density {
				s[i] = '1'
			}
		}
		return string(s)
	}
	for i := range 400 {
		guess := "lives"
		if i%3 == 0 {
			guess = "dies"
		}
		m := Match{Small: draw(64, 1+i%60), Big: draw(256, i%40), Color: uint32(1 + i%3), Guess: guess, Seed: r.Uint32()}
		if m.validate() == nil {
			in = append(in, m)
		}
	}
	require.Greater(t, len(in), 300)
	type result struct {
		Small, Big, Guess string
		Alive             bool
		You, Pip          uint32
		Won               *bool
		Gen               uint64
		End               string
	}
	var want []result
	js(t, `import { fromDigits, createWorld } from './life.js';
		import { pipDraws, placeMatch, pipProphecy, matchResult } from './duel.js';
		console.log(JSON.stringify(input.map((m) => {
			const small = fromDigits(m.small), big = fromDigits(m.big), seed = m.seed ?? 0;
			const foe = { small: pipDraws(small, 8, seed), big: pipDraws(big, 16, seed) };
			const board = placeMatch(small, big, foe, m.color), guess = pipProphecy(board), run = createWorld(board).finish();
			const drawn = [...m.small + m.big].filter((c) => c === '1').length;
			const r = matchResult(run, m.guess, guess, m.color, drawn);
			return { Small: foe.small.join(''), Big: foe.big.join(''), Guess: guess, Alive: run.alive, You: r.you.points, Pip: r.pip.points, Won: r.won, Gen: run.gen, End: Array.from(run.board).join('') };
		})));`, in, &want)
	winners := map[string]int{}
	for i, m := range in {
		board, generations := m.settle(m.Seed)
		for j := range board {
			board[j] += '0'
		}
		got := result{m.PipSmall, m.PipBig, m.PipGuess, m.Lived, m.Points, m.PipPoints, nil, generations, string(board)}
		if m.Winner != "draw" {
			won := m.Winner == "player"
			got.Won = &won
		}
		require.Equal(t, want[i], got, i)
		winners[m.Winner]++
	}
	t.Log("winners", winners)
	require.NotZero(t, winners["player"])
	require.NotZero(t, winners["pip"])
}
