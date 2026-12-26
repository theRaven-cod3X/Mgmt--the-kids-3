package main

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"sync"
	"time"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// The one map of all planets (../../realm/joined.go): what its page shows, and what a player does on it.

// board is what a whole planet grew from, read from the chain land by land. A trip there is kept with it.
type board struct {
	Node, Chain string
	Shared      uint32 // which of the validators' boards, or
	World       string // whose game
}

// noPiece ends the question that needed a land's board and could not get it (here in page.go).
type noPiece struct{ error }

var pieces = struct {
	mutex sync.Mutex
	known map[string][]byte
}{known: map[string][]byte{}}

// mostPieces is 16 MB.
const mostPieces = 2048

func (b *board) Piece(x, y int) []byte {
	name := fmt.Sprintf("%s %d %s %d %d", b.Chain, b.Shared, b.World, x, y)
	pieces.mutex.Lock()
	piece, ok := pieces.known[name]
	pieces.mutex.Unlock()
	if ok {
		return piece
	}
	ctx, stop := context.WithTimeout(context.Background(), 10*time.Second)
	defer stop()
	c, err := dial(ctx, b.Node)
	if err != nil {
		panic(noPiece{err})
	}
	q := mining.NewQueryClient(c)
	if b.Shared > 0 {
		res, err := q.PlanetPiece(ctx, &mining.QueryPlanetPieceRequest{Number: b.Shared, X: uint32(x), Y: uint32(y)})
		if err != nil {
			panic(noPiece{plain(err)})
		}
		piece = res.Board
	} else {
		res, err := q.Piece(ctx, &mining.QueryPieceRequest{Id: b.World, X: uint32(x), Y: uint32(y)})
		if err != nil {
			panic(noPiece{plain(err)})
		}
		piece = res.Board
	}
	pieces.mutex.Lock()
	defer pieces.mutex.Unlock()
	if len(pieces.known) >= mostPieces {
		clear(pieces.known)
	}
	pieces.known[name] = piece
	return piece
}

type spotView struct {
	Planet uint32 `json:"planet"`
	East   int32  `json:"e"`
	South  int32  `json:"s"`
	Kind   string `json:"kind"` // player or common
	Seed   string `json:"seed"`
	Name   string `json:"name"`
	Adult  bool   `json:"adult,omitempty"` // its owner gave it a name for adults
	Mine   bool   `json:"mine,omitempty"`
	Block  int64  `json:"block,omitempty"` // for a world's continent: the block that recorded the world
	World  string `json:"world,omitempty"` // which world, if it is this wallet's own
	Found  bool   `json:"found,omitempty"` // this wallet's ship found it
}

func viewOfSpot(p realm.Planet, who sdk.AccAddress) spotView {
	one := spotView{Planet: p.Id, East: p.MapEast, South: p.MapSouth, Kind: "common", Seed: p.Drawn(), Name: planetName(p), Adult: p.AdultName != "",
		Mine: who != nil && p.Founder == who.String(), Found: who != nil && p.Finder == who.String()}
	if p.Founder != "" {
		one.Kind = "player"
	}
	if p.Continent() {
		if one.Block = p.Height; one.Mine {
			one.World = p.World
		}
	}
	return one
}

// nearView is where a world lies on the map, with what lies around it.
type nearView struct {
	Here  placeView  `json:"here"`
	Spots []spotView `json:"spots"`
}

func nearby(p realm.Planet, all []realm.Planet, who sdk.AccAddress) *nearView {
	v := &nearView{Here: viewOfPlace(p.Spot()), Spots: []spotView{}}
	for _, other := range all {
		if other.Joined && other.Spot().Touches(p.Spot()) {
			v.Spots = append(v.Spots, viewOfSpot(other, who))
		}
	}
	return v
}

type placeView struct {
	East  int32 `json:"e"`
	South int32 `json:"s"`
}

func viewOfPlace(p realm.Place) placeView { return placeView{p.East, p.South} }

type offerView struct {
	Kind  string    `json:"kind"`
	Place placeView `json:"place"`
	// Where a common planet comes to life with it, or lies already.
	Beside []spotView `json:"beside"`
}

type joiningView struct {
	World  string      `json:"world"`
	Name   string      `json:"name"`
	Own    string      `json:"own"` // the name as its owner wrote it
	Adult  bool        `json:"adult,omitempty"`
	Seed   string      `json:"seed,omitempty"` // once the chain has found its land
	Offers []offerView `json:"offers"`
	Stale  int64       `json:"stale,omitempty"` // in how many seconds the owner may ask for other places
	Taken  bool        `json:"taken,omitempty"` // somebody has taken one, so they may ask now
}

type aroundView struct {
	placeView
	Planet    *uint32 `json:"planet"` // nothing where nobody has been
	Conquered bool    `json:"conquered"`
}

type mapView struct {
	ChainID string        `json:"chainId"`
	Height  int64         `json:"height"`
	Spots   []spotView    `json:"spots"` // the planets this wallet can see
	Of      int           `json:"of"`    // how many there are in all
	Base    placeView     `json:"base"`
	Seen    []placeView   `json:"seen"` // earlier bases, from which this wallet saw the places around them
	Own     []placeView   `json:"own"`
	Around  []aroundView  `json:"around"`
	Joining []joiningView `json:"joining"`
	Ready   []string      `json:"ready"` // own worlds as wide as a planet that have not asked for a place
	Ships   []shipView    `json:"ships"`
}

