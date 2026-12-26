package realm

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"slices"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// How planets come to the one map (atlas.go has its rule), and how players get around on it.
//
// A game whose board is as wide as a planet becomes one. The chain looks for a seed that gives it good land, as for the
// shared planets, and the board says who lives where. Then it offers three places, and the owner takes one. A planet that
// a ship finds in an empty place, or that comes to life between three others, belongs to nobody.
//
// The planets that a board of 256 squares opened (found.go) are not on this map. They have parts of their own.

const (
	// OfferStands is how long the three places stay the same, unless somebody takes one of them.
	OfferStands = 7 * Day
	mapLine     = "pip-map/1"
)

var (
	joiningPrefix   = []byte{0x0e} // a planet that has no place yet, by the game's ID
	joinedPrefix    = []byte{0x0f} // the planet that a game became, by the game's ID
	seekingPrefix   = []byte{0x10} // the games that wait for a seed or for offers: the block they asked in, ID
	spotPrefix      = []byte{0x11} // the planets on the map, by their place: number, and 1 if somebody owns it
	travellerPrefix = []byte{0x12}
	placedKey       = []byte{0x13} // how many shared planets have come to the map
)

// Spot is where a planet lies on the map.
func (p Planet) Spot() Place { return Place{East: p.MapEast, South: p.MapSouth} }

// Whole says whether all of a planet grew from one game's board.
func (p Planet) Whole() bool { return p.Joined && p.World != "" }

// Crossing is what a voyage between two planets depends on: the names of both coasts, and how long the sea is. On the map
// the sea belongs to the places, so that a voyage counts even if a planet came to life there meanwhile.
func Crossing(from, to Planet) (a, b string, length int) {
	if !from.Joined || !to.Joined {
		return from.Seed, to.Seed, Way(from, to)
	}
	coast := func(p Place) string { return fmt.Sprintf("%s\n%d\n%d", mapLine, p.East, p.South) }
	return coast(from.Spot()), coast(to.Spot()), SeaLong(0, uint32(min(max(1, from.Spot().Crossings(to.Spot())), seaMost)))
}

// OwnSeed is a seed that a finished board of a player gives.
func OwnSeed(chain, world, board string, nonce uint64) string {
	sum := sha256.Sum256(fmt.Appendf(nil, "pip-own-planet/1\n%s\n%s\n%s\n%d", chain, world, board, nonce))
	return hex.EncodeToString(sum[:])
}

// spotKey sorts places from west to east.
func spotKey(p Place) []byte {
	at := slices.Clone(spotPrefix)
	for _, n := range []int32{p.East, p.South} {
		at = binary.BigEndian.AppendUint32(at, uint32(n)^1<<31)
	}
	return at
}

// at is the planet that lies in a place. Slovjacko needs no entry.
func (k Keeper) at(ctx context.Context, place Place) (planet uint32, found bool, err error) {
	if place == (Place{}) {
		return 0, true, nil
	}
	data, err := k.store.OpenKVStore(ctx).Get(spotKey(place))
	if err != nil || data == nil {
		return 0, false, err
	}
	return binary.BigEndian.Uint32(data), true, nil
}

// spots are all planets on the map.
func (k Keeper) spots(ctx context.Context) (all []Spot, err error) {
	it, err := k.store.OpenKVStore(ctx).Iterator(spotPrefix, storetypes.PrefixEndBytes(spotPrefix))
	if err != nil {
		return nil, err
	}
	defer it.Close()
	all = []Spot{{}}
	for ; it.Valid(); it.Next() {
		n := func(from int) int32 { return int32(binary.BigEndian.Uint32(it.Key()[len(spotPrefix)+from:]) ^ 1<<31) }
		all = append(all, Spot{Place{East: n(0), South: n(4)}, it.Value()[4] == 1})
	}
	return all, nil
}

// lay puts a planet on the map, and then every common planet that this brings to life.
func (k Keeper) lay(ctx context.Context, p *Planet, place Place) (born []uint32, err error) {
	if err := k.put(ctx, p, place); err != nil {
		return nil, err
	}
	return k.births(ctx, place)
}

