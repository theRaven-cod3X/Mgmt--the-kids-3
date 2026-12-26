package mining

import (
	"cmp"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"math"
	"slices"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/worldchain"
)

// The lantern game, played as on the website (public/world-rules.js and public/world-seed.js), square for square. A test
// compares the two. Chance chooses the world of a game on the chain (chance.go). From then on Pip and Beep choose by a seed that
// comes from the world and the drawing, so the same drawings always give the same game: whoever wants to can work out what
// they will do. That is fine, because it wins points and never coins.
//
// JavaScript has only floating point numbers, so this file uses them too. Each product is rounded by an explicit
// conversion, because Go may otherwise join it with a sum on some processors, and two validators would disagree.

const (
	lanternBoards = 6
	// lanternRevision is what Side gives the last board for, 256 by 256. The world grows on from there.
	lanternRevision = 3
	lanternWorlds   = 24 * 24 * 24 * 24 * 24 * 24

	beepCell   = 5
	groundSide = 256
	// groundShore is the height where dry land begins.
	groundShore = 200
	pipTries    = 5
	pipSpots    = 12
	mostAhead   = 24

	// LanternGas pays for the replay: six boards, what Pip and Beep try on each, the ground, and the continent that comes of it.
	LanternGas = 6_600_000
)

// lanternStep is one board of the game.
type lanternStep struct {
	side, generations, ink int
	many, near, wait       int // lanterns, how close to one nobody may draw, and how long it waits
	tries, spots           int // how many drawings and patterns Beep compares
}

var lanternSteps = [lanternBoards]lanternStep{
	{8, 6, 34, 2, 0, 6, 2, 4},
	{16, 12, 36, 2, 1, 12, 1, 4},
	{32, 24, 48, 3, 2, 24, 1, 5},
	{64, 216, 96, 4, 4, 64, 2, 5},
	{128, 1944, 192, 6, 7, 128, 4, 8},
	{256, 17496, 384, 8, 12, 256, 8, 16},
}

// thrift is how many squares may be drawn for the star of a saving hand.
func (s lanternStep) thrift() int {
	if s.side == firstLantern {
		return s.ink - 6
	}
	return s.ink * 2 / 3
}

const firstLantern = 8

// The twelve animals, in the order of the weeks.
var lanternAnimals = [12][]string{
	{".....##.", "....####", "#..####.", ".#####..", "..#..#.."},
	{"#......#", ".#....#.", ".######.", ".#.##.#.", ".######.", "..#..#..", "..####.."},
	{"##....#.", "###....#", "########", "#.#.#.#.", "#######.", ".#...#.."},
	{".#..#.", ".#..#.", ".#..#.", ".####.", "#.##.#", "######", ".####."},
	{"..#.#...", "..####..", ".##.####", "########", ".....###", "..#.#...", ".#.#.#.."},
	{".....###", "....#.##", ".##.#...", "#..#....", "#.......", ".#####.."},
	{".....##.", "....####", "....#..#", "#####...", "#####...", ".#..#...", ".#..#..."},
	{"..##....", ".#..#...", "....###.", "....####", "#####.#.", "#####...", ".#..#..."},
	{"..####..", "##....##", "#.#..#.#", "##....##", ".#.##.#.", "..#..#..", "...##..."},
	{"....#.#.", "....###.", "#...#.##", "##.####.", ".#####..", "..###...", "..#.#..."},
	{"#....##.", "#....###", ".#####..", ".#####..", ".#...#..", ".#...#.."},
	{"#......#", ".######.", "#.####.#", "##....##", "##.##.##", ".##..##.", "..####.."},
}

var (
	pipHands  = [][]string{{"##", "##"}, {"###"}, {".##", "##.", ".#."}, {".#.", "..#", "###"}, {".##", "##.", ".#."}}
	beepHands = [][]string{{".#.", "..#", "###"}, {".#..#", "#....", "#...#", "####."}, {".##", "##.", ".#."}, {"###"}}
)

// ---------- chance ----------

// lanternDice is mulberry32. Each roll is a fraction of 2^32, which a float64 holds exactly.
type lanternDice uint32

func (d *lanternDice) roll() float64 {
	*d += 0x6D2B79F5
	a := uint32(*d)
	x := (a ^ a>>15) * (1 | a)
	x = (x + (x^x>>7)*(61|x)) ^ x
	return float64(x^x>>14) / (1 << 32)
}

