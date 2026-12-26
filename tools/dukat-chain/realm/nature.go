package realm

import (
	"context"
	"encoding/binary"
	"slices"
	"strings"

	"cosmossdk.io/core/store"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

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
	_, _, holders := shapeIn(w.Seed)
	if w.Holders != "" {
		holders = unpackRuns(w.Holders)
	}
	if holders == nil {
		return nobodys
	}
	return holders[y*Lands+x]
}

// asItCame is the planet with the nature it began with. Where chance sets somebody down follows from that one, so no place changes
// while it is sealed. Temples and lairs follow from the seed alone, and never move either.
func (w World) asItCame() World {
	w.Holders = ""
	return w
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

// ---------- lands that change hands ----------

// When its owner has played a round on a wide board of the world, the lands they played for go to whoever holds them then. Only wild
// ground changes. Where somebody has a camp, or an animal was won, everything stays as it is, and so do the lands around.

var naturePrefix = []byte{0x1d} // by the planet

// wildFrom is how many lands away from the next camp the ground is wild. The border between two holders bends by less than
// two lands, so nothing changes on the land of the camp itself.
const wildFrom = 4

func (k Keeper) nature(ctx context.Context, planet uint32) (*Nature, error) {
	var n Nature
	found, err := k.load(ctx, numbered(naturePrefix, planet), &n)
	if err != nil || !found {
		return nil, err
	}
	return &n, nil
}

// at is who held the lands at a number, if a trip that began then may still be handed in.
func (n *Nature) at(number uint32) (holders string, ok bool) {
	switch now := n.GetNumber(); {
	case number == now:
		return n.GetHolders(), true
	case number+1 == now:
		return n.Before, true
	}
	return "", false
}

// changeHands gives one planet in a block its new holders.
func (k Keeper) changeHands(ctx context.Context) error {
	world, part, err := k.games.Held(ctx)
	if err != nil || world == "" {
		return err
	}
	kv := k.store.OpenKVStore(ctx)
	id, err := kv.Get(named(joinedPrefix, world))
	if err != nil || id == nil { // it has no planet yet
		return err
	}
	p, err := k.on(ctx, binary.BigEndian.Uint32(id))
	if err != nil || !p.Continent() {
		return err
	}
	_, _, was := shapeIn(p.Seed)
	if p.Nature != nil {
		was = unpackRuns(p.Nature.Holders)
	}
	if was == nil { // a planet from before this version keeps its nature
		return nil
	}
	settled, err := p.settled(kv)
	if err != nil {
		return err
	}
	now := slices.Clone(was)
	for i, who := range part.Holders {
		x, y := part.X+i%part.Side, part.Y+i/part.Side
		if who != nobodys && !slices.ContainsFunc(settled, func(n int) bool { return max(n%Lands-x, x-n%Lands, n/Lands-y, y-n/Lands) < wildFrom }) {
			now[y*Lands+x] = who
		}
	}
	if slices.Equal(was, now) {
		return nil
	}
	next := Nature{Number: p.Nature.GetNumber() + 1, Holders: mining.PackRuns(now), Before: p.Nature.GetHolders()}
	if err := k.save(ctx, numbered(naturePrefix, p.Id), &next); err != nil {
		return err
	}
	sdk.UnwrapSDKContext(ctx).EventManager().EmitEvent(sdk.NewEvent("lands_changed_hands", sdk.NewAttribute("world", world), sdk.NewAttribute("planet", p.Name)))
	return nil
}

// settled are the lands where somebody has a camp or won an animal.
func (p *site) settled(kv store.KVStore) (lands []int, err error) {
	for _, kind := range []struct {
		prefix []byte
		each   int
	}{{landPrefix, 1}, {animalPrefix, AnimalsPerLand}} {
		from := numbered(kind.prefix, p.Id)
		it, err := kv.Iterator(from, storetypes.PrefixEndBytes(from))
		if err != nil {
			return nil, err
		}
		for ; it.Valid(); it.Next() {
			if n := int(binary.BigEndian.Uint32(it.Key()[len(from):])) / kind.each; !slices.Contains(lands, n) {
				lands = append(lands, n)
			}
		}
		if err := it.Close(); err != nil {
			return nil, err
		}
	}
	return lands, nil
}

// Drawn is a seed whose picture is the planet as it is now. Only for drawing it: chance follows the seed it came with.
func (p Planet) Drawn() string {
	seed, _, held := shapeIn(p.Seed)
	if now := p.Nature.GetHolders(); held != nil && now != "" {
		text := p.Seed[len(seed)+1:]
		return seed + "~" + text[:strings.IndexByte(text, '~')+1] + now
	}
	return p.Seed
}
