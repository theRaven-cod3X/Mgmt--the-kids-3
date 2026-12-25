package dukat

import (
	"context"
	"errors"
	"slices"
	"time"

	"cosmossdk.io/math"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	slashingtypes "github.com/cosmos/cosmos-sdk/x/slashing/types"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"
)

const (
	// maxLicenceYears is the Senate's term of three years, and room to vote before the term begins.
	maxLicenceYears = 4
	// jailsBeforeRecall this many times in a year puts a recall to the vote.
	jailsBeforeRecall = 3
	// senateCheck is how many blocks pass between two looks for a senator who runs a validator.
	senateCheck = 100
)

// held is how long a validator without a licence stays out: until it gets one again.
var held = time.Date(9999, 1, 1, 0, 0, 0, 0, time.UTC)

func licenceKey(operator sdk.ValAddress) []byte { return append([]byte{licencePrefix[0]}, operator...) }
func neverKey(address sdk.AccAddress) []byte    { return append([]byte{neverPrefix[0]}, address...) }

func (l Licence) valid(ctx context.Context) bool {
	return !l.Revoked && sdk.UnwrapSDKContext(ctx).BlockTime().Unix() < l.Until
}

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

func (k Keeper) licence(ctx context.Context, operator sdk.ValAddress) (l Licence, found bool, err error) {
	data, err := k.store.OpenKVStore(ctx).Get(licenceKey(operator))
	if err != nil || data == nil {
		return l, false, err
	}
	return l, true, l.Unmarshal(data)
}

// Licence is an operator's licence, if there ever was one.
func (k Keeper) Licence(ctx context.Context, operator sdk.ValAddress) (Licence, bool, error) {
	return k.licence(ctx, operator)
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
	l, found, err := k.licence(ctx, operator)
	if err != nil {
		return err
	}
	if !found {
		return errors.New("a validator needs a licence granted by the Assembly")
	}
	if !l.valid(ctx) {
		return errors.New("this validator licence is no longer valid")
	}
	senator, err := k.inSenate(ctx, operator)
	if err != nil {
		return err
	}
	if senator {
		return errSenator
	}
	return nil
}

var errSenator = errors.New("a senator does not run a validator: those who propose do not also keep the chain")

func (k Keeper) inSenate(ctx context.Context, operator sdk.ValAddress) (bool, error) {
	if k.assembly.InSenate == nil {
		return false, nil
	}
	return k.assembly.InSenate(ctx, sdk.AccAddress(operator))
}

// grant gives a licence, or confirms it for the next term.
func (k Keeper) grant(ctx context.Context, operator sdk.ValAddress, until int64) error {
	now := sdk.UnwrapSDKContext(ctx).BlockTime()
	if until <= now.Unix() || until > now.AddDate(maxLicenceYears, 0, 0).Unix() {
		return sdkerrors.ErrInvalidRequest.Wrap("a licence runs to the end of a Senate's term")
	}
	if k.assembly.IsMember != nil {
		member, err := k.assembly.IsMember(ctx, sdk.AccAddress(operator))
		if err != nil {
			return err
		}
		if !member {
			return sdkerrors.ErrInvalidRequest.Wrap("only a member runs a validator")
		}
	}
	senator, err := k.inSenate(ctx, operator)
	if err != nil {
		return err
	}
	if senator {
		return sdkerrors.ErrInvalidRequest.Wrap(errSenator.Error())
	}
	all, err := k.licences(ctx)
	if err != nil {
		return err
	}
	l, seats := Licence{Operator: operator.String()}, 0
	for _, other := range all {
		if other.Operator == l.Operator {
			l = other
		} else if other.valid(ctx) {
			seats++
		}
	}
	if l.Lied {
		return sdkerrors.ErrInvalidRequest.Wrap("this operator signed two different blocks and never gets a licence again")
	}
	if seats >= MaxValidators {
		return sdkerrors.ErrInvalidRequest.Wrapf("there are %d seats, and all are taken", MaxValidators)
	}
	l.Until, l.Revoked = until, false
	if err := k.setLicence(ctx, l); err != nil {
		return err
	}
	return k.release(ctx, operator)
}

// revoke takes a licence back. keepLicences does the rest at the next block.
func (k Keeper) revoke(ctx context.Context, operator sdk.ValAddress) error {
	l, found, err := k.licence(ctx, operator)
	if err != nil {
		return err
	}
	if !found || l.Revoked {
		return sdkerrors.ErrInvalidRequest.Wrap("this operator holds no licence")
	}
	l.Revoked = true
	return k.setLicence(ctx, l)
}

