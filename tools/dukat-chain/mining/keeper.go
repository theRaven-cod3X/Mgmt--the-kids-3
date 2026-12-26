package mining

import (
	"bytes"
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
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	bankkeeper "github.com/cosmos/cosmos-sdk/x/bank/keeper"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

const (
	// ModuleName is also the account that holds the players' stakes and the fees of open rounds. Nobody has a key to it.
	ModuleName = "mining"
	StoreKey   = ModuleName

	// stepsPerGas sets the price of a replay. It takes 64 cells at a time and leaves out what stands still, so it is far cheaper
	// than the 10 in ../dukat. A block has room for one answer of the hardest kind, or five of 256 by 256.
	stepsPerGas = 400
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
	// MayPlay is an error while the game's writes are paused.
	MayPlay(ctx context.Context) error
	// Grew notes that somebody moved a world on by so many generations. Began notes a world that did not come through Record.
	Grew(ctx context.Context, world, who string, generations uint64) error
	Began(ctx context.Context, world, who string) error
	// Recorded notes that an account has a world of its own, and Mined that it found a board: a validator needs both to earn.
	Recorded(ctx context.Context, who sdk.AccAddress) error
	Mined(ctx context.Context, who sdk.AccAddress) error
	// BeepsPlans are what the validators' model chose for him yesterday, a letter for each animal, or nothing.
	BeepsPlans(ctx context.Context) (string, error)
}

type Keeper struct {
	store     store.KVStoreService
	bank      bankkeeper.Keeper
	games     Recorder
	authority string
	carrier   Carrier
	accounts  Accounts

	validators Validators
	ground     *ground
	player     *player
}

// Accounts opens the account of a game's key, which nobody has used before.
type Accounts interface {
	Begin(ctx context.Context, who sdk.AccAddress) error
}

func NewKeeper(kv store.KVStoreService, bank bankkeeper.Keeper, games Recorder, validators Validators, accounts Accounts, authority string) Keeper {
	return Keeper{kv, bank, games, authority, nobody{}, accounts, validators, &ground{times: planetTimes}, &player{}}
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
	price, ok := math.NewIntFromString(r.Price)
	if !ok {
		return Round{}, sdkerrors.ErrLogic.Wrap("price")
	}
	if _, due := w.RoundDue(); due {
		return Round{}, sdkerrors.ErrInvalidRequest.Wrap("play the lanterns of this board first")
	}
	if w.Width() >= planetSide {
		return Round{}, sdkerrors.ErrInvalidRequest.Wrap("this board is as wide as a planet, and finished")
	}
	if w.Width() >= testSide {
		next := nextWide(w)
		next.Fee = price.Mul(math.NewIntFromUint64(next.Work + next.playWork())).AddRaw(999_999).QuoRaw(1_000_000).String()
		return next, nil
	}
	next := Round{Revision: w.Revision + 1, Side: uint32(Side(w.Revision + 1)), Payer: w.Owner}
	next.Target = Target(next.Revision, w.Generations, r.Times)
	work, err := Work(next.Revision, next.Target)
	if err != nil {
		return Round{}, sdkerrors.ErrInvalidRequest.Wrap(err.Error())
	}
	next.Work = work
	next.Fee = price.Mul(math.NewIntFromUint64(work)).AddRaw(999_999).QuoRaw(1_000_000).String()
	return next, nil
}

// grownHead commits to the history before it, so no revision can be changed or reordered.
func grownHead(before string, r Revision) string {
	text := fmt.Appendf(nil, "pip-revision/1\n%s\n%d\n%s\n%d\n%d\n%s", before, r.Number, r.Solver, r.Nonce, r.Generations, r.BoardHash)
	if r.Walked > 0 { // the board before it had moved on
		text = fmt.Appendf(text, "\nwalked %d", r.Walked)
	}
	if r.Side > 0 {
		text = fmt.Appendf(text, "\nside %d\ntarget %d", r.Side, r.Target)
	}
	if len(r.Drawing) > 0 {
		text = fmt.Appendf(text, "\ndrawn %x", sha256.Sum256(r.Drawing))
	}
	if len(r.Chance) > 0 {
		text = fmt.Appendf(text, "\nchance %x", r.Chance)
	}
	sum := sha256.Sum256(text)
	return hex.EncodeToString(sum[:])
}

// ReplayGas is what one answer costs in gas, with room for what it stores.
func (r Round) ReplayGas() uint64 {
	return r.Work/stepsPerGas + 600_000 + uint64(min(r.Side, testSide))*uint64(min(r.Side, testSide))*5
}

// A growth fee has nine parts (the owner's choice of 26 December 2026): six for the solver who found the board, two for
// the validators, who replay the answer and play the wide board, and one for the contributor pool, which pays Pip's jobs
// and the planet's new ground.
const (
	feeParts       = 9
	validatorParts = 2
	poolParts      = 1
)

// shareFee shares out a growth fee that lies in this module's account, and answers the solver's part. x/distribution
// shares the validators' part by stake in the next block, as it does with tips. What does not divide stays the solver's.
func (k Keeper) shareFee(ctx context.Context, solver sdk.AccAddress, fee math.Int) (math.Int, error) {
	if !fee.IsPositive() {
		return math.ZeroInt(), nil
	}
	validators, pool := fee.MulRaw(validatorParts).QuoRaw(feeParts), fee.MulRaw(poolParts).QuoRaw(feeParts)
	// Always in the same order: a map's order is different on each computer, and so could be the gas.
	for _, share := range []struct {
		to   string
		part math.Int
	}{{authtypes.FeeCollectorName, validators}, {dukat.ContributorsName, pool}} {
		if share.part.IsPositive() {
			if err := k.bank.SendCoinsFromModuleToModule(ctx, ModuleName, share.to, coins(share.part)); err != nil {
				return math.ZeroInt(), err
			}
		}
	}
	found := fee.Sub(validators).Sub(pool)
	return found, k.bank.SendCoinsFromModuleToAccount(ctx, ModuleName, solver, coins(found))
}

func (k Keeper) solve(ctx context.Context, msg *MsgSolveWorld, solver sdk.AccAddress) (*MsgSolveWorldResponse, error) {
	w, err := k.world(ctx, msg.Id)
	if err != nil {
		return nil, err
	}
	open := w.Round
	if open == nil || open.Playing() || open.Revision != msg.Revision || open.Target != msg.Target || !bytes.Equal(msg.Drawn, Drawn(open.Drawing)) {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("nobody is asking for this answer now")
	}
	if err := k.maySolve(ctx, solver); err != nil {
		return nil, err
	}
	if len(open.Chance) == 0 {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("the next block gives this board its chance first")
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
	packed, err := k.test(ctx, w)
	if err != nil {
		return nil, err
	}
	now := sdk.UnwrapSDKContext(ctx)
	// Charged before the replay, so nobody can make the validators work for nothing.
	now.GasMeter().ConsumeGas(open.Work/stepsPerGas, "replay a mined world")
	puzzle := w.Puzzle(now.ChainID(), solver.String(), packed)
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
		if err := k.noteFalse(ctx, solver); err != nil {
			return nil, err
		}
		return &MsgSolveWorldResponse{Paid: "0"}, k.save(ctx, key(stakePrefix, w.Id, solver...), &left)
	}
	fee, ok := math.NewIntFromString(open.Fee)
	if !ok {
		return nil, sdkerrors.ErrLogic.Wrap("fee")
	}
	// The owner's own fee pays for the growth. No dukát is made, and no other player's stake is touched.
	paid, err := k.shareFee(ctx, solver, fee)
	if err != nil {
		return nil, err
	}
	if err := k.games.Mined(ctx, solver); err != nil {
		return nil, err
	}
	if open.wide() { // found. From the next block on the chain plays the wide board
		open.Solver, open.Nonce = solver.String(), msg.Nonce
		if err := kv.Set(playKey(now.BlockHeight(), w.Id), []byte{1}); err != nil {
			return nil, err
		}
		now.EventManager().EmitEvent(sdk.NewEvent("world_solved", sdk.NewAttribute("world", w.Id), sdk.NewAttribute("solver", msg.Solver), sdk.NewAttribute("paid", paid.String())))
		return &MsgSolveWorldResponse{Accepted: true, Paid: paid.String()}, k.save(ctx, key(worldPrefix, w.Id), &w)
	}
	r := Revision{Number: open.Revision, Solver: solver.String(), Nonce: msg.Nonce, Generations: open.Target, BoardHash: boardHash, Walked: w.Walked, Drawing: open.Drawing, Chance: open.Chance}
	r.Head = grownHead(w.Head, r)
	if err := k.save(ctx, key(revisionPrefix, w.Id, binary.BigEndian.AppendUint32(nil, r.Number)...), &r); err != nil {
		return nil, err
	}
	if w.tinted() {
		sides, err := k.colours(ctx, w.Id, packed)
		if err != nil {
			return nil, err
		}
		played := puzzle.colored(msg.Nonce, sides, true)
		for range open.Target {
			played.step()
		}
		if err := k.keepColours(ctx, w.Id, played.now.packed(played.now.all.n)); err != nil {
			return nil, err
		}
	} else if err := kv.Set(key(boardPrefix, w.Id), end); err != nil {
		return nil, err
	}
	if open.Revision < topRevision {
		w.Generations = 0 // a wider board starts its count again
	}
	w.Revision, w.Generations, w.Head, w.Round, w.Walked = r.Number, w.Generations+r.Generations, r.Head, nil, 0
	now.EventManager().EmitEvent(sdk.NewEvent("world_grew", sdk.NewAttribute("world", w.Id), sdk.NewAttribute("solver", msg.Solver),
		sdk.NewAttribute("generations", fmt.Sprint(w.Generations)), sdk.NewAttribute("paid", paid.String())))
	if err := k.save(ctx, key(worldPrefix, w.Id), &w); err != nil {
		return nil, err
	}
	if err := k.games.Grew(ctx, w.Id, r.Solver, r.Generations); err != nil {
		return nil, err
	}
	return &MsgSolveWorldResponse{Accepted: true, Paid: paid.String()}, k.carrier.Checked(ctx, w, open.Target)
}

// MayPlay is an error while the game's writes are paused.
func (k Keeper) MayPlay(ctx context.Context) error { return k.games.MayPlay(ctx) }

// Finished is a world's owner and the middle of its board, "side" squares wide. A world that is not so wide yet is an error.
func (k Keeper) Finished(ctx context.Context, id string, side int) (owner string, board []byte, err error) {
	w, err := k.world(ctx, id)
	if err != nil {
		return "", nil, err
	}
	n := w.Width()
	if n < side {
		return "", nil, sdkerrors.ErrInvalidRequest.Wrapf("this world has to grow to %d by %d squares first", side, side)
	}
	if w.Side > 0 {
		b, err := k.open(ctx, w, n)
		if err != nil {
			return "", nil, err
		}
		return w.Owner, b.middle(side), nil
	}
	packed, err := k.store.OpenKVStore(ctx).Get(key(boardPrefix, id))
	if err != nil {
		return "", nil, err
	}
	if len(packed) != n*n/8 {
		return "", nil, sdkerrors.ErrLogic.Wrap("this world has no board")
	}
	out, edge := make([]byte, side*side/8), (n-side)/2
	for i := range side * side {
		if at := (i/side+edge)*n + i%side + edge; packed[at/8]>>(at%8)&1 == 1 {
			out[i/8] |= 1 << (i % 8)
		}
	}
	return w.Owner, out, nil
}
