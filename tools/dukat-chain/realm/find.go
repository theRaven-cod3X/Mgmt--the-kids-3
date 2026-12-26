package realm

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"fmt"
	"math"
	"slices"
	"sync"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
)

// Finds in the fog. One lies in each land, and where follows from the planet's seed, so anybody with a program can work that
// out. What is hidden is who took one, and what it was: a wallet on its hidden way (unseen.go) proves that it stands within
// hidden.Near squares of a find that it has not taken on this way. Which good lies there comes from the wallet's secret and
// the block that set it down, neither of which it could choose after seeing the other. Every good is worth the same.
//
// It goes into the wallet's secret store, of which the chain keeps only a seal. Goods come out of it with another proof, and
// then everybody sees how much came out, but not what stays. Goods are no coins here either.

// findWork is the gas for working out the list of a planet's finds, about 40 thousandths of a second. It is taken every time,
// so that every computer counts the same, although each remembers the lists.
const findWork = 200_000

var secretStorePrefix = []byte{0x1d} // by the planet and the wallet

// Finds are the places where something lies, one in each land. Some are under water, and nobody gets there.
func (w World) Finds() *hidden.FindList {
	places := make([]hidden.Place, Lands*Lands)
	for i := range places {
		sum := sha256.Sum256(fmt.Appendf(nil, "pip-finds/1\n%s\n%d", w.Seed, i))
		places[i] = hidden.Place{X: i%Lands*LandSide + int(binary.BigEndian.Uint32(sum[:])%LandSide), Y: i/Lands*LandSide + int(binary.BigEndian.Uint32(sum[4:])%LandSide)}
	}
	return hidden.Lay(places)
}

var findRoots sync.Map // by the planet's seed

func (w World) findRoot() hidden.Number {
	if root, ok := findRoots.Load(w.Seed); ok {
		return root.(hidden.Number)
	}
	root := w.Finds().Root()
	findRoots.Store(w.Seed, root)
	return root
}

func (p *site) secretStoreAt(who sdk.AccAddress) []byte {
	return append(numbered(secretStorePrefix, p.Id), who...)
}

func (p *site) secretStore(ctx context.Context, who sdk.AccAddress) ([]byte, error) {
	var s SecretStore
	_, err := p.load(ctx, p.secretStoreAt(who), &s)
	return s.Note, err
}

func (srv server) TakeFind(ctx context.Context, msg *MsgTakeFind) (*MsgTakeFindResponse, error) {
	who, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	p, err := srv.open(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	out, err := p.onItsWay(ctx, who)
	if err != nil {
		return nil, err
	}
	if len(msg.Spent) != len(hidden.Number{}) || len(msg.After) != len(hidden.Number{}) || len(msg.Proof) != hidden.SmallProof {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this is no proof of a find")
	}
	if slices.ContainsFunc(out.Spent, func(old []byte) bool { return bytes.Equal(old, msg.Spent) }) {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("you have taken this find already")
	}
	if len(out.Spent) >= int(out.Walks) {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("you can take one find after each hidden walk. Go on first")
	}
	before, err := p.secretStore(ctx, who)
	if err != nil {
		return nil, err
	}
	if len(before) == 0 || msg.Fresh {
		before = hidden.EmptyStore[:]
	}
	now := sdk.UnwrapSDKContext(ctx)
	now.GasMeter().ConsumeGas(findWork+proofWork, "check a find")
	if err := hidden.VerifyFind(hidden.PublicFind{Finds: p.world(ctx).findRoot(), Here: hidden.Number(out.Note), Seal: hidden.Number(out.Seal), Chance: hidden.Number(out.Chance),
		Spent: hidden.Number(msg.Spent), Before: hidden.Number(before), After: hidden.Number(msg.After), Bound: hidden.BindFind(now.ChainID(), who.String(), p.Id)}, msg.Proof); err != nil {
		return nil, sdkerrors.ErrUnauthorized.Wrap(err.Error())
	}
	out.Spent = append(out.Spent, msg.Spent)
	if err := p.save(ctx, p.settingOut(who), &out); err != nil {
		return nil, err
	}
	return &MsgTakeFindResponse{}, p.save(ctx, p.secretStoreAt(who), &SecretStore{Note: msg.After})
}

// Secret are goods as a proof counts them.
func (g Goods) Secret() (s hidden.Goods, ok bool) {
	for i, n := range [hidden.Kinds]uint64{g.Wood, g.Ore, g.Fish, g.Grain} {
		if n > math.MaxUint32 {
			return s, false
		}
		s[i] = uint32(n)
	}
	return s, true
}

// Unsealed are the goods of a secret store.
func Unsealed(s hidden.Goods) Goods {
	return Goods{Wood: uint64(s[0]), Ore: uint64(s[1]), Fish: uint64(s[2]), Grain: uint64(s[3])}
}

func (srv server) OpenStore(ctx context.Context, msg *MsgOpenStore) (*MsgOpenStoreResponse, error) {
	who, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	p, err := srv.open(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	before, err := p.secretStore(ctx, who)
	if err != nil {
		return nil, err
	}
	take, ok := msg.Goods.Secret()
	switch {
	case len(before) == 0:
		return nil, sdkerrors.ErrInvalidRequest.Wrap("your secret store is empty")
	case !ok || msg.Goods.none() || len(msg.After) != len(hidden.Number{}) || len(msg.Proof) != hidden.SmallProof:
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this does not open a secret store")
	}
	now := sdk.UnwrapSDKContext(ctx)
	now.GasMeter().ConsumeGas(proofWork, "check a proof")
	if err := hidden.VerifyTake(hidden.PublicTake{Before: hidden.Number(before), After: hidden.Number(msg.After), Take: take,
		Bound: hidden.BindTake(now.ChainID(), who.String(), p.Id)}, msg.Proof); err != nil {
		return nil, sdkerrors.ErrUnauthorized.Wrap(err.Error())
	}
	if err := p.stock(ctx, who.String(), msg.Goods); err != nil {
		return nil, err
	}
	return &MsgOpenStoreResponse{}, p.save(ctx, p.secretStoreAt(who), &SecretStore{Note: msg.After})
}
