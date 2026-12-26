package realm

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"fmt"
	"slices"

	"cosmossdk.io/math"
	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// A player without a land is set down somewhere by chance, and nobody else learns where. The wallet makes a secret and
// signs only its SHA-256. The block after that one brings the other half of the chance, when it is too late to choose
// another secret. So the player alone can work out the place, and nobody could pick it, not even they. The chain sees
// the secret when the trip from there is handed in, and plays it again from that place.

const (
	// SetOutFee is a groš, for the validators' and miners' work with a sealed place. It is shared like every other fee.
	SetOutFee = 10_000
	// SetOutAgain is how many seconds lie at least between two sealed places of a wallet on a planet, so that nobody
	// asks until one suits them.
	SetOutAgain = Day
	// SecretSize is how many bytes a secret has.
	SecretSize = 32

	raftOne   = 8 // one start in so many is on a raft
	downFar   = 5 // so many lands lie at most between the place and a temple
	downTries = 2000
	downWork  = 60_000_000 // cells, as in trip.go
)

var (
	setOutPrefix  = []byte{0x17} // by the planet and the wallet
	waitingPrefix = []byte{0x18} // the sealed places without their chance yet, by the same
)

// Seal is what the chain gets of a secret.
func Seal(secret []byte) []byte {
	sum := sha256.Sum256(secret)
	return sum[:]
}

func (p *site) settingOut(who sdk.AccAddress) []byte {
	return append(numbered(setOutPrefix, p.Id), who...)
}

