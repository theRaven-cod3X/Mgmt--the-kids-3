package mining

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"fmt"

	"cosmossdk.io/core/store"
	"cosmossdk.io/math"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	bankkeeper "github.com/cosmos/cosmos-sdk/x/bank/keeper"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

const (
	// ModuleName is also the account that holds the players' stakes and the fees of open rounds. Nobody has a key to it.
	ModuleName = "mining"
	StoreKey   = ModuleName

	// stepsPerGas sets the price of a replay. Its 64 cells at a time make it far cheaper than the 10 in ../dukat.
	stepsPerGas = 100
	basisPoints = 10_000
)

var (
	worldPrefix    = []byte{0x01}
	boardPrefix    = []byte{0x02}
	revisionPrefix = []byte{0x03}
	stakePrefix    = []byte{0x04}
	rulesKey       = []byte{0x05}
	pendingPrefix  = []byte{0x06} // matches the next block settles
	matchCountKey  = []byte{0x07}
)

// key joins a prefix, a world's ID of 64 characters and what follows it.
func key(prefix []byte, id string, rest ...byte) []byte {
	return append(append(append([]byte{}, prefix...), id...), rest...)
}

// Recorder replays a finished game and keeps it (dukat.Keeper).
type Recorder interface {
	Record(ctx context.Context, sender, world string) error
}

type Keeper struct {
	store     store.KVStoreService
	bank      bankkeeper.Keeper
	games     Recorder
	authority string
	carrier   Carrier
}

func NewKeeper(kv store.KVStoreService, bank bankkeeper.Keeper, games Recorder, authority string) Keeper {
	return Keeper{kv, bank, games, authority, nobody{}}
}

// ---------- Rules ----------

// DefaultRules are the numbers of a workshop. The Assembly sets the real ones.
func DefaultRules() Rules {
	return Rules{
		Times:       9, // 3 times 3
		Price:       "100",
		MintFee:     "10000",   // 0.01 dukát (the Charter, Part IX)
		MinStake:    "1000000", // 1 dukát
		FalseAnswer: 500,       // 5%, as for a validator who lies
	}
}

func amountIn(name, text string, least, most int64) error {
	n, ok := math.NewIntFromString(text)
	if !ok || n.LT(math.NewInt(least)) || n.GT(math.NewInt(most)) {
		return sdkerrors.ErrInvalidRequest.Wrapf("%s is a whole number of micro-dukáty from %d to %d", name, least, most)
	}
	return nil
}

func (r Rules) Validate() error {
	if r.Times < 2 || r.Times > 1000 {
		return sdkerrors.ErrInvalidRequest.Wrap("times is between 2 and 1000")
	}
	if r.FalseAnswer < 1 || r.FalseAnswer > 2_000 {
		return sdkerrors.ErrInvalidRequest.Wrap("false_answer is between 0.01% and 20%")
	}
	if err := amountIn("price", r.Price, 0, 1_000_000); err != nil {
		return err
	}
	if err := amountIn("mint_fee", r.MintFee, 0, 10_000_000); err != nil { // the Charter's most, 10 dukáty
		return err
	}
	return amountIn("min_stake", r.MinStake, 1, 1_000_000_000)
}

func (k Keeper) rules(ctx context.Context) (r Rules, err error) {
	_, err = k.load(ctx, rulesKey, &r)
	return r, err
}

// ---------- State ----------

type record interface {
	Marshal() ([]byte, error)
	Unmarshal([]byte) error
}

func (k Keeper) load(ctx context.Context, at []byte, into record) (bool, error) {
	data, err := k.store.OpenKVStore(ctx).Get(at)
	if err != nil || data == nil {
		return false, err
	}
	return true, into.Unmarshal(data)
}

func (k Keeper) save(ctx context.Context, at []byte, from record) error {
	data, err := from.Marshal()
	if err != nil {
		return err
	}
	return k.store.OpenKVStore(ctx).Set(at, data)
}

func (k Keeper) world(ctx context.Context, id string) (w World, err error) {
	if _, err := hex.DecodeString(id); err != nil || len(id) != 64 {
		return w, sdkerrors.ErrInvalidRequest.Wrap("a world's ID is 64 hex digits")
	}
	found, err := k.load(ctx, key(worldPrefix, id), &w)
	if err == nil && !found {
		err = sdkerrors.ErrNotFound.Wrap("no such world")
	}
	return w, err
}

func (k Keeper) owned(ctx context.Context, id, owner string) (World, error) {
	w, err := k.world(ctx, id)
	if err == nil && w.Owner != owner {
		err = sdkerrors.ErrUnauthorized.Wrap("only the world's owner does this")
	}
	return w, err
}

func (k Keeper) stake(ctx context.Context, id string, player sdk.AccAddress) (math.Int, error) {
	n := math.ZeroInt()
	_, err := k.load(ctx, key(stakePrefix, id, player...), &n)
	return n, err
}

func (k Keeper) revisions(ctx context.Context, id string) (all []Revision, err error) {
	prefix := key(revisionPrefix, id)
	it, err := k.store.OpenKVStore(ctx).Iterator(prefix, storetypes.PrefixEndBytes(prefix))
	if err != nil {
		return nil, err
	}
	defer it.Close()
	for ; it.Valid(); it.Next() {
		var r Revision
		if err := r.Unmarshal(it.Value()); err != nil {
			return nil, err
		}
		all = append(all, r)
	}
	return all, nil
}

