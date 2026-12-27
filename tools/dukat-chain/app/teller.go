package app

import (
	"bytes"
	"context"
	"encoding/hex"
	"encoding/json"
	"fmt"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"

	wasmkeeper "github.com/CosmWasm/wasmd/x/wasm/keeper"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/ballot"
)

// ballotsOf is the contract of a secret vote, and what its messages and questions begin with.
func ballotsOf(v ballot.Vote) (code uint64, about object) {
	if v.Kind == ballot.Election {
		return senateCode, object{"election": v.ID}
	}
	return assemblyCode, object{"id": v.ID}
}

func (a *App) hireTeller() {
	a.teller.Seals = func(ctx context.Context, v ballot.Vote) (seals []string, err error) {
		code, about := ballotsOf(v)
		if v.Kind == ballot.Election {
			about["stage"] = v.Stage
		}
		for about["limit"] = carryPage; ; {
			var page [][2]string // whose it is, and the seal
			if err := a.read(ctx, code, object{"closed_seals": about}, &page); err != nil {
				return nil, err
			}
			for _, one := range page {
				seals, about["start_after"] = append(seals, one[1]), one[0]
			}
			if len(page) < carryPage {
				return seals, nil
			}
		}
	}
	a.teller.Opened = func(ctx context.Context, v ballot.Vote, once string) (bool, error) {
		code, about := ballotsOf(v)
		if v.Kind == ballot.Election {
			about["stage"] = v.Stage
		}
		about["once"] = once
		return a.ask(ctx, code, object{"opened": about})
	}
	a.teller.Count = func(ctx context.Context, v ballot.Vote, once, paper string) error {
		code, about := ballotsOf(v)
		about["once"] = once
		if v.Kind == ballot.Election {
			about["ballot"] = paper
			about["stage"] = v.Stage
		} else {
			about["choice"] = paper
		}
		msg, err := json.Marshal(object{"open_hidden": about})
		if err != nil {
			return err
		}
		_, err = wasmkeeper.NewDefaultPermissionKeeper(a.wasm).Execute(sdk.UnwrapSDKContext(ctx), contractAddress(code),
			sdk.MustAccAddressFromBech32(ballot.Address()), msg, nil)
		return err
	}
}

// letBallotsIn passes the transaction that opens a sealed ballot. It says nobody's name, so nobody can sign it or pay for it.
// What keeps others from filling the blocks with these: only a member's sealed ballot opens, and only once.
func (a *App) letBallotsIn(next sdk.AnteHandler, seen *storetypes.TransientStoreKey) sdk.AnteHandler {
	return func(ctx sdk.Context, tx sdk.Tx, simulate bool) (sdk.Context, error) {
		msgs := tx.GetMsgs()
		if len(msgs) != 1 || simulate {
			return next(ctx, tx, simulate)
		}
		m, ok := msgs[0].(*ballot.MsgOpenBallot)
		if !ok {
			return next(ctx, tx, simulate)
		}
		if err := m.ValidateBasic(); err != nil {
			return ctx, err
		}
		plain, err := ballot.Transaction(m)
		if err != nil {
			return ctx, err
		}
		if !bytes.Equal(plain, ctx.TxBytes()) {
			return ctx, sdkerrors.ErrInvalidRequest.Wrap("a ballot is opened by a transaction of its own, with nothing else in it")
		}
		ctx = ctx.WithGasMeter(storetypes.NewGasMeter(ballot.Gas(m.Paper)))
		if !ctx.IsCheckTx() {
			return ctx, nil // the message itself looks at the proof
		}
		// Before a block takes it, so that nobody can send the same ballot again and again.
		waiting, mark := ctx.TransientStore(seen), fmt.Appendf(nil, "ballot/%s/%d/%d/%s", m.Vote, m.Id, m.Stage, hex.EncodeToString(m.Once))
		if waiting.Has(mark) {
			return ctx, sdkerrors.ErrInvalidRequest.Wrap("this ballot is on its way already")
		}
		if err := a.teller.Check(ctx, m); err != nil {
			return ctx, err
		}
		waiting.Set(mark, []byte{1})
		return ctx, nil
	}
}