// keepLicences runs at every block. It takes the licence of everyone caught signing two different blocks, and
// removes validators whose licence was revoked or has run out.
//
// Now and then it also looks for a validator whose operator has come to sit in the Senate.
//
// A validator leaves only while at least MinValidators licensed ones stay at work. Without that floor, all
// licences ending on the same day would stop the chain, and with it the vote that could confirm them.
func (k Keeper) keepLicences(ctx context.Context) error {
	all, err := k.licences(ctx)
	if err != nil {
		return err
	}
	look := sdk.UnwrapSDKContext(ctx).BlockHeight()%senateCheck == 0
	var leaving []stakingtypes.Validator
	atWork := 0
	for _, l := range all {
		operator, err := sdk.ValAddressFromBech32(l.Operator)
		if err != nil {
			return err
		}
		validator, err := k.staking.GetValidator(ctx, operator)
		if errors.Is(err, stakingtypes.ErrNoValidatorFound) {
			continue // licensed, and not a validator yet
		} else if err != nil {
			return err
		}
		signer, err := validator.GetConsAddr()
		if err != nil {
			return err
		}
		if !l.Lied && k.slashing.IsTombstoned(ctx, signer) {
			l.Revoked, l.Lied = true, true
			if err := k.setLicence(ctx, l); err != nil {
				return err
			}
		}
		senator := false
		if look && !validator.Jailed {
			if senator, err = k.inSenate(ctx, operator); err != nil {
				return err
			}
		}
		switch {
		case !l.valid(ctx) || senator:
			leaving = append(leaving, validator)
		case validator.IsBonded() && !validator.Jailed:
			atWork++
		}
	}
	if atWork < MinValidators {
		return nil
	}
	for _, v := range leaving {
		if err := k.hold(ctx, v); err != nil {
			return err
		}
	}
	return nil
}

// hold jails a validator until its operator has a licence again. Its stake is not touched: whoever delegated
// to it may take it back as from any other validator.
func (k Keeper) hold(ctx context.Context, v stakingtypes.Validator) error {
	signer, err := v.GetConsAddr()
	if err != nil {
		return err
	}
	if !v.Jailed {
		if err := k.slashing.Jail(ctx, signer); err != nil {
			return err
		}
	}
	info, err := k.slashing.GetValidatorSigningInfo(ctx, signer)
	if errors.Is(err, slashingtypes.ErrNoSigningInfoFound) {
		return nil // it never signed a block, so there is no record to mark; the next block jails it again
	} else if err != nil {
		return err
	}
	if info.Tombstoned || info.JailedUntil.Equal(held) {
		return nil
	}
	return k.slashing.JailUntil(ctx, signer, held)
}

// release lets a validator that hold put away come back: its operator sends the ordinary unjail message.
func (k Keeper) release(ctx context.Context, operator sdk.ValAddress) error {
	v, err := k.staking.GetValidator(ctx, operator)
	if errors.Is(err, stakingtypes.ErrNoValidatorFound) {
		return nil
	} else if err != nil {
		return err
	}
	signer, err := v.GetConsAddr()
	if err != nil {
		return err
	}
	info, err := k.slashing.GetValidatorSigningInfo(ctx, signer)
	if errors.Is(err, slashingtypes.ErrNoSigningInfoFound) {
		return nil
	} else if err != nil {
		return err
	}
	if info.Tombstoned || !info.JailedUntil.Equal(held) {
		return nil
	}
	return k.slashing.JailUntil(ctx, signer, sdk.UnwrapSDKContext(ctx).BlockTime())
}

// recentJails keeps the last year of a validator's jails.
func (l Licence) recentJails(ctx context.Context) []int64 {
	yearAgo := sdk.UnwrapSDKContext(ctx).BlockTime().Add(-time.Duration(yearNanos)).Unix()
	return slices.DeleteFunc(slices.Clone(l.Jails), func(at int64) bool { return at <= yearAgo })
}

// noteJail counts a jail for staying away. x/slashing slashes once for each, by its own small fraction.
func (k Keeper) noteJail(ctx context.Context, operator sdk.ValAddress, fraction math.LegacyDec) error {
	lie, err := k.slashing.SlashFractionDoubleSign(ctx)
	if err != nil || fraction.GTE(lie) {
		return err
	}
	l, found, err := k.licence(ctx, operator)
	if err != nil || !found {
		return err
	}
	c := sdk.UnwrapSDKContext(ctx)
	l.Jails = append(l.recentJails(ctx), c.BlockTime().Unix())
	if len(l.Jails) == jailsBeforeRecall {
		c.EventManager().EmitEvent(sdk.NewEvent("recall_due", sdk.NewAttribute("operator", l.Operator)))
	}
	return k.setLicence(ctx, l)
}
