package realm

import (
	"context"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"slices"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

// Every world from a lantern game becomes a continent on the one map, right after the block that recorded it. Its land is the land
// of the game (shape.go). Nobody picks its place: it lies beside the continent of the world recorded before it, on a side that the
// hashes of its transaction and block choose (NextTo in atlas.go). So neighbours in the chain are neighbours on the map.

const (
	// arriveTries is how many seeds a continent gets until its land has room for temples. The first one nearly always does.
	arriveTries = 8
)

var arrivedKey = []byte{0x14} // how many worlds have their continent, and where the last one lies

// Continent says whether a planet of the map is the land of one lantern game. Its finished board lies on its first land.
func (p Planet) Continent() bool { return p.Joined && p.World != "" && p.Board == "" }

// settleNext gives the world that has waited longest its continent. One in each block, because its temples take half a second to
// find.
func (k Keeper) settleNext(ctx context.Context) error {
	kv := k.store.OpenKVStore(ctx)
	number, before := uint32(1), Place{}
	if data, err := kv.Get(arrivedKey); err != nil {
		return err
	} else if data != nil {
		number = binary.BigEndian.Uint32(data) + 1
		before = Place{East: int32(binary.BigEndian.Uint32(data[4:])), South: int32(binary.BigEndian.Uint32(data[8:]))}
	}
	if waits, err := k.makeFirst(ctx); err != nil || waits {
		return err
	}
	a, found, err := k.games.Arrival(ctx, number)
	if err != nil || !found {
		return err
	}
	if g, err := k.genesis(ctx); err != nil {
		return err
	} else if a.World == g.World { // it is the first planet already
		return kv.Set(arrivedKey, arrived(number, before))
	}
	p, board, first, dry, err := k.landOf(ctx, a)
	if err != nil {
		return err
	}
	spots, err := k.spots(ctx)
	if err != nil {
		return err
	}
	place := NextTo(spots, before, hex.EncodeToString(a.Roll))
	if _, err := k.lay(ctx, &p, place); err != nil {
		return err
	}
	if err := kv.Set(arrivedKey, arrived(number, place)); err != nil {
		return err
	}
	return k.moveIn(ctx, p, a, board, first, dry)
}

func arrived(number uint32, at Place) []byte {
	out := binary.BigEndian.AppendUint32(nil, number)
	return binary.BigEndian.AppendUint32(binary.BigEndian.AppendUint32(out, uint32(at.East)), uint32(at.South))
}

// landOf works out the planet of a world from its six boards, and its first land. It has no number and no place yet.
func (k Keeper) landOf(ctx context.Context, a mining.Arrival) (p Planet, board []byte, first Gate, dry bool, err error) {
	now := sdk.UnwrapSDKContext(ctx)
	shape, err := k.games.Shape(ctx, a.World)
	if err != nil {
		return p, nil, first, false, err
	}
	if _, board, err = k.games.Finished(ctx, a.World, PlanetBoard); err != nil {
		return p, nil, first, false, err
	}
	p = Planet{Name: ReadyName(a.World), Founder: a.Owner, World: a.World, Height: a.Height, Born: now.BlockTime().Unix()}
	for ; p.Nonce < arriveTries; p.Nonce++ {
		if p.Seed = Shaped(OwnSeed(now.ChainID(), a.World, hex.EncodeToString(a.Roll), p.Nonce), shape); Good(p.Seed) {
			break
		}
	}
	if first, dry = FirstLand(p.Seed); dry {
		p.First = uint32(first.Land())
	}
	return p, board, first, dry, nil
}

// moveIn keeps the board of a world with its planet, and gives the owner their camp there.
func (k Keeper) moveIn(ctx context.Context, p Planet, a mining.Arrival, board []byte, first Gate, dry bool) error {
	kv, now := k.store.OpenKVStore(ctx), sdk.UnwrapSDKContext(ctx)
	if err := kv.Set(numbered(boardPrefix, p.Id), board); err != nil {
		return err
	}
	if err := kv.Set(named(joinedPrefix, a.World), binary.BigEndian.AppendUint32(nil, p.Id)); err != nil {
		return err
	}
	who, err := address("owner", a.Owner)
	if err != nil {
		return err
	}
	if err := k.camp(ctx, p, who, first, dry); err != nil {
		return err
	}
	now.EventManager().EmitEvent(sdk.NewEvent("continent_settled", sdk.NewAttribute("world", a.World), sdk.NewAttribute("planet", fmt.Sprint(p.Id)),
		sdk.NewAttribute("recorded", fmt.Sprint(a.Height)), sdk.NewAttribute("owner", a.Owner)))
	return nil
}

// camp gives the owner of a new planet its first land, if there is one, and makes the planet their base.
func (k Keeper) camp(ctx context.Context, p Planet, who sdk.AccAddress, first Gate, dry bool) error {
	here, err := k.on(ctx, p.Id)
	if err != nil {
		return err
	}
	player := Player{Landed: true}
	if dry {
		player.Freed, player.Lands = 1, 1
		if err := here.saveLand(ctx, &LandNFT{Number: p.First, Owner: p.Founder, FreedBy: p.Founder, Height: p.Height, X: uint32(first.X), Y: uint32(first.Y),
			Collected: p.Born, PeaceUntil: p.Born + NewPeaceDays*Day}); err != nil {
			return err
		}
	}
	if err := here.savePlayer(ctx, who, &player); err != nil {
		return err
	}
	t, err := k.traveller(ctx, who)
	if err != nil {
		return err
	}
	t.Own = append(t.Own, p.Spot())
	if p.Id == 0 { // everybody begins there
		return k.save(ctx, append(slices.Clone(travellerPrefix), who...), &t)
	}
	return k.stand(ctx, who, &t, p.Spot())
}

// rename lets the owner of a continent name it once. Until then it has a made-up name.
func (s server) rename(ctx context.Context, msg *MsgJoinMap, id uint32, name string) error {
	p, err := s.on(ctx, id)
	if err != nil {
		return err
	}
	if id == 0 || !p.Continent() || p.Name != ReadyName(p.World) || p.AdultName != "" {
		return errOnMap
	}
	if p.Founder != msg.Owner {
		return errNotFounder
	}
	p.call(name, msg.Adult)
	return s.save(ctx, numbered(planetPrefix, id), &p.Planet)
}
