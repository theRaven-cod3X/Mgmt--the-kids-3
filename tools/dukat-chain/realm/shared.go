package realm

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"slices"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// The shared planets are those that all validators grow, one after the other (../mining/planet.go). A finished board is
// even: no coasts, and far more animals than anybody could meet. So the board gives the planet its seed, and the ground
// follows from that as on every other planet. And the board says which animals live where. Of each land's animals only
// some stay.

const (
	// seedsEach is how many seeds a block looks at. One takes about 5 ms, and about every 500th gives a planet with enough
	// continents. So the land is there a few minutes after the board, and no block waits for it.
	seedsEach = 40

	// A land keeps fewest to most of its animals, 40 on average, as many as live on a land of another planet.
	fewestAnimals, mostAnimals = 28, 52
)

var (
	seekKey      = []byte{0x0c} // how many seeds have been looked at
	sharedPrefix = []byte{0x0d} // a shared planet's number among all planets, by which board it was. The prefix itself counts them
)

// SharedSeed is a seed that the validators' board gives.
func SharedSeed(chain, board string, nonce uint64) string {
	sum := sha256.Sum256(fmt.Appendf(nil, "pip-shared-planet/1\n%s\n%s\n%d", chain, board, nonce))
	return hex.EncodeToString(sum[:])
}

// SharedPlanets are the numbers of the shared planets that have their land, the oldest first.
func (k Keeper) SharedPlanets(ctx context.Context) (ids []uint32, err error) {
	it, err := k.store.OpenKVStore(ctx).Iterator(numbered(sharedPrefix, 1), storetypes.PrefixEndBytes(sharedPrefix))
	if err != nil {
		return nil, err
	}
	defer it.Close()
	for ; it.Valid(); it.Next() {
		ids = append(ids, binary.BigEndian.Uint32(it.Value()))
	}
	return ids, nil
}

// drawShared looks for a seed that gives the next finished board a good planet, a few in each block, and opens it.
func (k Keeper) drawShared(ctx context.Context) error {
	kv, now := k.store.OpenKVStore(ctx), sdk.UnwrapSDKContext(ctx)
	next := uint32(1)
	if data, err := kv.Get(sharedPrefix); err != nil {
		return err
	} else if data != nil {
		next = binary.BigEndian.Uint32(data) + 1
	}
	board, ready, err := k.games.SharedBoard(ctx, next)
	if err != nil || !ready {
		return err
	}
	var nonce uint64
	if data, err := kv.Get(seekKey); err != nil {
		return err
	} else if data != nil {
		nonce = binary.BigEndian.Uint64(data)
	}
	for end := nonce + seedsEach; nonce < end; nonce++ {
		if seed := SharedSeed(now.ChainID(), board, nonce); Good(seed) {
			id, err := k.upNext(ctx, planetPrefix)
			if err != nil {
				return err
			}
			if err := kv.Set(numbered(sharedPrefix, next), binary.BigEndian.AppendUint32(nil, id)); err != nil {
				return err
			}
			if err := kv.Set(sharedPrefix, binary.BigEndian.AppendUint32(nil, next)); err != nil {
				return err
			}
			if err := kv.Delete(seekKey); err != nil {
				return err
			}
			now.EventManager().EmitEvent(sdk.NewEvent("planet_drawn", sdk.NewAttribute("planet", fmt.Sprint(id)), sdk.NewAttribute("seed", seed), sdk.NewAttribute("board", board)))
			return k.save(ctx, numbered(planetPrefix, id), &Planet{Id: id, Seed: seed, Nonce: nonce, Height: now.BlockHeight(), Born: now.BlockTime().Unix(), Board: board, Shared: next})
		}
	}
	return kv.Set(seekKey, binary.BigEndian.AppendUint64(nil, nonce))
}

// Herds gives the board that a whole planet grew from, land by land, packed as Grown.Board.
type Herds interface {
	Piece(x, y int) []byte
}

// herds reads them from the chain. Whoever is on a trip there has no use for half of a planet, so an error ends it.
type herds struct {
	ctx   context.Context
	games Games
	from  Planet
}

func (h herds) Piece(x, y int) []byte {
	var piece []byte
	var err error
	if h.from.Shared > 0 {
		piece, err = h.games.SharedPiece(h.ctx, h.from.Shared, x, y)
	} else {
		piece, err = h.games.WholePiece(h.ctx, h.from.World, x, y)
	}
	if err != nil {
		panic(sdkerrors.ErrLogic.Wrapf("the board of a planet: %s", err))
	}
	return piece
}

// herd makes habitats of a land's piece of the board, and keeps some of them. Which ones follows from the seed and never
// changes: their places in the list are part of the animals' IDs. The limit for a land cuts nothing off.
func (l *Land) herd(seed string, piece []byte) {
	all := (&Grown{Board: piece}).field().habitats()
	dice := chance(chanceOf(seed, "herd").at(l.X, l.Y))
	keep := min(len(all), fewestAnimals+dice.next(mostAnimals-fewestAnimals+1))
	places := make([]int, len(all))
	for i := range places {
		places[i] = i
	}
	for i := range keep {
		j := i + dice.next(len(places)-i)
		places[i], places[j] = places[j], places[i]
	}
	places = places[:keep]
	slices.Sort(places)
	for _, at := range places {
		l.Habitats = append(l.Habitats, all[at])
	}
	l.drown()
}
