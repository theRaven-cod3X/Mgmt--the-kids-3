package mining

import (
	"bytes"
	"context"
	"encoding/binary"
	"time"

	"cosmossdk.io/math"
	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// How a solver stands with the chain (the owner's choices of 26 December 2026). No validator decides any of it alone:
// the pause follows from answers that every validator replayed, and only the Assembly bans an address for good.
const (
	// falseAnswers in falseDays put a solver to rest for pauseDays.
	falseAnswers = 3
	falseDays    = 30 * 24 * time.Hour
	pauseDays    = 30 * 24 * time.Hour
	// LeaveWait is how long a stake waits after its player has left a world.
	LeaveWait = 7 * 24 * time.Hour
)

var (
	falsePrefix = []byte{0x14} // by solver: the moments of its false answers, eight bytes each
	pausePrefix = []byte{0x15} // by solver: until when it rests
	banPrefix   = []byte{0x16} // by solver, while the Assembly's ban holds
	leavePrefix = []byte{0x17} // by the moment a stake is free, then the world and the player
)

func at(prefix []byte, who sdk.AccAddress) []byte { return append(bytes.Clone(prefix), who...) }

func (k Keeper) falseTimes(ctx context.Context, solver sdk.AccAddress) ([]int64, error) {
	data, err := k.store.OpenKVStore(ctx).Get(at(falsePrefix, solver))
	if err != nil {
		return nil, err
	}
	since := sdk.UnwrapSDKContext(ctx).BlockTime().Add(-falseDays).Unix()
	var times []int64
	for ; len(data) >= 8; data = data[8:] {
		if t := int64(binary.BigEndian.Uint64(data)); t > since {
			times = append(times, t)
		}
	}
	return times, nil
}

func (k Keeper) pausedUntil(ctx context.Context, solver sdk.AccAddress) (int64, error) {
	data, err := k.store.OpenKVStore(ctx).Get(at(pausePrefix, solver))
	if err != nil || len(data) != 8 {
		return 0, err
	}
	until := int64(binary.BigEndian.Uint64(data))
	if until <= sdk.UnwrapSDKContext(ctx).BlockTime().Unix() {
		return 0, nil
	}
	return until, nil
}

// maySolve refuses a solver that rests or that the Assembly has banned.
func (k Keeper) maySolve(ctx context.Context, solver sdk.AccAddress) error {
	if banned, err := k.store.OpenKVStore(ctx).Has(at(banPrefix, solver)); err != nil {
		return err
	} else if banned {
		return sdkerrors.ErrUnauthorized.Wrap("the Assembly has banned this address from solving")
	}
	until, err := k.pausedUntil(ctx, solver)
	if err != nil {
		return err
	}
	if until > 0 {
		return sdkerrors.ErrUnauthorized.Wrapf("after %d false answers this solver rests until %s", falseAnswers, time.Unix(until, 0).UTC().Format(time.RFC3339))
	}
	return nil
}

// noteFalse counts a false answer. The third within falseDays begins a pause, and the count starts again.
func (k Keeper) noteFalse(ctx context.Context, solver sdk.AccAddress) error {
	times, err := k.falseTimes(ctx, solver)
	if err != nil {
		return err
	}
	now, kv := sdk.UnwrapSDKContext(ctx), k.store.OpenKVStore(ctx)
	times = append(times, now.BlockTime().Unix())
	if len(times) >= falseAnswers {
		until := now.BlockTime().Add(pauseDays).Unix()
		now.EventManager().EmitEvent(sdk.NewEvent("solver_paused", sdk.NewAttribute("solver", solver.String()), sdk.NewAttribute("until", time.Unix(until, 0).UTC().Format(time.RFC3339))))
		if err := kv.Set(at(pausePrefix, solver), binary.BigEndian.AppendUint64(nil, uint64(until))); err != nil {
			return err
		}
		return kv.Delete(at(falsePrefix, solver))
	}
	var data []byte
	for _, t := range times {
		data = binary.BigEndian.AppendUint64(data, uint64(t))
	}
	return kv.Set(at(falsePrefix, solver), data)
}

func (s server) BanSolver(ctx context.Context, msg *MsgBanSolver) (*MsgBanSolverResponse, error) {
	if msg.Authority != s.authority {
		return nil, sdkerrors.ErrUnauthorized.Wrap("only the Assembly decides this, by vote")
	}
	solver, err := address("solver", msg.Solver)
	if err != nil {
		return nil, err
	}
	kv := s.store.OpenKVStore(ctx)
	sdk.UnwrapSDKContext(ctx).EventManager().EmitEvent(sdk.NewEvent("solver_ban", sdk.NewAttribute("solver", msg.Solver), sdk.NewAttribute("banned", map[bool]string{true: "yes", false: "no"}[msg.Banned])))
	if msg.Banned {
		return &MsgBanSolverResponse{}, kv.Set(at(banPrefix, solver), []byte{1})
	}
	return &MsgBanSolverResponse{}, kv.Delete(at(banPrefix, solver))
}

// ---------- A stake on its way back ----------

func leaveKey(freeAt int64, world string, player sdk.AccAddress) []byte {
	return append(append(binary.BigEndian.AppendUint64(bytes.Clone(leavePrefix), uint64(freeAt)), world...), player...)
}

// leave sets a stake aside until LeaveWait has passed. It is no longer behind the world, so it cannot answer, and a
// false answer cannot burn it any more.
func (k Keeper) leave(ctx context.Context, world string, player sdk.AccAddress, stake math.Int) (int64, error) {
	freeAt := sdk.UnwrapSDKContext(ctx).BlockTime().Add(LeaveWait).Unix()
	l := Leaving{World: world, Player: player.String(), Amount: stake.String(), FreeAt: freeAt}
	var before Leaving
	if found, err := k.load(ctx, leaveKey(freeAt, world, player), &before); err != nil {
		return 0, err
	} else if found { // joined and left twice in one block
		was, _ := math.NewIntFromString(before.Amount)
		l.Amount = was.Add(stake).String()
	}
	return freeAt, k.save(ctx, leaveKey(freeAt, world, player), &l)
}

// leaving lists the stakes on their way back: all that are free by now, or all of one player.
func (k Keeper) leaving(ctx context.Context, until int64, player string) (keys [][]byte, all []Leaving, err error) {
	end := storetypes.PrefixEndBytes(leavePrefix)
	if player == "" {
		end = binary.BigEndian.AppendUint64(bytes.Clone(leavePrefix), uint64(until)+1)
	}
	it, err := k.store.OpenKVStore(ctx).Iterator(leavePrefix, end)
	if err != nil {
		return nil, nil, err
	}
	defer it.Close()
	for ; it.Valid(); it.Next() {
		var l Leaving
		if err := l.Unmarshal(it.Value()); err != nil {
			return nil, nil, err
		}
		if player == "" || l.Player == player {
			keys, all = append(keys, bytes.Clone(it.Key())), append(all, l)
		}
	}
	return keys, all, nil
}

// restake takes up to want from the stakes of a player that are on their way back, the first that would be free first.
// A stake that moves from one world to the next stays at risk, so it does not have to wait.
func (k Keeper) restake(ctx context.Context, player sdk.AccAddress, want math.Int) (math.Int, error) {
	keys, all, err := k.leaving(ctx, 0, player.String())
	if err != nil {
		return math.ZeroInt(), err
	}
	kv, used := k.store.OpenKVStore(ctx), math.ZeroInt()
	for i, l := range all {
		if !used.LT(want) {
			break
		}
		amount, ok := math.NewIntFromString(l.Amount)
		if !ok {
			return used, sdkerrors.ErrLogic.Wrap("a stake on its way back")
		}
		take := math.MinInt(amount, want.Sub(used))
		used = used.Add(take)
		if take.Equal(amount) {
			if err := kv.Delete(keys[i]); err != nil {
				return used, err
			}
			continue
		}
		l.Amount = amount.Sub(take).String()
		if err := k.save(ctx, keys[i], &l); err != nil {
			return used, err
		}
	}
	return used, nil
}

// giveBack pays out every stake whose wait is over. It runs at the beginning of each block.
func (k Keeper) giveBack(ctx context.Context) error {
	keys, all, err := k.leaving(ctx, sdk.UnwrapSDKContext(ctx).BlockTime().Unix(), "")
	if err != nil {
		return err
	}
	kv := k.store.OpenKVStore(ctx)
	for i, l := range all {
		amount, ok := math.NewIntFromString(l.Amount)
		if !ok {
			return sdkerrors.ErrLogic.Wrap("a stake on its way back")
		}
		if amount.IsPositive() {
			if err := k.bank.SendCoinsFromModuleToAccount(ctx, ModuleName, sdk.MustAccAddressFromBech32(l.Player), coins(amount)); err != nil {
				return err
			}
		}
		if err := kv.Delete(keys[i]); err != nil {
			return err
		}
	}
	return nil
}

func (s server) Solver(ctx context.Context, req *QuerySolverRequest) (*QuerySolverResponse, error) {
	solver, err := address("address", req.Address)
	if err != nil {
		return nil, err
	}
	out := &QuerySolverResponse{}
	if out.FalseAnswers, err = s.falseTimes(ctx, solver); err != nil {
		return nil, err
	}
	if out.PausedUntil, err = s.pausedUntil(ctx, solver); err != nil {
		return nil, err
	}
	if out.Banned, err = s.store.OpenKVStore(ctx).Has(at(banPrefix, solver)); err != nil {
		return nil, err
	}
	_, out.Leaving, err = s.leaving(ctx, 0, solver.String())
	return out, err
}
