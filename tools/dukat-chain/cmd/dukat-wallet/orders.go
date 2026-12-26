package main

import (
	"bytes"
	"context"
	"errors"
	"slices"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
)

// Sealed formations (../../realm/orders.go). This program makes the secret in a seal and keeps it on this computer.

// order is a formation that an owner has sealed.
type order struct {
	Planet, Land, Formation uint32
	Seal, Secret            []byte
}

func (all *walks) order(address, chain string, seal []byte) *order {
	list := all.sealed(address, chain).Orders
	if i := slices.IndexFunc(list, func(o order) bool { return len(seal) > 0 && bytes.Equal(o.Seal, seal) }); i >= 0 {
		return &list[i]
	}
	return nil
}

// keptOrders is how many seals are kept for a wallet beside those that a land still has.
const keptOrders = 32

// sealOrders gives the seal of a formation, counted from 1. The same one stays as it is, so that nothing changes by itself.
func (all *walks) sealOrders(ctx context.Context, c *chain, who sdk.AccAddress, planet, land, choice uint32) ([]byte, error) {
	if choice == 0 {
		return nil, nil
	}
	formation := choice - 1
	if int(formation) >= len(realm.Formations) {
		return nil, errors.New("there is no such formation")
	}
	_, lands, _, err := c.realm(ctx, planet)
	if err != nil {
		return nil, err
	}
	me := who.String()
	all.mutex.Lock()
	defer all.mutex.Unlock()
	have, used := all.sealed(me, c.ChainID), map[string]bool{}
	for _, l := range lands {
		used[string(l.Orders)] = true
		if l.Challenge != nil {
			used[string(l.Challenge.Orders)] = true
		}
		if o := all.order(me, c.ChainID, l.Orders); o != nil && l.Number == land && o.Formation == formation {
			return o.Seal, nil
		}
	}
	secret := hidden.Fresh()
	seal := realm.SealOrders(c.ChainID, me, planet, land, formation, secret[:])
	have.Orders = newest(append(slices.Clone(have.Orders), order{planet, land, formation, seal, secret[:]}), keptOrders,
		func(o order) bool { return o.Planet != planet || used[string(o.Seal)] })
	return seal, all.keepSealed(me, have)
}

// openOrders is the message that opens the seal of a land under a challenge.
func (all *walks) openOrders(ctx context.Context, c *chain, who sdk.AccAddress, planet, land uint32) (sdk.Msg, error) {
	_, lands, _, err := c.realm(ctx, planet)
	if err != nil {
		return nil, err
	}
	i := slices.IndexFunc(lands, func(l realm.LandNFT) bool { return l.Number == land })
	if i < 0 || lands[i].Challenge == nil || len(lands[i].Challenge.Orders) == 0 {
		return nil, errors.New("no sealed formation waits to be opened there")
	}
	all.mutex.Lock()
	defer all.mutex.Unlock()
	o := all.order(who.String(), c.ChainID, lands[i].Challenge.Orders)
	if o == nil {
		return nil, errors.New("this formation was sealed on another computer, so only that one can open it")
	}
	return &realm.MsgShowOrders{Owner: who.String(), Planet: planet, Number: land, Formation: o.Formation, Secret: o.Secret}, nil
}

// showOrders tells an owner what is in the seals that this computer made. The caller holds the lock.
func (all *walks) showOrders(shown []realmLand, lands []realm.LandNFT, address, chain string) {
	for i, l := range lands {
		if l.Owner != address {
			continue
		}
		if o := all.order(address, chain, l.Orders); o != nil {
			shown[i].Orders = o.Formation + 1
		}
		if shown[i].Settles > 0 {
			if o := all.order(address, chain, l.Challenge.Orders); o != nil {
				shown[i].Opens = o.Formation + 1
			}
		}
	}
}
