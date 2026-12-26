package realm

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"math"
	"sync"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// A planet that a game of 256 by 256 squares opened has no end. It begins with one part of 16,384 by 16,384 squares, and open sea lies around it. A ship that
// sails past the edge finds the next part, as wide as the first and with as much sea around it. So a planet grows where
// people go.
//
// A part is stored like a planet, under a number of its own: with its own lands, animals, stores and trips, and a sea
// that begins to rise when it is found. Everything on the older parts stays as it is. What a part looks like follows
// from the planet's seed and its place, so all captains who sail that way find the same one.
//
// On the map of all planets it is otherwise: past the edge of one planet lies the next (joined.go).

const (
	// PartContinents is how many pieces of dry land a part has at least, and PartLands how many lands each of them
	// covers. About every second seed gives such a part.
	PartContinents = 3
	PartLands      = 100
	partTries      = 24
	// partWork is what one look costs, in cells: only the rough map.
	partWork = 20_000_000
)

// Beyond are the edges a ship can sail past, by the number in a voyage: how far east and south the next part lies.
var Beyond = [5][2]int32{1: {0, -1}, 2: {1, 0}, 3: {0, 1}, 4: {-1, 0}}

// IsPart says whether this is a part that a ship found, and not where a planet began.
func (p Planet) IsPart() bool { return p.East != 0 || p.South != 0 }

// Opened says whether a game of 256 by 256 squares opened this planet, so that its board is the first land.
func (p Planet) Opened() bool { return p.Id > 0 && !p.IsPart() && p.Shared == 0 && !p.Joined }

// Root is the number of the planet that this is a part of.
func (p Planet) Root() uint32 {
	if p.IsPart() {
		return p.Of
	}
	return p.Id
}

// Next is the place past one edge.
func (p Planet) Next(beyond uint32) (east, south int32, err error) {
	if beyond < 1 || int(beyond) >= len(Beyond) {
		return 0, 0, fmt.Errorf("there is no such edge")
	}
	way := Beyond[beyond]
	x, y := int64(p.East)+int64(way[0]), int64(p.South)+int64(way[1])
	if x != int64(int32(x)) || y != int64(int32(y)) {
		return 0, 0, fmt.Errorf("no ship sails further than %d parts", math.MaxInt32)
	}
	return int32(x), int32(y), nil
}

// Way is how long the sea is between two planets, or between two parts of one.
func Way(from, to Planet) int {
	if from.Root() != to.Root() {
		return SeaLong(from.Id, to.Id)
	}
	apart := max(abs(int(from.East)-int(to.East)), abs(int(from.South)-int(to.South)))
	return SeaLong(0, uint32(min(max(1, apart), seaMost)))
}

type partSeed struct {
	seed  string
	tries int
}

var partSeeds sync.Map // by the planet's seed and the place: they follow from these alone

// PartSeed is what a part grows from, and how many seeds had to be looked at. The first part has the planet's own.
func PartSeed(planet string, east, south int32) (string, int) {
	if east == 0 && south == 0 {
		return planet, 0
	}
	about := fmt.Sprintf("pip-part/1\n%s\n%d\n%d", planet, east, south)
	if known, ok := partSeeds.Load(about); ok {
		one := known.(partSeed)
		return one.seed, one.tries
	}
	var one partSeed
	for one.tries < partTries {
		one.tries++
		sum := sha256.Sum256(fmt.Appendf(nil, "%s\n%d", about, one.tries))
		one.seed = hex.EncodeToString(sum[:])
		if sizes := (World{Seed: one.seed}).ContinentSizes(); len(sizes) >= PartContinents && sizes[PartContinents-1] >= PartLands {
			break
		}
	}
	partSeeds.Store(about, one)
	return one.seed, one.tries
}

func placed(planet uint32, east, south int32) []byte {
	return binary.BigEndian.AppendUint32(binary.BigEndian.AppendUint32(numbered(partPrefix, planet), uint32(east)), uint32(south))
}

// beyond is the part past one edge of another. If nobody has been there yet, it is new, and nothing is kept of it before
// grow.
func (k Keeper) beyond(ctx context.Context, from *site, edge uint32, finder string) (to *site, found bool, err error) {
	east, south, err := from.Next(edge)
	if err != nil {
		return nil, false, sdkerrors.ErrInvalidRequest.Wrap(err.Error())
	}
	root, err := k.on(ctx, from.Root())
	if err != nil || east == 0 && south == 0 {
		return root, false, err
	}
	known, err := k.store.OpenKVStore(ctx).Get(placed(root.Id, east, south))
	if err != nil {
		return nil, false, err
	}
	if known != nil {
		to, err = k.on(ctx, binary.BigEndian.Uint32(known))
		return to, false, err
	}
	now := sdk.UnwrapSDKContext(ctx)
	seed, tries := PartSeed(root.Seed, east, south)
	now.GasMeter().ConsumeGas(uint64(tries)*partWork/workPerGas, "look past the edge")
	to = &site{k, Planet{Name: root.Name, AdultName: root.AdultName, Seed: seed, Founder: root.Founder, Height: now.BlockHeight(), Born: now.BlockTime().Unix(),
		Of: root.Id, East: east, South: south, Finder: finder}, root.rules}
	to.rules.Seed, to.rules.Born = to.Seed, to.Born
	return to, true, nil
}

// grow keeps a new part.
func (k Keeper) grow(ctx context.Context, p *site) (err error) {
	if p.Id, err = k.upNext(ctx, planetPrefix); err != nil {
		return err
	}
	at := placed(p.Of, p.East, p.South)
	if err := k.store.OpenKVStore(ctx).Set(at, binary.BigEndian.AppendUint32(nil, p.Id)); err != nil {
		return err
	}
	sdk.UnwrapSDKContext(ctx).EventManager().EmitEvent(sdk.NewEvent("part_found", sdk.NewAttribute("planet", fmt.Sprint(p.Of)), sdk.NewAttribute("part", fmt.Sprint(p.Id)),
		sdk.NewAttribute("east", fmt.Sprint(p.East)), sdk.NewAttribute("south", fmt.Sprint(p.South)), sdk.NewAttribute("finder", p.Finder)))
	return k.save(ctx, numbered(planetPrefix, p.Id), &p.Planet)
}
