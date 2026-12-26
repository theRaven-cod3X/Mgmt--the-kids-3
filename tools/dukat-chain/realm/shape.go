package realm

import (
	"slices"
	"strings"
)

// A continent that grew from a lantern game has the land of that game, 64 times as wide each way: its lanterns and the traces of
// life are the mountains, islands and coasts. The seed then has more parts, "seed~shape~holders" (nature.go). The shape is written by
// ../mining/shape.go, and the part before it makes the small worlds of Life that draw the coasts and hills in detail.
// public/planet-map.js works out the same ground.

const (
	shapeSide = 64
	shapeFar  = Side / shapeSide // squares of the planet between two heights
	// The biggest small world on a shape. Wider ones would bend the land that the player made.
	shapeCoarsest = 9
	// shapeSoft is how far the small worlds move the ground: more is less.
	shapeSoft = 160
	// shapeGates is how many temples a planet with a shape needs at least.
	shapeGates = 4
)

// Shaped adds the land of a game to a seed. Without one the seed stays as it is.
func Shaped(seed, shape string) string {
	if shape == "" {
		return seed
	}
	return seed + "~" + shape
}

// shapeIn takes a seed apart. There is no shape in a plain one.
func shapeIn(seed string) (proper string, shape, holders []byte) {
	proper, text, ok := strings.Cut(seed, "~")
	if !ok {
		return seed, nil, nil
	}
	text, held, more := strings.Cut(text, "~")
	if shape = unpackRuns(text); shape == nil {
		return seed, nil, nil
	}
	if more {
		if holders = unpackRuns(held); holders == nil || slices.Max(holders) > beeps {
			return seed, nil, nil
		}
	}
	return proper, shape, holders
}

// unpackRuns reads a digit for each of the 64 by 64 places, as packRuns in ../mining/shape.go writes them.
func unpackRuns(text string) []byte {
	shape := make([]byte, 0, shapeSide*shapeSide)
	for i := range len(text) {
		switch c := text[i]; {
		case c >= '0' && c <= '9':
			shape = append(shape, c-'0')
		case c >= 'a' && c <= 'f':
			shape = append(shape, c-'a'+10)
		case c >= 'h' && c <= 'z' && i > 0 && text[i-1] <= 'f':
			for range c - 'g' {
				shape = append(shape, shape[len(shape)-1])
			}
		default:
			return nil
		}
	}
	if len(shape) != shapeSide*shapeSide {
		return nil
	}
	return shape
}

// shapeAt is the height of the shape at a place, smooth between its squares, times 65,536.
func shapeAt(shape []byte, x, y int) int {
	u, v := x-shapeFar/2+shapeFar, y-shapeFar/2+shapeFar // one square further on, so that nothing is below 0
	cx, cy, tx, ty := u/shapeFar-1, v/shapeFar-1, u%shapeFar, v%shapeFar
	at := func(i, k int) int {
		return int(shape[max(0, min(shapeSide-1, cy+k))*shapeSide+max(0, min(shapeSide-1, cx+i))])
	}
	up, down := at(0, 0)*(shapeFar-tx)+at(1, 0)*tx, at(0, 1)*(shapeFar-tx)+at(1, 1)*tx
	return (up*(shapeFar-ty)+down*ty)*16 + 8*shapeFar*shapeFar
}

// lookShaped is Look for a planet with a shape.
func (w World) lookShaped(seed string, shape, holders []byte, x0, y0, n, step int) Ground {
	high := blend(seed, "height", shapeCoarsest, finest, x0, y0, n, step)
	rain := blend(seed, "rain", rainCoarsest, rainFinest, x0, y0, n, step)
	g := Ground{make([]byte, n*n), make([]byte, n*n)}
	for i := range high {
		x, y := x0+i%n*step, y0+i/n*step
		h := (shapeAt(shape, x, y)*shapeSoft + (high[i]-usual*256)*shapeFar*shapeFar) / (shapeSoft * shapeFar * shapeFar)
		h = max(0, min(255, h, shelf(x, y, rain[i])))
		g.Heights[i], g.Tiles[i] = byte(h), w.tile(h, rain[i])
		if who := holderNear(holders, x, y, high[i], rain[i]); who != nobodys && g.Tiles[i] >= Grass && g.Tiles[i] < Rock {
			g.Tiles[i] = w.natural(who, h, rain[i])
		}
	}
	return g
}