func coins(n math.Int) sdk.Coins { return sdk.NewCoins(sdk.NewCoin(dukat.Denom, n)) }

// ---------- Growing ----------

// NextRound is what growing this world takes now.
func NextRound(w World, r Rules) (Round, error) {
	if w.Revision >= maxRevision {
		return Round{}, sdkerrors.ErrInvalidRequest.Wrapf("this world has its biggest board, %d by %d", side(maxRevision), side(maxRevision))
	}
	next := Round{Revision: w.Revision + 1, Side: uint32(side(w.Revision + 1)), Target: w.Generations * uint64(r.Times), Payer: w.Owner}
	work, err := Work(next.Revision, next.Target)
	if err != nil {
		return Round{}, sdkerrors.ErrInvalidRequest.Wrap(err.Error())
	}
	price, ok := math.NewIntFromString(r.Price)
	if !ok {
		return Round{}, sdkerrors.ErrLogic.Wrap("price")
	}
	next.Work = work
	next.Fee = price.Mul(math.NewIntFromUint64(work)).AddRaw(999_999).QuoRaw(1_000_000).String()
	return next, nil
}

// grownHead commits to the history before it, so no revision can be changed or reordered.
func grownHead(before string, r Revision) string {
	sum := sha256.Sum256(fmt.Appendf(nil, "pip-revision/2\n%s\n%d\n%d\n%s\n%d\n%d\n%s", before, r.Walked, r.Number, r.Solver, r.Nonce, r.Generations, r.BoardHash))
	return hex.EncodeToString(sum[:])
}

func (k Keeper) solve(ctx context.Context, msg *MsgSolveWorld, solver sdk.AccAddress) (*MsgSolveWorldResponse, error) {
	w, err := k.world(ctx, msg.Id)
	if err != nil {
		return nil, err
	}
	round := w.Round
	if round == nil || round.Revision != msg.Revision || round.Target != msg.Target {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("nobody is asking for this answer now")
	}
	rules, err := k.rules(ctx)
	if err != nil {
		return nil, err
	}
	stake, err := k.stake(ctx, w.Id, solver)
	if err != nil {
		return nil, err
	}
	if least, ok := math.NewIntFromString(rules.MinStake); !ok || stake.LT(least) {
		return nil, sdkerrors.ErrUnauthorized.Wrapf("a solver has at least %s%s behind this world", rules.MinStake, dukat.Denom)
	}
	kv := k.store.OpenKVStore(ctx)
	packed, err := kv.Get(key(boardPrefix, w.Id))
	if err != nil {
		return nil, err
	}
	now := sdk.UnwrapSDKContext(ctx)
	// Charged before the replay, so nobody can make the validators work for nothing.
	now.GasMeter().ConsumeGas(round.Work/stepsPerGas, "replay a mined world")
	puzzle := Puzzle{Chain: now.ChainID(), World: w.Id, Head: w.Head, Solver: solver.String(), Revision: round.Revision, Target: round.Target, Board: packed}
	end, boardHash, alive, err := puzzle.Replay(msg.Nonce)
	if err != nil {
		return nil, err
	}
	if !alive {
		// The transaction succeeds, because a failed one would give the stake back.
		lost := stake.MulRaw(int64(rules.FalseAnswer)).AddRaw(basisPoints - 1).QuoRaw(basisPoints)
		if err := k.bank.BurnCoins(ctx, ModuleName, coins(lost)); err != nil {
			return nil, err
		}
		left := stake.Sub(lost)
		now.EventManager().EmitEvent(sdk.NewEvent("false_answer", sdk.NewAttribute("world", w.Id),
			sdk.NewAttribute("solver", msg.Solver), sdk.NewAttribute("burned", lost.String())))
		return &MsgSolveWorldResponse{Paid: "0"}, k.save(ctx, key(stakePrefix, w.Id, solver...), &left)
	}
	r := Revision{Number: round.Revision, Solver: solver.String(), Nonce: msg.Nonce, Generations: round.Target, BoardHash: boardHash, Walked: w.Walked}
	r.Head = grownHead(w.Head, r)
	if err := k.save(ctx, key(revisionPrefix, w.Id, binary.BigEndian.AppendUint32(nil, r.Number)...), &r); err != nil {
		return nil, err
	}
	if err := kv.Set(key(boardPrefix, w.Id), end); err != nil {
		return nil, err
	}
	fee, ok := math.NewIntFromString(round.Fee)
	if !ok {
		return nil, sdkerrors.ErrLogic.Wrap("fee")
	}
	// The owner's own fee pays the solver. No dukát is made, and no other player's stake is touched.
	if fee.IsPositive() {
		if err := k.bank.SendCoinsFromModuleToAccount(ctx, ModuleName, solver, coins(fee)); err != nil {
			return nil, err
		}
	}
	w.Revision, w.Generations, w.Head, w.Round, w.Walked = r.Number, r.Generations, r.Head, nil, 0
	now.EventManager().EmitEvent(sdk.NewEvent("world_grew", sdk.NewAttribute("world", w.Id), sdk.NewAttribute("solver", msg.Solver),
		sdk.NewAttribute("generations", fmt.Sprint(w.Generations)), sdk.NewAttribute("paid", round.Fee)))
	if err := k.save(ctx, key(worldPrefix, w.Id), &w); err != nil {
		return nil, err
	}
	return &MsgSolveWorldResponse{Accepted: true, Paid: round.Fee}, k.carrier.Checked(ctx, w, round.Target)
}