// below picks a whole number from 0 to n-1.
func (d *lanternDice) below(n int) int { return int(d.roll() * float64(n)) }

func shake(v uint32) uint32 {
	x := (v ^ v>>15) * 0x2C1B3C6D
	x = (x ^ x>>12) * 0x297A2D39
	return x ^ x>>15
}

func mod(a, n int) int { return (a%n + n) % n }

// ---------- a board of three sides ----------

// lanternField runs a board with the player's colour, Pip's cells and Beep's. Small boards go square by square, and from
// 64 by 64 on 64 squares at a time.
type lanternField struct {
	side, gen int
	color     byte
	small     []byte
	big       *coloredRun
	been      []uint64 // where life was so far
	watch     []int
	met       []meeting
}

// meeting is when life first came to a watched square, and whose it was. 0 is nobody.
type meeting struct {
	gen  int
	cell byte
}

func newLanternField(start []byte, side int, color byte, watch []int) *lanternField {
	f := &lanternField{side: side, color: color, been: make([]uint64, (side*side+63)/64), watch: watch, met: make([]meeting, len(watch))}
	for i, v := range start {
		if v != 0 {
			f.been[i/64] |= 1 << (i % 64)
		}
	}
	for k, i := range watch {
		f.met[k] = meeting{0, start[i]}
	}
	if side < 64 {
		f.small = slices.Clone(start)
		return f
	}
	b := newColored(side)
	for i, v := range start {
		if v == 0 {
			continue
		}
		b.all.set(i%side, i/side)
		switch v {
		case pipCell:
			b.pip.set(i%side, i/side)
		case beepCell:
			b.solver.set(i%side, i/side)
		}
	}
	f.big = newColoredRun(b)
	return f
}

func (f *lanternField) at(i int) byte {
	if f.big == nil {
		return f.small[i]
	}
	word, bit := i/64, uint64(1)<<(i%64)
	switch b := f.big.now; {
	case b.all.cells[word]&bit == 0:
		return 0
	case b.pip.cells[word]&bit != 0:
		return pipCell
	case b.solver.cells[word]&bit != 0:
		return beepCell
	}
	return f.color
}

func (f *lanternField) run(generations int) {
	next := make([]byte, len(f.small))
	for range generations {
		if f.big != nil {
			f.big.step()
			for i, word := range f.big.now.all.cells {
				f.been[i] |= word
			}
		} else {
			worldchain.Step(f.small, next, f.side)
			f.small, next = next, f.small
			for i, v := range f.small {
				if v != 0 {
					f.been[i/64] |= 1 << (i % 64)
				}
			}
		}
		f.gen++
		for k, i := range f.watch {
			if f.met[k].cell == 0 {
				f.met[k] = meeting{f.gen, f.at(i)}
			}
		}
	}
}

func (f *lanternField) board() []byte {
	out := make([]byte, f.side*f.side)
	for i := range out {
		out[i] = f.at(i)
	}
	return out
}

func (f *lanternField) seen(i int) bool { return f.been[i/64]>>(i%64)&1 == 1 }

// ---------- the world of a number ----------

// untouched is where life does not come by itself while the first lanterns wait.
func untouched(start []byte) (free []int) {
	f := newLanternField(start, firstLantern, 1, nil)
	f.run(lanternSteps[0].wait)
	for i := range start {
		if !f.seen(i) {
			free = append(free, i)
		}
	}
	return free
}

// lanternStart is the animal a world begins with.
func lanternStart(world uint32) []byte {
	rows, cells := lanternAnimals[world%12], make([]byte, 64)
	turned := shake(world+77)&1 == 1
	left, top := (8-len(rows[0]))/2, (8-len(rows))/2
	for y, row := range rows {
		for x := range row {
			from := x
			if turned {
				from = len(row) - 1 - x
			}
			if row[from] == '#' {
				cells[(top+y)*8+left+x] = 1
			}
		}
	}
	var alive []int
	for i, v := range cells {
		if v != 0 {
			alive = append(alive, i)
		}
	}
	roll := lanternDice(shake(world + 99))
	for look := range 400 {
		start := slices.Clone(cells)
		for range (look + 39) / 40 {
			start[alive[roll.below(len(alive))]] = 0
		}
		if len(untouched(start)) >= lanternSteps[0].many*2 {
			return start
		}
	}
	return cells
}

