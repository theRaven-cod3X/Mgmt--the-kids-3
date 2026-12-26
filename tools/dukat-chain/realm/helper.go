package realm

import (
	"context"
	"slices"

	"cosmossdk.io/math"
	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
)

// Helpers for hidden walks (unseen.go). A player with a slow computer or little room can have the proof made by a
// validator's computer that has the job "proofs". The player picks which one, because that computer learns the walk: where
// it began, every step and where it ended. Nobody else does: the walk is sealed for it.
//
// The price waits in the module's account. The helper gets its groš when the chain accepts the proof, and if none comes
// for ten minutes, the player can take everything back. The end of the walk is settled when the player asks, and only the
// computer that was picked can hand in the proof, so it can neither lead the player elsewhere nor lose its pay to another.

const (
	// HelpFee is a groš for the helper, on top of WalkFee.
	HelpFee = 10_000
	// HelpWait is after how many seconds a player can take a wish back.
	HelpWait = 600

	WishesShown = 100
)

var (
	wishPrefix   = []byte{0x1b} // by the planet and the wallet
	helperPrefix = []byte{0x1c} // by the operator
)

// Provers knows the validators that offer the job "proofs" (../dukat/jobs.go).
type Provers interface {
	Provers(ctx context.Context) (operators []string, err error)
	// MayReport is an error unless this account speaks for the validator's computer.
	MayReport(ctx context.Context, who sdk.AccAddress, operator string) error
}

// WithProvers gives the keeper the validators. Without them players make their proofs themselves.
func (k Keeper) WithProvers(help Provers) Keeper {
	k.help = help
	return k
}

// ProofWork names the validator whose computer sends a message about proofs. It has no coins, so the treasury pays the
// fee (../app/free.go).
func ProofWork(msg sdk.Msg) (operator string, ok bool) {
	switch m := msg.(type) {
	case *MsgOfferProofs:
		return m.Operator, true
	case *MsgHandProof:
		return m.Operator, true
	}
	return "", false
}

// mayProve checks that an account speaks for a computer with this job.
func (k Keeper) mayProve(ctx context.Context, sender, operator string) (sdk.ValAddress, error) {
	who, err := address("sender", sender)
	if err != nil {
		return nil, err
	}
	at, err := sdk.ValAddressFromBech32(operator)
	if err != nil {
		return nil, sdkerrors.ErrInvalidAddress.Wrap("operator")
	}
	if err := k.proves(ctx, operator); err != nil {
		return nil, err
	}
	return at, k.help.MayReport(ctx, who, operator)
}

func (k Keeper) proves(ctx context.Context, operator string) error {
	if k.help != nil {
		all, err := k.help.Provers(ctx)
		if err != nil {
			return err
		}
		if slices.Contains(all, operator) {
			return nil
		}
	}
	return sdkerrors.ErrInvalidRequest.Wrap("this validator does not offer the job \"proofs\"")
}

func helperAt(operator sdk.ValAddress) []byte { return append(slices.Clone(helperPrefix), operator...) }

func (srv server) OfferProofs(ctx context.Context, msg *MsgOfferProofs) (*MsgOfferProofsResponse, error) {
	operator, err := srv.mayProve(ctx, msg.Sender, msg.Operator)
	if err != nil {
		return nil, err
	}
	if len(msg.Key) != hidden.LetterKey {
		return nil, sdkerrors.ErrInvalidPubKey.Wrapf("a key for letters has %d bytes", hidden.LetterKey)
	}
	return &MsgOfferProofsResponse{}, srv.save(ctx, helperAt(operator), &ProofHelper{Operator: msg.Operator, Key: msg.Key})
}

func (p *site) wishAt(who sdk.AccAddress) []byte { return append(numbered(wishPrefix, p.Id), who...) }

func (p *site) wish(ctx context.Context, who sdk.AccAddress) (w ProofWish, found bool, err error) {
	found, err = p.load(ctx, p.wishAt(who), &w)
	return w, found, err
}

// noWish keeps a player from going elsewhere while a computer works for them.
func (p *site) noWish(ctx context.Context, who sdk.AccAddress) error {
	_, found, err := p.wish(ctx, who)
	if err == nil && found {
		return sdkerrors.ErrInvalidRequest.Wrap("a validator's computer is making the proof of your walk. Wait for it, or take your wish back after ten minutes")
	}
	return err
}

