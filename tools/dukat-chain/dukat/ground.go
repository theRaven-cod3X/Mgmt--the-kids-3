package dukat

import (
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"time"

	"cosmossdk.io/math"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	stakingkeeper "github.com/cosmos/cosmos-sdk/x/staking/keeper"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"
)

// What the planet (../mining/planet.go) needs from the validators' side: who signed a block, a reward and a punishment.

// Operator is whose validator signs with this key.
func (k Keeper) Operator(ctx context.Context, signer sdk.ConsAddress) (string, error) {
	v, err := k.staking.GetValidatorByConsAddr(ctx, signer)
	return v.GetOperator(), err
}

// PayGround pays whoever found new ground for the planet: a quarter of the grounds' part of a day, if so much waits
// (budget.go). No dukát is made for it, and an empty pool pays nothing.
func (k Keeper) PayGround(ctx context.Context, operator string) (math.Int, error) {
	b, err := k.budget(ctx)
	if err != nil {
		return math.ZeroInt(), err
	}
	day, err := k.dayBudget(ctx, b)
	if err != nil {
		return math.ZeroInt(), err
	}
	share := math.MinInt(day.QuoRaw(3).QuoRaw(groundsADay), b.ground)
	if !share.IsPositive() {
		return math.ZeroInt(), nil
	}
	who, err := sdk.ValAddressFromBech32(operator)
	if err != nil {
		return math.ZeroInt(), err
	}
	b.ground = b.ground.Sub(share)
	if err := k.spend(ctx, &b, sdk.AccAddress(who), share); err != nil {
		return math.ZeroInt(), err
	}
	return share, k.setBudget(ctx, b)
}

// PunishGround takes 5% of a validator's stake, as for another lie, but leaves it its licence and its place.
func (k Keeper) PunishGround(ctx context.Context, signer sdk.ConsAddress) (math.Int, error) {
	before, err := k.staking.GetValidatorByConsAddr(ctx, signer)
	if err != nil {
		return math.ZeroInt(), err
	}
	part, err := k.slashing.SlashFractionDoubleSign(ctx)
	if err != nil {
		return math.ZeroInt(), err
	}
	power := before.GetConsensusPower(k.staking.PowerReduction(ctx))
	if err := k.slashing.Slash(ctx, signer, part, power, sdk.UnwrapSDKContext(ctx).BlockHeight()); err != nil {
		return math.ZeroInt(), err
	}
	after, err := k.staking.GetValidatorByConsAddr(ctx, signer)
	if err != nil {
		return math.ZeroInt(), err
	}
	return before.Tokens.Sub(after.Tokens), k.noteShort(ctx, after)
}

// ---------- Below 1,000 dukáty ----------

// topUpTime is how long an operator has to bring its own stake back to SelfBond after a punishment for false ground.
const topUpTime = 30 * 24 * time.Hour

func shortKey(operator sdk.ValAddress) []byte { return append(bytes.Clone(shortPrefix), operator...) }

// ownStake is what the operator itself has bonded, counted as x/staking counts it when a validator comes back.
func (k Keeper) ownStake(ctx context.Context, v stakingtypes.Validator) (math.Int, error) {
	operator, err := sdk.ValAddressFromBech32(v.GetOperator())
	if err != nil {
		return math.ZeroInt(), err
	}
	own, err := k.staking.GetDelegation(ctx, sdk.AccAddress(operator), operator)
	if errors.Is(err, stakingtypes.ErrNoDelegation) {
		return math.ZeroInt(), nil
	} else if err != nil {
		return math.ZeroInt(), err
	}
	return v.TokensFromShares(own.Shares).TruncateInt(), nil
}

// noteShort starts the time to top up. Another punishment in that time does not make it longer.
func (k Keeper) noteShort(ctx context.Context, v stakingtypes.Validator) error {
	operator, err := sdk.ValAddressFromBech32(v.GetOperator())
	if err != nil {
		return err
	}
	kv := k.store.OpenKVStore(ctx)
	if there, err := kv.Has(shortKey(operator)); err != nil || there {
		return err
	}
	if own, err := k.ownStake(ctx, v); err != nil || own.GTE(SelfBond) {
		return err
	}
	until := sdk.UnwrapSDKContext(ctx).BlockTime().Add(topUpTime).Unix()
	return kv.Set(shortKey(operator), binary.BigEndian.AppendUint64(nil, uint64(until)))
}