// lanternShelf is how far from the edge a lantern stands at least, so that its island lies whole inside the deep ocean around
// the board.
var lanternShelf = [lanternBoards]int{0, 0, 0, 9, 17, 34}

// lanternsOn says where the lanterns of a board stand.
func lanternsOn(world uint32, step int) []int {
	s := lanternSteps[step]
	n, roll := s.side, lanternDice(shake(world*8+uint32(step)+1))
	var free, lamps []int
	if step == 0 {
		free = untouched(lanternStart(world))
	}
	apart := func(a, b int) int {
		x, y := max(a%n-b%n, b%n-a%n), max(a/n-b/n, b/n-a/n)
		return max(min(x, n-x), min(y, n-y))
	}
	for room := n / 2; len(lamps) < s.many; room = max(1, room-1) {
		for look := 0; look < 40 && len(lamps) < s.many; look++ {
			i := int(float64(roll.roll()*float64(n)) * float64(n))
			x, y, low, high := i%n, i/n, n/4-s.near-1, n*3/4+s.near
			if step == 0 && !slices.Contains(free, i) || step > 0 && x >= low && x <= high && y >= low && y <= high ||
				min(x, y, n-1-x, n-1-y) < lanternShelf[step] {
				continue
			}
			if !slices.ContainsFunc(lamps, func(other int) bool { return apart(i, other) < max(room, 2*s.near+1) }) {
				lamps = append(lamps, i)
			}
		}
	}
	return lamps
}

// closedBy marks the squares around the lanterns where nobody may draw.
func closedBy(lamps []int, s lanternStep) []bool {
	closed := make([]bool, s.side*s.side)
	for _, i := range lamps {
		for y := -s.near; y <= s.near; y++ {
			for x := -s.near; x <= s.near; x++ {
				closed[mod(i/s.side+y, s.side)*s.side+mod(i%s.side+x, s.side)] = true
			}
		}
	}
	return closed
}

// ---------- Pip and Beep ----------

type rival struct {
	cell         byte
	hands        [][]string
	tries, spots int
}

func rivalsOn(s lanternStep) (pip, beep rival) {
	return rival{pipCell, pipHands, pipTries, pipSpots}, rival{beepCell, beepHands, s.tries, s.spots}
}

// laid is one of his patterns, turned and somewhere on the board, or near one of the squares he aims at. It gives nothing
// when the pattern would not lie on free ground.
func (r rival) laid(board []byte, closed []bool, n int, roll *lanternDice, aim []int) []int {
	near := -1
	if len(aim) > 0 {
		near = aim[roll.below(len(aim))]
	}
	rows := r.hands[roll.below(len(r.hands))]
	turn, high, wide, reach := roll.below(8), len(rows), len(rows[0]), max(4, n>>3)
	var x0, y0 int
	if near < 0 {
		x0 = roll.below(n)
		y0 = roll.below(n)
	} else {
		x0 = near%n + roll.below(2*reach+1) - reach
		y0 = near/n + roll.below(2*reach+1) - reach
	}
	var spots []int
	fits := true
	for y, row := range rows {
		for x := range row {
			if row[x] != '#' {
				continue
			}
			dx, dy := x, y
			if turn&1 != 0 {
				dx = wide - 1 - x
			}
			if turn&2 != 0 {
				dy = high - 1 - y
			}
			if turn&4 != 0 {
				dx, dy = dy, dx
			}
			i := mod(y0+dy, n)*n + mod(x0+dx, n)
			fits = fits && board[i] == 0 && !closed[i] && !slices.Contains(spots, i)
			spots = append(spots, i)
		}
	}
	if !fits {
		return nil
	}
	return spots
}

// worth is how good a board looks to him some generations on. Pip counts all life, and Beep his lead.
func (r rival) worth(board []byte, n int, color byte, look int) int {
	f := newLanternField(board, n, color, nil)
	f.run(look)
	lead := 0
	for i := range board {
		switch v := f.at(i); {
		case v == 0:
		case r.cell == pipCell || v == beepCell:
			lead++
		default:
			lead--
		}
	}
	return lead
}

