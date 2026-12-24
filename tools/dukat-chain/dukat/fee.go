package dukat

import (
	"context"
	"fmt"
	gomath "math"

	"cosmossdk.io/math"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
)

// The base fee works as on Ethereum (EIP-1559). Its price rises after a block that is more than half full and
// falls after one that is less, by at most an eighth, and the chain burns it. What a transaction offers above
// the base fee is a tip, which x/distribution shares out with the validators' pay.
//
// A transaction pays for the gas it asks for, used or not. That is how the SDK charges fees and how CometBFT
// fills a block, so a block counts as full by the same measure.

const (
	// feeFloor is the lowest price, in micro-dukáty for a million gas. An ordinary payment then costs
	// about 0.0001 dukát. Without a floor the price would sink to nothing and could never rise again.
	feeFloor = 1_000
	gasUnit  = 1_000_000
	// feeStep is the part of the price that one block may change: an eighth, 12.5%.
	feeStep = 8
)

// GasPrice is what a million gas costs in the next block, in micro-dukáty.
func (k Keeper) GasPrice(ctx context.Context) (math.Int, error) {
	data, err := k.store.OpenKVStore(ctx).Get(gasPriceKey)
	if err != nil || data == nil {
		return math.NewInt(feeFloor), err
	}
	var price math.Int
	return price, price.Unmarshal(data)
}

// baseFee rounds up, so nothing is free.
func (k Keeper) baseFee(ctx context.Context, gas uint64) (math.Int, error) {
	price, err := k.GasPrice(ctx)
	if err != nil {
		return math.Int{}, err
	}
	return price.Mul(math.NewIntFromUint64(gas)).AddRaw(gasUnit - 1).QuoRaw(gasUnit), nil
}

func feeOf(tx sdk.Tx) (sdk.FeeTx, error) {
	paid, ok := tx.(sdk.FeeTx)
	if !ok {
		return nil, sdkerrors.ErrTxDecode.Wrap("this transaction has no fee")
	}
	return paid, nil
}

// CheckFee refuses a transaction that does not cover the base fee. It takes the place of the SDK's
// minimum-gas-prices, which every validator could set differently. The priority is the tip per million gas, without what
// is spoken for: the carrying fees of its payments (../envelope).
func (k Keeper) CheckFee(ctx sdk.Context, tx sdk.Tx, spoken math.Int) (sdk.Coins, int64, error) {
	paid, err := feeOf(tx)
	if err != nil {
		return nil, 0, err
	}
	fee, gas := paid.GetFee(), paid.GetGas()
	base, err := k.baseFee(ctx, gas)
	if err != nil {
		return nil, 0, err
	}
	tip := fee.AmountOf(Denom).Sub(base).Sub(spoken)
	if tip.IsNegative() || len(fee) != 1 {
		return nil, 0, sdkerrors.ErrInsufficientFee.Wrapf("%d gas costs %s%s now, and this offers %s", gas, base, Denom, fee)
	}
	priority := int64(gomath.MaxInt64)
	if p := tip.MulRaw(gasUnit).Quo(math.NewIntFromUint64(gas)); p.IsInt64() {
		priority = p.Int64()
	}
	return fee, priority, nil
}

// Tip is what a transaction offers above the base fee.
func (k Keeper) Tip(ctx context.Context, tx sdk.Tx) (math.Int, error) {
	paid, err := feeOf(tx)
	if err != nil {
		return math.Int{}, err
	}
	base, err := k.baseFee(ctx, paid.GetGas())
	return paid.GetFee().AmountOf(Denom).Sub(base), err
}

// BurnBaseFee runs after a transaction has paid. It counts the transaction's gas towards the block.
func (k Keeper) BurnBaseFee(ctx sdk.Context, tx sdk.Tx) error {
	paid, err := feeOf(tx)
	if err != nil {
		return err
	}
	base, err := k.baseFee(ctx, paid.GetGas())
	if err != nil {
		return err
	}
	if err := k.bank.BurnCoins(ctx, authtypes.FeeCollectorName, sdk.NewCoins(sdk.NewCoin(Denom, base))); err != nil {
		return err
	}
	if ctx.ExecMode() != sdk.ExecModeFinalize {
		return nil
	}
	gas, err := k.blockGas(ctx)
	if err != nil {
		return err
	}
	gas += paid.GetGas()
	// An honest proposer never fills a block past its limit. This holds the others to it.
	if limit := gasLimit(ctx); limit > 0 && gas > limit {
		return sdkerrors.ErrOutOfGas.Wrapf("a block holds %d gas", limit)
	}
	return k.transient.OpenTransientStore(ctx).Set(blockGasKey, sdk.Uint64ToBigEndian(gas))
}

func (k Keeper) blockGas(ctx context.Context) (uint64, error) {
	data, err := k.transient.OpenTransientStore(ctx).Get(blockGasKey)
	if err != nil || data == nil {
		return 0, err
	}
	return sdk.BigEndianToUint64(data), nil
}

// gasLimit is what one block may hold, or 0 for no limit.
func gasLimit(ctx sdk.Context) uint64 {
	if block := ctx.ConsensusParams().Block; block != nil && block.MaxGas > 0 {
		return uint64(block.MaxGas)
	}
	return 0
}

// EndBlock sets the price for the next block.
func (k Keeper) EndBlock(ctx context.Context) error {
	target := gasLimit(sdk.UnwrapSDKContext(ctx)) / 2
	if target == 0 {
		return nil
	}
	gas, err := k.blockGas(ctx)
	if err != nil {
		return err
	}
	price, err := k.GasPrice(ctx)
	if err != nil {
		return err
	}
	next := nextGasPrice(price, gas, target)
	if next.Equal(price) {
		return nil
	}
	data, err := next.Marshal()
	if err != nil {
		return fmt.Errorf("gas price: %w", err)
	}
	return k.store.OpenKVStore(ctx).Set(gasPriceKey, data)
}

func nextGasPrice(price math.Int, gas, target uint64) math.Int {
	move := func(off uint64) math.Int {
		return price.Mul(math.NewIntFromUint64(min(off, target))).Quo(math.NewIntFromUint64(target)).QuoRaw(feeStep)
	}
	switch {
	case gas > target:
		return price.Add(math.MaxInt(move(gas-target), math.OneInt()))
	case gas < target:
		return math.MaxInt(price.Sub(move(target-gas)), math.NewInt(feeFloor))
	}
	return price
}

func (s server) Fee(ctx context.Context, _ *QueryFeeRequest) (*QueryFeeResponse, error) {
	price, err := s.GasPrice(ctx)
	if err != nil {
		return nil, err
	}
	return &QueryFeeResponse{GasPrice: price.String(), Floor: fmt.Sprint(feeFloor)}, nil
}
