package dukat

import (
	"context"
	"encoding/binary"
	"encoding/json"
	"errors"
	"slices"
	"strings"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/worldchain"
)

// The record of who brought and grew which world, and when. The Games of Life, a member's year of sleep and the watch
// of a validator are decided from it (../../../contracts/dao-civic, dao-members). It starts anew with every chain.

// Game is one world as the contracts see it.
type Game struct {
	By    string `json:"by"`
	At    int64  `json:"at"`
	Level int    `json:"level"`
	// Root is the world this one goes back to, itself if it is the first.
	Root        string `json:"root"`
	Generations uint64 `json:"generations"`
	Cells       int    `json:"cells"`
	// Settled worlds came to rest, went round in a circle or died.
	Settled bool `json:"settled"`
}

// Growers are those who moved one world on in some time, and by how many generations together.
type Growers struct {
	Members     []string `json:"members"`
	Generations uint64   `json:"generations"`
	Last        int64    `json:"last"`
}

func gameKey(id string) []byte { return append([]byte{gamePrefix[0]}, id...) }

func (k Keeper) game(ctx context.Context, id string) (*Game, error) {
	data, err := k.store.OpenKVStore(ctx).Get(gameKey(id))
	if err != nil || data == nil {
		return nil, err
	}
	var g Game
	return &g, json.Unmarshal(data, &g)
}

func (k Keeper) saveGame(ctx context.Context, id string, g Game) error {
	data, err := json.Marshal(g)
	if err != nil {
		return err
	}
	if err := k.store.OpenKVStore(ctx).Set(gameKey(id), data); err != nil {
		return err
	}
	return k.Grew(ctx, g.Root, g.By, g.Generations)
}

func (k Keeper) noteGame(ctx context.Context, by string, b worldchain.Block) error {
	g := Game{By: by, At: sdk.UnwrapSDKContext(ctx).BlockTime().Unix(), Level: b.Level, Root: b.ID, Generations: uint64(b.Generations),
		Cells: strings.Count(b.Small+b.Big, "1"), Settled: b.Ending != "restless"}
	if b.Level > 0 {
		g.Root = b.Parent
		if parent, err := k.game(ctx, b.Parent); err != nil {
			return err
		} else if parent != nil {
			g.Root = parent.Root
		}
	}
	return k.saveGame(ctx, b.ID, g)
}

// Began notes a game against Pip. Its world is no classic game, and can only be grown.
func (k Keeper) Began(ctx context.Context, world, who string) error {
	return k.saveGame(ctx, world, Game{By: who, At: sdk.UnwrapSDKContext(ctx).BlockTime().Unix(), Root: world})
}

// Grew notes that somebody moved a world on by so many generations.
func (k Keeper) Grew(ctx context.Context, root, who string, generations uint64) error {
	address, err := sdk.AccAddressFromBech32(who)
	if err != nil {
		return err
	}
	kv, now := k.store.OpenKVStore(ctx), sdk.Uint64ToBigEndian(uint64(sdk.UnwrapSDKContext(ctx).BlockTime().Unix()))
	if err := kv.Set(append([]byte{playedPrefix[0]}, address...), now); err != nil {
		return err
	}
	at := append(growKey(root, now), address...)
	// Two steps of one player in the same block count together.
	if before, err := kv.Get(at); err != nil {
		return err
	} else if before != nil {
		generations += binary.BigEndian.Uint64(before)
	}
	return kv.Set(at, sdk.Uint64ToBigEndian(generations))
}

func growKey(root string, at []byte) []byte {
	return append(append([]byte{growPrefix[0]}, root...), at...)
}

func (k Keeper) growers(ctx context.Context, root string, from, to uint64) (g Growers, err error) {
	g.Members = []string{}
	if len(root) != 64 || from >= to {
		return g, nil
	}
	it, err := k.store.OpenKVStore(ctx).Iterator(growKey(root, sdk.Uint64ToBigEndian(from)), growKey(root, sdk.Uint64ToBigEndian(to)))
	if err != nil {
		return g, err
	}
	defer it.Close()
	for ; it.Valid(); it.Next() {
		rest := it.Key()[1+len(root):]
		g.Last = int64(binary.BigEndian.Uint64(rest[:8]))
		g.Generations += binary.BigEndian.Uint64(it.Value())
		if who := sdk.AccAddress(rest[8:]).String(); !slices.Contains(g.Members, who) {
			g.Members = append(g.Members, who)
		}
	}
	slices.Sort(g.Members)
	return g, nil
}

