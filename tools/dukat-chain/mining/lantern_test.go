package mining

import (
	"encoding/binary"
	"math/rand"
	"slices"
	"testing"

	"github.com/stretchr/testify/require"
)

// packSquares writes a drawing down as MsgDrawLanterns has it.
func packSquares(all []int) (out []byte) {
	slices.Sort(all)
	for _, i := range all {
		out = binary.BigEndian.AppendUint16(out, uint16(i))
	}
	return out
}

// lanternGame plays with patterns that are laid without a plan.
func lanternGame(t *testing.T, r *rand.Rand, world, color uint32) *Lanterns {
	g := &Lanterns{World: world, Color: color}
	// Each drawing depends on the board before it, so the game is played on the website's own code (testdata/lantern-game.js).
	var drawn []LanternDrawing
	js(t, `import { playLanterns } from '../tools/dukat-chain/mining/testdata/lantern-game.js';
		console.log(JSON.stringify(playLanterns(input.world, input.color, input.seed).drawings));`,
		map[string]uint32{"world": world, "color": color, "seed": r.Uint32()}, &drawn)
	g.Drawings = drawn
	return g
}

func TestLanternsAreTheGameOfTheWebsite(t *testing.T) {
	t.Parallel()
	r := rand.New(rand.NewSource(9))
	type question struct {
		World, Color, Seed uint32
		Beep               BeepsWay
		Seeds              []uint32 // the chance for each of the twelve answers, or as on the website
	}
	type answer struct {
		Drawings []LanternDrawing
		Rounds   []LanternRound
		Land     uint32
		Stars    uint32
		Boards   [][]byte // how each half of each round began, and the last board
		Marks    []byte   // where life has been on the ground
		Lamps    [][]int
		Shape    string // the land that the game gives its planet
	}
	var in []question
	for i := range 24 {
		in = append(in, question{uint32(r.Intn(lanternWorlds)), uint32(1 + i%3), r.Uint32(), BeepsWay{Plan: uint32(i % beepPlans), Squares: uint32(fewestBeeps + i%5)}, nil})
	}
	in[0].World, in[1].World = 0, lanternWorlds-1
	in[4].Beep = BeepsWay{} // as on the website
	for i := range in {
		for range 2 * lanternBoards * (i % 2) {
			in[i].Seeds = append(in[i].Seeds, r.Uint32())
		}
	}
	var want []answer
	js(t, `import { playLanterns } from '../tools/dukat-chain/mining/testdata/lantern-game.js';
		import { shapedSeed } from '../public/planet-map.js';
		import { groundIn, holdersOf, planetHeights } from '../public/world-seed.js';
		const text = (all) => Buffer.from(all).toString('base64');
		console.log(JSON.stringify(input.map((q) => { const g = playLanterns(q.World, q.Color, q.Seed, q.Beep, q.Seeds ?? undefined);
			return { ...g, boards: g.boards.map(text), marks: text(g.marks),
				shape: shapedSeed(planetHeights(groundIn(q.World), g.marks, g.lamps[5]), g.boards.at(-1), holdersOf(g.held)).split('~').slice(1).join('~') }; })));`, in, &want)
	won := 0
	for i, q := range in {
		w := want[i]
		for step := range lanternBoards {
			require.Equal(t, w.Lamps[step], lanternsOn(q.World, step), "world %d, board %d", q.World, step)
		}
		g := Lanterns{World: q.World, Color: q.Color, Drawings: w.Drawings, Beep: q.Beep}
		end, parts, marks, err := g.Watch()
		require.NoError(t, err)
		require.Equal(t, w.Marks, marks, "world %d, where life has been", q.World)
		wide := make([]int, len(marks))
		for i, v := range marks {
			wide[i] = int(v)
		}
		_, _, _, held, err := g.play()
		require.NoError(t, err)
		require.Equal(t, w.Shape, shapeOf(q.World, wide)+"~"+packRuns(held.holders()), "world %d, the shape of its planet and who holds it", q.World)
		for k, part := range parts {
			require.Equal(t, w.Boards[k], part.Board, "world %d, half %d", q.World, k)
		}
		require.Equal(t, w.Boards[len(parts)], end)
		require.Equal(t, w.Rounds, g.Rounds)
		require.Equal(t, []uint32{w.Land, w.Stars}, []uint32{g.Land, g.Stars})
		for _, round := range g.Rounds {
			if round.Won {
				won++
			}
		}
	}
	t.Log("rounds won", won, "of", 6*len(in))
}

func TestLanternsRefuseWhatTheGameDoesNotAllow(t *testing.T) {
	t.Parallel()
	good := lanternGame(t, rand.New(rand.NewSource(3)), 12345, 2)
	_, parts, err := good.Play()
	require.NoError(t, err)
	first := newLanternField(parts[1].Board, firstLantern, 2, nil)
	first.run(parts[1].Generations)
	alive := slices.IndexFunc(first.board(), func(v byte) bool { return v != 0 })
	require.GreaterOrEqual(t, alive, 0)
	for name, spoil := range map[string]func(*Lanterns){
		"five boards":       func(g *Lanterns) { g.Drawings = g.Drawings[:5] },
		"no such world":     func(g *Lanterns) { g.World = lanternWorlds },
		"no such colour":    func(g *Lanterns) { g.Color = pipCell },
		"half a square":     func(g *Lanterns) { g.Drawings[2].Drawn = []byte{0} },
		"outside":           func(g *Lanterns) { g.Drawings[0].Drawn = packSquares([]int{64}) },
		"twice":             func(g *Lanterns) { g.Drawings[1].Drawn = packSquares([]int{3, 3}) },
		"out of order":      func(g *Lanterns) { g.Drawings[1].Drawn = []byte{0, 4, 0, 3} },
		"too many":          func(g *Lanterns) { g.Drawings[1].Drawn = packSquares(upTo(37)) },
		"too many at half":  func(g *Lanterns) { g.Drawings[0].Added = packSquares(upTo(35)) },
		"on a lantern":      func(g *Lanterns) { g.Drawings[0].Drawn = packSquares(lanternsOn(g.World, 0)[:1]) },
		"near one":          func(g *Lanterns) { g.Drawings[3].Drawn = packSquares([]int{lanternsOn(g.World, 3)[0] ^ 1}) },
		"on what lives":     func(g *Lanterns) { g.Drawings[1].Drawn = packSquares([]int{(alive/8+4)*16 + alive%8 + 4}) },
		"near one, at half": func(g *Lanterns) { g.Drawings[3].Added = packSquares([]int{lanternsOn(g.World, 3)[0] ^ 1}) },
	} {
		bad := *good
		bad.Drawings = slices.Clone(good.Drawings)
		spoil(&bad)
		_, _, err := bad.Play()
		require.Error(t, err, name)
	}
}

func upTo(n int) (all []int) {
	for i := range n {
		all = append(all, i)
	}
	return all
}

func BenchmarkLanterns(b *testing.B) {
	g := Lanterns{World: 12345, Color: 1, Drawings: make([]LanternDrawing, lanternBoards)}
	g.Drawings[0].Drawn = packSquares(cellsOf(lanternStart(g.World), 1))
	for b.Loop() {
		if _, _, err := g.Play(); err != nil {
			b.Fatal(err)
		}
	}
}
