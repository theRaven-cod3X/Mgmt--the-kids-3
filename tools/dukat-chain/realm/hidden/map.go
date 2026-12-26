package hidden

import (
	"runtime"
	"sync"

	"github.com/consensys/gnark-crypto/ecc/bn254/fr"
	"github.com/consensys/gnark-crypto/ecc/bn254/fr/poseidon2"
)

// The map says for each square of a planet whether one can walk there. The chain knows only its root: a tree of hashes with
// a block of 16 by 16 squares in each leaf.

const (
	// LandSide is how many squares a land has each way, and Lands how many lands a planet has each way.
	LandSide = 1 << (landBits + blockBits)
	Lands    = Side / LandSide

	blockSide  = 1 << blockBits
	landBlocks = 1 << landBits
	landDepth  = 2 * landBits
)

// Land tells for each of its squares, row by row, whether one can walk there.
type Land [LandSide * LandSide]bool

// Look gives a land by its place on the planet. It is called from several threads at once.
type Look func(x, y int) *Land

// Map is the part of the tree above the lands. What is below follows from Look again, so a map takes little room.
type Map struct {
	look Look
	tree [][]fr.Element // the lands' roots first, the planet's root last
}

var hasher = poseidon2.NewCompressor(poseidon2.NewDefaultPermutation())

func hash(left, right fr.Element) (out fr.Element) {
	hasher.CompressField(&out, &left, &right)
	return out
}

// grow builds a tree on its leaves.
func grow(leaves []fr.Element) [][]fr.Element {
	tree := [][]fr.Element{leaves}
	for len(leaves) > 1 {
		up := make([]fr.Element, len(leaves)/2)
		for i := range up {
			up[i] = hash(leaves[2*i], leaves[2*i+1])
		}
		tree, leaves = append(tree, up), up
	}
	return tree
}

// beside lists what lies next to the way from a leaf to the root.
func beside(tree [][]fr.Element, leaf int) (all []fr.Element) {
	for _, level := range tree[:len(tree)-1] {
		all = append(all, level[leaf^1])
		leaf >>= 1
	}
	return all
}

// opened is a block's leaf.
func opened(l *Land, bx, by int) (halves [2]fr.Element) {
	for i := range halves {
		var bytes [fr.Bytes]byte // the lowest bit is at the end
		for bit := range half {
			at := i*half + bit
			if l[(by*blockSide+at/blockSide)*LandSide+bx*blockSide+at%blockSide] {
				bytes[fr.Bytes-1-bit/8] |= 1 << (bit % 8)
			}
		}
		halves[i].SetBytes(bytes[:])
	}
	return halves
}

func blocksOf(l *Land) [][]fr.Element {
	leaves := make([]fr.Element, landBlocks*landBlocks)
	for i := range leaves {
		halves := opened(l, i%landBlocks, i/landBlocks)
		leaves[i] = hash(halves[0], halves[1])
	}
	return grow(leaves)
}

// at is a land without the edge of the planet, where nobody walks whatever Look says. Otherwise a step over the edge would
// look like one to the other side.
func (m *Map) at(x, y int) *Land {
	l := *m.look(x, y)
	for i := range LandSide {
		if y == 0 {
			l[i] = false
		}
		if y == Lands-1 {
			l[(LandSide-1)*LandSide+i] = false
		}
		if x == 0 {
			l[i*LandSide] = false
		}
		if x == Lands-1 {
			l[i*LandSide+LandSide-1] = false
		}
	}
	return &l
}

// Survey builds the map of a planet. That takes as long as looking at all of it.
func Survey(look Look) *Map {
	m, roots := &Map{look: look}, make([]fr.Element, Lands*Lands)
	next, wait := make(chan int), sync.WaitGroup{}
	for range max(1, runtime.GOMAXPROCS(0)) {
		wait.Go(func() {
			for i := range next {
				tree := blocksOf(m.at(i%Lands, i/Lands))
				roots[i] = tree[landDepth][0]
			}
		})
	}
	for i := range roots {
		next <- i
	}
	close(next)
	wait.Wait()
	m.tree = grow(roots)
	return m
}

// Root is what the chain keeps of the map.
func (m *Map) Root() [32]byte { return m.tree[len(m.tree)-1][0].Bytes() }

// Lands are the roots of all lands, from which Known makes the same map again without a survey.
func (m *Map) Lands() (all []byte) {
	for i := range m.tree[0] {
		all = append(all, m.tree[0][i].Marshal()...)
	}
	return all
}

// Known is a map that was surveyed before. A changed file gives another root, so whoever reads one compares it.
func Known(lands []byte, look Look) (*Map, bool) {
	roots := make([]fr.Element, Lands*Lands)
	if len(lands) != len(roots)*fr.Bytes {
		return nil, false
	}
	for i := range roots {
		if roots[i].SetBytesCanonical(lands[i*fr.Bytes:][:fr.Bytes]) != nil {
			return nil, false
		}
	}
	return &Map{look: look, tree: grow(roots)}, true
}

// Place is a square of the planet.
type Place struct{ X, Y int }

func (p Place) number() (n fr.Element) {
	n.SetUint64(uint64(p.Y)*Side + uint64(p.X))
	return n
}

// StartList is the tree of the places where a hidden walk can begin.
type StartList struct {
	Places []Place
	tree   [][]fr.Element
}

// List needs as many places as Starts.
func List(places []Place) *StartList {
	leaves := make([]fr.Element, Starts)
	for i := range leaves {
		leaves[i] = hash(places[i].number(), fr.Element{})
	}
	return &StartList{places, grow(leaves)}
}

// Root is what the chain keeps of the list.
func (l *StartList) Root() [32]byte { return l.tree[startsDepth][0].Bytes() }
