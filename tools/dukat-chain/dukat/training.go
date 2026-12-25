package dukat

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"regexp"

	"cosmossdk.io/math"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
)

// Training work is the useful work whose result the chain can check (the Charter, Part X). The Assembly posts a task.
// Members train on their own computers and hand in a sealed hash of the result. The auditor opens it. Whoever
// reached that same result is paid an equal share from the contributor pool, if there are enough of them.
// The model and the training data never touch the chain. Nothing here looks at a game: playing never pays.

const (
	minTrainers = 2
	maxTrainers = 9
)

var (
	taskName = regexp.MustCompile(`^[A-Za-z0-9_-]{1,64}$`)
	hash     = regexp.MustCompile(`^[0-9a-f]{64}$`)
)

func taskKey(id string) []byte { return append([]byte{taskPrefix[0]}, id...) }

// sealsOf ends in a zero byte, which no task's name has, so no task sees another's seals.
func sealsOf(id string) []byte { return append(append([]byte{sealPrefix[0]}, id...), 0) }

// Seal is what a trainer hands in: a hash that holds the result and the trainer's own address.
func Seal(id string, trainer sdk.AccAddress, resultHash string) string {
	sum := sha256.Sum256([]byte(id + ":" + trainer.String() + ":" + resultHash))
	return hex.EncodeToString(sum[:])
}

func (k Keeper) task(ctx context.Context, id string) (t Task, found bool, err error) {
	data, err := k.store.OpenKVStore(ctx).Get(taskKey(id))
	if err != nil || data == nil {
		return t, false, err
	}
	return t, true, t.Unmarshal(data)
}

func (k Keeper) openTask(ctx context.Context, id string) (Task, error) {
	t, found, err := k.task(ctx, id)
	if err != nil {
		return t, err
	}
	if !found {
		return t, sdkerrors.ErrNotFound.Wrap("no such task")
	}
	if t.Closed {
		return t, sdkerrors.ErrInvalidRequest.Wrap("this task is closed")
	}
	return t, nil
}

func (k Keeper) setTask(ctx context.Context, t Task) error {
	data, err := t.Marshal()
	if err != nil {
		return err
	}
	return k.store.OpenKVStore(ctx).Set(taskKey(t.Id), data)
}

// promised is what the open tasks may still cost.
func (k Keeper) promised(ctx context.Context) (math.Int, error) {
	data, err := k.store.OpenKVStore(ctx).Get(promisedKey)
	if err != nil || data == nil {
		return math.ZeroInt(), err
	}
	var n math.Int
	return n, n.Unmarshal(data)
}

func (k Keeper) promise(ctx context.Context, change math.Int) error {
	n, err := k.promised(ctx)
	if err != nil {
		return err
	}
	data, err := n.Add(change).Marshal()
	if err != nil {
		return err
	}
	return k.store.OpenKVStore(ctx).Set(promisedKey, data)
}

func (k Keeper) contributors(ctx context.Context) math.Int {
	return k.bank.GetBalance(ctx, authtypes.NewModuleAddress(ContributorsName), Denom).Amount
}

func parseAmount(text string) (math.Int, error) {
	n, ok := math.NewIntFromString(text)
	if !ok || !n.IsPositive() {
		return n, sdkerrors.ErrInvalidRequest.Wrap("an amount is a whole number of micro-dukáty above nothing")
	}
	return n, nil
}

func (k Keeper) postTask(ctx context.Context, t Task) error {
	if !taskName.MatchString(t.Id) {
		return sdkerrors.ErrInvalidRequest.Wrap("a task's name has 1 to 64 letters, digits, dashes or underscores")
	}
	if _, found, err := k.task(ctx, t.Id); err != nil {
		return err
	} else if found {
		return sdkerrors.ErrInvalidRequest.Wrap("this task's name is taken")
	}
	if !hash.MatchString(t.SpecHash) {
		return sdkerrors.ErrInvalidRequest.Wrap("a task is described by a SHA-256 in lowercase hex")
	}
	if t.TrainersNeeded < minTrainers || t.TrainersNeeded > maxTrainers {
		return sdkerrors.ErrInvalidRequest.Wrapf("%d to %d independent trainers must agree", minTrainers, maxTrainers)
	}
	if _, err := sdk.AccAddressFromBech32(t.Auditor); err != nil {
		return sdkerrors.ErrInvalidAddress.Wrap("auditor")
	}
	reward, err := parseAmount(t.Reward)
	if err != nil {
		return err
	}
	promised, err := k.promised(ctx)
	if err != nil {
		return err
	}
	if promised.Add(reward).GT(k.contributors(ctx)) {
		return sdkerrors.ErrInsufficientFunds.Wrap("the contributor pool cannot pay this task")
	}
	if err := k.promise(ctx, reward); err != nil {
		return err
	}
	return k.setTask(ctx, t)
}

