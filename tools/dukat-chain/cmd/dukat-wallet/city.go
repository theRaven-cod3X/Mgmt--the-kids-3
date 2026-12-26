package main

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"time"

	"cosmossdk.io/math"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/city"
)

// The cities on a player's lands (docs/CITY-ON-CHAIN.md). The page plays them by itself. It gets the ground and the city as
// the chain keeps it from here, and hands in the log of a session as an intent, save_city.

type cityView struct {
	Planet uint32 `json:"planet"`
	Place  string `json:"place"` // the planet's name
	Land   uint32 `json:"land"`
	Name   string `json:"name"`
	Saves  uint32 `json:"saves"`
	Saved  int64  `json:"saved,omitempty"`  // when, in seconds since 1970
	Asleep bool   `json:"asleep,omitempty"` // the sea stands over the camp, so nobody can found a city here
	Seed   uint32 `json:"seed"`             // what a city that nobody saved yet begins from
	// A letter for each plot, and its height (realm/city/land.go).
	Kinds   string `json:"kinds"`
	Heights string `json:"heights"`
	City    any    `json:"city,omitempty"` // as the chain keeps it, or nothing before the first save
}

type citiesView struct {
	Fee  string `json:"fee"`  // of one save, in dukáty
	Days int    `json:"days"` // of the city that one save can hold
	// What a block draws for a city counts from a midnight on that is at least so many days of the city later.
	Ahead int        `json:"ahead"`
	Lands []cityView `json:"lands"`
}

func (c *chain) city(ctx context.Context, p realm.Planet, tide int, l realm.LandNFT) (v cityView, err error) {
	got, err := realm.NewQueryClient(c).City(ctx, &realm.QueryCityRequest{Planet: p.Id, Land: l.Number})
	if err != nil {
		return v, plain(err)
	}
	one, err := got.City.Open(p.Seed)
	if err != nil {
		return v, err
	}
	v = cityView{Planet: p.Id, Place: planetName(p), Land: l.Number, Name: landName(l.Number), Saves: got.City.Saves, Saved: got.City.Saved, Seed: got.City.Seed,
		Asleep: realm.World{Seed: p.Seed, Tide: tide}.Asleep(l)}
	v.Kinds, v.Heights = one.Ground().Letters()
	if v.Saves > 0 {
		v.City = one.View()
	}
	return v, nil
}

// cities are the lands of a wallet with what stands on them, on all planets where it has some. With only it is one of them.
func (c *chain) cities(ctx context.Context, who sdk.AccAddress, only func(planet, land uint32) bool) (*citiesView, error) {
	if who == nil {
		return nil, errors.New("whose lands?")
	}
	q := realm.NewQueryClient(c)
	first, err := q.Realm(ctx, &realm.QueryRealmRequest{})
	if err != nil {
		return nil, errors.New("this chain has no big world yet. It comes with a newer chain")
	}
	if first.Realm.Seed == "" {
		return nil, noLand(first.Realm.Founder)
	}
	status, err := c.Client.Status(ctx)
	if err != nil {
		return nil, err
	}
	more, _, err := c.planets(ctx)
	if err != nil {
		return nil, err
	}
	out := &citiesView{Fee: inWhole(math.NewInt(realm.CityFee).String()), Days: realm.CityDays, Ahead: city.Ahead / city.Day, Lands: []cityView{}}
	all := []realm.Planet{{Seed: first.Realm.Seed, Born: first.Realm.Born, Joined: true}}
	for _, p := range more {
		if p.Id > 0 {
			all = append(all, p)
		}
	}
	for _, p := range all {
		me, err := q.Player(ctx, &realm.QueryPlayerRequest{Planet: p.Id, Address: who.String()})
		if err != nil {
			return nil, plain(err)
		}
		for from, left := uint32(0), me.Player.Lands; left > 0; {
			res, err := q.Lands(ctx, &realm.QueryLandsRequest{Planet: p.Id, From: from})
			if err != nil {
				return nil, plain(err)
			}
			if len(res.Lands) == 0 {
				break
			}
			for _, l := range res.Lands {
				from = l.Number + 1
				if l.Owner != who.String() {
					continue
				}
				left--
				if only != nil && !only(p.Id, l.Number) {
					continue
				}
				v, err := c.city(ctx, p, first.Realm.TideOf(p.Born, status.SyncInfo.LatestBlockTime.Unix()), l)
				if err != nil {
					return nil, err
				}
				out.Lands = append(out.Lands, v)
			}
		}
	}
	return out, nil
}

// citiesOf answers the page: all lands, or with a land only that one.
func (c *chain) citiesOf(r *http.Request, who sdk.AccAddress) (any, error) {
	ctx, stop := context.WithTimeout(r.Context(), 30*time.Second)
	defer stop()
	text := r.URL.Query().Get("land")
	if text == "" {
		return c.cities(ctx, who, nil)
	}
	planet, err := planetIn(r)
	if err != nil {
		return nil, err
	}
	land, err := strconv.ParseUint(text, 10, 32)
	if err != nil {
		return nil, errors.New("land is a whole number")
	}
	return c.cities(ctx, who, func(p, l uint32) bool { return p == planet && l == uint32(land) })
}

// spiritOf is the animal that a wallet recorded, with what it costs to record another.
func (c *chain) spiritOf(ctx context.Context, who sdk.AccAddress) (any, error) {
	if who == nil {
		return nil, errors.New("whose animal?")
	}
	res, err := realm.NewQueryClient(c).Spirit(ctx, &realm.QuerySpiritRequest{Address: who.String()})
	if err != nil {
		return nil, plain(err)
	}
	return object{"spirit": res.Spirit, "fee": inWhole(math.NewInt(realm.SpiritFee).String())}, nil
}