func cellsOf(board []byte, color byte) (all []int) {
	for i, v := range board {
		if v == color {
			all = append(all, i)
		}
	}
	return all
}

// draws lays his drawing on the board. He compares a few and takes the one that looks best.
func (r rival) draws(board []byte, closed []bool, s lanternStep, color byte, most int, seed uint32, aim []int) []byte {
	free := 0
	for i, v := range board {
		if v == 0 && !closed[i] {
			free++
		}
	}
	budget, theirs, mix := min(most, free/3), cellsOf(board, color), seed
	for _, i := range theirs {
		mix = (mix ^ uint32(i+1)) * 16777619
	}
	roll := lanternDice(mix ^ uint32(s.side))
	best, top := board, math.MinInt
	for range r.tries {
		all, left := slices.Clone(board), budget
		for turn := budget*2 + 8; left > 2 && turn > 0; turn-- {
			spots := r.laid(all, closed, s.side, &roll, aim)
			if spots == nil || len(spots) > left {
				continue
			}
			for _, i := range spots {
				all[i] = r.cell
			}
			left -= len(spots)
		}
		if good := r.worth(all, s.side, color, min(mostAhead, s.generations/2)); good > top {
			best, top = all, good
		}
	}
	return best
}

// adds lays his one pattern on the board at half-time.
func (r rival) adds(board []byte, closed []bool, s lanternStep, color byte, seed uint32, aim []int) []byte {
	roll := lanternDice(seed ^ uint32(s.side*31))
	best, top := board, math.MinInt
	for range r.spots {
		spots := r.laid(board, closed, s.side, &roll, aim)
		if spots == nil {
			continue
		}
		all := slices.Clone(board)
		for _, i := range spots {
			all[i] = r.cell
		}
		if good := r.worth(all, s.side, color, min(mostAhead, s.generations/2)); good > top {
			best, top = all, good
		}
	}
	return best
}

// ---------- the ground ----------

func onGround(i, n int) int {
	off := (groundSide - n) / 2
	return (i/n+off)*groundSide + i%n + off
}

var hillWeights = map[int]float64{2: 1.75, 4: 3, 8: 5.25, 16: 9.25, 32: 16, 64: 28}

func hills(world uint32, sizes ...int) []float64 {
	out := make([]float64, groundSide*groundSide)
	ease := func(t float64) float64 { return float64(t*t) * (3 - float64(2*t)) }
	for _, size := range sizes {
		roll, wide, weight := lanternDice(shake(world*64+uint32(size))), groundSide/size+1, hillWeights[size]
		at := make([]float64, wide*wide)
		for i := range at {
			at[i] = roll.roll()
		}
		for i := range out {
			x, y := float64(i%groundSide)/float64(size), float64(i/groundSide)/float64(size)
			cx, cy := math.Floor(x), math.Floor(y)
			tx, ty, k := ease(x-cx), ease(y-cy), int(cy)*wide+int(cx)
			up := float64(at[k]*(1-tx)) + float64(at[k+1]*tx)
			down := float64(at[k+wide]*(1-tx)) + float64(at[k+wide+1]*tx)
			out[i] += float64(weight * (float64(up*(1-ty)) + float64(down*ty)))
		}
	}
	return out
}

// groundHeights is how high the ground of a world lies before anybody draws.
func groundHeights(world uint32) []int {
	rough := hills(world, 64, 32, 16, 8, 4, 2)
	const half = groundSide / 2
	for i := range rough {
		x, y := math.Abs(float64(i%groundSide)+0.5-half), math.Abs(float64(i/groundSide)+0.5-half)
		out := math.Max(x, y) / half
		cube := float64(float64(out*out) * out)
		rough[i] -= float64(float64(34*cube) * cube)
	}
	middling := 0.0
	for i := range 576 {
		middling += rough[onGround(i, 24)] / 576
	}
	sorted := slices.Sorted(slices.Values(rough))
	shallow := sorted[int(float64(float64(len(rough))*0.68))]
	for i := range rough {
		x, y := float64(i%groundSide)+0.5-half, float64(i/groundSide)+0.5-half
		near := 1 + (float64(x*x)+float64(y*y))/2000
		rough[i] += (shallow - middling) / float64(near*near)
	}
	order := make([]int, len(rough))
	for i := range order {
		order[i] = i
	}
	slices.SortFunc(order, func(a, b int) int { return cmp.Or(cmp.Compare(rough[a], rough[b]), a-b) })
	high, sea := make([]int, len(rough)), int(math.Floor(float64(len(order))*(1-0.2)))
	for rank, i := range order {
		if rank < sea {
			high[i] = int(math.Floor(float64(float64(rank)/float64(sea)) * groundShore))
		} else {
			high[i] = groundShore + int(math.Floor(float64(float64(rank-sea)/float64(len(order)-sea))*(256-groundShore)))
		}
	}
	return high
}

