package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"strings"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// The bridges that need three members (../../realm/bridge.go).

type bridgeView struct {
	Age      uint32        `json:"age"`
	Span     spanView      `json:"span"`
	Land     int           `json:"land"`
	Builders []builderView `json:"builders"`
	Stands   bool          `json:"stands"`
}

type spanView struct {
	X    uint32 `json:"x"`
	Y    uint32 `json:"y"`
	Long uint32 `json:"long"`
	East bool   `json:"east"` // it goes east from there, or south
}

type builderView struct {
	Role  uint32       `json:"role"` // from 1
	Name  string       `json:"name"`
	Mine  bool         `json:"mine"`
	Goods *realm.Goods `json:"goods,omitempty"` // what this wallet gets back if it leaves
}

// roleView is one of the three roles in this age's bridge, for one wallet.
type roleView struct {
	realm.Role
	Cost realm.Goods `json:"cost"`
	Swap realm.Goods `json:"swap"`           // what the wallet pays if whatever it lacks is paid with what it has most of
	With uint32      `json:"with,omitempty"` // the own land or ship it would use
	Why  string      `json:"why,omitempty"`  // why this wallet cannot take it
}

func (c *chain) bridges(ctx context.Context, planet uint32) (all []realm.Bridge, err error) {
	for from := uint32(0); ; {
		res, err := realm.NewQueryClient(c).Bridges(ctx, &realm.QueryBridgesRequest{Planet: planet, From: from})
		if err != nil {
			return nil, plain(err)
		}
		if len(res.Bridges) == 0 {
			return all, nil
		}
		all = append(all, res.Bridges...)
		from = res.Bridges[len(res.Bridges)-1].Age + 1
	}
}

// finished are the finished ones before an age, and the number with which a trip tells the chain that it knew them.
func finished(all []realm.Bridge, before uint32) (spans []realm.Span, knows uint32) {
	for _, b := range all {
		if b.Finished > 0 && b.Age < before {
			spans, knows = append(spans, b.Span), b.Age+1
		}
	}
	return spans, knows
}

const everyAge = ^uint32(0)

// bridgesOf fills in what the page shows of them. A chain from before the bridges does not know the question, and then
// the page shows none.
func (v *realmView) bridgesOf(ctx context.Context, c *chain, now *realm.QueryRealmResponse, lands []realm.LandNFT, player realm.Player, who sdk.AccAddress, at int64) error {
	all, err := c.bridges(ctx, v.Planet)
	if err != nil {
		return nil
	}
	me, age := who.String(), now.Realm.AgesSince(now.Realm.Born, at)
	v.Bridges, v.Roles = []bridgeView{}, []roleView{}
	for _, b := range all {
		one := bridgeView{Age: b.Age, Span: spanView(b.Span), Land: b.Span.Land(), Builders: []builderView{}, Stands: b.Finished > 0}
		for _, x := range b.Builders {
			mine := who != nil && x.Player == me
			w := builderView{Role: x.Role, Name: x.Name, Mine: mine}
			if mine && !one.Stands {
				w.Goods = &x.Goods
			}
			one.Builders = append(one.Builders, w)
		}
		if b.Age == age || len(b.Builders) > 0 {
			v.Bridges = append(v.Bridges, one)
		}
	}
	i := slices.IndexFunc(v.Bridges, func(b bridgeView) bool { return b.Age == age })
	if i < 0 {
		span, ok := realm.Site(now.Realm.Seed, age)
		if !ok {
			return nil
		}
		i = len(v.Bridges)
		v.Bridges = append(v.Bridges, bridgeView{Age: age, Span: spanView(span), Land: span.Land(), Builders: []builderView{}})
	}
	v.Bridge = &v.Bridges[i].Age
	if who == nil || v.Bridges[i].Stands || slices.ContainsFunc(v.Bridges[i].Builders, func(b builderView) bool { return b.Mine }) {
		return nil
	}
	if err := c.ask(ctx, membersCode, object{"may_vote": object{"addr": me, "at": at}}, &v.Votes); err != nil {
		return err
	}
	ships, err := c.ships(ctx, me)
	if err != nil {
		return err
	}
	w := c.worldOf(now)
	for n, r := range realm.Builders {
		one := roleView{Role: r, Cost: r.Cost, Swap: player.Goods.Swap(r.Cost, player.Goods)}
		switch n {
		case 0:
			one.Why = "it needs an own land on this planet that is awake"
			if k := slices.IndexFunc(lands, func(l realm.LandNFT) bool { return l.Owner == me && !w.Asleep(l) }); k >= 0 {
				one.With, one.Why = lands[k].Number, ""
			}
		case 1:
			one.Why = "it needs an own ship that lies at this planet"
			if k := slices.IndexFunc(ships, func(s realm.ShipNFT) bool { return s.Planet == v.Planet }); k >= 0 {
				one.With, one.Why = ships[k].Id, ""
			}
		case 2:
			if player.Kinds == 0 {
				one.Why = "it needs an animal that you led home on this planet"
			}
		}
		v.Roles = append(v.Roles, one)
	}
	return nil
}

// bridgePuzzle gives a wallet its puzzle, or says whether some squares solve it.
func (all *walks) bridgePuzzle(r *http.Request) (any, error) {
	var ask struct {
		Address string   `json:"address"`
		Planet  uint32   `json:"planet"`
		Age     uint32   `json:"age"`
		Added   [][2]int `json:"added"`
	}
	if err := json.NewDecoder(r.Body).Decode(&ask); err != nil {
		return nil, errors.New("this request cannot be read")
	}
	who, err := account(ask.Address)
	if err != nil {
		return nil, err
	}
	all.mutex.Lock()
	p, ok := all.planets[ask.Planet]
	all.mutex.Unlock()
	if !ok {
		return nil, errors.New("look at the world first")
	}
	puzzle := realm.BridgePuzzle(p.world.Seed, ask.Age, who.String())
	if ask.Added != nil {
		return object{"solved": puzzle.Solved(ask.Added)}, nil
	}
	return object{"side": realm.PuzzleSide, "cells": puzzle.Cells, "missing": puzzle.Missing, "target": puzzle.Target, "steps": realm.PuzzleFor}, nil
}

func bridgeMessage(from sdk.AccAddress, in intent) (sdk.Msg, bool, error) {
	switch in.Do {
	case "help_bridge":
		name, err := realm.PlanetName(in.Name)
		if err != nil {
			return nil, true, err
		}
		return &realm.MsgHelpBridge{Player: from.String(), Planet: in.Planet, Age: in.Age, Role: in.Role, Name: name, Land: in.Land, Ship: in.Ship, Answer: in.Answer, Swap: in.Swap}, true, nil
	case "leave_bridge":
		return &realm.MsgLeaveBridge{Player: from.String(), Planet: in.Planet, Age: in.Age}, true, nil
	}
	return nil, false, nil
}

// bridgeWords says what a message about a bridge does, or nothing for any other.
func bridgeWords(msg sdk.Msg) string {
	switch m := msg.(type) {
	case *realm.MsgHelpBridge:
		if m.Role >= 1 && int(m.Role) <= len(realm.Builders) {
			return "Help to build the bridge" + onPlanet(m.Planet) + " as its " + strings.ToLower(realm.Builders[m.Role-1].Name) + ". Its stone keeps the name " + m.Name + " for good"
		}
	case *realm.MsgLeaveBridge:
		return "Leave the bridge" + onPlanet(m.Planet) + " that does not stand yet, and take my goods back"
	}
	return ""
}
