package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"strings"
	"time"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// Voyages between the planets (../../realm/voyage.go), played live as trips are in realm.go.

// crossing is one wallet's voyage, from its beginning until the chain has it or another one begins.
type crossing struct {
	*realm.Voyage
	chain    string
	from, to uint32
	beyond   uint32 // past which edge it sails, or 0. Then "to" is the part there, or 0 while nobody has been there
	goal     string // the name of the place it sails to
	name     string // the ship's
	log      realm.Steered
	saved    time.Time
}

// edges are those of a planet's part, by the number in a voyage (../../realm/part.go).
var edges = [...]string{1: "northern", 2: "eastern", 3: "southern", 4: "western"}

type shipView struct {
	ID      uint32 `json:"id"`
	Name    string `json:"name"`
	Planet  uint32 `json:"planet"` // where it lies
	Voyages uint64 `json:"voyages"`
	Hits    uint64 `json:"hits"`
	Longest uint32 `json:"longest"`
}

type voyageView struct {
	Ship     uint32   `json:"ship"`
	Name     string   `json:"name"`
	Number   uint64   `json:"number"`
	From     uint32   `json:"from"`
	To       uint32   `json:"to"`
	Beyond   uint32   `json:"beyond,omitempty"` // past this edge of the planet: 1 north, 2 east, 3 south, 4 west
	Goal     string   `json:"goal"`             // the name of the place it sails to
	Wide     int      `json:"wide"`
	Length   int      `json:"length"`
	Tick     int      `json:"tick"`
	MaxTicks int      `json:"maxTicks"`
	X        int      `json:"x"`
	Y        int      `json:"y"`
	Planks   int      `json:"planks"`
	Most     int      `json:"most"`
	Wind     int      `json:"wind"`  // the way it blows to, 1 to 8
	Takes    [9]int   `json:"takes"` // the ticks for a square, by the way
	Storms   []byte   `json:"storms"`
	Arrived  bool     `json:"arrived"`
	Over     bool     `json:"over"`
	Said     []string `json:"said"`
}

func (v *crossing) view() *voyageView {
	out := &voyageView{Ship: v.Ship, Name: v.name, Number: v.Number, From: v.from, To: v.to, Beyond: v.beyond, Goal: v.goal, Wide: realm.SeaWide, Length: v.Length, Tick: v.Tick, MaxTicks: realm.MaxSailing,
		X: v.X, Y: v.Y, Planks: v.Left, Most: v.Passage.Planks, Wind: v.Wind, Storms: make([]byte, realm.SeaWide*v.Length/8), Arrived: v.Arrived, Over: v.Over, Said: []string{}}
	for way := 1; way <= 8; way++ {
		out.Takes[way] = v.Takes(byte(way))
	}
	for y := range v.Length {
		for x := range realm.SeaWide {
			if v.Storm(x, y) {
				i := y*realm.SeaWide + x
				out.Storms[i/8] |= 1 << (i % 8)
			}
		}
	}
	return out
}

// ships lists every ship, or those of one owner.
func (c *chain) ships(ctx context.Context, owner string) (all []realm.ShipNFT, err error) {
	for from := uint32(0); ; {
		res, err := realm.NewQueryClient(c).Ships(ctx, &realm.QueryShipsRequest{From: from})
		if err != nil {
			return nil, plain(err)
		}
		if len(res.Ships) == 0 {
			return all, nil
		}
		for _, s := range res.Ships {
			if owner == "" || s.Owner == owner {
				all = append(all, s)
			}
		}
		from = res.Ships[len(res.Ships)-1].Id + 1
	}
}