// births fills the gaps that a new planet leaves between three.
func (k Keeper) births(ctx context.Context, place Place) (born []uint32, err error) {
	for look := []Place{place}; len(look) > 0; look = look[1:] {
		for edge := uint32(1); edge < uint32(len(Beyond)); edge++ {
			gap := look[0].Beside(edge)
			if _, taken, err := k.at(ctx, gap); err != nil {
				return nil, err
			} else if taken {
				continue
			}
			beside := 0
			for side := uint32(1); side < uint32(len(Beyond)); side++ {
				if _, there, err := k.at(ctx, gap.Beside(side)); err != nil {
					return nil, err
				} else if there {
					beside++
				}
			}
			if beside < Birth {
				continue
			}
			one, err := k.common(ctx, gap)
			if err != nil {
				return nil, err
			}
			if err := k.put(ctx, one, gap); err != nil {
				return nil, err
			}
			born, look = append(born, one.Id), append(look, gap)
		}
	}
	return born, nil
}

// put keeps one planet in its place. A new one gets its number.
func (k Keeper) put(ctx context.Context, p *Planet, place Place) (err error) {
	if _, taken, err := k.at(ctx, place); err != nil {
		return err
	} else if taken {
		return sdkerrors.ErrInvalidRequest.Wrap("somebody has taken this place")
	}
	if p.Id == 0 {
		if p.Id, err = k.upNext(ctx, planetPrefix); err != nil {
			return err
		}
	}
	p.Joined, p.MapEast, p.MapSouth = true, place.East, place.South
	entry := append(binary.BigEndian.AppendUint32(nil, p.Id), 0)
	if p.Founder != "" {
		entry[4] = 1
	}
	if err := k.store.OpenKVStore(ctx).Set(spotKey(place), entry); err != nil {
		return err
	}
	sdk.UnwrapSDKContext(ctx).EventManager().EmitEvent(sdk.NewEvent("planet_joined", sdk.NewAttribute("planet", fmt.Sprint(p.Id)), sdk.NewAttribute("name", p.Name),
		sdk.NewAttribute("east", fmt.Sprint(place.East)), sdk.NewAttribute("south", fmt.Sprint(place.South)), sdk.NewAttribute("founder", p.Founder)))
	return k.save(ctx, numbered(planetPrefix, p.Id), p)
}

// common is the planet that nobody owns for an empty place. A shared planet that has no place yet comes first. Otherwise
// it is new land, which follows from the place.
func (k Keeper) common(ctx context.Context, place Place) (*Planet, error) {
	kv, now, next := k.store.OpenKVStore(ctx), sdk.UnwrapSDKContext(ctx), uint32(1)
	if data, err := kv.Get(placedKey); err != nil {
		return nil, err
	} else if data != nil {
		next = binary.BigEndian.Uint32(data) + 1
	}
	if data, err := kv.Get(numbered(sharedPrefix, next)); err != nil {
		return nil, err
	} else if data != nil {
		p, err := k.on(ctx, binary.BigEndian.Uint32(data))
		if err != nil {
			return nil, err
		}
		if p.Name == "" {
			p.Name = commonName(place)
		}
		return &p.Planet, kv.Set(placedKey, binary.BigEndian.AppendUint32(nil, next))
	}
	g, err := k.genesis(ctx)
	if err != nil {
		return nil, err
	}
	seed, tries := PartSeed(g.Seed, place.East, place.South)
	now.GasMeter().ConsumeGas(uint64(tries)*partWork/workPerGas, "look for a common planet")
	return &Planet{Name: commonName(place), Seed: seed, Height: now.BlockHeight(), Born: now.BlockTime().Unix()}, nil
}

// PartsBecomePlaces is for a chain from before the map: the parts of Slovjacko that ships found keep their land and all that
// is on it, and lie on the map where they lay before.
func (k Keeper) PartsBecomePlaces(ctx context.Context) error {
	it, err := k.store.OpenKVStore(ctx).Iterator(numbered(planetPrefix, 1), storetypes.PrefixEndBytes(planetPrefix))
	if err != nil {
		return err
	}
	defer it.Close()
	var parts []Planet
	for ; it.Valid(); it.Next() {
		var p Planet
		if err := p.Unmarshal(it.Value()); err != nil {
			return err
		}
		if p.IsPart() && p.Of == 0 {
			parts = append(parts, p)
		}
	}
	for i := range parts {
		p, place := &parts[i], Place{East: parts[i].East, South: parts[i].South}
		p.Name, p.East, p.South = commonName(place), 0, 0
		if err := k.put(ctx, p, place); err != nil {
			return err
		}
	}
	for _, p := range parts {
		if _, err := k.births(ctx, p.Spot()); err != nil {
			return err
		}
	}
	return nil
}

// ---------- A finished board becomes a planet ----------