// MayPlay refuses the game's writes while the Senate or the Assembly has paused them. Leaving a world, closing a round
// and taking coins back go on.
func (k Keeper) MayPlay(ctx context.Context) error {
	if k.assembly.Paused == nil {
		return nil
	}
	paused, err := k.assembly.Paused(ctx)
	if err == nil && paused {
		err = sdkerrors.ErrUnauthorized.Wrap("the game's writes are paused for now, to stop an attack or a serious bug")
	}
	return err
}

// keeps tells whether an account runs a validator.
func (k Keeper) keeps(ctx context.Context, who sdk.AccAddress) (bool, error) {
	v, err := k.staking.GetValidator(ctx, sdk.ValAddress(who))
	if errors.Is(err, stakingtypes.ErrNoValidatorFound) {
		return false, nil
	}
	return err == nil && (!v.Jailed || v.IsBonded()), err
}

// Answer is what a contract hears when it asks about the chain's record: chain::Question in contracts/dao-common.
func (k Keeper) Answer(ctx context.Context, question []byte) (answer []byte, known bool, err error) {
	var q struct {
		World, Game, Played, Keeps, Licence *string
		Growers                             *struct {
			World    string
			From, To uint64
		}
	}
	if json.Unmarshal(question, &q) != nil {
		return nil, false, nil
	}
	reply := func(v any, err error) ([]byte, bool, error) {
		if err != nil {
			return nil, true, err
		}
		data, err := json.Marshal(v)
		return data, true, err
	}
	account := func(text string, ask func(sdk.AccAddress) (any, error)) ([]byte, bool, error) {
		who, err := sdk.AccAddressFromBech32(text)
		if err != nil {
			return nil, true, err
		}
		return reply(ask(who))
	}
	switch {
	case q.World != nil:
		return reply(k.HasWorld(ctx, *q.World))
	case q.Game != nil:
		return reply(k.game(ctx, *q.Game))
	case q.Growers != nil:
		return reply(k.growers(ctx, q.Growers.World, q.Growers.From, q.Growers.To))
	case q.Played != nil:
		return account(*q.Played, func(who sdk.AccAddress) (any, error) {
			data, err := k.store.OpenKVStore(ctx).Get(append([]byte{playedPrefix[0]}, who...))
			if err != nil || data == nil {
				return 0, err
			}
			return binary.BigEndian.Uint64(data), nil
		})
	case q.Keeps != nil:
		return account(*q.Keeps, func(who sdk.AccAddress) (any, error) { return k.keeps(ctx, who) })
	case q.Licence != nil:
		return account(*q.Licence, func(who sdk.AccAddress) (any, error) {
			l, found, err := k.licence(ctx, sdk.ValAddress(who))
			if err != nil || !found {
				return nil, err
			}
			return map[string]any{"until": l.Until, "revoked": l.Revoked, "lied": l.Lied}, nil
		})
	}
	return nil, false, nil
}

// ---------- Democracy is free (the Charter, Part I) ----------

// freeADay is how many transactions the treasury pays for one member in a day. Nobody votes this often.
const freeADay = 100

// CountFree notes that the treasury pays one more transaction of a member, and refuses the ones over the limit.
func (k Keeper) CountFree(ctx context.Context, who sdk.AccAddress) error {
	kv, key := k.store.OpenKVStore(ctx), append([]byte{freePrefix[0]}, who...)
	today := uint64(sdk.UnwrapSDKContext(ctx).BlockTime().Unix() / 86_400)
	data, err := kv.Get(key)
	if err != nil {
		return err
	}
	n := uint64(0)
	if len(data) == 16 && binary.BigEndian.Uint64(data) == today {
		n = binary.BigEndian.Uint64(data[8:])
	}
	if n >= freeADay {
		return sdkerrors.ErrInsufficientFee.Wrapf("the treasury pays %d of your transactions a day", freeADay)
	}
	return kv.Set(key, binary.BigEndian.AppendUint64(binary.BigEndian.AppendUint64(nil, today), n+1))
}