// sight is what a player sees of the map: the eight places around the base, around earlier ones and around own planets.
// Without a wallet, or on a chain from before the map, it is where everybody begins.
type sight struct{ realm.QueryTravellerResponse }

func (c *chain) sight(ctx context.Context, who sdk.AccAddress) (s sight, err error) {
	if who == nil {
		return s, nil
	}
	res, err := realm.NewQueryClient(c).Traveller(ctx, &realm.QueryTravellerRequest{Address: who.String()})
	if err != nil {
		return s, plain(err)
	}
	return sight{*res}, nil
}

func (s sight) sees(p realm.Planet) bool {
	near := func(from realm.Place) bool { return p.Spot().Touches(from) }
	return !p.Joined || p.Id == 0 || near(s.Traveller.Base) || slices.ContainsFunc(s.Traveller.Stood, near) || slices.ContainsFunc(s.Traveller.Own, near)
}

// atlas is the map for the page.
func (all *walks) atlas(ctx context.Context, c *chain, who sdk.AccAddress) (any, error) {
	found, _, err := c.planets(ctx)
	if err != nil {
		return nil, err
	}
	if len(found) == 0 || !found[0].Joined {
		return nil, errors.New("this chain has no map of all planets yet. It comes with a newer chain")
	}
	if found[0].Seed == "" {
		return nil, noLand(found[0].Founder)
	}
	status, err := c.Client.Status(ctx)
	if err != nil {
		return nil, err
	}
	s, err := c.sight(ctx, who)
	if err != nil {
		return nil, err
	}
	v := mapView{ChainID: c.ChainID, Height: status.SyncInfo.LatestBlockHeight, Spots: []spotView{}, Base: viewOfPlace(s.Traveller.Base), Seen: []placeView{}, Own: []placeView{},
		Around: []aroundView{}, Joining: []joiningView{}, Ready: []string{}, Ships: []shipView{}}
	at, joined := map[realm.Place]spotView{}, map[string]bool{}
	for _, p := range found {
		if !p.Joined {
			continue
		}
		v.Of++
		joined[p.World] = true
		one := viewOfSpot(p, who)
		at[p.Spot()] = one
		if s.sees(p) {
			v.Spots = append(v.Spots, one)
		}
	}
	if who == nil {
		return v, nil
	}
	for _, p := range s.Traveller.Stood {
		v.Seen = append(v.Seen, viewOfPlace(p))
	}
	for _, p := range s.Traveller.Own {
		v.Own = append(v.Own, viewOfPlace(p))
	}
	for _, n := range s.Around {
		one := aroundView{placeView: viewOfPlace(n.Place), Conquered: n.Conquered}
		if n.Known {
			one.Planet = &n.Planet
		}
		v.Around = append(v.Around, one)
	}
	for _, j := range s.Joining {
		one := joiningView{World: j.World, Name: ownName(j.Name, j.World, j.Adult), Own: j.Name, Adult: j.Adult, Seed: j.Seed, Offers: []offerView{}}
		joined[j.World] = true
		for _, o := range j.Offers {
			offer := offerView{o.Kind, viewOfPlace(o.Place), []spotView{}}
			for edge := uint32(1); edge < uint32(len(realm.Beyond)); edge++ {
				if p, ok := at[o.Place.Beside(edge)]; ok {
					offer.Beside = append(offer.Beside, p)
				}
			}
			if _, taken := at[o.Place]; taken {
				one.Taken = true
			}
			one.Offers = append(one.Offers, offer)
		}
		if j.Drawn > 0 {
			one.Stale = max(0, j.Drawn+realm.OfferStands-status.SyncInfo.LatestBlockTime.Unix())
		}
		v.Joining = append(v.Joining, one)
	}
	for after := ""; ; {
		res, err := mining.NewQueryClient(c).Worlds(ctx, &mining.QueryWorldsRequest{After: after})
		if err != nil {
			return nil, plain(err)
		}
		if len(res.Worlds) == 0 {
			break
		}
		for _, w := range res.Worlds {
			if w.Owner == who.String() && w.Width() >= realm.Side && !joined[w.Id] {
				v.Ready = append(v.Ready, w.Id)
			}
		}
		after = res.Worlds[len(res.Worlds)-1].Id
	}
	mine, err := c.ships(ctx, who.String())
	if err != nil {
		return nil, err
	}
	for _, s := range mine {
		v.Ships = append(v.Ships, shipView{s.Id, s.Name, s.Planet, s.Voyages, s.Hits, s.Longest})
	}
	return v, nil
}

func atlasMessage(from sdk.AccAddress, in intent) (sdk.Msg, bool, error) {
	switch in.Do {
	case "join_map":
		name, err := realm.PlanetName(in.Name)
		if err != nil {
			return nil, true, err
		}
		return &realm.MsgJoinMap{Owner: from.String(), World: in.World, Name: name, Adult: in.Adult}, true, nil
	case "take_place":
		return &realm.MsgTakePlace{Owner: from.String(), World: in.World, Offer: in.Offer, East: in.East, South: in.South}, true, nil
	case "move_on":
		return &realm.MsgMoveOn{Player: from.String(), East: in.East, South: in.South}, true, nil
	}
	return nil, false, nil
}

// whereOnMap names a place, as in "2 east and 1 north of Slovjacko".
func whereOnMap(east, south int32) string {
	if east == 0 && south == 0 {
		return realm.FirstPlanet
	}
	return partName(east, south)[2:] + " of Slovjacko"
}