func (k Keeper) joining(ctx context.Context, world string) (j Joining, found bool, err error) {
	found, err = k.load(ctx, named(joiningPrefix, world), &j)
	return j, found, err
}

func seekingAt(height int64, world string) []byte {
	return append(binary.BigEndian.AppendUint64(slices.Clone(seekingPrefix), uint64(height)), world...)
}

// stale says whether the owner may ask for other places.
func (k Keeper) stale(ctx context.Context, j Joining) (bool, error) {
	if sdk.UnwrapSDKContext(ctx).BlockTime().Unix() >= j.Drawn+OfferStands {
		return true, nil
	}
	for _, o := range j.Offers {
		if _, taken, err := k.at(ctx, o.Place); err != nil || taken {
			return taken, err
		}
	}
	return false, nil
}

func (s server) JoinMap(ctx context.Context, msg *MsgJoinMap) (*MsgJoinMapResponse, error) {
	who, err := address("owner", msg.Owner)
	if err != nil {
		return nil, err
	}
	p, err := s.open(ctx, 0)
	if err != nil {
		return nil, err
	}
	name, err := PlanetName(msg.Name)
	if err != nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap(err.Error())
	}
	owner, board, err := s.games.WholeBoard(ctx, msg.World)
	if err != nil {
		return nil, err
	}
	if owner != msg.Owner {
		return nil, sdkerrors.ErrUnauthorized.Wrap("only the owner of a game makes a planet of it")
	}
	kv := s.store.OpenKVStore(ctx)
	if joined, err := kv.Has(named(joinedPrefix, msg.World)); err != nil {
		return nil, err
	} else if joined {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this game lies on the map already")
	}
	j, found, err := s.joining(ctx, msg.World)
	if err != nil {
		return nil, err
	}
	ask := !found
	if ask {
		j = Joining{World: msg.World, Board: board}
	}
	if j.Owner != msg.Owner { // the game may have been given away since
		if err := p.payFee(ctx, who, 1); err != nil { // for the NFT of the first land
			return nil, err
		}
	}
	if len(j.Offers) > 0 {
		if ask, err = s.stale(ctx, j); err != nil {
			return nil, err
		}
		if ask = ask || j.Owner != msg.Owner; ask {
			j.Offers, j.Drawn = nil, 0
		} else if j.Name == name {
			return nil, sdkerrors.ErrInvalidRequest.Wrap("the three places stay the same for a week")
		}
	}
	j.Owner, j.Name = msg.Owner, name
	if ask {
		if err := kv.Set(seekingAt(sdk.UnwrapSDKContext(ctx).BlockHeight(), msg.World), []byte{1}); err != nil {
			return nil, err
		}
	}
	return &MsgJoinMapResponse{}, s.save(ctx, named(joiningPrefix, msg.World), &j)
}

// drawJoining helps the planet that has waited longest for a place: first to a seed, a few in each block, and then to its
// offers. They follow from the fingerprint of the block before, so nobody knows them when they ask.
func (k Keeper) drawJoining(ctx context.Context) error {
	kv, now := k.store.OpenKVStore(ctx), sdk.UnwrapSDKContext(ctx)
	it, err := kv.Iterator(seekingPrefix, storetypes.PrefixEndBytes(seekingPrefix))
	if err != nil {
		return err
	}
	var at []byte
	if it.Valid() {
		at = slices.Clone(it.Key())
	}
	if err := it.Close(); err != nil || at == nil {
		return err
	}
	world := string(at[len(seekingPrefix)+8:])
	j, found, err := k.joining(ctx, world)
	if err != nil {
		return err
	}
	if !found {
		return kv.Delete(at)
	}
	for end := j.Nonce + seedsEach; j.Seed == "" && j.Nonce < end; j.Nonce++ {
		if seed := OwnSeed(now.ChainID(), j.World, j.Board, j.Nonce); Good(seed) {
			j.Seed = seed
			break
		}
	}
	if j.Seed != "" {
		spots, err := k.spots(ctx)
		if err != nil {
			return err
		}
		who, err := address("owner", j.Owner)
		if err != nil {
			return err
		}
		t, err := k.traveller(ctx, who)
		if err != nil {
			return err
		}
		line := fmt.Sprintf("%s\n%x\n%d\n%s", now.ChainID(), now.BlockHeader().AppHash, now.BlockHeight(), j.World)
		if j.Offers, j.Drawn = NextDoor(spots, t.Own, line), now.BlockTime().Unix(); len(t.Own) == 0 {
			j.Offers = Offers(spots, line)
		}
		if err := kv.Delete(at); err != nil {
			return err
		}
		now.EventManager().EmitEvent(sdk.NewEvent("places_offered", sdk.NewAttribute("world", j.World), sdk.NewAttribute("owner", j.Owner)))
	}
	return k.save(ctx, named(joiningPrefix, world), &j)
}