// harbour is what the page of the ships shows: the planets, and a wallet's ships and voyage.
func (all *walks) harbour(ctx context.Context, c *chain, who sdk.AccAddress) (any, error) {
	found, _, err := c.planets(ctx)
	if err != nil {
		return nil, plain(err)
	}
	status, err := c.Client.Status(ctx)
	if err != nil {
		return nil, err
	}
	now, err := realm.NewQueryClient(c).Realm(ctx, &realm.QueryRealmRequest{})
	if err != nil {
		return nil, plain(err)
	}
	if now.Realm.Seed == "" {
		return nil, noLand(now.Realm.Founder)
	}
	planets, ships := []planetView{}, []shipView{}
	s, err := c.sight(ctx, who)
	if err != nil && now.Planet.Joined { // a chain from before the map has no travellers
		return nil, err
	}
	mine := []realm.ShipNFT{}
	if who != nil {
		if mine, err = c.ships(ctx, who.String()); err != nil {
			return nil, err
		}
	}
	for _, p := range found {
		if s.sees(p) || slices.ContainsFunc(mine, func(s realm.ShipNFT) bool { return s.Planet == p.Id }) {
			planets = append(planets, viewOfPlanet(p, who))
		}
	}
	out := object{"doors": realmDoors, "chainId": c.ChainID, "height": status.SyncInfo.LatestBlockHeight, "planets": planets, "endless": now.Endless, "cost": realm.ShipCost, "voyage": nil}
	if who != nil && now.Planet.Joined {
		out["base"] = viewOfPlace(s.Traveller.Base)
	}
	if who != nil {
		for _, s := range mine {
			ships = append(ships, shipView{s.Id, s.Name, s.Planet, s.Voyages, s.Hits, s.Longest})
		}
		all.mutex.Lock()
		defer all.mutex.Unlock()
		if v := all.crossing(who.String()); v != nil {
			if v.chain == c.ChainID && slices.ContainsFunc(mine, func(s realm.ShipNFT) bool { return s.Id == v.Ship && s.Voyages+1 == v.Number }) {
				out["voyage"] = v.view()
			} else { // the chain has it, or the ship is somebody else's now
				delete(all.sails, who.String())
				all.forget("voyages", who.String())
			}
		}
	}
	out["ships"] = ships
	return out, nil
}

func (all *walks) sail(r *http.Request, c *chain) (any, error) {
	var ask struct {
		Address string `json:"address"`
		Ship    uint32 `json:"ship"`
		To      uint32 `json:"to"`
		Beyond  uint32 `json:"beyond"`
	}
	if err := json.NewDecoder(r.Body).Decode(&ask); err != nil {
		return nil, errors.New("this request cannot be read")
	}
	who, err := account(ask.Address)
	if err != nil {
		return nil, err
	}
	mine, err := c.ships(r.Context(), who.String())
	if err != nil {
		return nil, err
	}
	i := slices.IndexFunc(mine, func(s realm.ShipNFT) bool { return s.Id == ask.Ship })
	if i < 0 {
		return nil, errors.New("this is not your ship")
	}
	found, _, err := c.planets(r.Context())
	if err != nil {
		return nil, err
	}
	at := func(fits func(realm.Planet) bool) *realm.Planet {
		if i := slices.IndexFunc(found, fits); i >= 0 {
			return &found[i]
		}
		return nil
	}
	s := mine[i]
	from := at(func(p realm.Planet) bool { return p.Id == s.Planet })
	if from == nil {
		return nil, errors.New("there is no such planet")
	}
	var to *realm.Planet
	if from.Joined && ask.Beyond > 0 {
		if int(ask.Beyond) >= len(realm.Beyond) {
			return nil, errors.New("there is no such edge")
		}
		place := from.Spot().Beside(ask.Beyond)
		if to = at(func(p realm.Planet) bool { return p.Joined && p.Spot() == place }); to == nil {
			to = &realm.Planet{Name: "open sea", Joined: true, MapEast: place.East, MapSouth: place.South}
		}
	} else if ask.Beyond > 0 {
		east, south, err := from.Next(ask.Beyond)
		if err != nil {
			return nil, err
		}
		if to = at(func(p realm.Planet) bool { return p.Root() == from.Root() && p.East == east && p.South == south }); to == nil {
			first := at(func(p realm.Planet) bool { return p.Id == from.Root() })
			seed, _ := realm.PartSeed(first.Seed, east, south)
			to = &realm.Planet{Name: first.Name, Seed: seed, Of: first.Id, East: east, South: south}
		}
	} else if to = at(func(p realm.Planet) bool { return p.Id == ask.To }); to == nil {
		return nil, errors.New("there is no such planet")
	} else if ask.To == s.Planet {
		return nil, errors.New("the ship lies there already")
	}
	if to.Joined { // the chain asks for the same, and it would be a pity to find out after the voyage
		sees, err := c.sight(r.Context(), who)
		if err != nil {
			return nil, err
		}
		if !to.Spot().Touches(sees.Traveller.Base) {
			been := false
			if to.Id > 0 || to.Spot() == (realm.Place{}) {
				p, err := realm.NewQueryClient(c).Player(r.Context(), &realm.QueryPlayerRequest{Planet: to.Id, Address: who.String()})
				if err != nil {
					return nil, plain(err)
				}
				been = p.Player.Reached(to.Id)
			}
			if !been {
				return nil, errors.New("this place is out of reach. Conquer the eight around your base first")
			}
		}
	}
	coast, other, length := realm.Crossing(*from, *to)
	p, err := realm.NewQueryClient(c).Player(r.Context(), &realm.QueryPlayerRequest{Planet: s.Planet, Address: who.String()})
	if err != nil {
		return nil, plain(err)
	}
	v := &crossing{chain: c.ChainID, from: s.Planet, to: to.Id, beyond: ask.Beyond, goal: planetName(*to), name: s.Name, Voyage: realm.Sail(realm.Passage{From: coast, To: other,
		Length: length, Player: who.String(), Ship: s.Id, Number: s.Voyages + 1, Planks: p.Player.Planks()}, nil)}
	all.mutex.Lock()
	defer all.mutex.Unlock()
	all.sails[who.String()] = v
	all.saveSail(v)
	return v.view(), nil
}

