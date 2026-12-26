package dukat

import (
	"context"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// Every validator makes a world of its own, stakes and mines (the owner's choice of 26 December 2026). It may sign blocks
// from the start, so the chain never waits for somebody who has not played yet. But it earns nothing until its account has
// recorded a world from the lantern game and has mined one board of any world. What it would have earned stays in the
// reserve and in the pool. Both are done once, and "workshop carry" takes them to the next chain.

func tookKey(who sdk.AccAddress) []byte { return append([]byte{tookPrefix[0]}, who...) }

func (k Keeper) took(ctx context.Context, who sdk.AccAddress) (t Took, err error) {
	data, err := k.store.OpenKVStore(ctx).Get(tookKey(who))
	if err != nil {
		return t, err
	}
	err = t.Unmarshal(data)
	t.Address = who.String()
	return t, err
}

func (k Keeper) setTook(ctx context.Context, t Took) error {
	who, err := sdk.AccAddressFromBech32(t.Address)
	if err != nil {
		return err
	}
	data, err := t.Marshal()
	if err != nil {
		return err
	}
	return k.store.OpenKVStore(ctx).Set(tookKey(who), data)
}

// Recorded notes that an account has a world of its own, and Mined that it found a board.
func (k Keeper) Recorded(ctx context.Context, who sdk.AccAddress) error {
	return k.note(ctx, who, func(t *Took) *bool { return &t.World })
}

func (k Keeper) Mined(ctx context.Context, who sdk.AccAddress) error {
	return k.note(ctx, who, func(t *Took) *bool { return &t.Board })
}

func (k Keeper) note(ctx context.Context, who sdk.AccAddress, which func(*Took) *bool) error {
	t, err := k.took(ctx, who)
	if err != nil || *which(&t) {
		return err
	}
	*which(&t) = true
	return k.setTook(ctx, t)
}

// allTook lists everyone who did one of the two, in the order of their addresses.
func (k Keeper) allTook(ctx context.Context) (all []Took, err error) {
	it, err := k.store.OpenKVStore(ctx).Iterator(tookPrefix, storetypes.PrefixEndBytes(tookPrefix))
	if err != nil {
		return nil, err
	}
	defer it.Close()
	for ; it.Valid(); it.Next() {
		var t Took
		if err := t.Unmarshal(it.Value()); err != nil {
			return nil, err
		}
		all = append(all, t)
	}
	return all, nil
}

// earns says whether a validator's operator may earn.
func (k Keeper) earns(ctx context.Context, operator string) (bool, error) {
	if asked, err := k.store.OpenKVStore(ctx).Has(worldFirstKey); err != nil || !asked {
		return err == nil, err
	}
	at, err := sdk.ValAddressFromBech32(operator)
	if err != nil {
		return false, err
	}
	t, err := k.took(ctx, sdk.AccAddress(at))
	return t.World && t.Board, err
}

func (s server) Took(ctx context.Context, req *QueryTookRequest) (*QueryTookResponse, error) {
	who, err := sdk.AccAddressFromBech32(req.Address)
	if err != nil {
		return nil, sdkerrors.ErrInvalidAddress.Wrap("address")
	}
	t, err := s.took(ctx, who)
	if err != nil {
		return nil, err
	}
	asked, err := s.store.OpenKVStore(ctx).Has(worldFirstKey)
	return &QueryTookResponse{Took: t, Asked: asked}, err
}
