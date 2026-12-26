package mining

import (
	"context"
	"errors"

	"cosmossdk.io/math"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// Carrier is the part of the chain that lets worlds carry payments (../envelope). It hears what happens to them.
type Carrier interface {
	// Checked tells it that every validator has played so many more generations of a world.
	Checked(ctx context.Context, w World, generations uint64) error
	// Given comes just before a world gets another owner.
	Given(ctx context.Context, w World) error
	// Help puts coins for a round into this module's account, and says how many of the fee's they are.
	Help(ctx context.Context, w World, fee math.Int) (math.Int, error)
	// Opened comes after a round began, and after the lanterns of a wide board were played.
	Opened(ctx context.Context, w World) error
	// Closed comes after a round ended without an answer. Both amounts are still in this module's account, for the
	// carrier to take back: the first if it paid for the round, the second if it helped.
	Closed(ctx context.Context, w World, own, helped math.Int) error
}

// nobody is a chain without payments in worlds.
type nobody struct{}

func (nobody) Checked(context.Context, World, uint64) error { return nil }
func (nobody) Given(context.Context, World) error           { return nil }
func (nobody) Opened(context.Context, World) error          { return nil }
func (nobody) Help(context.Context, World, math.Int) (math.Int, error) {
	return math.ZeroInt(), nil
}
func (nobody) Closed(context.Context, World, math.Int, math.Int) error { return nil }

func (k Keeper) WithCarrier(c Carrier) Keeper {
	k.carrier = c
	return k
}

// parts splits a round's fee into what its payer gave and what came out of Pip's purse.
func (r Round) parts() (own, helped math.Int, err error) {
	fee, ok := math.NewIntFromString(r.Fee)
	if !ok {
		return own, helped, sdkerrors.ErrLogic.Wrap("fee")
	}
	helped = math.ZeroInt()
	if r.Helped != "" {
		if helped, ok = math.NewIntFromString(r.Helped); !ok {
			return own, helped, sdkerrors.ErrLogic.Wrap("helped")
		}
	}
	return fee.Sub(helped), helped, nil
}

// Find reads one world.
func (k Keeper) Find(ctx context.Context, id string) (World, error) { return k.world(ctx, id) }

// Next is what growing a world takes now, and what it costs. It says false if this world cannot grow.
func (k Keeper) Next(ctx context.Context, w World) (Round, math.Int, bool, error) {
	rules, err := k.rules(ctx)
	if err != nil {
		return Round{}, math.Int{}, false, err
	}
	round, err := NextRound(w, rules)
	if errors.Is(err, sdkerrors.ErrInvalidRequest) {
		return Round{}, math.ZeroInt(), false, nil
	}
	if err != nil {
		return Round{}, math.Int{}, false, err
	}
	fee, _, err := round.parts()
	return round, fee, true, err
}

// OpenFor asks for a bigger board in the owner's name. The caller has put the fee into this module's account already,
// and payer is its own account.
func (k Keeper) OpenFor(ctx context.Context, id string, payer sdk.AccAddress, helped math.Int) error {
	w, err := k.world(ctx, id)
	if err != nil {
		return err
	}
	if w.Round != nil || w.Generations == 0 {
		return sdkerrors.ErrInvalidRequest.Wrap("this world cannot open a round now")
	}
	round, _, can, err := k.Next(ctx, w)
	if err != nil {
		return err
	}
	if !can {
		return sdkerrors.ErrInvalidRequest.Wrap("this world cannot grow")
	}
	round.Payer, round.Helped = payer.String(), helped.String()
	if err := k.chanceFor(ctx, id, &round); err != nil {
		return err
	}
	w.Round = &round
	sdk.UnwrapSDKContext(ctx).EventManager().EmitEvent(sdk.NewEvent("world_opened", sdk.NewAttribute("world", id), sdk.NewAttribute("fee", round.Fee)))
	return k.save(ctx, key(worldPrefix, id), &w)
}

// Size counts how often a board has become wider: 0 for 32 by 32, 1 for 64 by 64, and so on. It ends with the widest one.
func Size(revision uint32) uint32 { return min(revision, topRevision) }

// WalkWork is what Walk costs every validator, in cells, for a board of this size.
func WalkWork(size uint32, generations uint64) uint64 {
	n := uint64(max(Side(size), 64))
	return (generations + checkSides*n) * n * n
}

// Walk moves a world on by so many generations if something new still happens on its board after them. If not, the
// world has settled: it stays where it is, and Walk says false. While somebody is asked to solve a board it stands still.
func (k Keeper) Walk(ctx context.Context, id string, generations uint64) (alive bool, err error) {
	w, err := k.world(ctx, id)
	if err != nil {
		return false, err
	}
	if w.Round != nil {
		return false, sdkerrors.ErrInvalidRequest.Wrap("this world stands still while its round is open")
	}
	if _, due := w.RoundDue(); due {
		return false, sdkerrors.ErrInvalidRequest.Wrap("this world stands still until its lanterns are played")
	}
	if w.Side > 0 {
		return false, nil // a wide board moves only when it grows (wide.go)
	}
	kv := k.store.OpenKVStore(ctx)
	packed, err := kv.Get(key(boardPrefix, id))
	if err != nil {
		return false, err
	}
	n := Side(w.Revision)
	if len(packed) != n*n/8 {
		return false, sdkerrors.ErrLogic.Wrap("this world has no board")
	}
	r := newRun(unpack(n, packed))
	for range generations {
		r.step()
	}
	end := r.now.packed(n)
	if !r.developing() {
		return false, nil
	}
	if w.tinted() {
		sides, err := k.colours(ctx, id, packed)
		if err == nil {
			err = k.keepColours(ctx, id, walkColored(n, sides, generations))
		}
		if err != nil {
			return false, err
		}
	} else if err := kv.Set(key(boardPrefix, id), end); err != nil {
		return false, err
	}
	w.Walked += generations
	return true, k.save(ctx, key(worldPrefix, id), &w)
}

// unpack lays a packed board out to be played. One of 32 by 32 is laid out four times, side by side: a board without
// edges goes on in every copy just as it would alone.
func unpack(n int, packed []byte) *board {
	b := newBoard(max(n, 64))
	for y := range b.n {
		for x := range b.n {
			if i := y%n*n + x%n; packed[i/8]>>(i%8)&1 == 1 {
				b.set(x, y)
			}
		}
	}
	return b
}

// packed is the reverse of unpack.
func (b *board) packed(n int) []byte {
	if n == b.n {
		return b.bytes()
	}
	out := make([]byte, n*n/8)
	for i := range n * n {
		if b.cells[i/n*b.w+i%n/64]>>(i%n%64)&1 == 1 {
			out[i/8] |= 1 << (i % 8)
		}
	}
	return out
}