// landShare is how much of the ground is dry after all the marks that life left, in percent.
func landShare(world uint32, marks []int) uint32 {
	dry := 0
	for _, high := range markedHeights(world, marks) {
		if high >= groundShore {
			dry++
		}
	}
	return uint32((dry*200 + groundSide*groundSide) / (2 * groundSide * groundSide))
}

// ---------- the whole game ----------

// squaresOf reads one drawing, and refuses squares that are not there, not in order or there twice.
func squaresOf(packed []byte, side int) ([]int, error) {
	if len(packed)%2 != 0 {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("a square is two bytes")
	}
	all := make([]int, len(packed)/2)
	for k := range all {
		all[k] = int(binary.BigEndian.Uint16(packed[2*k:]))
		if all[k] >= side*side || k > 0 && all[k] <= all[k-1] {
			return nil, sdkerrors.ErrInvalidRequest.Wrap("the squares of a drawing lie on the board, in rising order")
		}
	}
	return all, nil
}

// LanternPart is one half of a round, as it begins.
type LanternPart struct {
	Side, Generations int
	Board             []byte
	Lit               []byte // whose life reached each lantern of this board first, by the end of its round
}

func (g *Lanterns) validate() error {
	if len(g.Drawings) != lanternBoards {
		return sdkerrors.ErrInvalidRequest.Wrap("a lantern game has six boards")
	}
	if g.World >= lanternWorlds {
		return sdkerrors.ErrInvalidRequest.Wrap("there is no such world")
	}
	if g.Color < 1 || g.Color > 3 {
		return sdkerrors.ErrInvalidRequest.Wrap("the colour is 1, 2 or 3")
	}
	for i, d := range g.Drawings {
		for _, packed := range [][]byte{d.Drawn, d.Added} {
			if _, err := squaresOf(packed, lanternSteps[i].side); err != nil {
				return err
			}
			if len(packed)/2 > lanternSteps[i].ink {
				return sdkerrors.ErrInvalidRequest.Wrapf("on board %d there are at most %d squares to draw", i+1, lanternSteps[i].ink)
			}
		}
	}
	return nil
}

// Play plays the whole game from its drawings and writes down what it came to. It returns the last board and, for whoever
// wants to watch it, how each half of each round began.
func (g *Lanterns) Play() (end []byte, parts []LanternPart, err error) {
	end, parts, _, err = g.play()
	return end, parts, err
}

// Watch is Play for a program that shows the world. It also returns the marks of life on the ground, a byte a square, as
// the website keeps them. They say where the sea became land.
func (g *Lanterns) Watch() (end []byte, parts []LanternPart, marks []byte, err error) {
	end, parts, all, err := g.play()
	for _, v := range all {
		marks = append(marks, byte(min(v, 255)))
	}
	return end, parts, marks, err
}

