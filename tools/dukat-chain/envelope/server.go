package envelope

import (
	"context"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

type server struct{ Keeper }

var (
	_ MsgServer   = server{}
	_ QueryServer = server{}
)

func (s server) owned(ctx context.Context, id, owner string) (c Carrier, w mining.World, err error) {
	if w, err = s.worlds.Find(ctx, id); err != nil {
		return c, w, err
	}
	if w.Owner != owner {
		return c, w, sdkerrors.ErrUnauthorized.Wrap("only the world's owner does this")
	}
	c, err = s.carrier(ctx, id)
	return c, w, err
}

func (s server) Automate(ctx context.Context, msg *MsgAutomate) (*MsgAutomateResponse, error) {
	if err := s.worlds.MayPlay(ctx); err != nil {
		return nil, err
	}
	c, _, err := s.owned(ctx, msg.Id, msg.Owner)
	if err != nil {
		return nil, err
	}
	more, ok := number(msg.Deposit)
	if !ok {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("a deposit is a whole number of micro-dukáty")
	}
	if more.IsPositive() {
		if err := s.bank.SendCoinsFromAccountToModule(ctx, sdk.MustAccAddressFromBech32(msg.Owner), ModuleName, coins(more)); err != nil {
			return nil, err
		}
	}
	r, err := s.GetRules(ctx)
	if err != nil {
		return nil, err
	}
	c.Automatic = true
	if err := add(&c.Deposit, more); err != nil {
		return nil, err
	}
	if err := s.keep(ctx, c); err != nil {
		return nil, err
	}
	return &MsgAutomateResponse{}, s.growByItself(ctx, r, &c)
}

func (s server) Pause(ctx context.Context, msg *MsgPause) (*MsgPauseResponse, error) {
	c, w, err := s.owned(ctx, msg.Id, msg.Owner)
	if err != nil {
		return nil, err
	}
	if !c.Automatic {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this world does not grow by itself")
	}
	back := amount(c.Deposit)
	if err := s.pay(ctx, w.Owner, back); err != nil {
		return nil, err
	}
	c.Automatic, c.Deposit = false, ""
	return &MsgPauseResponse{Returned: back.String()}, s.keep(ctx, c)
}

func (s server) Collect(ctx context.Context, msg *MsgCollect) (*MsgCollectResponse, error) {
	c, w, err := s.owned(ctx, msg.Id, msg.Owner)
	if err != nil {
		return nil, err
	}
	earned := amount(c.Earned)
	if earned.IsZero() {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this world has earned nothing since the last time")
	}
	if err := s.pay(ctx, w.Owner, earned); err != nil {
		return nil, err
	}
	c.Earned = ""
	return &MsgCollectResponse{Paid: earned.String()}, s.keep(ctx, c)
}

func (s server) SetRules(ctx context.Context, msg *MsgSetRules) (*MsgSetRulesResponse, error) {
	if msg.Authority != s.authority {
		return nil, sdkerrors.ErrUnauthorized.Wrap("only the Assembly decides this, by vote")
	}
	if err := msg.Rules.Validate(); err != nil {
		return nil, err
	}
	return &MsgSetRulesResponse{}, s.save(ctx, rulesKey, &msg.Rules)
}

func (s server) World(ctx context.Context, req *QueryWorldRequest) (*QueryWorldResponse, error) {
	w, err := s.worlds.Find(ctx, req.Id)
	if err != nil {
		return nil, err
	}
	c, err := s.carrier(ctx, req.Id)
	if err != nil {
		return nil, err
	}
	r, err := s.GetRules(ctx)
	if err != nil {
		return nil, err
	}
	o, err := s.look(ctx, r, c, w)
	if err != nil {
		return nil, err
	}
	c.Growing = w.Round != nil
	res := &QueryWorldResponse{Carrier: c, Waiting: c.waiting(), WaitingWorth: o.worth.String(), Holds: o.holds}
	res.Share, _ = r.share(c.Carried)
	if o.can {
		res.MostWaiting, res.NextRoom = r.mostWaiting(c, o.next), o.next.Target
		res.NextCost, res.PursePays = o.cost.String(), o.helped.String()
	}
	return res, nil
}

func (s server) Totals(ctx context.Context, _ *QueryTotalsRequest) (*QueryTotalsResponse, error) {
	res := &QueryTotalsResponse{Purse: s.bank.GetBalance(ctx, authtypes.NewModuleAddress(PurseName), dukat.Denom).Amount.String()}
	_, err := s.load(ctx, totalsKey, &res.Totals)
	return res, err
}

func (s server) Rules(ctx context.Context, _ *QueryRulesRequest) (*QueryRulesResponse, error) {
	r, err := s.GetRules(ctx)
	return &QueryRulesResponse{Rules: r}, err
}
