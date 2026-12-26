package realm

// Whoever held the ground of a lantern game decides what grows on its planet (../mining/holders.go). The seed says it in a
// third part, "seed~shape~holders", a digit for each land. A planet without that part has its nature by chance, as before.
// public/planet-map.js draws the same.

const (
	nobodys = iota
	players // meadows with animals
	pips    // forests, and the temples
	beeps   // rock and swamp, guards, and the monsters' lairs
)

const (
	// holderBend is how far the noise of the ground bends the border between two holders: more is less.
	holderBend = 20
	// Beep's ground is rock from so far above the sea on. Lower down there is swamp, and a dark wood where more rain falls.
	beepsRocks = 52
)

// holderNear is who holds the ground at a place. The border bends, so that no coast of a forest is straight.
func holderNear(holders []byte, x, y, high, rain int) byte {
	if holders == nil {
		return nobodys
	}
	x, y = x+(high-usual*256)/holderBend, y+(rain-usual*256)/holderBend
	return holders[max(0, min(Lands-1, floorTo(y, LandSide)))*Lands+max(0, min(Lands-1, floorTo(x, LandSide)))]
}

func floorTo(n, step int) int { return (n+16*step)/step - 16 }

// natural is what lies on a dry square of somebody's ground.
func (w World) natural(who byte, h, rain int) byte {
	switch above := h - w.Sea(); {
	case who == beeps && above >= beepsRocks:
		return Rock
	case who == beeps && rain > 7600 && rain < 9400:
		return Swamp
	case who == pips && rain > 7000, who == beeps && rain >= 9400, rain > 10000:
		return Forest
	}
	return Grass
}

// holder is who holds a whole land.
func (w World) holder(x, y int) byte {
	if _, _, holders := shapeIn(w.Seed); holders != nil {
		return holders[y*Lands+x]
	}
	return nobodys
}

// belongs leaves on a land who lives there under its holder: few guards with the player, and few animals with Beep.
func (l *Land) belongs(seed string, who byte) {
	if who != players && who != beeps {
		return
	}
	dice, left := chance(chanceOf(seed, "nature").at(l.X, l.Y)), l.Habitats[:0]
	for _, h := range l.Habitats {
		gone := dice.next(3) < 2
		if !gone || (h.Kind == Animal) != (who == beeps) {
			left = append(left, h)
		}
	}
	l.Habitats = left
}

func own(yes bool) int {
	if yes {
		return 1
	}
	return 0
}
