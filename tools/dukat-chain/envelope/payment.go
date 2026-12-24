package envelope

import (
	"context"

	"cosmossdk.io/math"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	"github.com/cosmos/cosmos-sdk/x/authz"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// The carrying fee comes out of the fee that the sender signed, after the base fee has been burned. So nobody ever pays more
// than their wallet showed them, whatever a contract does with their transaction.

// offer is what a transaction's fee has left for its payments.
type offer struct {
	left     math.Int
	estimate bool // a simulation: nothing is paid
}

type offerKey struct{}

// WithOffer lets the payments of one transaction be carried. Coins that move outside of a transaction are no payments.
func WithOffer(ctx sdk.Context, left math.Int, estimate bool) sdk.Context {
	return ctx.WithValue(offerKey{}, &offer{left, estimate})
}

func (k Keeper) isPayment(from, to sdk.AccAddress, n math.Int) bool {
	return n.IsPositive() && !k.free[from.String()] && !k.free[to.String()]
}

// OnSend sees every transfer of coins on the chain before it happens (x/bank's send restriction), also those inside contracts
// and those that one account makes for another.
func (k Keeper) OnSend(goCtx context.Context, from, to sdk.AccAddress, sent sdk.Coins) (sdk.AccAddress, error) {
	ctx := sdk.UnwrapSDKContext(goCtx)
	o, ok := ctx.Value(offerKey{}).(*offer)
	n := sent.AmountOf(dukat.Denom)
	if !ok || !k.isPayment(from, to, n) {
		return to, nil
	}
	ctx.GasMeter().ConsumeGas(carryGas, "carry a payment")
	quiet := ctx.WithGasMeter(storetypes.NewInfiniteGasMeter()).WithEventManager(sdk.NewEventManager())
	r, err := k.GetRules(quiet)
	if err != nil {
		return to, err
	}
	class, fee := r.class(n)
	if o.estimate { // a wallet adds up these fees before it asks for a signature
		ctx.EventManager().EmitEvent(paid("", "estimate", fee))
		return to, nil
	}
	if o.left.LT(fee) {
		return to, tooLittle(fee, o.left)
	}
	o.left = o.left.Sub(fee)
	world, how, err := k.carry(quiet, r, class, fee)
	if err != nil {
		return to, err
	}
	ctx.EventManager().EmitEvent(paid(world, how, fee))
	return to, nil
}

const paidEvent = "payment_carried"

func paid(world, how string, fee math.Int) sdk.Event {
	return sdk.NewEvent(paidEvent, sdk.NewAttribute("world", world), sdk.NewAttribute("how", how), sdk.NewAttribute("fee", fee.String()))
}

// FeesIn adds up the carrying fees that a transaction's result, or an estimate of it, tells of.
func FeesIn(res *sdk.Result) math.Int {
	sum := math.ZeroInt()
	for _, e := range res.Events {
		if e.Type != paidEvent {
			continue
		}
		for _, a := range e.Attributes {
			if n, ok := math.NewIntFromString(a.Value); ok && a.Key == "fee" {
				sum = sum.Add(n)
			}
		}
	}
	return sum
}

func tooLittle(fee, left math.Int) error {
	return sdkerrors.ErrInsufficientFee.Wrapf("carrying these payments costs %s%s on top of the gas, and this offers %s", fee, dukat.Denom, left)
}

// FeeFor is the carrying fee of the payments that these messages plainly make. A contract may make more.
func (k Keeper) FeeFor(r Rules, msgs []sdk.Msg) math.Int {
	sum := math.ZeroInt()
	pay := func(from, to string, sent sdk.Coins) {
		a, err := sdk.AccAddressFromBech32(from)
		b, err2 := sdk.AccAddressFromBech32(to)
		if n := sent.AmountOf(dukat.Denom); err == nil && err2 == nil && k.isPayment(a, b, n) {
			sum = sum.Add(r.FeeFor(n))
		}
	}
	for _, msg := range msgs {
		switch m := msg.(type) {
		case *banktypes.MsgSend:
			pay(m.FromAddress, m.ToAddress, m.Amount)
		case *banktypes.MsgMultiSend:
			for _, out := range m.Outputs {
				if len(m.Inputs) == 1 {
					pay(m.Inputs[0].Address, out.Address, out.Coins)
				}
			}
		case *authz.MsgExec:
			if inner, err := m.GetMessages(); err == nil {
				sum = sum.Add(k.FeeFor(r, inner))
			}
		}
	}
	return sum
}

// CheckOffer refuses a transaction before it pays anything, if its fee plainly cannot carry its payments.
func (k Keeper) CheckOffer(ctx sdk.Context, msgs []sdk.Msg, left math.Int) (math.Int, error) {
	r, err := k.GetRules(ctx)
	if err != nil {
		return math.Int{}, err
	}
	fee := k.FeeFor(r, msgs)
	if left.LT(fee) {
		return fee, tooLittle(fee, left)
	}
	return fee, nil
}