func (srv server) AskProof(ctx context.Context, msg *MsgAskProof) (*MsgAskProofResponse, error) {
	who, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	p, err := srv.open(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	out, err := p.onWay(ctx, who)
	if err != nil {
		return nil, err
	}
	if _, err := p.mapAt(ctx, msg.Tide); err != nil {
		return nil, err
	}
	operator, err := sdk.ValAddressFromBech32(msg.Operator)
	if err != nil {
		return nil, sdkerrors.ErrInvalidAddress.Wrap("operator")
	}
	if err := srv.proves(ctx, msg.Operator); err != nil {
		return nil, err
	}
	var helper ProofHelper
	if found, err := srv.load(ctx, helperAt(operator), &helper); err != nil {
		return nil, err
	} else if !found {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this validator's computer is not ready to make proofs yet")
	}
	if !hidden.IsNumber(msg.To) || len(msg.Letter) != hidden.LetterSize {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this is no sealed walk")
	}
	if err := srv.bank.SendCoinsFromAccountToModule(ctx, who, ModuleName, coins(math.NewInt(WalkFee+HelpFee))); err != nil {
		return nil, err
	}
	return &MsgAskProofResponse{}, srv.save(ctx, p.wishAt(who), &ProofWish{Player: who.String(), Planet: p.Id, Operator: msg.Operator, Walk: out.Walks + 1,
		To: msg.To, Tide: msg.Tide, Letter: msg.Letter, Asked: sdk.UnwrapSDKContext(ctx).BlockTime().Unix()})
}

func (srv server) HandProof(ctx context.Context, msg *MsgHandProof) (*MsgHandProofResponse, error) {
	operator, err := srv.mayProve(ctx, msg.Sender, msg.Operator)
	if err != nil {
		return nil, err
	}
	who, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	p, err := srv.open(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	wish, found, err := p.wish(ctx, who)
	if err != nil {
		return nil, err
	}
	if !found || wish.Operator != msg.Operator {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("nobody waits for this proof from this validator")
	}
	if err := srv.store.OpenKVStore(ctx).Delete(p.wishAt(who)); err != nil {
		return nil, err
	}
	out, err := p.onWay(ctx, who)
	if err != nil {
		return nil, err
	}
	if err := p.goOn(ctx, who, out, wish.To, wish.Tide, msg.Proof); err != nil {
		return nil, err
	}
	if err := srv.bank.SendCoinsFromModuleToAccount(ctx, ModuleName, sdk.AccAddress(operator), coins(math.NewInt(HelpFee))); err != nil {
		return nil, err
	}
	return &MsgHandProofResponse{}, srv.share(ctx, math.NewInt(WalkFee))
}

func (srv server) DropProof(ctx context.Context, msg *MsgDropProof) (*MsgDropProofResponse, error) {
	who, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	p, err := srv.open(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	wish, found, err := p.wish(ctx, who)
	if err != nil {
		return nil, err
	}
	if !found {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("you wait for no proof")
	}
	if wait := wish.Asked + HelpWait - sdk.UnwrapSDKContext(ctx).BlockTime().Unix(); wait > 0 {
		return nil, sdkerrors.ErrInvalidRequest.Wrapf("give the computer %d more minutes", (wait+59)/60)
	}
	if err := srv.store.OpenKVStore(ctx).Delete(p.wishAt(who)); err != nil {
		return nil, err
	}
	return &MsgDropProofResponse{}, srv.bank.SendCoinsFromModuleToAccount(ctx, ModuleName, who, coins(math.NewInt(WalkFee+HelpFee)))
}

func (srv server) Proofs(ctx context.Context, req *QueryProofsRequest) (*QueryProofsResponse, error) {
	res := &QueryProofsResponse{}
	if srv.help == nil {
		return res, nil
	}
	all, err := srv.help.Provers(ctx)
	if err != nil {
		return nil, err
	}
	for _, operator := range all {
		at, err := sdk.ValAddressFromBech32(operator)
		if err != nil {
			return nil, err
		}
		var h ProofHelper
		if found, err := srv.load(ctx, helperAt(at), &h); err != nil {
			return nil, err
		} else if found {
			res.Helpers = append(res.Helpers, h)
		}
	}
	if req.Operator == "" {
		return res, nil
	}
	it, err := srv.store.OpenKVStore(ctx).Iterator(wishPrefix, storetypes.PrefixEndBytes(wishPrefix))
	if err != nil {
		return nil, err
	}
	defer it.Close()
	for seen := uint32(0); it.Valid() && len(res.Wishes) < WishesShown; it.Next() {
		var w ProofWish
		if err := w.Unmarshal(it.Value()); err != nil {
			return nil, err
		}
		if w.Operator != req.Operator {
			continue
		}
		if seen++; seen > req.From {
			res.Wishes = append(res.Wishes, w)
		}
	}
	return res, nil
}
