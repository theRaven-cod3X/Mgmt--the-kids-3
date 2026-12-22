package dukat

import (
	"context"

	"cosmossdk.io/core/header"
	"cosmossdk.io/math"

	sdk "github.com/cosmos/cosmos-sdk/types"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"
)

// Hooks put the Charter's checks inside x/staking itself. An error undoes the whole message, however it
// arrived: in a plain transaction, through authz or in a genesis transaction.
type Hooks struct{ k Keeper }

var _ stakingtypes.StakingHooks = Hooks{}

func (k Keeper) Hooks() Hooks { return Hooks{k} }

func (h Hooks) AfterValidatorCreated(ctx context.Context, operator sdk.ValAddress) error {
	return h.k.checkNewValidator(ctx, operator)
}

func (h Hooks) BeforeDelegationCreated(ctx context.Context, _ sdk.AccAddress, operator sdk.ValAddress) error {
	return h.k.noteStake(ctx, operator)
}

func (h Hooks) BeforeDelegationSharesModified(ctx context.Context, _ sdk.AccAddress, operator sdk.ValAddress) error {
	return h.k.noteStake(ctx, operator)
}

func (h Hooks) AfterDelegationModified(ctx context.Context, from sdk.AccAddress, operator sdk.ValAddress) error {
	return h.k.checkStake(ctx, from, operator)
}

func (Hooks) BeforeValidatorModified(context.Context, sdk.ValAddress) error { return nil }
func (Hooks) AfterValidatorRemoved(context.Context, sdk.ConsAddress, sdk.ValAddress) error {
	return nil
}
func (Hooks) AfterValidatorConsKeyUpdated(context.Context, sdk.ConsAddress, sdk.ConsAddress, sdk.ValAddress) error {
	return nil
}
func (Hooks) AfterValidatorBonded(context.Context, sdk.ConsAddress, sdk.ValAddress) error {
	return nil
}
func (Hooks) AfterValidatorBeginUnbonding(context.Context, sdk.ConsAddress, sdk.ValAddress) error {
	return nil
}
func (Hooks) BeforeDelegationRemoved(context.Context, sdk.AccAddress, sdk.ValAddress) error {
	return nil
}
func (h Hooks) BeforeValidatorSlashed(ctx context.Context, operator sdk.ValAddress, fraction math.LegacyDec) error {
	return h.k.noteJail(ctx, operator, fraction)
}
func (Hooks) AfterUnbondingInitiated(context.Context, uint64) error { return nil }

// headers gives the world keeper the height consensus agreed on.
type headers struct{}

func (headers) GetHeaderInfo(ctx context.Context) header.Info {
	return sdk.UnwrapSDKContext(ctx).HeaderInfo()
}
