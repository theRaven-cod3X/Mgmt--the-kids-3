// Package puzzle is the puzzle of the day (docs/PUZZLE-OF-THE-DAY.md). Miners search for a fair one, and a player shows with
// a zero-knowledge proof that they solved it, so the answer stays a secret for all others.
package puzzle

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"fmt"

	"cosmossdk.io/core/store"
	"cosmossdk.io/math"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

const (
	ModuleName = "puzzle"
	StoreKey   = ModuleName

	daySeconds = 86_400
	// SolveFee is what a solution costs, in millionths of a dukát: one groš. As with a growth fee in the mining module, the
	// finder gets six ninths, the validators two and the contributor pool one. Solving pays nobody.
	SolveFee       = 10_000
	feeParts       = 9
	validatorParts = 2
	poolParts      = 1

	searchWork = 300_000 // gas. Trying every other answer takes about three thousandths of a second
	proofWork  = 100_000 // as for a hidden walk in the realm module
)

var (
	dayPrefix   = []byte{0x01}
	wantedKey   = []byte{0x02} // the day that somebody has to find a puzzle for
	openKey     = []byte{0x03} // the day whose puzzle can be solved
	donePrefix  = []byte{0x04} // the day and a player
	countPrefix = []byte{0x05} // a player
)

// BankKeeper moves the fee.
type BankKeeper interface {
	SendCoins(ctx context.Context, from, to sdk.AccAddress, amt sdk.Coins) error
	SendCoinsFromAccountToModule(ctx context.Context, sender sdk.AccAddress, recipientModule string, amt sdk.Coins) error
}

type Keeper struct {
	store store.KVStoreService
	bank  BankKeeper
}

func NewKeeper(kv store.KVStoreService, bank BankKeeper) Keeper { return Keeper{kv, bank} }

func numbered(prefix []byte, n uint32) []byte { return binary.BigEndian.AppendUint32(prefix[:1:1], n) }

func (k Keeper) number(ctx context.Context, at []byte) (uint32, error) {
	data, err := k.store.OpenKVStore(ctx).Get(at)
	if err != nil || data == nil {
		return 0, err
	}
	return binary.BigEndian.Uint32(data), nil
}

func (k Keeper) setNumber(ctx context.Context, at []byte, n uint32) error {
	return k.store.OpenKVStore(ctx).Set(at, binary.BigEndian.AppendUint32(nil, n))
}

func (k Keeper) puzzle(ctx context.Context, day uint32) (p Puzzle, err error) {
	data, err := k.store.OpenKVStore(ctx).Get(numbered(dayPrefix, day))
	if err == nil && data == nil {
		err = sdkerrors.ErrNotFound.Wrap("this chain has no puzzle for that day")
	}
	if err != nil {
		return p, err
	}
	return p, p.Unmarshal(data)
}

func (k Keeper) save(ctx context.Context, p *Puzzle) error {
	data, err := p.Marshal()
	if err != nil {
		return err
	}
	return k.store.OpenKVStore(ctx).Set(numbered(dayPrefix, p.Day), data)
}

// BeginBlock does something in the first block of a day only: it says what to search for. The puzzle before stays open
// until somebody has found the new one.
func (k Keeper) BeginBlock(ctx context.Context) error {
	now := sdk.UnwrapSDKContext(ctx)
	today := uint32(now.BlockTime().Unix() / daySeconds)
	wanted, err := k.number(ctx, wantedKey)
	if err != nil || today <= wanted {
		return err
	}
	if wanted > 0 {
		before, err := k.puzzle(ctx, wanted)
		if err != nil {
			return err
		}
		if before.Finder == "" { // nobody found one, and now it is too late
			if err := k.store.OpenKVStore(ctx).Delete(numbered(dayPrefix, wanted)); err != nil {
				return err
			}
		}
	}
	// Nobody can know the block's hash the day before, so nobody can search ahead.
	seed := sha256.Sum256(fmt.Appendf(nil, "pip-puzzle-day/1\n%s\n%d\n%x\n%x", now.ChainID(), today, now.HeaderHash(), now.BlockHeader().AppHash))
	if err := k.save(ctx, &Puzzle{Day: today, Seed: seed[:], Shape: uint32(seed[0]) % uint32(len(Shapes)), Height: now.BlockHeight()}); err != nil {
		return err
	}
	return k.setNumber(ctx, wantedKey, today)
}

// Asked is what miners search for.
func (p *Puzzle) Asked(finder string) Search {
	return Search{Seed: p.Seed, Shape: p.Shape, Finder: finder}
}

// Boards are the two that everybody sees.
func (p *Puzzle) Boards() (f Found, ok bool) {
	var one, two bool
	f.Given, one = Unpack(p.Given)
	f.End, two = Unpack(p.End)
	return f, one && two
}

type server struct{ Keeper }

var (
	_ MsgServer   = server{}
	_ QueryServer = server{}
)

func address(name, text string) (sdk.AccAddress, error) {
	who, err := sdk.AccAddressFromBech32(text)
	if err != nil {
		return nil, sdkerrors.ErrInvalidAddress.Wrap(name)
	}
	return who, nil
}

