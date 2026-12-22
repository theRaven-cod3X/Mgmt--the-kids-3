package dukat

import (
	"context"

	"cosmossdk.io/math"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"
)

// The Assembly decides how much of the treasury secures the chain. It goes to the validators in equal parts
// (the Charter, Part X), so nobody can choose a favourite, and what it earns goes back to the treasury. How much
// is not written here: until the members vote, it is nothing.

const (
	// shareGas is charged for each validator in place of what the store would cost, so that a full set of 99
	// still fits in one block.
	shareGas = 100_000
	// Differences below one dukát stay as they are.
	shareDust = 1_000_000
)

func (k Keeper) treasuryStake(ctx context.Context) (math.Int, error) {
	data, err := k.store.OpenKVStore(ctx).Get(stakeKey)
	if err != nil || data == nil {
		return math.ZeroInt(), err
	}
	var n math.Int
	return n, n.Unmarshal(data)
}

func (k Keeper) stakeTreasury(ctx context.Context, total math.Int) error {
	data, err := total.Marshal()
	if err != nil {
		return err
	}
	if err := k.store.OpenKVStore(ctx).Set(stakeKey, data); err != nil {
		return err
	}
	return k.shareStake(ctx, total)
}

// atWork lists the validators with a valid licence that are not in jail.
func (k Keeper) atWork(ctx context.Context) ([]sdk.ValAddress, error) {
	all, err := k.staking.GetAllValidators(ctx)
	if err != nil {
		return nil, err
	}
	var working []sdk.ValAddress
	for _, v := range all {
		operator, err := sdk.ValAddressFromBech32(v.GetOperator())
		if err != nil {
			return nil, err
		}
		if !v.Jailed && k.mayOperate(ctx, operator) == nil {
			working = append(working, operator)
		}
	}
	return working, nil
}

// shareStake makes the treasury's delegations add up to total, the same for every validator at work and nothing
// for the others. Equal parts never lift anyone over the cap: with four or more validators, they only bring the
// shares closer together. What is taken back is free after the usual 21 days.
func (k Keeper) shareStake(ctx context.Context, total math.Int) error {
	treasury, err := sdk.AccAddressFromBech32(k.assembly.Authority)
	if err != nil {
		return err
	}
	working, err := k.atWork(ctx)
	if err != nil {
		return err
	}
	if len(working) == 0 && total.IsPositive() {
		return sdkerrors.ErrInvalidRequest.Wrap("no validator is at work")
	}
	delegations, err := k.staking.GetAllDelegatorDelegations(ctx, treasury)
	if err != nil {
		return err
	}
	outer := sdk.UnwrapSDKContext(ctx)
	outer.GasMeter().ConsumeGas(uint64(len(working)+len(delegations))*shareGas, "sharing the treasury's stake")
	ctx = outer.WithGasMeter(storetypes.NewInfiniteGasMeter())

	target := map[string]math.Int{}
	for _, operator := range working {
		target[operator.String()] = total.QuoRaw(int64(len(working)))
	}
	held := map[string]math.Int{}
	for _, d := range delegations {
		operator, err := sdk.ValAddressFromBech32(d.GetValidatorAddr())
		if err != nil {
			return err
		}
		if _, err := k.distr.WithdrawDelegationRewards(ctx, treasury, operator); err != nil {
			return err
		}
		v, err := k.staking.GetValidator(ctx, operator)
		if err != nil {
			return err
		}
		now := v.TokensFromShares(d.Shares).TruncateInt()
		held[operator.String()] = now
		want, works := target[operator.String()]
		if works && now.Sub(want).LT(math.NewInt(shareDust)) && want.IsPositive() {
			continue
		}
		shares := d.Shares // all of it, unless a part stays
		if works && want.IsPositive() {
			if shares, err = k.staking.ValidateUnbondAmount(ctx, treasury, operator, now.Sub(want)); err != nil {
				return err
			}
		}
		if _, _, err := k.staking.Undelegate(ctx, treasury, operator, shares); err != nil {
			return err
		}
	}
	for _, operator := range working {
		more := target[operator.String()]
		if now, ok := held[operator.String()]; ok {
			more = more.Sub(now)
		}
		if more.LT(math.NewInt(shareDust)) {
			continue
		}
		v, err := k.staking.GetValidator(ctx, operator)
		if err != nil {
			return err
		}
		if _, err := k.staking.Delegate(ctx, treasury, more, stakingtypes.Unbonded, v, true); err != nil {
			return err
		}
	}
	return nil
}
