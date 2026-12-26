package realm_test

import (
	"testing"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/city"
)

// Every land that is awake can hold a city, whatever lies there.
func TestTown(t *testing.T) {
	n, own := 0, 0
	for _, seed := range []string{"Pip", "abc", "planet 7"} {
		for _, tide := range []int{0, 28, 56, 70} {
			w := realm.World{Seed: seed, Tide: tide}
			for k := range 25 {
				x, y := 1500+(k*4567+tide*331)%13000, 1500+(k*7919+tide*97)%13000
				if w.Asleep(realm.LandNFT{X: uint32(x), Y: uint32(y)}) {
					continue
				}
				g := w.Town(x, y)
				if *g != *w.Town(x, y) {
					t.Fatal("the same land gave another ground")
				}
				if err := g.Whole(); err != nil {
					t.Errorf("%s, tide %d, %d %d: %v", seed, tide, x, y, err)
				}
				for v := 41; v < 55; v++ {
					for u := 44; u < 58; u++ {
						if at := v*city.Side + u; g.Height[at] != 2 || g.Kind[at] != city.Grass && g.Kind[at] != city.Soil {
							t.Fatal("no room for the camp")
						}
					}
				}
				n++
				own += 1 - g.Borrowed()
			}
		}
	}
	t.Logf("%d of %d grounds keep something of their own land", own, n)
	if n < 30 || own < n/3 {
		t.Fatal("too few lands, or too few that keep anything")
	}
}