func (srv server) SetOut(ctx context.Context, msg *MsgSetOut) (*MsgSetOutResponse, error) {
	who, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	p, err := srv.open(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	player, err := p.player(ctx, who)
	if err != nil {
		return nil, err
	}
	if !player.Reached(p.Id) && p.Shared != 1 {
		return nil, sdkerrors.ErrUnauthorized.Wrap("this planet lies across the ocean. Sail there first")
	}
	if len(msg.Seal) != sha256.Size {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("a seal has 32 bytes")
	}
	var out SettingOut
	found, err := srv.load(ctx, p.settingOut(who), &out)
	if err != nil {
		return nil, err
	}
	if err := p.noWish(ctx, who); err != nil {
		return nil, err
	}
	now := sdk.UnwrapSDKContext(ctx).BlockTime().Unix()
	if wait := out.Asked + SetOutAgain - now; found && wait > 0 {
		return nil, sdkerrors.ErrInvalidRequest.Wrapf("chance sets you down once a day. Ask again in %d minutes", (wait+59)/60)
	}
	if found && bytes.Equal(out.Seal, msg.Seal) {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("a new place takes a new secret")
	}
	sdk.UnwrapSDKContext(ctx).GasMeter().ConsumeGas(downWork/workPerGas, "see whether places are left")
	if msg.Hidden {
		if err := p.maySeal(ctx, msg.Seal); err != nil {
			return nil, err
		}
	} else if _, err := p.world(ctx).SetDown(msg.Seal, nil); err != nil { // before it costs anything
		return nil, sdkerrors.ErrInvalidRequest.Wrap(err.Error())
	}
	fee := math.NewInt(SetOutFee)
	if err := srv.bank.SendCoinsFromAccountToModule(ctx, who, ModuleName, coins(fee)); err != nil {
		return nil, err
	}
	if err := srv.share(ctx, fee); err != nil {
		return nil, err
	}
	if err := srv.store.OpenKVStore(ctx).Set(append(numbered(waitingPrefix, p.Id), who...), []byte{1}); err != nil {
		return nil, err
	}
	return &MsgSetOutResponse{}, srv.save(ctx, p.settingOut(who), &SettingOut{Seal: msg.Seal, Asked: now, Hidden: msg.Hidden})
}

// drawStarts gives the sealed places of the last block their chance. It runs before the transactions of this block, and
// whoever sealed a secret couldn't know this block.
func (k Keeper) drawStarts(ctx context.Context) error {
	kv, now := k.store.OpenKVStore(ctx), sdk.UnwrapSDKContext(ctx)
	it, err := kv.Iterator(waitingPrefix, storetypes.PrefixEndBytes(waitingPrefix))
	if err != nil {
		return err
	}
	var waiting [][]byte
	for ; it.Valid(); it.Next() {
		waiting = append(waiting, slices.Clone(it.Key()[len(waitingPrefix):]))
	}
	if err := it.Close(); err != nil {
		return err
	}
	for _, whose := range waiting {
		var out SettingOut
		at := append(slices.Clone(setOutPrefix), whose...)
		if _, err := k.load(ctx, at, &out); err != nil {
			return err
		}
		text := fmt.Appendf(nil, "pip-set-out/1\n%s\n%x\n%x\n%x", now.ChainID(), whose, out.Seal, now.HeaderHash())
		if out.Hidden {
			if err := out.drawHidden(text); err != nil {
				return err
			}
		} else {
			sum := sha256.Sum256(text)
			out.Chance = sum[:]
		}
		if err := k.save(ctx, at, &out); err != nil {
			return err
		}
		if err := kv.Delete(append(slices.Clone(waitingPrefix), whose...)); err != nil {
			return err
		}
	}
	return nil
}

var errOtherLand = sdkerrors.ErrInvalidRequest.Wrap("this trip began on another land")

// unseal checks the secret of a trip and works out where it began.
func (p *site) unseal(ctx context.Context, who sdk.AccAddress, msg *MsgTrip, w World) (out SettingOut, began *SetDown, err error) {
	found, err := p.load(ctx, p.settingOut(who), &out)
	switch {
	case err != nil:
		return out, nil, err
	case found && out.Hidden && !out.Used:
		if err := p.noWish(ctx, who); err != nil {
			return out, nil, err
		}
		if err := out.unveil(msg.Place, msg.Secret); err != nil {
			return out, nil, sdkerrors.ErrUnauthorized.Wrap(err.Error())
		}
		if msg.Place.Land() != int(msg.Start) {
			return out, nil, errOtherLand
		}
		return out, msg.Place, nil
	case !found || !out.Hidden && !bytes.Equal(out.Seal, Seal(msg.Secret)) || len(msg.Secret) != SecretSize || msg.Place != nil && !out.Hidden:
		return out, nil, sdkerrors.ErrUnauthorized.Wrap("this secret does not open your sealed place")
	case len(out.Chance) == 0:
		return out, nil, sdkerrors.ErrInvalidRequest.Wrap("the next block has to draw this place first")
	case out.Used:
		return out, nil, sdkerrors.ErrInvalidRequest.Wrap("a trip from this sealed place was handed in already")
	}
	sdk.UnwrapSDKContext(ctx).GasMeter().ConsumeGas(downWork/workPerGas, "work out a sealed place")
	down, err := w.SetDown(msg.Secret, out.Chance)
	if err != nil {
		return out, nil, sdkerrors.ErrInvalidRequest.Wrap(err.Error())
	}
	if down.Land() != int(msg.Start) {
		return out, nil, errOtherLand
	}
	return out, &down, nil
}

// Land is the number of the land it is on.
func (d SetDown) Land() int { return landAt(int(d.X), int(d.Y)) }

// SetDown is the place that a secret and the chain's chance lead to. When the sea has reached it, it is another one, so a
// sealed place never goes under before its trip.
func (w World) SetDown(secret, drawn []byte) (SetDown, error) {
	sum := sha256.Sum256(fmt.Appendf(nil, "pip-set-down/1\n%s\n%x\n%x", w.Seed, secret, drawn))
	w = w.asItCame()
	dice := chance(binary.BigEndian.Uint64(sum[:]))
	raft := dice.next(raftOne) == 0
	chart := w.chart()
	for range downTries {
		x, y, own := dice.next(Lands), dice.next(Lands), chance(dice.next(1<<30))
		if !w.welcomes(chart, x, y) {
			continue
		}
		at, ok := w.stand(x, y, &own)
		if ok && raft {
			at, ok = w.float(chart, at, &own)
		}
		if ok {
			return SetDown{X: uint32(at[0]), Y: uint32(at[1]), Raft: raft}, nil
		}
	}
	return SetDown{}, errNoPlace
}

// chart is the whole planet from far away, looked at once.
func (w World) chart() []byte { return w.Look(0, 0, Side/farStep, farStep).Tiles }

// welcomes says whether chance may set somebody down on a land.
func (w World) welcomes(chart []byte, x, y int) bool {
	number, far := y*Lands+x, templeFar(w.Seed, x, y)
	return far > 0 && far <= downFar && (w.Grown == nil || w.Grown.Land != number) && good(piece(chart, x, y)) &&
		!slices.ContainsFunc(Lairs(w.Seed), func(l Lair) bool { return l.Land() == number })
}

const (
	farStep = 64
	farSide = Side / farStep
	farLand = LandSide / farStep
)

// piece is what the chart shows of one land.
func piece(chart []byte, x, y int) (tiles []byte) {
	for row := range farLand {
		from := (y*farLand+row)*farSide + x*farLand
		tiles = append(tiles, chart[from:from+farLand]...)
	}
	return tiles
}

// good says whether a land has what a first camp needs: mostly dry ground that is easy to walk, and a wood.
func good(tiles []byte) bool {
	easy, wood := 0, 0
	for _, tile := range tiles {
		if tile >= Sand && tile <= Forest {
			easy++
		}
		if tile == Forest {
			wood++
		}
	}
	return easy*4 >= len(tiles)*3 && wood*8 >= len(tiles)
}

// stand is a place on easy ground in the middle half of a land, with easy ground around it.
func (w World) stand(x, y int, dice *chance) (at [2]int, ok bool) {
	const room = 4
	for range 12 {
		at = [2]int{x*LandSide + LandSide/4 + dice.next(LandSide/2), y*LandSide + LandSide/4 + dice.next(LandSide/2)}
		if !slices.ContainsFunc(w.Look(at[0]-room, at[1]-room, 2*room+1, 1).Tiles, func(tile byte) bool { return tile < Sand || tile > Forest }) {
			return at, true
		}
	}
	return at, false
}

// float goes from a place straight on, over the nearest coast and a little further, and is a place on the water there.
func (w World) float(chart []byte, from [2]int, dice *chance) (at [2]int, ok bool) {
	first := dice.next(8)
	for i := range 8 {
		way, wet := ways[1+(first+i)%8], 0
		for far := farStep; far <= 2*LandSide; far += farStep {
			at = [2]int{from[0] + way[0]*far, from[1] + way[1]*far}
			if at[0] < 0 || at[1] < 0 || at[0] >= Side || at[1] >= Side {
				break
			}
			if wet++; Dry(chart[at[1]/farStep*farSide+at[0]/farStep]) {
				wet = 0
			}
			if wet == 2 && !Dry(w.Look(at[0], at[1], 1, 1).Tiles[0]) {
				return at, true
			}
		}
	}
	return at, false
}