// TopUpBy is until when an operator has time, in Unix seconds, or 0 if it has enough or rests already.
func (k Keeper) TopUpBy(ctx context.Context, operator string) (int64, error) {
	who, err := sdk.ValAddressFromBech32(operator)
	if err != nil {
		return 0, err
	}
	data, err := k.store.OpenKVStore(ctx).Get(shortKey(who))
	if err != nil || len(data) != 8 {
		return 0, err
	}
	return int64(binary.BigEndian.Uint64(data)), nil
}

// restShort lets a validator rest whose time to top up is over. It keeps its licence, and comes back with the ordinary
// unjail message, which x/staking accepts only with the whole SelfBond. As everywhere, nobody has to leave while fewer
// than MinValidators others would stay: atWork counts it too.
func (k Keeper) restShort(ctx context.Context, atWork int) error {
	kv := k.store.OpenKVStore(ctx)
	it, err := kv.Iterator(shortPrefix, storetypes.PrefixEndBytes(shortPrefix))
	if err != nil {
		return err
	}
	type short struct {
		operator sdk.ValAddress
		until    int64
	}
	var all []short
	for ; it.Valid(); it.Next() {
		all = append(all, short{bytes.Clone(it.Key()[len(shortPrefix):]), int64(binary.BigEndian.Uint64(it.Value()))})
	}
	if err := it.Close(); err != nil {
		return err
	}
	now := sdk.UnwrapSDKContext(ctx).BlockTime().Unix()
	for _, s := range all {
		v, err := k.staking.GetValidator(ctx, s.operator)
		gone := errors.Is(err, stakingtypes.ErrNoValidatorFound)
		if err != nil && !gone {
			return err
		}
		if !gone {
			own, err := k.ownStake(ctx, v)
			if err != nil {
				return err
			}
			if gone = own.GTE(SelfBond) || v.Jailed; !gone && now >= s.until && (atWork > MinValidators || !v.IsBonded()) {
				signer, err := v.GetConsAddr()
				if err != nil {
					return err
				}
				if err := k.slashing.Jail(ctx, signer); err != nil {
					return err
				}
				gone = true
				atWork--
			}
		}
		if gone {
			if err := kv.Delete(shortKey(s.operator)); err != nil {
				return err
			}
		}
	}
	return nil
}

// ---------- Staying away ----------

// sleepCuts is what staying away costs, in hundredths of a percent of the stake: the first rest within a year, the
// second, and every one from the third on (the owner's choice of 26 December 2026).
var sleepCuts = []int64{10, 100, 500}

// Absences is x/staking for x/slashing. A validator that stays away for long rests until it comes back, and three such
// times in a year put its recall to the vote. Each rest costs a part of the stake, and more each time.
type Absences struct {
	*stakingkeeper.Keeper
	watch Keeper
}

func (a *Absences) Watch(k Keeper) { a.watch = k }

func (a *Absences) SlashWithInfractionReason(ctx context.Context, signer sdk.ConsAddress, height, power int64, part math.LegacyDec, why stakingtypes.Infraction) (math.Int, error) {
	if why != stakingtypes.Infraction_INFRACTION_DOWNTIME {
		return a.Keeper.SlashWithInfractionReason(ctx, signer, height, power, part, why)
	}
	v, err := a.GetValidatorByConsAddr(ctx, signer)
	if err != nil {
		return math.ZeroInt(), err
	}
	operator, err := sdk.ValAddressFromBech32(v.GetOperator())
	if err != nil {
		return math.ZeroInt(), err
	}
	rests, err := a.watch.noteAbsence(ctx, operator)
	if err != nil || rests == 0 {
		return math.ZeroInt(), err
	}
	cut := math.LegacyNewDecWithPrec(sleepCuts[min(rests, len(sleepCuts))-1], 4)
	return a.Keeper.SlashWithInfractionReason(ctx, signer, height, power, cut, why)
}
