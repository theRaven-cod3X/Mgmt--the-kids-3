package hidden

import "slices"

// Way is a shortest way over open ground, with both ends, or nothing if one walk cannot reach that far.
func Way(look Look, from, to Place) []Place {
	lands := map[Place]*Land{}
	open := func(p Place) bool {
		if p.X <= 0 || p.Y <= 0 || p.X >= Side-1 || p.Y >= Side-1 {
			return false
		}
		at := Place{p.X / LandSide, p.Y / LandSide}
		if lands[at] == nil {
			lands[at] = look(at.X, at.Y)
		}
		return lands[at][p.Y%LandSide*LandSide+p.X%LandSide]
	}
	if !open(to) || !open(from) {
		return nil
	}
	// It searches back from the end, so the way can then be read off from the start.
	next := map[Place]Place{to: to}
	for ring, far := []Place{to}, 0; len(ring) > 0 && far <= Steps; far++ {
		var wider []Place
		for _, p := range ring {
			if p == from {
				way := []Place{p}
				for p != to {
					p = next[p]
					way = append(way, p)
				}
				return way
			}
			for _, d := range []Place{{0, -1}, {1, 0}, {0, 1}, {-1, 0}, {1, -1}, {1, 1}, {-1, 1}, {-1, -1}} {
				q := Place{p.X + d.X, p.Y + d.Y}
				if _, met := next[q]; !met && open(q) {
					next[q] = p
					wider = append(wider, q)
				}
			}
		}
		ring = wider
	}
	return nil
}

// Within is the first part of a way that fits into one proof.
func Within(way []Place) []Place { return slices.Clone(way[:Fits(way)]) }