func (s server) TakePlace(ctx context.Context, msg *MsgTakePlace) (*MsgTakePlaceResponse, error) {
	who, err := address("owner", msg.Owner)
	if err != nil {
		return nil, err
	}
	if err := s.games.MayPlay(ctx); err != nil {
		return nil, err
	}
	j, found, err := s.joining(ctx, msg.World)
	if err != nil {
		return nil, err
	}
	if !found {
		return nil, sdkerrors.ErrNotFound.Wrap("nobody has asked for a place for this game")
	}
	if owner, _, err := s.games.WholeBoard(ctx, msg.World); err != nil {
		return nil, err
	} else if owner != msg.Owner || j.Owner != msg.Owner {
		return nil, sdkerrors.ErrUnauthorized.Wrap("only the owner of a game makes a planet of it")
	}
	place := Place{East: msg.East, South: msg.South}
	if len(j.Offers) == 0 {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("the chain has not offered any places yet")
	}
	if msg.Offer < 1 || int(msg.Offer) > len(j.Offers) || j.Offers[msg.Offer-1].Place != place {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this is none of the places that were offered")
	}
	now := sdk.UnwrapSDKContext(ctx)
	now.GasMeter().ConsumeGas(planetWork/workPerGas, "look at a planet")
	first, ok := FirstLand(j.Seed)
	if !ok {
		return nil, sdkerrors.ErrLogic.Wrap("this planet has no first land")
	}
	at := now.BlockTime().Unix()
	p := &Planet{Name: j.Name, Seed: j.Seed, Founder: msg.Owner, World: msg.World, Nonce: j.Nonce, Height: now.BlockHeight(), Born: at, First: uint32(first.Land()), Board: j.Board}
	born, err := s.lay(ctx, p, place)
	if err != nil {
		return nil, err
	}
	kv := s.store.OpenKVStore(ctx)
	if err := kv.Set(named(joinedPrefix, msg.World), binary.BigEndian.AppendUint32(nil, p.Id)); err != nil {
		return nil, err
	}
	if err := kv.Delete(named(joiningPrefix, msg.World)); err != nil {
		return nil, err
	}
	here, err := s.on(ctx, p.Id)
	if err != nil {
		return nil, err
	}
	if err := here.saveLand(ctx, &LandNFT{Number: p.First, Owner: msg.Owner, FreedBy: msg.Owner, Height: p.Height, X: uint32(first.X), Y: uint32(first.Y),
		Collected: at, PeaceUntil: at + NewPeaceDays*Day}); err != nil {
		return nil, err
	}
	if err := here.savePlayer(ctx, who, &Player{Freed: 1, Lands: 1, Landed: true}); err != nil {
		return nil, err
	}
	t, err := s.traveller(ctx, who)
	if err != nil {
		return nil, err
	}
	t.Own = append(t.Own, place)
	return &MsgTakePlaceResponse{Planet: p.Id, Born: born}, s.stand(ctx, who, &t, place)
}

// ---------- Getting around ----------

// traveller is where a player stands. Everybody begins on Slovjacko.
func (k Keeper) traveller(ctx context.Context, who sdk.AccAddress) (t Traveller, err error) {
	_, err = k.load(ctx, append(slices.Clone(travellerPrefix), who...), &t)
	return t, err
}

// stand makes a place the player's base, and remembers the one before.
func (k Keeper) stand(ctx context.Context, who sdk.AccAddress, t *Traveller, base Place) error {
	if !slices.Contains(t.Stood, t.Base) {
		t.Stood = append(t.Stood, t.Base)
	}
	t.Base = base
	return k.save(ctx, append(slices.Clone(travellerPrefix), who...), t)
}

