package mining

import (
	"crypto/sha256"
	"encoding/hex"
	"math/rand"
	"testing"

	"github.com/stretchr/testify/require"
)

// onField puts shapes on the field, each with its corner at a place there.
func onField(at [][2]int, shape [][2]int) []byte {
	field := make([]byte, handBytes)
	for _, place := range at {
		for _, step := range shape {
			i := (place[1]+step[1])*handSide + place[0] + step[0]
			field[i/8] |= 1 << (i % 8)
		}
	}
	return field
}

func scatteredField(r *rand.Rand, count int) []byte {
	field := make([]byte, handBytes)
	for Living(field) < count {
		if i := r.Intn(handSide * handSide); newGround(i) {
			field[i/8] |= 1 << (i % 8)
		}
	}
	return field
}

func TestADrawingLiesOnNewGround(t *testing.T) {
	require.NoError(t, validDrawing(nil))
	require.NoError(t, validDrawing(scatteredField(rand.New(rand.NewSource(1)), handMost)))
	require.NoError(t, validDrawing(onField([][2]int{{32, 0}, {0, 32}, {62, 62}}, pipShapes[0])))
	for name, bad := range map[string][]byte{
		"too many": scatteredField(rand.New(rand.NewSource(1)), handMost+1), "nothing": make([]byte, handBytes), "too short": make([]byte, 8),
		"on the old board": onField([][2]int{{30, 30}}, pipShapes[0]),
	} {
		require.Error(t, validDrawing(bad), name)
	}
}

// Pip answers with as many squares or up to 5% fewer, on free new ground, and otherwise for every number.
func TestPipAnswersOnTheNextBoard(t *testing.T) {
	r := rand.New(rand.NewSource(2))
	for count := 1; count <= handMost; count++ {
		p := puzzle(2, 1)
		p.Drawing = scatteredField(r, count)
		if count == handMost { // a crowd in the last corner
			p.Drawing = make([]byte, handBytes)
			for i := range handMost {
				at := (63-i/7)*handSide + 63 - i%7
				p.Drawing[at/8] |= 1 << (at % 8)
			}
		}
		seen := map[string]bool{}
		for nonce := range uint64(20) {
			his, none := p.answers(nonce)
			again, _ := p.answers(nonce)
			require.Equal(t, his, again)
			require.Nil(t, none, "Beep does not play here")
			n := Living(his)
			require.True(t, n <= count && 20*n >= 19*count, "%d for %d", n, count)
			for i := range handSide * handSide {
				require.False(t, cells(his).on(i) && (!newGround(i) || cells(p.Drawing).on(i)))
			}
			seen[string(his)] = true
		}
		require.Greater(t, len(seen), 10)
	}
}

// On a world from a lantern game Pip draws half as many squares as the owner, and Beep as many as the two together.
func TestPipAndBeepPlayOnAtEveryGrowth(t *testing.T) {
	r := rand.New(rand.NewSource(3))
	for count := 1; count <= handMost; count++ {
		p := puzzle(topRevision, 1)
		p.Beep, p.Drawing = true, scatteredField(r, count)
		seen := map[string]bool{}
		for nonce := range uint64(20) {
			pip, beep := p.answers(nonce)
			again, more := p.answers(nonce)
			require.Equal(t, [][]byte{pip, beep}, [][]byte{again, more})
			require.Equal(t, (count+1)/2, Living(pip))
			require.Equal(t, count+(count+1)/2, Living(beep))
			for i := range handSide * handSide {
				held := 0
				for _, one := range [][]byte{p.Drawing, pip, beep} {
					if cells(one).on(i) {
						held++
					}
				}
				require.True(t, held == 0 || held == 1 && newGround(i))
			}
			seen[string(beep)] = true
		}
		require.Greater(t, len(seen), 10)
	}

	// Every square on the new board belongs to one of the three, and Beep's part of the wild ones is as big as the others'.
	p := puzzle(topRevision, 1)
	p.Beep, p.Drawing = true, scatteredField(r, handMost)
	n, old := Side(topRevision), Side(topRevision-1)
	none := make([]byte, old*old/8)
	pip, beep := p.answers(3)
	for _, own := range []bool{true, false} { // whoever found the board
		b := p.colored(3, [3][]byte{p.Board, none, none}, own).now
		require.Equal(t, p.start(3).hash(), b.all.hash())
		for i := range handSide * handSide {
			x, y := old-handOld+i%handSide, old-handOld+i/handSide
			at, bit := y*b.all.w+x/64, uint64(1)<<(x%64)
			if cells(p.Drawing).on(i) || cells(pip).on(i) || cells(beep).on(i) {
				require.True(t, b.all.cells[at]&bit != 0)
				require.Equal(t, cells(pip).on(i), b.pip.cells[at]&bit != 0)
				require.Equal(t, cells(beep).on(i), b.solver.cells[at]&bit != 0)
			}
		}
		all, his, beeps := Living(b.all.bytes())-Living(p.Board), Living(b.pip.bytes()), Living(b.solver.bytes())
		require.InDelta(t, all/2, beeps, float64(n*n/400))
		require.Greater(t, his, 0)
	}
}