func (g *Lanterns) play() (end []byte, parts []LanternPart, marks []int, err error) {
	if err := g.validate(); err != nil {
		return nil, nil, nil, err
	}
	color := byte(g.Color)
	marks = make([]int, groundSide*groundSide)
	g.Rounds, g.Stars = make([]LanternRound, 0, lanternBoards), 0
	land := make([]byte, firstLantern*firstLantern)
	for step, s := range lanternSteps {
		n := s.side
		lamps := lanternsOn(g.World, step)
		closed := closedBy(lamps, s)
		seed := shake(g.World+1) + uint32(step)
		lay := func(board, packed []byte) (int, error) {
			all, err := squaresOf(packed, n)
			for _, i := range all {
				if closed[i] {
					return 0, sdkerrors.ErrInvalidRequest.Wrapf("board %d: nobody draws near a lantern", step+1)
				}
				if board[i] != 0 {
					return 0, sdkerrors.ErrInvalidRequest.Wrapf("board %d: something lives there already", step+1)
				}
				board[i] = color
			}
			return len(all), err
		}
		used, err := lay(land, g.Drawings[step].Drawn)
		if err != nil {
			return nil, nil, nil, err
		}
		if len(cellsOf(land, 0)) == len(land) {
			return nil, nil, nil, sdkerrors.ErrInvalidRequest.Wrapf("board %d: nothing lives there", step+1)
		}
		// Pip draws half as many squares as the player, and Beep about as many as the two together.
		pip, beep := rivalsOn(s)
		board := pip.draws(land, closed, s, color, (used+1)/2, seed, nil)
		board = beep.draws(board, closed, s, color, g.Beep.most(used), seed, g.Beep.aim(board, color, lamps))
		lit := make([]byte, len(lamps))
		for half := range 2 {
			if half == 1 {
				if _, err := lay(board, g.Drawings[step].Added); err != nil {
					return nil, nil, nil, err
				}
				board = pip.adds(board, closed, s, color, seed, nil)
				board = beep.adds(board, closed, s, color, seed, g.Beep.aim(board, color, lamps))
			}
			parts = append(parts, LanternPart{n, s.generations / 2, board, lit})
			f := newLanternField(board, n, color, lamps)
			f.run(s.generations / 2)
			board = f.board()
			for k, m := range f.met {
				if m.cell == 0 || lit[k] != 0 || half*s.generations/2+m.gen > s.wait {
					continue
				}
				if lit[k] = m.cell; m.cell != beepCell {
					liftIsland(marks, onGround(lamps[k], n), s.near+1)
				}
			}
			for i := range board {
				if f.seen(i) {
					marks[onGround(i, n)]++
				}
			}
		}
		round := LanternRound{Yours: uint32(held(board, color)), Pips: uint32(held(board, pipCell)), Beeps: uint32(held(board, beepCell))}
		round.Won = round.Yours+round.Pips > round.Beeps
		for _, by := range lit {
			if by == beepCell {
				round.BeepsLit++
			} else if by != 0 {
				round.Lit++
			}
		}
		for _, star := range []bool{round.Won, int(round.Lit) == s.many, round.Won && used <= s.thrift()} {
			if star {
				g.Stars++
			}
		}
		g.Rounds = append(g.Rounds, round)
		if step == lanternBoards-1 {
			g.Land = landShare(g.World, marks)
			return board, parts, marks, nil
		}
		land = make([]byte, 4*n*n)
		for i, v := range board {
			land[(i/n+n/2)*2*n+i%n+n/2] = v
		}
	}
	return nil, nil, nil, sdkerrors.ErrLogic
}

// liftIsland raises the ground around a lantern that is lit.
func liftIsland(marks []int, at, wide int) {
	x0, y0 := at%groundSide, at/groundSide
	for y := max(0, y0-wide); y <= min(groundSide-1, y0+wide); y++ {
		for x := max(0, x0-wide); x <= min(groundSide-1, x0+wide); x++ {
			if (x-x0)*(x-x0)+(y-y0)*(y-y0) <= wide*(wide+1) {
				marks[y*groundSide+x] += 12
			}
		}
	}
}

// id names a game by what was drawn, whoever hands it in. So nobody can hand in the drawings of somebody else once more.
func (g *Lanterns) id(chain string) string {
	h := sha256.New()
	fmt.Fprintf(h, "pip-lanterns/1\n%s\n%d\n%d", chain, g.World, g.Color)
	for _, d := range g.Drawings {
		fmt.Fprintf(h, "\n%x\n%x", d.Drawn, d.Added)
	}
	return hex.EncodeToString(h.Sum(nil))
}

// lanternHead commits to a game and the board it ended with.
func lanternHead(id string, packed []byte) string {
	end := sha256.Sum256(packed)
	head := sha256.Sum256(fmt.Appendf(nil, "pip-lanterns-end/1\n%s\n%x", id, end))
	return hex.EncodeToString(head[:])
}

