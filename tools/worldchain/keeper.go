package worldchain

import (
	"context"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"

	"cosmossdk.io/core/header"
	"cosmossdk.io/core/store"
)

const MaxHeightWork uint64 = 100_000_000

// CacheContext must create a child of the SDK transaction context and a write
// function for that child only. The runtime supplies this adapter at wiring.
type CacheContext func(context.Context) (context.Context, func())

// Keeper receives only its own module store, consensus heights and transaction caches.
type Keeper struct {
	stores  store.KVStoreService
	headers header.Service
	cache   CacheContext
}

func NewKeeper(stores store.KVStoreService, headers header.Service, cache CacheContext) Keeper {
	if stores == nil || headers == nil || cache == nil {
		panic("worldchain requires a store, header service and cache context")
	}
	return Keeper{stores, headers, cache}
}

// Key 0 holds the last accepted height and its cumulative work. Prefix 1
// holds the immutable application records indexed by lowercase ASCII ID.
func worldKey(id string) []byte { return []byte("\x01" + id) }

func (k Keeper) Get(ctx context.Context, id string) (Block, bool, error) {
	if !validID(id) {
		return Block{}, false, errors.New("invalid world ID")
	}
	data, err := k.stores.OpenKVStore(ctx).Get(worldKey(id))
	if err != nil || data == nil {
		return Block{}, false, err
	}
	var b Block
	if json.Unmarshal(data, &b) != nil || b.ID != id || b.validate() != nil {
		return Block{}, false, errors.New("inconsistent stored world")
	}
	return b, true, nil
}

func usedWork(kv store.KVStore, height int64) (uint64, error) {
	state, err := kv.Get([]byte{0})
	if err != nil || state == nil {
		return 0, err
	}
	if len(state) != 16 {
		return 0, errors.New("malformed height work")
	}
	prev, work := binary.BigEndian.Uint64(state[:8]), binary.BigEndian.Uint64(state[8:])
	if prev == 0 || prev > uint64(height) || work > MaxHeightWork {
		return 0, errors.New("invalid height or work")
	}
	if prev < uint64(height) {
		return 0, nil
	}
	return work, nil
}

// Apply replays an ordered batch against authenticated module state, including
// earlier worlds in this same batch. A failure leaves the outer cache unchanged.
// The returned work covers this batch only, not the whole height.
func (k Keeper) Apply(ctx context.Context, batch []Block) (uint64, error) {
	height := k.headers.GetHeaderInfo(ctx).Height
	if height <= 0 || len(batch) == 0 {
		return 0, errors.New("expected a positive height and at least one world")
	}
	cached, write := k.cache(ctx)
	kv := k.stores.OpenKVStore(cached)
	used, err := usedWork(kv, height)
	if err != nil {
		return 0, err
	}
	// Reject oversized batches before running a single generation.
	total := used
	for _, b := range batch {
		work, err := ReplayWork(b.Level)
		if err != nil {
			return 0, err
		}
		if work > MaxHeightWork-total {
			return 0, errors.New("height work limit exceeded")
		}
		total += work
	}
	for i, b := range batch {
		if err := k.append(cached, kv, b); err != nil {
			return 0, fmt.Errorf("world %d: %w", i, err)
		}
	}
	state := binary.BigEndian.AppendUint64(nil, uint64(height))
	state = binary.BigEndian.AppendUint64(state, total)
	if err := kv.Set([]byte{0}, state); err != nil {
		return 0, err
	}
	write()
	return total - used, nil
}

func (k Keeper) append(ctx context.Context, kv store.KVStore, b Block) error {
	if err := b.validate(); err != nil {
		return err
	}
	exists, err := kv.Has(worldKey(b.ID))
	if err != nil {
		return err
	}
	if exists {
		return errors.New("duplicate world")
	}
	var parentEnd string
	if b.Level > 0 {
		parent, found, err := k.Get(ctx, b.Parent)
		if err != nil {
			return err
		}
		if !found || parent.Level+1 != b.Level {
			return errors.New("missing or inconsistent parent")
		}
		parentEnd = parent.End
	}
	generations, ending, end := replay(b, parentEnd)
	if generations != b.Generations || ending != b.Ending || end != b.End {
		return errors.New("world replay mismatch")
	}
	data, err := json.Marshal(b)
	if err != nil {
		return err
	}
	return kv.Set(worldKey(b.ID), data)
}

// All returns every world, parents before their children, always in the same order.
func (k Keeper) All(ctx context.Context) ([]Block, error) {
	it, err := k.stores.OpenKVStore(ctx).Iterator([]byte{1}, []byte{2})
	if err != nil {
		return nil, err
	}
	defer it.Close()
	var all []Block
	for ; it.Valid(); it.Next() {
		var b Block
		if json.Unmarshal(it.Value(), &b) != nil || b.validate() != nil || string(it.Key()) != string(worldKey(b.ID)) {
			return nil, errors.New("inconsistent stored world")
		}
		all = append(all, b)
	}
	slices.SortFunc(all, func(a, b Block) int {
		if a.Level != b.Level {
			return a.Level - b.Level
		}
		return strings.Compare(a.ID, b.ID)
	})
	return all, it.Error()
}

// Restore records the worlds of an earlier chain before the first block. Each one is replayed again, without the
// limit a block has.
func (k Keeper) Restore(ctx context.Context, all []Block) error {
	kv := k.stores.OpenKVStore(ctx)
	for i, b := range all {
		if err := k.append(ctx, kv, b); err != nil {
			return fmt.Errorf("world %d: %w", i, err)
		}
	}
	return nil
}
