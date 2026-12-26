// Package dukat holds the rules the dukát chain adds to the standard Cosmos modules: who may run a
// validator, how much stake one may carry, what keeping the chain pays, and the replay of shared worlds.
// public/consensus.js is the model for these numbers and docs/CHARTER.md (Part X) says them in plain words.
package dukat

import (
	"context"
	"errors"
	"fmt"
	"math/big"

	"cosmossdk.io/core/store"
	"cosmossdk.io/math"
	cmtproto "github.com/cometbft/cometbft/proto/tendermint/types"

	sdk "github.com/cosmos/cosmos-sdk/types"
	authkeeper "github.com/cosmos/cosmos-sdk/x/auth/keeper"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	bankkeeper "github.com/cosmos/cosmos-sdk/x/bank/keeper"
	distrkeeper "github.com/cosmos/cosmos-sdk/x/distribution/keeper"
	distrtypes "github.com/cosmos/cosmos-sdk/x/distribution/types"
	slashingkeeper "github.com/cosmos/cosmos-sdk/x/slashing/keeper"
	stakingkeeper "github.com/cosmos/cosmos-sdk/x/staking/keeper"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/worldchain"
)

const (
	ModuleName   = "dukat"
	StoreKey     = ModuleName
	WorldsKey    = "worlds"
	TransientKey = "transient_dukat"

	// Denom is the unit the chain counts in. One dukát is a million of them.
	Denom = "udukat"

	// These are module accounts. Nobody holds a key to them.
	ReserveName      = "validators_reserve"
	ContributorsName = "contributors"
	TreasuryName     = "treasury"

	// MinValidators is where a workshop becomes a network. Below it the stake cap has nothing to balance.
	MinValidators = 4
	MaxValidators = 99

	// rewardPercent is what every bonded dukát earns in a year, paid from the reserve.
	rewardPercent = 5
	yearNanos     = int64(365 * 24 * 60 * 60 * 1_000_000_000)
)

// SelfBond is what every validator bonds of its own: 1,000 dukáty.
var SelfBond = math.NewInt(1_000_000_000)

// MaxCommission is the most a validator keeps of its delegators' rewards.
var MaxCommission = math.LegacyNewDecWithPrec(10, 2)

var (
	licencePrefix = []byte{0x01}
	neverPrefix   = []byte{0x02}
	payClockKey   = []byte{0x03}
	payOwedKey    = []byte{0x04}
	taskPrefix    = []byte{0x05}
	sealPrefix    = []byte{0x06}
	promisedKey   = []byte{0x07}
	gasPriceKey   = []byte{0x08}
	stakeKey      = []byte{0x09}
	gamePrefix    = []byte{0x0a}
	growPrefix    = []byte{0x0b}
	playedPrefix  = []byte{0x0c}
	freePrefix    = []byte{0x0d}
	workerPrefix  = []byte{0x0e}
	jobsDayKey    = []byte{0x0f}
	answerPrefix  = []byte{0x10}
	agreedPrefix  = []byte{0x11}
	seedKey       = []byte{0x12}
	budgetKey     = []byte{0x13}
	tookPrefix    = []byte{0x14}
	worldFirstKey = []byte{0x15}
	shortPrefix   = []byte{0x20}
)

// In the transient store, where every other key is a validator's address of 20 bytes or more.
var (
	blockGasKey = []byte{0x01}
)

// Assembly is how the chain hears the members. Authority is the address of their timelock: what it sends was
// voted on and has waited. The functions ask its contracts. They are nil on a chain without them, and then
// nobody can hand in training work or store a contract.
type Assembly struct {
	Authority string
	IsMember  func(ctx context.Context, who sdk.AccAddress) (bool, error)
	// IsApproved tells whether the members voted for code with this SHA-256.
	IsApproved func(ctx context.Context, checksum string) (bool, error)
	StoreCode  func(ctx context.Context, wasm []byte) (codeID uint64, err error)
	// InSenate tells whether an account holds a seat, or has won one for the next term. Who does keeps no chain.
	InSenate func(ctx context.Context, who sdk.AccAddress) (bool, error)
	// Paused tells whether the game's writes are stopped for now (the Charter, Part XII).
	Paused func(ctx context.Context) (bool, error)
}