func (s server) FindPuzzle(ctx context.Context, msg *MsgFindPuzzle) (*MsgFindPuzzleResponse, error) {
	finder, err := address("finder", msg.Finder)
	if err != nil {
		return nil, err
	}
	wanted, err := s.number(ctx, wantedKey)
	if err != nil {
		return nil, err
	}
	if wanted == 0 || msg.Day != wanted {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("nobody searches for the puzzle of that day now")
	}
	p, err := s.puzzle(ctx, wanted)
	if err != nil {
		return nil, err
	}
	if p.Finder != "" {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("somebody else was faster and found today's puzzle")
	}
	now := sdk.UnwrapSDKContext(ctx)
	now.GasMeter().ConsumeGas(searchWork, "try every answer of a puzzle")
	found, ok := p.Asked(finder.String()).Try(msg.Nonce)
	if !ok {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this number gives no puzzle with exactly one answer")
	}
	p.Finder, p.Nonce, p.Given, p.End = finder.String(), msg.Nonce, found.Given.Pack(), found.End.Pack()
	if err := s.save(ctx, &p); err != nil {
		return nil, err
	}
	now.EventManager().EmitEvent(sdk.NewEvent("puzzle_found", sdk.NewAttribute("day", fmt.Sprint(p.Day)), sdk.NewAttribute("finder", p.Finder)))
	return &MsgFindPuzzleResponse{}, s.setNumber(ctx, openKey, p.Day)
}

func (k Keeper) done(ctx context.Context, day uint32, who sdk.AccAddress) (bool, error) {
	return k.store.OpenKVStore(ctx).Has(append(numbered(donePrefix, day), who...))
}

func counted(who sdk.AccAddress) []byte { return append(countPrefix[:1:1], who...) }

func (s server) SolvePuzzle(ctx context.Context, msg *MsgSolvePuzzle) (*MsgSolvePuzzleResponse, error) {
	player, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	open, err := s.number(ctx, openKey)
	if err != nil {
		return nil, err
	}
	if open == 0 || msg.Day != open {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this puzzle is over, or nobody has found it yet")
	}
	p, err := s.puzzle(ctx, open)
	if err != nil {
		return nil, err
	}
	if p.Finder == player.String() {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("you found this puzzle, so you know its answer")
	}
	if done, err := s.done(ctx, open, player); err != nil {
		return nil, err
	} else if done {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("you have solved this puzzle already")
	}
	if len(msg.Proof) != ProofSize {
		return nil, sdkerrors.ErrInvalidRequest.Wrap(ErrProof.Error())
	}
	boards, ok := p.Boards()
	if !ok {
		return nil, sdkerrors.ErrLogic.Wrap("a puzzle without boards")
	}
	now := sdk.UnwrapSDKContext(ctx)
	now.GasMeter().ConsumeGas(proofWork, "check a proof")
	if err := boards.Verify(Bind(now.ChainID(), player.String(), open), msg.Proof); err != nil {
		return nil, sdkerrors.ErrUnauthorized.Wrap(err.Error())
	}
	finder, err := address("finder", p.Finder)
	if err != nil {
		return nil, err
	}
	if err := s.share(ctx, player, finder); err != nil {
		return nil, err
	}
	count, err := s.number(ctx, counted(player))
	if err != nil {
		return nil, err
	}
	p.Solved++
	if err := s.save(ctx, &p); err != nil {
		return nil, err
	}
	if err := s.store.OpenKVStore(ctx).Set(append(numbered(donePrefix, open), player...), []byte{1}); err != nil {
		return nil, err
	}
	now.EventManager().EmitEvent(sdk.NewEvent("puzzle_solved", sdk.NewAttribute("day", fmt.Sprint(open)), sdk.NewAttribute("player", player.String())))
	return &MsgSolvePuzzleResponse{Solved: count + 1}, s.setNumber(ctx, counted(player), count+1)
}

// share takes the player's groš. What does not divide is the finder's.
func (k Keeper) share(ctx context.Context, player, finder sdk.AccAddress) error {
	coins := func(n int64) sdk.Coins { return sdk.NewCoins(sdk.NewCoin(dukat.Denom, math.NewInt(n))) }
	const validators, pool = SolveFee * validatorParts / feeParts, SolveFee * poolParts / feeParts
	if err := k.bank.SendCoinsFromAccountToModule(ctx, player, authtypes.FeeCollectorName, coins(validators)); err != nil {
		return err
	}
	if err := k.bank.SendCoinsFromAccountToModule(ctx, player, dukat.ContributorsName, coins(pool)); err != nil {
		return err
	}
	return k.bank.SendCoins(ctx, player, finder, coins(SolveFee-validators-pool))
}

func (s server) Today(ctx context.Context, q *QueryTodayRequest) (*QueryTodayResponse, error) {
	if q == nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("an empty question")
	}
	var out QueryTodayResponse
	open, err := s.number(ctx, openKey)
	if err != nil {
		return nil, err
	}
	if open > 0 {
		p, err := s.puzzle(ctx, open)
		if err != nil {
			return nil, err
		}
		out.Open = &p
	}
	wanted, err := s.number(ctx, wantedKey)
	if err != nil {
		return nil, err
	}
	if wanted > open {
		p, err := s.puzzle(ctx, wanted)
		if err != nil {
			return nil, err
		}
		out.Wanted = &p
	}
	if q.Player == "" {
		return &out, nil
	}
	who, err := address("player", q.Player)
	if err != nil {
		return nil, err
	}
	if out.Done, err = s.done(ctx, open, who); err != nil {
		return nil, err
	}
	out.Solved, err = s.number(ctx, counted(who))
	return &out, err
}
