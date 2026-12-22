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

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	authkeeper "github.com/cosmos/cosmos-sdk/x/auth/keeper"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	bankkeeper "github.com/cosmos/cosmos-sdk/x/bank/keeper"
	slashingkeeper "github.com/cosmos/cosmos-sdk/x/slashing/keeper"
	stakingkeeper "github.com/cosmos/cosmos-sdk/x/staking/keeper"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/worldchain"
)

const (
	ModuleName   = "dukat"
	StoreKey     = ModuleName
	WorldsKey    = "worlds"
	TransientKey = "transient_dukat"

	// Denom is the unit the chain counts in. One dukát is a million of them.
	Denom = "udukat"

	// ReserveName and TreasuryName are module accounts. Nobody holds a key to them.
	ReserveName  = "validators_reserve"
	TreasuryName = "treasury"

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
)

type Keeper struct {
	store     store.KVStoreService
	transient store.TransientStoreService
	worlds    worldchain.Keeper
	staking   *stakingkeeper.Keeper
	slashing  slashingkeeper.Keeper
	bank      bankkeeper.Keeper
	accounts  authkeeper.AccountKeeper
}

func NewKeeper(kv, worlds store.KVStoreService, transient store.TransientStoreService,
	staking *stakingkeeper.Keeper, slashing slashingkeeper.Keeper, bank bankkeeper.Keeper,
	accounts authkeeper.AccountKeeper,
) Keeper {
	cache := func(ctx context.Context) (context.Context, func()) {
		child, write := sdk.UnwrapSDKContext(ctx).CacheContext()
		return child, write
	}
	return Keeper{kv, transient, worldchain.NewKeeper(worlds, headers{}, cache), staking, slashing, bank, accounts}
}

// ---------- Licences ----------

func licenceKey(operator sdk.ValAddress) []byte { return append([]byte{licencePrefix[0]}, operator...) }
func neverKey(address sdk.AccAddress) []byte    { return append([]byte{neverPrefix[0]}, address...) }

func (k Keeper) setLicence(ctx context.Context, l Licence) error {
	operator, err := sdk.ValAddressFromBech32(l.Operator)
	if err != nil {
		return err
	}
	data, err := l.Marshal()
	if err != nil {
		return err
	}
	return k.store.OpenKVStore(ctx).Set(licenceKey(operator), data)
}

func (k Keeper) licences(ctx context.Context) ([]Licence, error) {
	it, err := k.store.OpenKVStore(ctx).Iterator(licencePrefix, storetypes.PrefixEndBytes(licencePrefix))
	if err != nil {
		return nil, err
	}
	defer it.Close()
	var all []Licence
	for ; it.Valid(); it.Next() {
		var l Licence
		if err := l.Unmarshal(it.Value()); err != nil {
			return nil, err
		}
		all = append(all, l)
	}
	return all, nil
}

// mayOperate is the licence check, "proof of NFT" in the Charter.
func (k Keeper) mayOperate(ctx context.Context, operator sdk.ValAddress) error {
	data, err := k.store.OpenKVStore(ctx).Get(licenceKey(operator))
	if err != nil {
		return err
	}
	if data == nil {
		return errors.New("a validator needs a licence granted by the Assembly")
	}
	var l Licence
	if err := l.Unmarshal(data); err != nil {
		return err
	}
	if l.Revoked || sdk.UnwrapSDKContext(ctx).BlockTime().Unix() >= l.Until {
		return errors.New("this validator licence is no longer valid")
	}
	return nil
}

// revokeLiars takes the licence of everyone caught signing two different blocks. It never comes back.
func (k Keeper) revokeLiars(ctx context.Context) error {
	all, err := k.licences(ctx)
	if err != nil {
		return err
	}
	for _, l := range all {
		if l.Revoked {
			continue
		}
		operator, err := sdk.ValAddressFromBech32(l.Operator)
		if err != nil {
			return err
		}
		validator, err := k.staking.GetValidator(ctx, operator)
		if err != nil {
			continue // licensed, and not a validator yet
		}
		signer, err := validator.GetConsAddr()
		if err != nil {
			return err
		}
		if k.slashing.IsTombstoned(ctx, signer) {
			l.Revoked = true
			if err := k.setLicence(ctx, l); err != nil {
				return err
			}
		}
	}
	return nil
}

// ---------- Pay ----------

var payDivisor = new(big.Int).Mul(big.NewInt(100), big.NewInt(yearNanos))

// due reads what is owed, as a fraction with payDivisor below the line, so no block loses its rounding.
func (k Keeper) due(ctx context.Context) (*big.Int, error) {
	data, err := k.store.OpenKVStore(ctx).Get(payOwedKey)
	return new(big.Int).SetBytes(data), err
}

// pay moves the validators' 5% a year from the reserve to the fee collector, which x/distribution
// shares out by stake. What the reserve cannot pay stays owed.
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
	bonded, err := k.staking.TotalValidatorPower(ctx)
	if err != nil {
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
		coins := sdk.NewCoins(sdk.NewCoin(Denom, amount))
		if err := k.bank.SendCoinsFromModuleToModule(ctx, ReserveName, authtypes.FeeCollectorName, coins); err != nil {
			return err
		}
		owed.Sub(owed, new(big.Int).Mul(amount.BigInt(), payDivisor))
	}
	return kv.Set(payOwedKey, owed.Bytes())
}

// BeginBlock runs before x/distribution shares out the fee collector.
func (k Keeper) BeginBlock(ctx context.Context) error {
	if err := k.revokeLiars(ctx); err != nil {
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