// around looks at the eight places around a player's base. One is conquered when the player has freed a land there.
func (k Keeper) around(ctx context.Context, who sdk.AccAddress, base Place) (all []Neighbour, left int, err error) {
	for _, place := range base.Ring() {
		n := Neighbour{Place: place}
		if n.Planet, n.Known, err = k.at(ctx, place); err != nil {
			return nil, 0, err
		}
		if n.Known {
			p, err := k.on(ctx, n.Planet)
			if err != nil {
				return nil, 0, err
			}
			player, err := p.player(ctx, who)
			if err != nil {
				return nil, 0, err
			}
			n.Conquered = player.Freed > 0
		}
		if !n.Conquered {
			left++
		}
		all = append(all, n)
	}
	return all, left, nil
}

func (s server) MoveOn(ctx context.Context, msg *MsgMoveOn) (*MsgMoveOnResponse, error) {
	who, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	if err := s.games.MayPlay(ctx); err != nil {
		return nil, err
	}
	t, err := s.traveller(ctx, who)
	if err != nil {
		return nil, err
	}
	to := Place{East: msg.East, South: msg.South}
	switch {
	case to == t.Base:
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this is your base already")
	case slices.Contains(t.Own, to) || slices.Contains(t.Stood, to):
	case !to.Touches(t.Base):
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this is none of the eight places around your base")
	default:
		if _, left, err := s.around(ctx, who, t.Base); err != nil {
			return nil, err
		} else if left > 0 {
			return nil, sdkerrors.ErrInvalidRequest.Wrapf("first free a land on each of the eight planets around your base. %d are left", left)
		}
	}
	sdk.UnwrapSDKContext(ctx).EventManager().EmitEvent(sdk.NewEvent("moved_on", sdk.NewAttribute("player", msg.Player), sdk.NewAttribute("east", fmt.Sprint(to.East)), sdk.NewAttribute("south", fmt.Sprint(to.South))))
	return &MsgMoveOnResponse{}, s.stand(ctx, who, &t, to)
}

// reach is an error for a place that a player does not see yet. Where they have been they may always go.
func (k Keeper) reach(ctx context.Context, who sdk.AccAddress, to *site) error {
	t, err := k.traveller(ctx, who)
	if err != nil || to.Spot().Touches(t.Base) {
		return err
	}
	if to.Id > 0 || to.Spot() == (Place{}) { // not one that nobody has found
		if p, err := to.player(ctx, who); err != nil || p.Reached(to.Id) {
			return err
		}
	}
	return sdkerrors.ErrUnauthorized.Wrap("this place is out of reach. Conquer the eight around your base first")
}

// sideways is the planet past one edge of another. If nobody has been there yet, it is a new common one, and nothing is
// kept of it before lay.
func (k Keeper) sideways(ctx context.Context, from *site, edge uint32, who sdk.AccAddress) (to *site, found bool, err error) {
	if edge < 1 || int(edge) >= len(Beyond) {
		return nil, false, sdkerrors.ErrInvalidRequest.Wrap("there is no such edge")
	}
	place := from.Spot().Beside(edge)
	id, known, err := k.at(ctx, place)
	if err != nil {
		return nil, false, err
	}
	if known {
		to, err = k.on(ctx, id)
		return to, false, err
	}
	return &site{Keeper: k, Planet: Planet{Finder: who.String(), Joined: true, MapEast: place.East, MapSouth: place.South}}, true, nil
}

// discover lays the common planet for a place that a ship has found.
func (k Keeper) discover(ctx context.Context, place Place, finder string) (*site, error) {
	p, err := k.common(ctx, place)
	if err != nil {
		return nil, err
	}
	p.Finder = finder
	if _, err := k.lay(ctx, p, place); err != nil {
		return nil, err
	}
	return k.on(ctx, p.Id)
}

func (s server) Traveller(ctx context.Context, req *QueryTravellerRequest) (*QueryTravellerResponse, error) {
	who, err := address("address", req.Address)
	if err != nil {
		return nil, err
	}
	res := &QueryTravellerResponse{}
	if res.Traveller, err = s.traveller(ctx, who); err != nil {
		return nil, err
	}
	if res.Around, _, err = s.around(ctx, who, res.Traveller.Base); err != nil {
		return nil, err
	}
	it, err := s.store.OpenKVStore(ctx).Iterator(joiningPrefix, storetypes.PrefixEndBytes(joiningPrefix))
	if err != nil {
		return nil, err
	}
	defer it.Close()
	for ; it.Valid() && len(res.Joining) < pageOf; it.Next() {
		var j Joining
		if err := j.Unmarshal(it.Value()); err != nil {
			return nil, err
		}
		if j.Owner == req.Address {
			res.Joining = append(res.Joining, j)
		}
	}
	return res, nil
}
