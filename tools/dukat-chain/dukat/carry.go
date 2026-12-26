package dukat

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/worldchain"
)

// HasWorld tells the juries whether this chain recorded a world.
func (k Keeper) HasWorld(ctx context.Context, id string) (bool, error) {
	_, found, err := k.worlds.Get(ctx, id)
	return found, err
}

// Carry reads what moves from this chain to a new one: every world with its whole history, and every licence,
// with what each operator did. The members and their
// rules are in contracts, which ../app reads. Coins, stake and open tasks stay behind.
func (k Keeper) Carry(ctx context.Context) (g GenesisState, err error) {
	if g.Licences, err = k.licences(ctx); err != nil {
		return g, err
	}
	if g.Took, err = k.allTook(ctx); err != nil {
		return g, err
	}
	worlds, err := k.worlds.All(ctx)
	if err != nil {
		return g, err
	}
	for _, w := range worlds {
		data, err := json.Marshal(w)
		if err != nil {
			return g, err
		}
		g.Worlds = append(g.Worlds, string(data))
	}
	return g, nil
}

// recordAll replays worlds from a genesis. A false one stops the chain before its first block.
func (k Keeper) recordAll(ctx context.Context, worlds []string) error {
	all := make([]worldchain.Block, len(worlds))
	for i, text := range worlds {
		if err := json.Unmarshal([]byte(text), &all[i]); err != nil {
			return fmt.Errorf("world %d: %w", i, err)
		}
	}
	return k.worlds.Restore(ctx, all)
}
