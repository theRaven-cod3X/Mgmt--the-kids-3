package app

import (
	"bytes"
	"context"
	"encoding/json"

	"cosmossdk.io/math"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	"github.com/cosmos/cosmos-sdk/x/auth/ante"
	authkeeper "github.com/cosmos/cosmos-sdk/x/auth/keeper"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"

	wasmtypes "github.com/CosmWasm/wasmd/x/wasm/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// Democracy is free (the Charter, Part I): voting, proposing, endorsing and serving cost a member nothing.
// Neither do the daily reports and answers of the validators' computers. A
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
	if granter.Equals(gamesAddress()) { // a lantern game pays for its moves from what its player has set aside
		return t.app.Mining.PayMove(ctx, grantee, fee, msgs)
	}
	if !granter.Equals(assemblyAddress()) {
		return t.FeegrantKeeper.UseGrantedFees(ctx, granter, grantee, fee, msgs)
	}
	for _, msg := range msgs {
		if operator, ok := computersWork(msg); ok && len(msgs) == 1 && t.app.Dukat.MayReport(ctx, grantee, operator) == nil {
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

// computersWork names the validator whose computer sends a message, if it is one that such a computer sends for free.
func computersWork(msg sdk.Msg) (operator string, ok bool) {
	if operator, ok = dukat.DaysWork(msg); ok {
		return operator, ok
	}
	return realm.ProofWork(msg)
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

// checkFree refuses a free transaction that would spend the treasury's coins, or those of a game, on a place at the front of the block.
func (a *App) checkFree(ctx sdk.Context, tx sdk.Tx) error {
	paid, ok := tx.(sdk.FeeTx)
	if !ok || !bytes.Equal(paid.FeeGranter(), assemblyAddress()) && !bytes.Equal(paid.FeeGranter(), gamesAddress()) {
		return nil
	}
	if bytes.Equal(paid.FeeGranter(), gamesAddress()) {
		if err := wholeMove(ctx, paid); err != nil {
			return err
		}
	}
	tip, err := a.Dukat.Tip(ctx, tx)
	if err != nil {
		return err
	}
	fee := paid.GetFee().AmountOf(dukat.Denom)
	// Twice the base fee leaves room for a price that rises until the block.
	if fee.GT(math.NewInt(mostFree)) || tip.GT(fee.Sub(tip)) {
		return sdkerrors.ErrUnauthorized.Wrapf("others pay at most twice the base fee, and %d%s", mostFree, dukat.Denom)
	}
	return nil
}

// mostMoveSize is the largest answer of Pip or Beep that a game pays for, in bytes. An ordinary one has about 350.
const mostMoveSize = 600

// wholeMove refuses a move that cannot succeed. Anybody may send an answer of Pip or Beep, and its game pays the fee even when
// the transaction fails. So it has to ask for the gas that the move needs, and carry nothing else that uses it up.
func wholeMove(ctx sdk.Context, tx sdk.FeeTx) error {
	for _, msg := range tx.GetMsgs() { // PayMove refuses more than one
		if gas := mining.MoveGas(msg); gas != tx.GetGas() {
			return sdkerrors.ErrUnauthorized.Wrapf("a game pays for this move only with a gas limit of %d", gas)
		}
		if _, answer := msg.(*mining.MsgDecideLanterns); answer && len(ctx.TxBytes()) > mostMoveSize {
			return sdkerrors.ErrUnauthorized.Wrapf("a game pays for an answer of at most %d bytes", mostMoveSize)
		}
	}
	return nil
}

// gamesAddress holds what is set aside for lantern games, and so it can pay the fees of their moves (../mining/moves.go).
func gamesAddress() sdk.AccAddress { return authtypes.NewModuleAddress(mining.ModuleName) }

// newAccounts opens the accounts of game keys.
type newAccounts struct{ keeper authkeeper.AccountKeeper }

func (n newAccounts) Begin(ctx context.Context, who sdk.AccAddress) error {
	if n.keeper.HasAccount(ctx, who) {
		return sdkerrors.ErrInvalidRequest.Wrap("the key of a game must be a new one")
	}
	n.keeper.SetAccount(ctx, n.keeper.NewAccountWithAddress(ctx, who))
	return nil
}
