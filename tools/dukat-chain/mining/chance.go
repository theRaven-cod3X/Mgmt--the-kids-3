package mining

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"fmt"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// Chance comes out of a transaction and the block that holds it. The transaction alone would not do: its sender could sign
// it again and again until the hash suits them. The block's hash is only known when it is too late for that. Whoever
// proposes the block has some choice in it, which is fine for points and would not be for coins.

var gamePrefix = []byte{0x11} // the lantern game each player has begun

// rolled is the chance in this transaction. "what" keeps two messages of one transaction apart.
func rolled(ctx context.Context, what string) []byte {
	now := sdk.UnwrapSDKContext(ctx)
	sum := sha256.Sum256(fmt.Appendf(nil, "pip-chance/1\n%s\n%s\n%x\n%x", now.ChainID(), what, sha256.Sum256(now.TxBytes()), now.HeaderHash()))
	return sum[:16]
}

// OpenLanterns lets chance choose the world of a new game. Where its lanterns stand and what Pip and Beep make of a drawing
// follow from its number (lanternsOn and rival.draws) and from Beep's way (beep.go).
func (s server) OpenLanterns(ctx context.Context, msg *MsgOpenLanterns) (*MsgOpenLanternsResponse, error) {
	player, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	if err := s.games.MayPlay(ctx); err != nil {
		return nil, err
	}
	g := LanternGame{Height: sdk.UnwrapSDKContext(ctx).BlockHeight()}
	g.World = uint32(binary.BigEndian.Uint64(rolled(ctx, "lanterns "+player.String())) % lanternWorlds)
	if g.Beep, err = s.beepsWay(ctx, player, g.World); err != nil {
		return nil, err
	}
	return &MsgOpenLanternsResponse{World: g.World, Beep: g.Beep}, s.save(ctx, key(gamePrefix, "", player...), &g)
}

// begun takes the open game of a player, so that it is handed in once, and says how Beep plays in it.
func (k Keeper) begun(ctx context.Context, player sdk.AccAddress, world uint32) (BeepsWay, error) {
	var g LanternGame
	at := key(gamePrefix, "", player...)
	if found, err := k.load(ctx, at, &g); err != nil {
		return g.Beep, err
	} else if !found {
		return g.Beep, sdkerrors.ErrInvalidRequest.Wrap("begin a game on the chain first, which chooses its world")
	} else if g.World != world {
		return g.Beep, sdkerrors.ErrInvalidRequest.Wrap("this is not the world of your open game")
	}
	return g.Beep, k.store.OpenKVStore(ctx).Delete(at)
}

func (s server) LanternGame(ctx context.Context, req *QueryLanternGameRequest) (*QueryLanternGameResponse, error) {
	player, err := address("player", req.Player)
	if err != nil {
		return nil, err
	}
	res := &QueryLanternGameResponse{}
	_, err = s.load(ctx, key(gamePrefix, "", player...), &res.Game)
	return res, err
}
