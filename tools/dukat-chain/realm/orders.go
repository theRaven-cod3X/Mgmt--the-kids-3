package realm

import (
	"bytes"
	"context"
	"crypto/sha256"
	"fmt"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// Sealed orders. Everybody sees how the guards of a camp stand, so a rival could pick the camp that suits them best. The
// owner can seal another formation beside that one: the chain keeps only its SHA-256, with a secret in it. When a rival has
// challenged the owner, the stake is set aside and the rival cannot turn back, the owner may open the seal, and the guards
// stand like that. An owner who is away loses nothing: after OrdersWait the formation that everybody sees counts, as it does
// without a seal. The rival has the whole hour after that wait.
//
// Both sides are bound before they know the other's move. A hash is enough for that, because everything comes to light in
// the end.

// OrdersWait is how many seconds an owner has to open a seal after a challenge.
const OrdersWait = 600

// SealOrders is what the chain gets of a formation until its owner opens it.
func SealOrders(chain, owner string, planet, land, formation uint32, secret []byte) []byte {
	sum := sha256.Sum256(fmt.Appendf(nil, "pip-orders/1\n%s\n%s\n%d\n%d\n%d\n%x", chain, owner, planet, land, formation, secret))
	return sum[:]
}

// Waits says whether the owner can still open a seal, so that nobody knows yet how the guards will stand.
func (c *Challenge) Waits(now int64) bool { return len(c.Orders) > 0 && now < c.OrdersUntil }

func (srv server) ShowOrders(ctx context.Context, msg *MsgShowOrders) (*MsgShowOrdersResponse, error) {
	s, err := srv.open(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	l, found, err := s.land(ctx, msg.Number)
	if err != nil {
		return nil, err
	}
	now := sdk.UnwrapSDKContext(ctx)
	c := l.Challenge
	switch {
	case !found || l.Owner != msg.Owner:
		return nil, sdkerrors.ErrUnauthorized.Wrap("this is not your land")
	case int(msg.Formation) >= len(Formations) || len(msg.Secret) != SecretSize:
		return nil, sdkerrors.ErrInvalidRequest.Wrap("there is no such formation")
	case c == nil || !c.Waits(now.BlockTime().Unix()):
		return nil, sdkerrors.ErrInvalidRequest.Wrap("a sealed formation can be opened only in the ten minutes after a challenge")
	case !bytes.Equal(c.Orders, SealOrders(now.ChainID(), msg.Owner, msg.Planet, msg.Number, msg.Formation, msg.Secret)):
		return nil, sdkerrors.ErrUnauthorized.Wrap("this does not open your seal")
	}
	if bytes.Equal(l.Orders, c.Orders) { // everybody knows it now
		l.Orders = nil
	}
	c.Raid.Formation, c.Orders, c.OrdersUntil = msg.Formation, nil, 0
	return &MsgShowOrdersResponse{}, s.saveLand(ctx, &l)
}
