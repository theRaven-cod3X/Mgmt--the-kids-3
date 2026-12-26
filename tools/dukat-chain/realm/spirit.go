package realm

import (
	"context"
	"slices"

	"cosmossdk.io/math"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/city"
)

// The spirit animal of a wallet (docs/PLAYER-PROFILE.md): the first part of its main profile. It belongs to the wallet, not
// to a planet or a land, and can't be given away. The page works it out from a birth date and forgets the date. The date
// has no field here, so it can't come onto the chain even by mistake.

// SpiritFee is what it costs to record an animal, and to change it: a groš, shared like the fee of an NFT.
const SpiritFee = CityFee

// Elements of the Chinese calendar, each for two years in a row.
var Elements = []string{"wood", "fire", "earth", "metal", "water"}

var spiritPrefix = []byte{0x16} // by the wallet

// Check says why the chain can't keep this animal.
func (s Spirit) Check() error {
	if city.Animal(s.Animal) < 0 {
		return sdkerrors.ErrInvalidRequest.Wrap("this is none of the twelve animals")
	}
	if s.Element != "" && !slices.Contains(Elements, s.Element) {
		return sdkerrors.ErrInvalidRequest.Wrap("the element is wood, fire, earth, metal or water")
	}
	if s.Own && s.Element == "" {
		return sdkerrors.ErrInvalidRequest.Wrap("the animal of your own year comes with its element")
	}
	return nil
}

func (k Keeper) spirit(ctx context.Context, who sdk.AccAddress) (s Spirit, err error) {
	_, err = k.load(ctx, append(slices.Clone(spiritPrefix), who...), &s)
	return s, err
}

func (srv server) KeepSpirit(ctx context.Context, msg *MsgKeepSpirit) (*MsgKeepSpiritResponse, error) {
	who, err := address("owner", msg.Owner)
	if err != nil {
		return nil, err
	}
	if err := srv.games.MayPlay(ctx); err != nil {
		return nil, err
	}
	if err := msg.Spirit.Check(); err != nil {
		return nil, err
	}
	was, err := srv.spirit(ctx, who)
	if err != nil {
		return nil, err
	}
	if was == msg.Spirit {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this is your animal already")
	}
	if err := srv.bank.SendCoinsFromAccountToModule(ctx, who, ModuleName, coins(math.NewInt(SpiritFee))); err != nil {
		return nil, err
	}
	if err := srv.share(ctx, math.NewInt(SpiritFee)); err != nil {
		return nil, err
	}
	sdk.UnwrapSDKContext(ctx).EventManager().EmitEvent(sdk.NewEvent("spirit_kept", sdk.NewAttribute("owner", msg.Owner),
		sdk.NewAttribute("animal", msg.Spirit.Animal), sdk.NewAttribute("element", msg.Spirit.Element)))
	return &MsgKeepSpiritResponse{}, srv.save(ctx, append(slices.Clone(spiritPrefix), who...), &msg.Spirit)
}

func (srv server) Spirit(ctx context.Context, req *QuerySpiritRequest) (*QuerySpiritResponse, error) {
	who, err := address("address", req.Address)
	if err != nil {
		return nil, err
	}
	s, err := srv.spirit(ctx, who)
	return &QuerySpiritResponse{Spirit: s}, err
}
