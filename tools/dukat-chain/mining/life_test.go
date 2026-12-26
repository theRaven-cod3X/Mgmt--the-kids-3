package mining

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"math/bits"
	"math/rand"
	"os/exec"
	"slices"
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
	old := make([]byte, Side(revision-1)*Side(revision-1)/8)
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
	now := newColored(n)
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
	run := newColoredRun(now)
	for generation := range 1500 {
		now := run.now
		all, pip, solver := now.all.text(0, 0, n), now.pip.text(0, 0, n), now.solver.text(0, 0, n)
		for i, c := range cells {
			got := [3]byte{all[i] - '0', pip[i] - '0', solver[i] - '0'}
			require.Equal(t, [4][3]byte{{}, {1, 0, 0}, {1, 1, 0}, {1, 0, 1}}[c], got, "generation %d, cell %d", generation, i)
		}
		after := make([]byte, n*n)
		worldchain.Step(cells, after, n)
		cells = after
		run.step()
	}
}

// step is the plain rule, without leaving anything out. The faster ones are compared with it.
func (b *board) step(next *board) {
	n, w := b.n, b.w
	for y := range n {
		up := b.cells[((y+n-1)%n)*w:][:w]
		row := b.cells[y*w:][:w]
		down := b.cells[((y+1)%n)*w:][:w]
		out := next.cells[y*w:][:w]
		for x := range w {
			l, r := x-1, x+1
			if l < 0 {
				l = w - 1
			}
			if r == w {
				r = 0
			}
			u, m, d := up[x], row[x], down[x]
			ul, ur := u<<1|up[l]>>63, u>>1|up[r]<<63
			ml, mr := m<<1|row[l]>>63, m>>1|row[r]<<63
			dl, dr := d<<1|down[l]>>63, d>>1|down[r]<<63
			// Add the eight neighbours: ones is the lowest bit, and four carries are worth two each.
			s1, c1 := ul^u^ur, ul&u|ur&(ul^u)
			s2, c2 := dl^d^dr, dl&d|dr&(dl^d)
			s3, c3 := ml^mr, ml&mr
			ones, c4 := s1^s2^s3, s1&s2|s3&(s1^s2)
			// Two or three neighbours is exactly one carry.
			one := (c1 ^ c2 ^ c3 ^ c4) &^ (c1&c2 | c3&c4)
			out[x] = one & (ones | m)
		}
	}
}

// developingPlainly keeps every generation of every cell and compares them all.
func developingPlainly(now, next *board) bool {
	n, words := now.n, len(now.cells)
	compared, length := window*n, (longLags+window)*n
	history := make([]uint64, words*length) // the generations of one word lie side by side
	for t := range length {
		for i, word := range now.cells {
			history[i*length+t] = word
		}
		now.step(next)
		now, next = next, now
	}
	lags := make([]int, 0, shortLag+longLags)
	for lag := 1; lag <= shortLag; lag++ {
		lags = append(lags, lag)
	}
	for k := 1; k <= longLags; k++ {
		lags = append(lags, k*n)
	}
	for i := range words {
		h := history[i*length:][:length]
		wild := ^uint64(0) // cells for which no rhythm has been found
		for _, lag := range lags {
			same := wild
			for t := 0; t < compared && same != 0; t++ {
				same &^= h[t] ^ h[t+lag]
			}
			if wild &^= same; wild == 0 {
				break
			}
		}
		if wild != 0 {
			return true
		}
	}
	return false
}

func TestLeavingOutWhatStandsStillChangesNothing(t *testing.T) {
	t.Parallel()
	for revision := uint32(1); revision <= 5; revision++ {
		now := puzzle(revision, 1).start(3)
		r, next := newRun(&board{now.n, now.w, slices.Clone(now.cells)}), newBoard(now.n)
		for generation := range 6_000 {
			if !slices.Equal(now.cells, r.now.cells) {
				t.Fatalf("%d by %d, generation %d", now.n, now.n, generation)
			}
			now.step(next)
			now, next = next, now
			r.step()
		}
	}
	found := map[bool]int{}
	for nonce := range uint64(40) {
		for revision, generations := range map[uint32]int{1: 1_500, 2: 3_000} {
			r := newRun(puzzle(revision, 1).start(nonce))
			for range generations {
				r.step()
			}
			plain := developingPlainly(&board{r.now.n, r.now.w, slices.Clone(r.now.cells)}, newBoard(r.now.n))
			require.Equal(t, plain, r.developing(), "revision %d, nonce %d", revision, nonce)
			found[plain]++
		}
	}
	require.Greater(t, found[true], 5)
	require.Greater(t, found[false], 5)
}

// On 512 by 512 cells the world stays where it is, and one quarter after the other gets new cells.
func TestAnswersOn512By512Cells(t *testing.T) {
	t.Parallel()
	require.Equal(t, uint64(216), Target(1, 24, 9))
	require.Equal(t, uint64(17_496), Target(3, 1_944, 9))
	require.Equal(t, uint64(18_000), Target(4, 17_496, 9))
	for revision := uint32(5); revision < 9; revision++ {
		p := puzzle(revision, 1)
		now := p.start(1)
		quarter := int(revision - 5)
		var added [4]int
		for i, word := range now.cells {
			before := binary.LittleEndian.Uint64(p.Board[i*8:])
			require.Zero(t, before&^word, "nothing of the world is taken away")
			added[i/8/256*2+i%8/4] += bits.OnesCount64(word &^ before)
		}
		for i, n := range added {
			require.Equal(t, i == quarter, n > 10_000, "revision %d, quarter %d has %d new cells", revision, i, n)
			require.True(t, i == quarter || n == 0)
		}
	}
}

