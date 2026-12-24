package pilot

import (
	"errors"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// Cross sails a ship to the other coast and writes down how. It looks a little ahead, as a careful player does, and
// begins again another way when the ship breaks.
func Cross(s realm.Passage) (v *realm.Voyage, log realm.Steered, err error) {
	for _, ahead := range []int{30, 24, 36, 42, 18, 27, 33, 48} {
		if v, log, err = cross(s, ahead); err == nil {
			break
		}
	}
	return v, log, err
}

func cross(s realm.Passage, ahead int) (*realm.Voyage, realm.Steered, error) {
	v := realm.Sail(s, nil)
	var log realm.Steered
	for !v.Over {
		for _, way := range plan(v, ahead) {
			if v.Over {
				break
			}
			if err := v.Steer(way); err != nil {
				return nil, nil, err
			}
			log.Add(way)
		}
	}
	if !v.Arrived {
		return v, log, errors.New("the ship broke")
	}
	return v, log, nil
}

// soon is how many ticks it sails before it looks again.
const soon = 6

var ways = [9][2]int{{}, {0, -1}, {1, -1}, {1, 0}, {1, 1}, {0, 1}, {-1, 1}, {-1, 0}, {-1, -1}}

// plan is what to do in the next ticks: the beginning of the way that comes furthest without a hit.
func plan(v *realm.Voyage, ahead int) []byte {
	type step struct {
		x, y, busy, from int
		way              byte
	}
	last := []step{{v.X, v.Y, 0, 0, 0}} // a ship that still moves is taken to be ready, which errs by two ticks at most
	all := [][]step{last}
	storm := v.Clone()
	for range ahead {
		if storm.Over || storm.Steer(0) != nil { // how the sea will be, unless fresh storms come
			break
		}
		seen := map[[3]int]bool{}
		var more []step
		for from, at := range last {
			for _, way := range []byte{1, 2, 8, 3, 7, 4, 6, 5, 0} { // of two equal ways it takes the one that does not wait
				n := step{at.x, at.y, max(0, at.busy-1), from, way}
				if way > 0 {
					if n.busy > 0 {
						continue
					}
					n.x, n.y, n.busy = at.x+ways[way][0], at.y+ways[way][1], v.Takes(way)
				}
				if n.x < 0 || n.x >= realm.SeaWide || n.y < 0 || n.y >= v.Length || storm.Storm(n.x, n.y) || seen[[3]int{n.x, n.y, n.busy}] {
					continue
				}
				seen[[3]int{n.x, n.y, n.busy}] = true
				more = append(more, n)
			}
		}
		if len(more) == 0 {
			break
		}
		last = more
		all = append(all, more)
	}
	best, far := 0, 1<<30
	for i, at := range last {
		if score := at.y*8 + max(at.x-realm.SeaWide/2, realm.SeaWide/2-at.x)/4; score < far {
			best, far = i, score
		}
	}
	did := make([]byte, len(all)-1)
	for i := len(did); i > 0; i-- {
		did[i-1], best = all[i][best].way, all[i][best].from
	}
	if len(did) == 0 {
		return []byte{0}
	}
	return did[:min(soon, len(did))]
}