// PlayLanterns plays a whole game again and makes its last board a world. Points and stars stay on the NFT, and no coin
// rides on them.
func (s server) PlayLanterns(ctx context.Context, msg *MsgPlayLanterns) (*MsgPlayLanternsResponse, error) {
	player, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	g := Lanterns{Player: player.String(), World: msg.World, Color: msg.Color, Drawings: msg.Drawings}
	if err := g.validate(); err != nil {
		return nil, err
	}
	if err := s.games.MayPlay(ctx); err != nil {
		return nil, err
	}
	if g.Beep, err = s.begun(ctx, player, g.World); err != nil {
		return nil, err
	}
	now, kv := sdk.UnwrapSDKContext(ctx), s.store.OpenKVStore(ctx)
	id := g.id(now.ChainID())
	if there, err := kv.Has(key(worldPrefix, id)); err != nil {
		return nil, err
	} else if there {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this game is on the chain already")
	}
	if err := s.payMintFee(ctx, player); err != nil {
		return nil, err
	}
	// Charged before the replay, so nobody can make the validators work for nothing.
	now.GasMeter().ConsumeGas(LanternGas, "replay a lantern game")
	end, _, marks, err := g.play()
	if err != nil {
		return nil, err
	}
	packed := pack(end)
	whose := func(cell byte) []byte {
		only := make([]byte, len(end))
		for _, i := range cellsOf(end, cell) {
			only[i] = 1
		}
		return pack(only)
	}
	if err := s.keepColours(ctx, id, [3][]byte{packed, whose(pipCell), whose(beepCell)}); err != nil {
		return nil, err
	}
	w := World{Id: id, Owner: g.Player, Revision: lanternRevision, Generations: uint64(lanternSteps[lanternBoards-1].generations), Head: lanternHead(id, packed), Lanterns: &g}
	if err := s.save(ctx, key(worldPrefix, id), &w); err != nil {
		return nil, err
	}
	// Its land becomes a continent beside the world that came before it.
	if err := kv.Set(key(shapePrefix, id), []byte(shapeOf(g.World, marks))); err != nil {
		return nil, err
	}
	if err := s.arrive(ctx, id); err != nil {
		return nil, err
	}
	if err := s.games.Began(ctx, id, g.Player); err != nil {
		return nil, err
	}
	won := 0
	for _, round := range g.Rounds {
		if round.Won {
			won++
		}
	}
	if err := s.adapts(ctx, player, g.Beep, won); err != nil {
		return nil, err
	}
	now.EventManager().EmitEvent(sdk.NewEvent("lanterns_played", sdk.NewAttribute("world", id), sdk.NewAttribute("player", g.Player),
		sdk.NewAttribute("won", fmt.Sprint(won)), sdk.NewAttribute("stars", fmt.Sprint(g.Stars))))
	return &MsgPlayLanternsResponse{Id: id}, s.carrier.Checked(ctx, w, w.Generations)
}

// LanternFilm shows a game in about "most" pictures of each board, as Growths shows the boards after it. Beep's squares
// stand where a solver's stand there.
func LanternFilm(parts []LanternPart, most uint64) (all []Growth) {
	for i := 0; i < len(parts); i += 2 {
		side, half := parts[i].Side, parts[i].Generations
		g := Growth{Side: side, Target: uint64(2 * half), Own: true}
		every := (2*half + int(most) - 1) / int(most)
		add := func(t int, board []byte) {
			var sides [3][]byte
			for k, is := range []func(byte) bool{func(v byte) bool { return v != 0 }, func(v byte) bool { return v == pipCell }, func(v byte) bool { return v == beepCell }} {
				cells := make([]byte, len(board))
				for j, v := range board {
					if is(v) {
						cells[j] = 1
					}
				}
				sides[k] = pack(cells)
			}
			g.Generations = append(g.Generations, uint64(t))
			g.Boards, g.Pip, g.Solvers = append(g.Boards, sides[0]), append(g.Pip, sides[1]), append(g.Solvers, sides[2])
		}
		for k, part := range parts[i : i+2] {
			f := newLanternField(part.Board, side, 1, nil)
			for t := 0; t <= half; t++ {
				// At half-time everybody adds a pattern, so the second half begins with a picture of its own.
				if at := k*half + t; t == 0 || at%every == 0 && t < half || at == 2*half {
					add(at, f.board())
				}
				if t < half {
					f.run(1)
				}
			}
		}
		all = append(all, g)
	}
	return all
}
