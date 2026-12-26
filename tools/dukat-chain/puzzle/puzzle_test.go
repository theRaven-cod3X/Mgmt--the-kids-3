package puzzle

import (
	"math/rand/v2"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

// plain plays one generation square by square.
func plain(b Board) (next Board) {
	for y := range Side {
		for x := range Side {
			near := 0
			for dy := -1; dy <= 1; dy++ {
				for dx := -1; dx <= 1; dx++ {
					if u, v := x+dx, y+dy; (dx != 0 || dy != 0) && u >= 0 && v >= 0 && u < Side && v < Side && b.has(v*Side+u) {
						near++
					}
				}
			}
			if near == 3 || near == 2 && b.has(y*Side+x) {
				next.flip(y*Side + x)
			}
		}
	}
	return next
}

func TestLifeIsTheSameSquareBySquare(t *testing.T) {
	r := rand.New(rand.NewPCG(1, 2))
	for range 2000 {
		var b Board
		for y := range b {
			b[y] = uint16(r.Uint32()) & whole
		}
		require.Equal(t, plain(b), b.step())
		again, ok := Unpack(b.Pack())
		require.True(t, ok)
		require.Equal(t, b, again)
	}
}

func TestEveryShapeStandsStill(t *testing.T) {
	for i, s := range Shapes {
		var b Board
		x, y := 3, 3
		for _, c := range s {
			switch c {
			case '/':
				x, y = 3, y+1
				continue
			case 'o':
				b.flip(y*Side + x)
			}
			x++
		}
		require.Equal(t, b, b.step(), s)
		require.Equal(t, s, b.shape())
		require.True(t, lying[i][s])
		require.LessOrEqual(t, len(lying[i]), 8)
	}
}

func TestAPuzzleHasOneAnswer(t *testing.T) {
	s := Search{Seed: []byte("a day"), Shape: 0, Finder: "somebody"}
	began := time.Now()
	nonce, ok := s.Look(0, 1<<28)
	require.True(t, ok)
	t.Log("found", nonce, "in", time.Since(began))
	f, ok := s.Try(nonce)
	require.True(t, ok)
	began = time.Now()
	one := f.Given.answers(f.End)
	t.Log("every answer tried in", time.Since(began))
	require.Len(t, one, 1)
	require.True(t, f.Solves(one[0][:]))
	require.True(t, f.Solves([]int{one[0][1], one[0][0]}))
	require.False(t, f.Solves(one[0][:1]))
	require.False(t, f.Solves([]int{one[0][0], one[0][0]}))
	require.False(t, f.Solves([]int{-1, 500}))
	for _, other := range []Search{{s.Seed, s.Shape, "somebody else"}, {[]byte("another day"), s.Shape, s.Finder}, {s.Seed, 1, s.Finder}, {s.Seed, 99, s.Finder}} {
		_, ok := other.Try(nonce)
		require.False(t, ok)
	}
}