// Both drawings are on the next board at every size, in their own colours, and nothing else has changed there.
func TestTheDrawingIsOnTheNextBoard(t *testing.T) {
	for revision := uint32(1); revision <= topRevision; revision++ {
		p := puzzle(revision, 1)
		p.Drawing = onField([][2]int{{40, 8}, {10, 45}, {50, 50}}, pipShapes[2])
		old := Side(revision - 1)
		none := make([]byte, old*old/8)
		b := p.colored(3, [3][]byte{p.Board, none, none}, false).now
		his, _ := p.answers(3)
		for i := range handSide * handSide {
			x, y := old-handOld+i%handSide, old-handOld+i/handSide
			at, bit := y*b.all.w+x/64, uint64(1)<<(x%64)
			if cells(p.Drawing).on(i) {
				require.True(t, b.all.cells[at]&bit != 0 && b.pip.cells[at]&bit == 0 && b.solver.cells[at]&bit == 0)
			} else if cells(his).on(i) {
				require.True(t, b.all.cells[at]&bit != 0 && b.pip.cells[at]&bit != 0 && b.solver.cells[at]&bit == 0)
			}
			if !newGround(i) {
				require.Equal(t, cells(p.Board).on(y*old+x), b.all.cells[at]&bit != 0, "the old board stays as it is")
			}
		}
		require.Equal(t, p.start(3).hash(), b.all.hash())
	}
}

// Whatever somebody draws, a computer still finds the next board, and no drawing makes that much easier.
func TestNoDrawingMakesGrowingTooEasyOrImpossible(t *testing.T) {
	if testing.Short() {
		t.Skip("it plays some thousand boards")
	}
	t.Parallel()
	rows := func(shape [][2]int, count, apart int) []byte {
		var at [][2]int
		for i := range count {
			at = append(at, [2]int{34 + i%4*apart, 2 + i/4*apart})
		}
		return onField(at, shape)
	}
	for _, step := range []struct {
		revision uint32
		target   uint64
		tries    int
	}{{1, 216, 400}, {2, 1_944, 400}, {3, 9_000, 300}} {
		good := func(field []byte, beep bool) (n int) {
			for i := range step.tries {
				p := puzzle(step.revision, step.target)
				p.Drawing, p.Beep = field, beep
				if p.Try(uint64(i)) {
					n++
				}
			}
			return n
		}
		none := good(nil, false)
		for name, field := range map[string][]byte{"r-pentominoes": rows(pipShapes[3], 9, 7), "blocks": rows(pipShapes[0], 12, 6), "gliders": rows(pipShapes[2], 9, 7), "one square": onField([][2]int{{40, 40}}, pipShapes[0][:1])} {
			for _, beep := range []bool{false, true} {
				n := good(field, beep)
				t.Logf("%d by %d, %d generations: %d of %d without a drawing, %d with %s (Beep: %t)", Side(step.revision), Side(step.revision), step.target, none, step.tries, n, name, beep)
				require.Greater(t, 3*n, none, name)
				require.Less(t, n, 2*none+20, name)
			}
		}
	}
}

// Another drawing is another history, and an old history keeps its head.
func TestTheHeadHoldsTheDrawing(t *testing.T) {
	r := Revision{Number: 1, Solver: "dukat1someone", Nonce: 5, Generations: 9, BoardHash: "c"}
	plain := grownHead("a", r)
	r.Drawing = onField([][2]int{{40, 40}}, pipShapes[0])
	first := grownHead("a", r)
	r.Drawing = onField([][2]int{{41, 40}}, pipShapes[0])
	require.NotEqual(t, plain, first)
	require.NotEqual(t, first, grownHead("a", r))
	require.Empty(t, Drawn(nil))
	require.Len(t, Drawn(r.Drawing), 8)
}

// What Pip draws at a growth is part of the search for the next board. A change to it needs a version of its own, and a
// growth somebody asked for before that would not be found any more.
func TestPipDrawsAtAGrowthAsHeAlwaysDid(t *testing.T) {
	all := sha256.New()
	p := puzzle(2, 1)
	p.Drawing = onField([][2]int{{40, 8}, {10, 45}, {50, 50}, {2, 60}}, pipShapes[2])
	for nonce := range uint64(200) {
		his, _ := p.answers(nonce)
		all.Write(his)
	}
	require.Equal(t, "2b1dd22b02e2c717", hex.EncodeToString(all.Sum(nil)[:8]))
}
