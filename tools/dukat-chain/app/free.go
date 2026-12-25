package app

import (
	"bytes"
	"context"
	"encoding/json"

	"cosmossdk.io/math"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	"github.com/cosmos/cosmos-sdk/x/auth/ante"

	wasmtypes "github.com/CosmWasm/wasmd/x/wasm/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// Democracy is free (the Charter, Part I): voting, proposing, endorsing and serving cost a member nothing.
// Neither does the daily report that shares out the validators' jobs. A
// transaction that only does such things names the treasury as the one who pays its fee, and the treasury pays. It is
// the SDK's own fee grant, except that nobody has to grant it.

// mostFree is the largest fee the treasury pays for one transaction: 0.05 dukát. An ordinary vote costs about 0.0005.
const mostFree = 50_000

// treasuryPays stands in front of the SDK's fee grants.
type treasuryPays struct {
	ante.FeegrantKeeper
	app *App
}

func (t treasuryPays) UseGrantedFees(ctx context.Context, granter, grantee sdk.AccAddress, fee sdk.Coins, msgs []sdk.Msg) error {
	if !granter.Equals(assemblyAddress()) {
		return t.FeegrantKeeper.UseGrantedFees(ctx, granter, grantee, fee, msgs)
	}
	for _, msg := range msgs {
		if report, ok := msg.(*dukat.MsgReportWaiting); ok && len(msgs) == 1 && t.app.Dukat.MayReport(ctx, grantee, report.Operator) == nil {
			return t.app.Dukat.CountFree(ctx, grantee)
		}
		if !decides(msg, grantee) {
			return sdkerrors.ErrUnauthorized.Wrap("the treasury pays only for a member's votes, proposals and service")
		}
	}
	member, err := t.app.assembly.IsMember(ctx, grantee)
	if err != nil {
		return err
	}
	if !member {
		return sdkerrors.ErrUnauthorized.Wrap("the treasury pays the fees of members")
	}
	return t.app.Dukat.CountFree(ctx, grantee)
}

// decides tells whether a message only speaks to the six contracts, and brings no coins.
func decides(msg sdk.Msg, who sdk.AccAddress) bool {
	call, ok := msg.(*wasmtypes.MsgExecuteContract)
	if !ok || !call.Funds.IsZero() || call.Sender != who.String() || !json.Valid(call.Msg) {
		return false
	}
	for code := uint64(membersCode); code <= civicCode; code++ {
		if call.Contract == contractAddress(code).String() {
			return true
		}
	}
	return false
}

// checkFree refuses a free transaction that would spend the treasury's coins on a place at the front of the block.
func (a *App) checkFree(ctx sdk.Context, tx sdk.Tx) error {
	paid, ok := tx.(sdk.FeeTx)
	if !ok || !bytes.Equal(paid.FeeGranter(), assemblyAddress()) {
		return nil
	}
	tip, err := a.Dukat.Tip(ctx, tx)
	if err != nil {
		return err
	}
	fee := paid.GetFee().AmountOf(dukat.Denom)
	// Twice the base fee leaves room for a price that rises until the block.
	if fee.GT(math.NewInt(mostFree)) || tip.GT(fee.Sub(tip)) {
		return sdkerrors.ErrUnauthorized.Wrapf("the treasury pays at most twice the base fee, and %d%s", mostFree, dukat.Denom)
	}
	return nil
}
