package daily

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"fmt"

	"cosmossdk.io/core/store"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

const (
	ModuleName = "daily"
	StoreKey   = ModuleName
)

var (
	dayPrefix = []byte{0x01}
	firstKey  = []byte{0x02}
	newestKey = []byte{0x03}
)

// Keeper has no way to a coin, a wallet or a vote, so nothing it does can touch them.
type Keeper struct{ store store.KVStoreService }

func NewKeeper(kv store.KVStoreService) Keeper { return Keeper{kv} }

func (k Keeper) number(ctx context.Context, at []byte) (uint32, error) {
	data, err := k.store.OpenKVStore(ctx).Get(at)
	if err != nil || data == nil {
		return 0, err
	}
	return binary.BigEndian.Uint32(data), nil
}

func (k Keeper) day(ctx context.Context, number uint32) (d Day, err error) {
	data, err := k.store.OpenKVStore(ctx).Get(binary.BigEndian.AppendUint32(dayPrefix[:1:1], number))
	if err == nil && data == nil {
		err = sdkerrors.ErrNotFound.Wrap("this chain has no world for that day")
	}
	if err != nil {
		return d, err
	}
	return d, d.Unmarshal(data)
}

func (k Keeper) save(ctx context.Context, d *Day) error {
	data, err := d.Marshal()
	if err != nil {
		return err
	}
	return k.store.OpenKVStore(ctx).Set(binary.BigEndian.AppendUint32(dayPrefix[:1:1], d.Number), data)
}

// BeginBlock does something in the first block of a day only: it ends the world before and draws a new one.
func (k Keeper) BeginBlock(ctx context.Context) error {
	now := sdk.UnwrapSDKContext(ctx)
	today := uint32(now.BlockTime().Unix() / daySeconds)
	newest, err := k.number(ctx, newestKey)
	if err != nil || today <= newest {
		return err
	}
	kv := k.store.OpenKVStore(ctx)
	number := binary.BigEndian.AppendUint32(nil, today)
	if newest > 0 {
		before, err := k.day(ctx, newest)
		if err != nil {
			return err
		}
		before.finish()
		if err := k.save(ctx, &before); err != nil {
			return err
		}
	} else if err := kv.Set(firstKey, number); err != nil {
		return err
	}
	// Nobody can know the block's hash the day before.
	seed := sha256.Sum256(fmt.Appendf(nil, "pip-day/1\n%s\n%d\n%x\n%x", now.ChainID(), today, now.HeaderHash(), now.BlockHeader().AppHash))
	if err := k.save(ctx, &Day{Number: today, Seed: seed[:], Height: now.BlockHeight()}); err != nil {
		return err
	}
	now.EventManager().EmitEvent(sdk.NewEvent("world_of_the_day", sdk.NewAttribute("day", fmt.Sprint(today))))
	return kv.Set(newestKey, number)
}

type server struct{ Keeper }

func (s server) Day(ctx context.Context, q *QueryDayRequest) (*QueryDayResponse, error) {
	if q == nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("an empty question")
	}
	first, err := s.number(ctx, firstKey)
	if err != nil {
		return nil, err
	}
	newest, err := s.number(ctx, newestKey)
	if err != nil {
		return nil, err
	}
	number := q.Number
	if number == 0 {
		number = newest
	}
	d, err := s.day(ctx, number)
	if err != nil {
		return nil, err
	}
	return &QueryDayResponse{Day: &d, First: first, Newest: newest}, nil
}