func TestPipDrawsAPartOfEveryNewBoard(t *testing.T) {
	t.Parallel()
	for revision := uint32(1); revision < 10; revision++ {
		p := puzzle(revision, 1)
		n, old := Side(revision), Side(revision-1)
		none := make([]byte, old*old/8)
		for _, own := range []bool{true, false} {
			b := p.colored(1, [3][]byte{p.Board, none, none}, own).now
			var pips, solvers, players int
			for y := range n {
				for x := range n {
					at, bit := y*b.all.w+x/64, uint64(1)<<(x%64)
					lives := b.all.cells[at]&bit != 0
					isNew := lives && (x >= old || y >= old || p.Board[(y*old+x)/8]>>((y*old+x)%8)&1 == 0)
					his, theirs := b.pip.cells[at]&bit != 0, b.solver.cells[at]&bit != 0
					require.False(t, his && theirs)
					require.True(t, isNew || !his && !theirs, "what lived keeps its colour")
					if his {
						pips++
						require.True(t, revision > topRevision && x%(n/2) < n/4 || revision <= topRevision && x >= n/2 && y < n/2)
					} else if theirs {
						solvers++
					} else if isNew {
						players++
					}
				}
			}
			require.Greater(t, pips, n*n/16/4, "revision %d", revision)
			require.Equal(t, own, solvers == 0)
			require.Equal(t, !own, players == 0)
		}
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
		require.False(t, newRun(b).developing(), name)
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
	require.False(t, newRun(trick).developing())

	// The r-pentomino develops for a long time and then settles. It never starts again.
	b, next := drawn(128, "60,60 .OO/OO./.O."), newBoard(128)
	settled := 0
	for g := 0; g <= 6_000; g += 100 {
		alive := newRun(&board{b.n, b.w, append([]uint64{}, b.cells...)}).developing()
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
	_, err = Work(3, 200_000)
	require.Error(t, err)
}

// How hard each step is, and what a check costs. Run with -v to see the numbers.
func TestHowHardItIs(t *testing.T) {
	t.Parallel()
	for _, step := range []struct {
		revision uint32
		target   uint64
		tries    uint64
	}{{1, 216, 100}, {2, 1_944, 100}, {3, 17_496, 60}, {4, 18_000, 20}, {5, 20_400, 20}, {9, 30_000, 5}} {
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
		t.Logf("%d by %d, %d generations: %d of %d tries work, one check takes %.1f ms, %d gas", Side(step.revision), Side(step.revision),
			step.target, good, step.tries, float64(took.NsPerOp())/1e6, work/stepsPerGas)
	}
}

// A match from before the version "fairer-pip" is still worth what the game said then.
func TestOldMatchesKeepTheirPoints(t *testing.T) {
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
		if strings.Count(m.Small+m.Big, "1") >= leastDraw {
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
		import { pipDraws, placeMatch, pipProphecy, matchResult } from '../tools/dukat-chain/mining/testdata/duel-before.js';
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

// Pip's squares, his prophecy, every point and the end are those of public/duel.js.
func TestPipPlaysAsInTheGame(t *testing.T) {
	t.Parallel()
	r := rand.New(rand.NewSource(6))
	var in []Match
	for i := range 400 {
		s := anything(r)
		if i%4 == 0 {
			s = beginner(r)
		}
		in = append(in, Match{Small: string(s.small), Big: string(s.big), Color: uint32(1 + i%3), Guess: guesses[i%3], Seed: r.Uint32()})
	}
	type result struct {
		Big, Guess, Truth, End string
		You, Pip               uint32
		Won                    *bool
		Gen                    uint64
	}
	var want []result
	js(t, `import { fromDigits, createWorld, population } from './life.js';
		import { pipAnswers, placeMatch, matchResult } from './duel.js';
		console.log(JSON.stringify(input.map((m) => {
			const small = fromDigits(m.small), big = fromDigits(m.big), pip = pipAnswers(small, big, m.seed ?? 0);
			const run = createWorld(placeMatch(small, big, { small: new Uint8Array(64), big: pip.big }, m.color)).finish();
			const r = matchResult(run.board, m.guess, pip.guess, m.color, population(small) + population(big), population(pip.big));
			return { Big: pip.big.join(''), Guess: pip.guess, Truth: r.truth, End: Array.from(run.board).join(''), You: r.you.points, Pip: r.pip.points, Won: r.won, Gen: run.gen };
		})));`, in, &want)
	winners := map[string]int{}
	for i, m := range in {
		board, generations := m.settle(m.Seed)
		start := m.opening()
		yours, his := lastSquares(m.Small, m.Big, m.PipBig)
		require.Equal(t, []int{held(board, byte(m.Color)), held(board, pipCell)}, []int{yours, his}, "the fast way ends alike")
		require.NotContains(t, m.PipSmall, "1", "the first board is the player's alone")
		truth := ending(len(start)-held(start, 0), yours+his)
		for j := range board {
			board[j] += '0'
		}
		got := result{m.PipBig, m.PipGuess, truth, string(board), m.Points, m.PipPoints, nil, generations}
		if m.Winner != "draw" {
			won := m.Winner == "player"
			got.Won = &won
		}
		require.Equal(t, want[i], got, i)
		winners[m.Winner]++
	}
	t.Log("winners", winners)
}

func BenchmarkSettle(b *testing.B) {
	s := beginner(rand.New(rand.NewSource(1)))
	for b.Loop() {
		m := Match{Small: string(s.small), Big: string(s.big), Color: 1, Guess: "same"}
		m.settle(uint32(b.N))
	}
}