type Keeper struct {
	store     store.KVStoreService
	transient store.TransientStoreService
	worlds    worldchain.Keeper
	staking   *stakingkeeper.Keeper
	slashing  slashingkeeper.Keeper
	distr     distrkeeper.Keeper
	bank      bankkeeper.Keeper
	accounts  authkeeper.AccountKeeper
	assembly  *Assembly
}

func NewKeeper(kv, worlds store.KVStoreService, transient store.TransientStoreService,
	staking *stakingkeeper.Keeper, slashing slashingkeeper.Keeper, distr distrkeeper.Keeper, bank bankkeeper.Keeper,
	accounts authkeeper.AccountKeeper, assembly *Assembly,
) Keeper {
	cache := func(ctx context.Context) (context.Context, func()) {
		child, write := sdk.UnwrapSDKContext(ctx).CacheContext()
		return child, write
	}
	return Keeper{kv, transient, worldchain.NewKeeper(worlds, headers{}, cache), staking, slashing, distr, bank, accounts, assembly}
}

// ---------- Pay ----------

var payDivisor = new(big.Int).Mul(big.NewInt(100), big.NewInt(yearNanos))

// due reads what is owed, as a fraction with payDivisor below the line, so no block loses its rounding.
func (k Keeper) due(ctx context.Context) (*big.Int, error) {
	data, err := k.store.OpenKVStore(ctx).Get(payOwedKey)
	return new(big.Int).SetBytes(data), err
}

// signer is a validator that signed the block before this one, with what is bonded to it.
type signer struct {
	validator stakingtypes.Validator
	tokens    math.Int
}

// signers reads who signed the last block and is paid for it. A validator that was away is not among them, nor one that
// has no world yet (took.go).
func (k Keeper) signers(ctx context.Context) ([]signer, math.Int, error) {
	var all []signer
	total := math.ZeroInt()
	for _, vote := range sdk.UnwrapSDKContext(ctx).VoteInfos() {
		if vote.BlockIdFlag != cmtproto.BlockIDFlagCommit && vote.BlockIdFlag != cmtproto.BlockIDFlagNil {
			continue
		}
		v, err := k.staking.GetValidatorByConsAddr(ctx, vote.Validator.Address)
		if err != nil {
			return nil, total, err
		}
		if earns, err := k.earns(ctx, v.OperatorAddress); err != nil {
			return nil, total, err
		} else if !earns || !v.Tokens.IsPositive() {
			continue
		}
		all = append(all, signer{v, v.Tokens})
		total = total.Add(v.Tokens)
	}
	return all, total, nil
}

// pay gives the validators' 5% a year from the reserve to those who signed the block before, by their stake (the
// owner's choice of 26 December 2026). x/distribution then shares each one's part with its delegators. A validator that
// was away earns nothing for that block, and its part stays in the reserve. What the reserve cannot pay stays owed.
func (k Keeper) pay(ctx context.Context) error {
	kv := k.store.OpenKVStore(ctx)
	now := sdk.UnwrapSDKContext(ctx).BlockTime().UnixNano()
	last, err := kv.Get(payClockKey)
	if err != nil {
		return err
	}
	if err := kv.Set(payClockKey, sdk.Uint64ToBigEndian(uint64(now))); err != nil {
		return err
	}
	if last == nil {
		return nil
	}
	elapsed := now - int64(sdk.BigEndianToUint64(last))
	if elapsed <= 0 {
		return nil
	}
	signed, bonded, err := k.signers(ctx)
	if err != nil || len(signed) == 0 {
		return err
	}
	owed, err := k.due(ctx)
	if err != nil {
		return err
	}
	earned := new(big.Int).Mul(bonded.BigInt(), big.NewInt(rewardPercent))
	owed.Add(owed, earned.Mul(earned, big.NewInt(elapsed)))
	amount := math.NewIntFromBigInt(new(big.Int).Quo(owed, payDivisor))
	left := k.bank.GetBalance(ctx, authtypes.NewModuleAddress(ReserveName), Denom).Amount
	amount = math.MinInt(amount, left)
	if amount.IsPositive() {
		if err := k.bank.SendCoinsFromModuleToModule(ctx, ReserveName, distrtypes.ModuleName, sdk.NewCoins(sdk.NewCoin(Denom, amount))); err != nil {
			return err
		}
		rest := math.LegacyNewDecFromInt(amount)
		for _, s := range signed {
			part := math.LegacyNewDecFromInt(amount).MulInt(s.tokens).QuoInt(bonded)
			if err := k.distr.AllocateTokensToValidator(ctx, s.validator, sdk.NewDecCoins(sdk.NewDecCoinFromDec(Denom, part))); err != nil {
				return err
			}
			rest = rest.Sub(part)
		}
		if rest.IsPositive() { // what the division left over, as x/distribution keeps its own
			pool, err := k.distr.FeePool.Get(ctx)
			if err != nil {
				return err
			}
			pool.CommunityPool = pool.CommunityPool.Add(sdk.NewDecCoinFromDec(Denom, rest))
			if err := k.distr.FeePool.Set(ctx, pool); err != nil {
				return err
			}
		}
		owed.Sub(owed, new(big.Int).Mul(amount.BigInt(), payDivisor))
	}
	return kv.Set(payOwedKey, owed.Bytes())
}