// steer plays a few ticks of a voyage.
func (all *walks) steer(r *http.Request) (any, error) {
	var ask struct {
		Address string `json:"address"`
		Way     byte   `json:"way"`
		Times   int    `json:"times"`
	}
	if err := json.NewDecoder(r.Body).Decode(&ask); err != nil {
		return nil, errors.New("this request cannot be read")
	}
	all.mutex.Lock()
	defer all.mutex.Unlock()
	v := all.crossing(ask.Address)
	if v == nil {
		return nil, errors.New("no voyage is under way")
	}
	said := []string{}
	for range max(1, min(ask.Times, 10)) {
		if v.Over {
			break
		}
		if err := v.Steer(ask.Way); err != nil {
			return nil, err
		}
		v.log.Add(ask.Way)
		said = append(said, v.Said...)
	}
	all.saveSail(v)
	out := v.view()
	out.Said = said
	return out, nil
}

// voyage is what the chain gets of a ship that has arrived.
func (all *walks) voyage(address, chain string) (*realm.MsgSail, error) {
	all.mutex.Lock()
	defer all.mutex.Unlock()
	v := all.crossing(address)
	switch {
	case v == nil:
		return nil, errors.New("no voyage is under way")
	case v.chain != chain:
		return nil, errors.New("this voyage was on another chain")
	case !v.Arrived:
		return nil, errors.New("this ship has not reached the other coast")
	}
	out := &realm.MsgSail{Player: v.Player, Ship: v.Ship, Number: v.Number, To: v.to, Beyond: v.beyond, Log: slices.Clone(v.log)}
	if v.beyond > 0 {
		out.To = 0 // the chain works out what lies there
	}
	return out, nil
}

func shipMessage(from sdk.AccAddress, in intent) (sdk.Msg, bool, error) {
	switch in.Do {
	case "sail":
		if in.sail == nil {
			return nil, true, errors.New("a voyage is sailed on the page")
		}
		return in.sail, true, nil
	case "launch":
		name, err := realm.PlanetName(in.Name)
		if err != nil {
			return nil, true, err
		}
		return &realm.MsgLaunch{Planet: in.Planet, Owner: from.String(), Name: name}, true, nil
	case "give_ship":
		to, err := account(in.To)
		if err != nil {
			return nil, true, err
		}
		if to.Equals(from) {
			return nil, true, errors.New("this is the same wallet")
		}
		return &realm.MsgGiveShip{Owner: from.String(), Id: in.Ship, To: to.String()}, true, nil
	}
	return nil, false, nil
}

// toPlanet names a planet by its number.
func toPlanet(number uint32) string {
	if number == 0 {
		return realm.FirstPlanet
	}
	return strings.TrimPrefix(onPlanet(number), " on ")
}
