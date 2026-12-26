package realm

import (
	"context"
	"encoding/binary"
	"fmt"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// Ships, and the planets they reach (voyage.go is the way there).

// Reached says whether a player may walk on a planet: the first one, one they sailed to or opened, or one where they
// have a land.
func (p Player) Reached(planet uint32) bool { return planet == 0 || p.Landed || p.Lands > 0 }

// upNext counts what a prefix numbers from 1. The count lies at the prefix itself, beside the things.
func (k Keeper) upNext(ctx context.Context, prefix []byte) (uint32, error) {
	kv, id := k.store.OpenKVStore(ctx), uint32(1)
	if data, err := kv.Get(prefix); err != nil {
		return 0, err
	} else if data != nil {
		id = binary.BigEndian.Uint32(data) + 1
	}
	return id, kv.Set(prefix, binary.BigEndian.AppendUint32(nil, id))
}

// ship is one that this player owns.
func (s server) ship(ctx context.Context, id uint32, owner string) (one ShipNFT, err error) {
	found, err := s.load(ctx, numbered(shipPrefix, id), &one)
	if err == nil && (!found || one.Owner != owner) {
		err = sdkerrors.ErrUnauthorized.Wrap("this is not your ship")
	}
	return one, err
}

func (s server) Launch(ctx context.Context, msg *MsgLaunch) (*MsgLaunchResponse, error) {
	who, err := address("owner", msg.Owner)
	if err != nil {
		return nil, err
	}
	p, err := s.open(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	name, err := PlanetName(msg.Name)
	if err != nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap(err.Error())
	}
	player, err := p.player(ctx, who)
	if err != nil {
		return nil, err
	}
	left, enough := player.Goods.minus(ShipCost)
	if !enough {
		return nil, sdkerrors.ErrInvalidRequest.Wrapf("a ship takes %d wood and %d fish", ShipCost.Wood, ShipCost.Fish)
	}
	player.Goods = left
	if err := p.payFee(ctx, who, 1); err != nil {
		return nil, err
	}
	id, err := s.upNext(ctx, shipPrefix)
	if err != nil {
		return nil, err
	}
	one := ShipNFT{Id: id, Name: name, Owner: who.String(), BuiltBy: who.String(), Height: sdk.UnwrapSDKContext(ctx).BlockHeight(), Planet: msg.Planet}
	if err := s.save(ctx, numbered(shipPrefix, id), &one); err != nil {
		return nil, err
	}
	return &MsgLaunchResponse{Id: id}, p.savePlayer(ctx, who, &player)
}

func (s server) Sail(ctx context.Context, msg *MsgSail) (*MsgSailResponse, error) {
	who, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	one, err := s.ship(ctx, msg.Ship, who.String())
	if err != nil {
		return nil, err
	}
	if msg.Number != one.Voyages+1 {
		return nil, sdkerrors.ErrInvalidRequest.Wrapf("this ship's next voyage is number %d", one.Voyages+1)
	}
	if msg.Beyond == 0 && msg.To == one.Planet {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("the ship lies there already")
	}
	from, err := s.open(ctx, one.Planet)
	if err != nil {
		return nil, err
	}
	now := sdk.UnwrapSDKContext(ctx)
	to, found := (*site)(nil), false
	switch {
	case msg.Beyond == 0:
		to, err = s.on(ctx, msg.To)
	case from.Joined:
		to, found, err = s.sideways(ctx, from, msg.Beyond, who)
	default:
		to, found, err = s.beyond(ctx, from, msg.Beyond, who.String())
	}
	if err != nil {
		return nil, err
	}
	if to.Joined {
		if err := s.reach(ctx, who, to); err != nil {
			return nil, err
		}
	}
	leaves, err := from.player(ctx, who)
	if err != nil {
		return nil, err
	}
	planks := leaves.Planks()
	coast, other, length := Crossing(from.Planet, to.Planet)
	v, err := ReplayVoyage(Passage{Planks: planks, From: coast, To: other, Length: length, Player: who.String(), Ship: one.Id, Number: msg.Number}, msg.Log,
		func(work uint64) { now.GasMeter().ConsumeGas(work/workPerGas, "replay a voyage") })
	if err != nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap(err.Error())
	}
	if found { // the voyage was good, so the map or the planet grows
		if to.Joined {
			to, err = s.discover(ctx, to.Spot(), to.Finder)
		} else {
			err = s.grow(ctx, to)
		}
		if err != nil {
			return nil, err
		}
	}
	player, err := to.player(ctx, who)
	if err != nil {
		return nil, err
	}
	res := &MsgSailResponse{First: !player.Reached(to.Id), Planet: to.Id, Found: found}
	player.Landed = true
	player.does(ctx, cattleLabour)
	if err := to.savePlayer(ctx, who, &player); err != nil {
		return nil, err
	}
	one.Planet, one.Voyages, one.Hits, one.Longest = to.Id, one.Voyages+1, one.Hits+uint64(planks-v.Left), max(one.Longest, uint32(v.Length))
	now.EventManager().EmitEvent(sdk.NewEvent("voyage", sdk.NewAttribute("player", one.Owner), sdk.NewAttribute("ship", fmt.Sprint(one.Id)), sdk.NewAttribute("to", fmt.Sprint(to.Id))))
	return res, s.save(ctx, numbered(shipPrefix, one.Id), &one)
}

func (s server) GiveShip(ctx context.Context, msg *MsgGiveShip) (*MsgGiveShipResponse, error) {
	one, err := s.ship(ctx, msg.Id, msg.Owner)
	if err != nil {
		return nil, err
	}
	if one.Owner, err = s.newOwner(msg.To); err != nil {
		return nil, err
	}
	return &MsgGiveShipResponse{}, s.save(ctx, numbered(shipPrefix, one.Id), &one)
}

func (s server) Ships(ctx context.Context, req *QueryShipsRequest) (*QueryShipsResponse, error) {
	res := &QueryShipsResponse{}
	return res, s.list(ctx, shipPrefix, max(1, req.From), func(data []byte) error { // before the first lies their count
		var one ShipNFT
		err := one.Unmarshal(data)
		res.Ships = append(res.Ships, one)
		return err
	})
}
