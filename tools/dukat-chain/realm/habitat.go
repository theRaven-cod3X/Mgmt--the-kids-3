package realm

import (
	"math/bits"
	"slices"
)

// Each land has its own small world of the Game of Life. It begins with a few crowded spots and lives for a while.
// What is left are the land's habitats, and the shape of each says who lives there: animals in still shapes, guards
// in shapes that blink, and wanderers in shapes that travel.

const (
	lifeFor = 600
	spots   = 3
	spot    = 20
	// biggest is how many living squares a habitat has at most. Few shapes that last are bigger.
	biggest = 24
)

type Kind uint8

const (
	Animal Kind = iota
	Guard
	Wanderer
	// Hoplite is no habitat. It defends an owned camp (raid.go).
	Hoplite
	// Monster is no habitat either. It lives in a lair (lair.go).
	Monster
)

// Habitat is one shape that lasts, and the square in its middle, counted within its land.
type Habitat struct {
	Kind    Kind
	X, Y    int
	Species int // for an animal, its place in Species
	Cells   [][2]int
	// Drowned is set where nobody can live now: the sea is there, or the ground is bare rock.
	Drowned bool
}

// Land is one piece of the world as a trip needs it.
type Land struct {
	X, Y int
	Ground
	Habitats []Habitat
}

// MakeLand works out a land. x and y count lands from the top left, 0 to 63.
func (w World) MakeLand(x, y int) *Land {
	l := &Land{X: x, Y: y, Ground: w.Look(x*LandSide, y*LandSide, LandSide, 1)}
	if !slices.ContainsFunc(l.Tiles, Dry) {
		return l
	}
	if w.Grown != nil && w.Grown.Land == y*Lands+x {
		l.settle(w.Grown.field())
		return l
	}
	if w.Herds != nil {
		l.herd(w.Seed, w.Herds.Piece(x, y))
		return l
	}
	dice := chance(chanceOf(w.Seed, "life").at(x, y))
	f := newField(LandSide, LandSide)
	who := w.holder(x, y)
	for range spots + own(who == players || who == beeps) {
		left, top := 24+dice.next(LandSide-48-spot), 24+dice.next(LandSide-48-spot)
		for i := range spot * spot {
			if dice.next(8) < 3 {
				f.set(left+i%spot, top+i/spot)
			}
		}
	}
	for range lifeFor {
		f.step()
	}
	l.settle(f)
	l.belongs(w.Seed, who)
	return l
}

// settle makes habitats of the shapes that last on a board.
func (l *Land) settle(f *field) {
	// None is left out, because its place in the list is a part of the animal's ID, and the sea changes.
	l.Habitats = f.habitats()
	l.Habitats = l.Habitats[:min(len(l.Habitats), AnimalsPerLand)]
	l.drown()
}

// drown marks the habitats on which nobody can live now.
func (l *Land) drown() {
	for i := range l.Habitats {
		h := &l.Habitats[i]
		h.Drowned = !settles(l.Tiles[h.Y*LandSide+h.X])
	}
}

func settles(tile byte) bool { return tile >= Sand && tile <= Swamp }

// habitats finds the shapes on a board, from the top left, and plays each alone to see what it does.
func (f *field) habitats() (all []Habitat) {
	seen := newField(f.w, f.h)
	for at := range f.cells {
		for word := f.cells[at]; word != 0; word &= word - 1 {
			x, y := at%f.words*64+bits.TrailingZeros64(word), at/f.words
			if seen.alive(x, y) == 1 {
				continue
			}
			seen.set(x, y)
			group := [][2]int{{x, y}}
			// Squares up to two apart can touch each other's neighbours, so they are one shape.
			for i := 0; i < len(group); i++ {
				for dy := -2; dy <= 2; dy++ {
					for dx := -2; dx <= 2; dx++ {
						nx, ny := group[i][0]+dx, group[i][1]+dy
						if nx < 0 || ny < 0 || nx >= f.w || ny >= f.h || f.alive(nx, ny) == 0 || seen.alive(nx, ny) == 1 {
							continue
						}
						seen.set(nx, ny)
						group = append(group, [2]int{nx, ny})
					}
				}
			}
			if len(group) > biggest {
				continue
			}
			if h, ok := meet(group); ok {
				all = append(all, h)
			}
		}
	}
	return all
}

// meet says what a shape is. A shape that would not last is nothing.
func meet(cells [][2]int) (Habitat, bool) {
	const room = 6
	shape, left, top := corner(cells)
	w, h := 0, 0
	for _, c := range shape {
		w, h = max(w, c[0]+1), max(h, c[1]+1)
	}
	f := newField(w+2*room, h+2*room)
	for _, c := range shape {
		f.set(c[0]+room, c[1]+room)
	}
	out := Habitat{X: left + w/2, Y: top + h/2, Cells: cells}
	begin := slices.Clone(f.cells)
	for t := 1; t <= 4; t++ {
		f.step()
		if slices.Equal(f.cells, begin) {
			if t > 1 {
				out.Kind = Guard
				return out, true
			}
			out.Species = speciesOf(shape)
			return out, true
		}
	}
	if now, _, _ := corner(f.living()); slices.Equal(now, shape) {
		out.Kind = Wanderer
		return out, true
	}
	return out, false
}

func (f *field) living() (all [][2]int) {
	for at, word := range f.cells {
		for ; word != 0; word &= word - 1 {
			all = append(all, [2]int{at%f.words*64 + bits.TrailingZeros64(word), at / f.words})
		}
	}
	return all
}

// corner moves a shape to the top left and puts its squares in order.
func corner(cells [][2]int) (shape [][2]int, left, top int) {
	if len(cells) == 0 {
		return nil, 0, 0
	}
	left, top = cells[0][0], cells[0][1]
	for _, c := range cells {
		left, top = min(left, c[0]), min(top, c[1])
	}
	for _, c := range cells {
		shape = append(shape, [2]int{c[0] - left, c[1] - top})
	}
	slices.SortFunc(shape, func(a, b [2]int) int { return (a[1]-b[1])*1000 + a[0] - b[0] })
	return shape, left, top
}

// name writes a shape in the same way however it is turned or mirrored: the least of its eight forms.
func name(cells [][2]int) string {
	best := ""
	for turn := range 8 {
		var turned [][2]int
		for _, c := range cells {
			x, y := c[0], c[1]
			if turn&1 != 0 {
				x = -x
			}
			if turn&2 != 0 {
				y = -y
			}
			if turn&4 != 0 {
				x, y = y, x
			}
			turned = append(turned, [2]int{x, y})
		}
		shape, _, _ := corner(turned)
		var text []byte
		row := 0
		for i := 0; i < len(shape); {
			for ; row < shape[i][1]; row++ {
				text = append(text, '/')
			}
			col := 0
			for ; i < len(shape) && shape[i][1] == row; i++ {
				for ; col < shape[i][0]; col++ {
					text = append(text, '.')
				}
				text = append(text, 'o')
				col++
			}
		}
		if t := string(text); best == "" || t < best {
			best = t
		}
	}
	return best
}