// closeTask ends a task and frees what it promised. The seals stay, so everyone can check who was paid.
func (k Keeper) closeTask(ctx context.Context, t Task, resultHash string) error {
	reward, err := parseAmount(t.Reward)
	if err != nil {
		return err
	}
	if err := k.promise(ctx, reward.Neg()); err != nil {
		return err
	}
	t.Closed, t.ResultHash = true, resultHash
	return k.setTask(ctx, t)
}

func (k Keeper) submitWork(ctx context.Context, trainer sdk.AccAddress, id, seal string) error {
	t, err := k.openTask(ctx, id)
	if err != nil {
		return err
	}
	if !hash.MatchString(seal) {
		return sdkerrors.ErrInvalidRequest.Wrap("a seal is a SHA-256 in lowercase hex")
	}
	if trainer.String() == t.Auditor {
		return sdkerrors.ErrUnauthorized.Wrap("the auditor cannot also train")
	}
	if k.assembly.IsMember == nil {
		return sdkerrors.ErrUnauthorized.Wrap("this chain has no member list yet, and trainers are members")
	}
	member, err := k.assembly.IsMember(ctx, trainer)
	if err != nil {
		return err
	}
	if !member {
		return sdkerrors.ErrUnauthorized.Wrap("trainers are members")
	}
	kv, key := k.store.OpenKVStore(ctx), append(sealsOf(id), trainer...)
	if taken, err := kv.Has(key); err != nil {
		return err
	} else if taken {
		return sdkerrors.ErrInvalidRequest.Wrap("each trainer hands in once")
	}
	if err := kv.Set(key, []byte(seal)); err != nil {
		return err
	}
	t.Submissions++
	return k.setTask(ctx, t)
}

func (k Keeper) acceptWork(ctx context.Context, auditor, id, resultHash string) ([]string, math.Int, error) {
	none := math.ZeroInt()
	t, err := k.openTask(ctx, id)
	if err != nil {
		return nil, none, err
	}
	if auditor != t.Auditor {
		return nil, none, sdkerrors.ErrUnauthorized.Wrap("only the task's auditor accepts a result")
	}
	if !hash.MatchString(resultHash) {
		return nil, none, sdkerrors.ErrInvalidRequest.Wrap("a result is named by its SHA-256 in lowercase hex")
	}
	agreed, err := k.whoReached(ctx, id, resultHash)
	if err != nil {
		return nil, none, err
	}
	if len(agreed) < int(t.TrainersNeeded) {
		return nil, none, sdkerrors.ErrInvalidRequest.Wrap("not enough independent trainers reached this result")
	}
	reward, err := parseAmount(t.Reward)
	if err != nil {
		return nil, none, err
	}
	// What does not divide evenly stays in the pool.
	share := reward.QuoRaw(int64(len(agreed)))
	paid := make([]string, len(agreed))
	for i, who := range agreed {
		paid[i] = who.String()
		if share.IsZero() {
			continue
		}
		if err := k.bank.SendCoinsFromModuleToAccount(ctx, ContributorsName, who, sdk.NewCoins(sdk.NewCoin(Denom, share))); err != nil {
			return nil, none, err
		}
	}
	return paid, share, k.closeTask(ctx, t, resultHash)
}

func (k Keeper) whoReached(ctx context.Context, id, resultHash string) ([]sdk.AccAddress, error) {
	prefix := sealsOf(id)
	it, err := k.store.OpenKVStore(ctx).Iterator(prefix, storetypes.PrefixEndBytes(prefix))
	if err != nil {
		return nil, err
	}
	defer it.Close()
	var agreed []sdk.AccAddress
	for ; it.Valid(); it.Next() {
		who := sdk.AccAddress(it.Key()[len(prefix):])
		if string(it.Value()) == Seal(id, who, resultHash) {
			agreed = append(agreed, who)
		}
	}
	return agreed, nil
}
