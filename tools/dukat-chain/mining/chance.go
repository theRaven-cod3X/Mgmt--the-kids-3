package mining

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"fmt"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
)

// Chance comes out of a transaction and the block after the one that holds it. The transaction alone would not do: its
// sender could sign it again and again until the hash suits them. The hash of its own block would not do either: a sender
// who does not like the roll could let the transaction fail, for example for want of gas, and nothing would have
// happened. So the transaction is written down first, and its chance is rolled when the next block begins. Whoever
// proposes that block has some choice in it, which is fine for points and would not be for coins.

var (
	waitsPrefix  = []byte{0x20} // what waits for its chance in the next block, and the hash of its transaction
	chancePrefix = []byte{0x21} // the chance a world had for its last growth
)

// What can wait for chance. The letter stands in front of the player, the world or the number.
const (
	gameWaits   = 'g' // a lantern game: its world, or an answer of Pip and Beep
	growthWaits = 'w' // the bigger board of a world
	landWaits   = 'l' // the place of a new continent
)

func (k Keeper) wait(ctx context.Context, what byte, id []byte) error {
	tx := sha256.Sum256(sdk.UnwrapSDKContext(ctx).TxBytes())
	return k.store.OpenKVStore(ctx).Set(append(append(append([]byte{}, waitsPrefix...), what), id...), tx[:])
}

// rollChance gives everything that waits its chance.
func (k Keeper) rollChance(ctx context.Context) error {
	kv, now := k.store.OpenKVStore(ctx), sdk.UnwrapSDKContext(ctx)
	it, err := kv.Iterator(waitsPrefix, storetypes.PrefixEndBytes(waitsPrefix))
	if err != nil {
		return err
	}
	type waiting struct{ at, tx []byte }
	var all []waiting
	for ; it.Valid(); it.Next() {
		all = append(all, waiting{append([]byte{}, it.Key()...), append([]byte{}, it.Value()...)})
	}
	if err := it.Close(); err != nil {
		return err
	}
	for _, w := range all {
		if err := kv.Delete(w.at); err != nil {
			return err
		}
		what, id := w.at[len(waitsPrefix)], w.at[len(waitsPrefix)+1:]
		sum := sha256.Sum256(fmt.Appendf(nil, "pip-chance/2\n%s\n%x\n%x\n%x", now.ChainID(), w.at[len(waitsPrefix):], w.tx, now.HeaderHash()))
		chance := sum[:16]
		switch what {
		case gameWaits:
			err = k.gameRolled(ctx, id, chance)
		case growthWaits:
			err = k.growthRolled(ctx, string(id), chance)
		case landWaits:
			err = k.landRolled(ctx, binary.BigEndian.Uint32(id), chance)
		}
		if err != nil {
			return err
		}
	}
	return nil
}

// chanceFor gives a round its chance. A world keeps the one it had when its owner closes the round and asks again, so
// asking again does not bring a better one. Without any yet, the next block rolls it.
func (k Keeper) chanceFor(ctx context.Context, id string, round *Round) error {
	had, err := k.store.OpenKVStore(ctx).Get(key(chancePrefix, id))
	if err != nil {
		return err
	}
	if len(had) > 4 && binary.BigEndian.Uint32(had) == round.Revision {
		round.Chance = had[4:]
		return nil
	}
	return k.wait(ctx, growthWaits, []byte(id))
}

func (k Keeper) growthRolled(ctx context.Context, id string, chance []byte) error {
	w, err := k.world(ctx, id)
	if err != nil || w.Round == nil {
		return err
	}
	if err := k.store.OpenKVStore(ctx).Set(key(chancePrefix, id), append(binary.BigEndian.AppendUint32(nil, w.Round.Revision), chance...)); err != nil {
		return err
	}
	w.Round.Chance = chance
	return k.save(ctx, key(worldPrefix, id), &w)
}
