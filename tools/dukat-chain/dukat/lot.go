package dukat

import (
	"context"
	"encoding/hex"

	sdk "github.com/cosmos/cosmos-sdk/types"
)

// The lot is the public randomness that juries are drawn with (the Charter, Parts V and VIII). Whoever makes a
// block can try many versions of it until its hash suits them, so a whole hash is easy to steer. That is why every
// block gives one bit only: the last bit of its hash. The blocks of the chain fall into rounds of 64, one round after
// the other, and the 64 bits of a round are its lot.
//
// What is left to steer: the maker of a round's last block knows the other 63 bits and may choose between two lots.
// Validators who work together and make the last n blocks choose between 2^n. A workshop with one validator makes every
// block, so there the lot is practice and no protection.
//
// Every block's hash is public, so anyone can count the bits again.

// lotBlocks is how many blocks, and bits, a lot has.
const lotBlocks = 64

func lotKey(round uint64) []byte {
	return append([]byte{lotPrefix[0]}, sdk.Uint64ToBigEndian(round)...)
}

// noteLot adds this block's bit to its round.
func (k Keeper) noteLot(ctx context.Context) error {
	c := sdk.UnwrapSDKContext(ctx)
	hash := c.HeaderHash()
	if c.BlockHeight() < 1 || len(hash) == 0 {
		return nil
	}
	n := uint64(c.BlockHeight() - 1)
	round, place := n/lotBlocks, n%lotBlocks
	kv := k.store.OpenKVStore(ctx)
	bits, err := kv.Get(lotKey(round))
	if err != nil {
		return err
	}
	if bits == nil {
		bits = make([]byte, lotBlocks/8)
	}
	bits[place/8] |= (hash[len(hash)-1] & 1) << (7 - place%8)
	return kv.Set(lotKey(round), bits)
}

// Lot is one round.
type Lot struct {
	First uint64  `json:"first"`
	Last  uint64  `json:"last"`
	Seed  *string `json:"seed"` // in hex, once the last block is there
}

// LotAfter is the first round whose blocks all come after this height.
func (k Keeper) LotAfter(ctx context.Context, height uint64) (Lot, error) {
	round := height / lotBlocks
	if height%lotBlocks != 0 {
		round++
	}
	lot := Lot{First: round*lotBlocks + 1, Last: (round + 1) * lotBlocks}
	if sdk.UnwrapSDKContext(ctx).BlockHeight() < int64(lot.Last) {
		return lot, nil
	}
	bits, err := k.store.OpenKVStore(ctx).Get(lotKey(round))
	if err != nil || bits == nil {
		return lot, err
	}
	seed := hex.EncodeToString(bits)
	lot.Seed = &seed
	return lot, nil
}

// HasWorld tells whether the chain has replayed and kept this world.
func (k Keeper) HasWorld(ctx context.Context, id string) (bool, error) {
	_, found, err := k.worlds.Get(ctx, id)
	return found, err
}
