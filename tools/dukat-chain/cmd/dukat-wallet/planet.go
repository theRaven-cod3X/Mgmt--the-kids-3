package main

import (
	"context"
	"encoding/base64"
	"errors"
	"strings"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

// The planets that all validators grow together, one after the other (docs/PLANET.md). A chain from before that
// version does not know the questions. That is no error: it has no planet.

const (
	pictureSide = 512
	// plantedMost is how many planted worlds are read. The chain gives a hundred at a time.
	plantedMost = 500
)

type planetNow struct {
	Number     uint32       `json:"number"` // 0: this chain has none yet, and the rest is empty
	Generation uint64       `json:"generation"`
	Side       uint32       `json:"side"`
	Left       uint64       `json:"left"`    // generations until it is ready, one in each block
	ReadyAt    uint64       `json:"readyAt"` // the generation of this planet at which it is ready
	Race       *race        `json:"race,omitempty"`
	Grounds    []ground     `json:"grounds"`
	Planted    []planted    `json:"planted"`
	Faults     []falseFound `json:"faults"` // on all planets
}
type race struct {
	Side   uint32 `json:"side"`   // how wide the planet will be
	Target uint64 `json:"target"` // how many generations a drawing has to go on developing
	Until  uint64 `json:"until"`  // the generation at which the planet doubles
	Won    bool   `json:"won"`
}
type ground struct {
	Side uint32 `json:"side"`
	Name string `json:"name,omitempty"` // none: nobody found one in time, and the chain drew it
	Paid string `json:"paid,omitempty"` // none: the pool was empty
}
type planted struct {
	World string `json:"world"`
	Owner string `json:"owner"`
	// Where its top left corner was planted, in squares of the planet, and in which generation.
	X          uint32 `json:"x"`
	Y          uint32 `json:"y"`
	Side       uint32 `json:"side"`
	Generation uint64 `json:"generation"`
}

// falseFound is a validator that handed in false drawings.
type falseFound struct {
	Name    string `json:"name"`
	Mine    bool   `json:"mine"`
	Count   uint32 `json:"count"`
	Planet  uint32 `json:"planet"` // of the last one
	Burned  string `json:"burned,omitempty"`
	TopUpBy int64  `json:"topUpBy,omitempty"` // until when its own stake has to be back at 1,000 dukáty
}

// planet reads how far one is, who found its ground and whose worlds lie there. Number 0 is the one that grows now.
func (c *chain) planet(ctx context.Context, who sdk.AccAddress, number uint32) (*planetNow, error) {
	ask := mining.NewQueryClient(c)
	got, err := ask.Planet(ctx, &mining.QueryPlanetRequest{Number: number})
	if olderChain(err) || err == nil && got.Planet.Number == 0 {
		return viewPlanet(&mining.QueryPlanetResponse{}, nil, nil), nil
	}
	if err != nil {
		return nil, plain(err)
	}
	names, err := c.names(ctx)
	if err != nil {
		return nil, err
	}
	now := viewPlanet(got, names, who)
	for after := ""; len(now.Planted) < plantedMost; after = now.Planted[len(now.Planted)-1].World {
		more, err := ask.Planted(ctx, &mining.QueryPlantedRequest{After: after, Number: number})
		if err != nil {
			return nil, plain(err)
		}
		if len(more.Planted) == 0 {
			break
		}
		for _, w := range more.Planted {
			now.Planted = append(now.Planted, planted{World: w.World, Owner: w.Owner, X: w.X, Y: w.Y, Side: w.Side, Generation: w.Generation})
		}
	}
	return now, nil
}

func viewPlanet(got *mining.QueryPlanetResponse, names validatorNames, who sdk.AccAddress) *planetNow {
	p := got.Planet
	// The chain counts its "ready at" over all planets, and the generation begins anew on each.
	now := &planetNow{Number: p.Number, Generation: p.Generation, Side: p.Side, Left: got.Left, ReadyAt: p.Generation + got.Left,
		Grounds: []ground{}, Planted: []planted{}, Faults: []falseFound{}}
	for _, g := range p.Grounds {
		found := ground{Side: g.Side}
		if g.Operator != "" {
			found.Name = names.of(g.Operator)
			if paid := micro(g.Paid); paid.IsPositive() {
				found.Paid = inDukaty(paid)
			}
		}
		now.Grounds = append(now.Grounds, found)
	}
	if r := got.Race; r != nil {
		now.Race = &race{Side: r.Side, Target: r.Target, Until: r.Until, Won: r.Won}
	}
	for _, f := range got.Faults {
		one := falseFound{Name: names.of(f.Operator), Mine: who != nil && f.Operator == sdk.ValAddress(who).String(), Count: f.Count, Planet: f.Planet, TopUpBy: f.TopUpBy}
		if burned := micro(f.Burned); burned.IsPositive() {
			one.Burned = inDukaty(burned)
		}
		now.Faults = append(now.Faults, one)
	}
	return now
}

// planetPicture is a planet in 512 by 512 points, each from 0 to 255. It is empty without a planet.
func (c *chain) planetPicture(ctx context.Context, number uint32) (any, error) {
	got, err := mining.NewQueryClient(c).PlanetPicture(ctx, &mining.QueryPlanetPictureRequest{Number: number})
	if olderChain(err) {
		return object{"generation": 0, "points": ""}, nil
	}
	if err != nil {
		return nil, plain(err)
	}
	if len(got.Points) != 0 && len(got.Points) != pictureSide*pictureSide {
		return nil, errors.New("the chain's answer about the planet cannot be read")
	}
	return object{"generation": got.Generation, "points": base64.StdEncoding.EncodeToString(got.Points)}, nil
}

// olderChain says that the chain does not know the question yet.
func olderChain(err error) bool {
	return err != nil && strings.Contains(err.Error(), "unknown query path")
}