// BeginBlock runs before x/distribution shares out the fee collector.
func (k Keeper) BeginBlock(ctx context.Context) error {
	if err := k.keepLicences(ctx); err != nil {
		return err
	}
	if err := k.shareJobs(ctx); err != nil {
		return err
	}
	return k.pay(ctx)
}

// ---------- Stake ----------

// overCap is overCap() in public/consensus.js: a third of all stake, or more than twice an equal share.
func (k Keeper) overCap(ctx context.Context, operator sdk.ValAddress) (bool, error) {
	all, err := k.staking.GetAllValidators(ctx)
	if err != nil {
		return false, err
	}
	total, own, n := math.ZeroInt(), math.ZeroInt(), int64(0)
	for _, v := range all {
		self := v.GetOperator() == operator.String()
		if v.Jailed && !self {
			continue
		}
		if self {
			own = v.Tokens
		}
		total = total.Add(v.Tokens)
		n++
	}
	if n < MinValidators {
		return false, nil
	}
	return own.MulRaw(3).GTE(total) || own.MulRaw(n).GT(total.MulRaw(2)), nil
}

// noteStake remembers a validator's stake before a delegation changes, so the check after it can tell
// new stake, which the cap may refuse, from stake that leaves, which nothing may hold back.
func (k Keeper) noteStake(ctx context.Context, operator sdk.ValAddress) error {
	v, err := k.staking.GetValidator(ctx, operator)
	if err != nil {
		return err
	}
	data, err := v.Tokens.Marshal()
	if err != nil {
		return err
	}
	return k.transient.OpenTransientStore(ctx).Set(operator, data)
}

func (k Keeper) checkStake(ctx context.Context, from sdk.AccAddress, operator sdk.ValAddress) error {
	if from.String() == k.assembly.Authority {
		return nil // equal parts for everyone, see treasury.go
	}
	data, err := k.transient.OpenTransientStore(ctx).Get(operator)
	if err != nil {
		return err
	}
	var before math.Int
	if err := before.Unmarshal(data); err != nil {
		return err
	}
	v, err := k.staking.GetValidator(ctx, operator)
	if err != nil {
		return err
	}
	if !v.Tokens.GT(before) {
		return nil
	}
	if never, err := k.store.OpenKVStore(ctx).Has(neverKey(from)); err != nil {
		return err
	} else if never {
		return errors.New("this account may never stake")
	}
	over, err := k.overCap(ctx, operator)
	if err != nil {
		return err
	}
	if over {
		return errors.New("no validator may hold a third of all stake, nor more than twice an equal share")
	}
	return nil
}

func (k Keeper) checkNewValidator(ctx context.Context, operator sdk.ValAddress) error {
	if err := k.mayOperate(ctx, operator); err != nil {
		return err
	}
	v, err := k.staking.GetValidator(ctx, operator)
	if err != nil {
		return err
	}
	if v.MinSelfDelegation.LT(SelfBond) {
		return fmt.Errorf("a validator keeps at least %s%s of its own bonded (min-self-delegation)", SelfBond, Denom)
	}
	if v.Commission.MaxRate.GT(MaxCommission) {
		return errors.New("a validator keeps at most 10% of its delegators' rewards (commission-max-rate)")
	}
	return nil
}
