package realm

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"slices"

	"cosmossdk.io/math"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
)

// Hidden ways. A wallet that chance set down (setout.go) can go on without telling anybody where it is. For each walk it
// proves that it went step by step over open ground, from the place it was at to another one, and the chain learns nothing
// else (package hidden). At the end the player begins an ordinary trip there, which shows that place and never the way.
//
// A proof is about the planet's map, of which the chain keeps two hashes. They take the validators' computers about a minute
// to work out, too long for a block. So it is one of their jobs of the day ("maps" in ../dukat/register.go): what more than
// half of them agree on counts for the next day. If most of them agreed on a false map, a wallet could prove a walk over
// water until the next one. Every wallet works out the map itself and does not use another.

const (
	// WalkFee is a groš for each hidden walk, shared like every other fee.
	WalkFee = 10_000
	// WalksEach is how many hidden walks go on from one sealed place.
	WalksEach = 16

	keptMaps  = 3
	proofWork = 100_000 // gas. Checking takes about 1.4 thousandths of a second
	startWork = 400_000 // tries, before nothing but peaks is left
)

var groundPrefix = []byte{0x1a} // by the planet

// Agreements are the maps that the validators' computers worked out (../dukat/proof.go).
type Agreements func(ctx context.Context) (maps string, day int64, err error)

// WithMaps gives the keeper the validators' maps. Without them there are no hidden ways.
func (k Keeper) WithMaps(maps Agreements) Keeper {
	k.maps = maps
	return k
}

// MapTide is the sea for which the map is made that is worked out on one day: that at the end of the next one.
func (g GenesisState) MapTide(day int64) int { return g.TideOf(g.Born, (day+2)*dukat.Day-1) }

// Open says for each square of a land whether one can walk there.
func (w World) Open(x, y int) *hidden.Land {
	var l hidden.Land
	for i, tile := range w.Look(x*LandSide, y*LandSide, LandSide, 1).Tiles {
		l[i] = Dry(tile) && tile != Snow
	}
	return &l
}

// Starts are the places where a hidden way can begin. They follow from the planet and the sea, as good as those of SetDown.
func (w World) Starts() (*hidden.StartList, error) {
	sum := sha256.Sum256(fmt.Appendf(nil, "pip-hidden-starts/1\n%s", w.Seed))
	w = w.asItCame()
	dice, chart := chance(binary.BigEndian.Uint64(sum[:])), w.chart()
	var places []hidden.Place
	for range startWork {
		x, y := dice.next(Lands), dice.next(Lands)
		if !w.welcomes(chart, x, y) {
			continue
		}
		if at, ok := w.stand(x, y, &dice); ok {
			if places = append(places, hidden.Place{X: at[0], Y: at[1]}); len(places) == hidden.Starts {
				return hidden.List(places), nil
			}
		}
	}
	return nil, errNoPlace
}

var errNoPlace = errors.New("only peaks are left above the sea, and chance finds no place on them")

// MapAnswer is the answer to the day's question about the map. The last part looks at some lands that only this day names,
// so yesterday's answer is none for today.
func (w World) MapAnswer(m *hidden.Map, starts *hidden.StartList, seed string) string {
	some := sha256.New()
	fmt.Fprintf(some, "pip-maps/1\n%s\n", seed)
	dice := chance(binary.BigEndian.Uint64(some.Sum(nil)))
	for range 8 {
		for _, open := range w.Open(dice.next(Lands), dice.next(Lands)) {
			_, _ = some.Write([]byte{map[bool]byte{true: 1}[open]})
		}
	}
	return fmt.Sprintf("%x%x%x", m.Root(), starts.Root(), some.Sum(nil))
}

func readMap(answer string, tide int) (m GroundMap, ok bool) {
	b, err := hex.DecodeString(answer)
	if err != nil || len(b) != 3*sha256.Size {
		return m, false // there was no land yet, or nobody worked one out
	}
	return GroundMap{Tide: uint32(tide), Ground: b[:32], Starts: b[32:64]}, true
}

// takeMap takes over what the validators agreed on, once a day. So far only Slovjacko, the first planet, has a map.
func (k Keeper) takeMap(ctx context.Context) error {
	if k.maps == nil {
		return nil
	}
	answer, day, err := k.maps(ctx)
	if err != nil || answer == "" {
		return err
	}
	var kept GroundMaps
	if _, err := k.load(ctx, numbered(groundPrefix, 0), &kept); err != nil || kept.Day == day {
		return err
	}
	kept.Day = day
	g, err := k.genesis(ctx)
	if err != nil {
		return err
	}
	if m, ok := readMap(answer, g.MapTide(day)); ok {
		kept.Maps = slices.DeleteFunc(kept.Maps, func(o GroundMap) bool { return o.Tide == m.Tide })
		kept.Maps = append(kept.Maps, m)
		kept.Maps = kept.Maps[max(0, len(kept.Maps)-keptMaps):]
	}
	return k.save(ctx, numbered(groundPrefix, 0), &kept)
}

// groundMaps are those that a proof may use now. The sea rises between two walks, so one step either way is fine.
func (p *site) groundMaps(ctx context.Context) ([]GroundMap, error) {
	var kept GroundMaps
	_, err := p.load(ctx, numbered(groundPrefix, p.Id), &kept)
	tide := p.rules.tide(ctx)
	return slices.DeleteFunc(kept.Maps, func(m GroundMap) bool { return int(m.Tide) < tide-1 || int(m.Tide) > tide+1 }), err
}

// maySeal checks the seal of a wish for a hidden start.
func (p *site) maySeal(ctx context.Context, seal []byte) error {
	maps, err := p.groundMaps(ctx)
	if err != nil {
		return err
	}
	if len(maps) == 0 {
		return sdkerrors.ErrInvalidRequest.Wrap("the validators have no map of this planet yet, so nobody can walk there hidden")
	}
	if _, err := hidden.Drawn(seal, make([]byte, len(hidden.Number{}))); err != nil {
		return sdkerrors.ErrInvalidRequest.Wrap(err.Error())
	}
	return nil
}

// drawHidden gives a hidden start its chance.
func (out *SettingOut) drawHidden(text []byte) error {
	chance := hidden.From(text)
	note, err := hidden.Drawn(out.Seal, chance[:])
	out.Chance, out.Note = chance[:], note[:]
	return err
}

// onItsWay is where a wallet is on its hidden way.
func (p *site) onItsWay(ctx context.Context, who sdk.AccAddress) (out SettingOut, err error) {
	found, err := p.load(ctx, p.settingOut(who), &out)
	switch {
	case err != nil:
		return out, err
	case !found || !out.Hidden || out.Used:
		return out, sdkerrors.ErrInvalidRequest.Wrap("a hidden walk begins where chance set you down for one")
	case len(out.Note) == 0:
		return out, sdkerrors.ErrInvalidRequest.Wrap("the next block has to draw this place first")
	}
	return out, p.noWish(ctx, who)
}

// onWay is the same, if it can go on from there.
func (p *site) onWay(ctx context.Context, who sdk.AccAddress) (SettingOut, error) {
	out, err := p.onItsWay(ctx, who)
	if err == nil && out.Walks >= WalksEach {
		err = sdkerrors.ErrInvalidRequest.Wrapf("a hidden way has %d walks at most. Begin your trip where you are", WalksEach)
	}
	return out, err
}

// mapAt is the map for one height of the sea.
func (p *site) mapAt(ctx context.Context, tide uint32) (GroundMap, error) {
	maps, err := p.groundMaps(ctx)
	if err != nil {
		return GroundMap{}, err
	}
	i := slices.IndexFunc(maps, func(m GroundMap) bool { return m.Tide == tide })
	if i < 0 {
		return GroundMap{}, sdkerrors.ErrInvalidRequest.Wrap("the sea has risen, and this proof used an old map")
	}
	return maps[i], nil
}

// goOn checks the proof of the next walk and writes down where it ended.
func (p *site) goOn(ctx context.Context, who sdk.AccAddress, out SettingOut, to []byte, tide uint32, proof []byte) error {
	if len(to) != len(hidden.Number{}) || len(proof) != hidden.ProofSize {
		return sdkerrors.ErrInvalidRequest.Wrap("this is no proof of a walk")
	}
	m, err := p.mapAt(ctx, tide)
	if err != nil {
		return err
	}
	now := sdk.UnwrapSDKContext(ctx)
	now.GasMeter().ConsumeGas(proofWork, "check a proof")
	if err := hidden.Verify(hidden.Public{Map: hidden.Number(m.Ground), Starts: hidden.Number(m.Starts), From: hidden.Number(out.Note), To: hidden.Number(to),
		First: out.Walks == 0, Bound: hidden.Bind(now.ChainID(), who.String(), p.Id, out.Walks+1)}, proof); err != nil {
		return sdkerrors.ErrUnauthorized.Wrap(err.Error())
	}
	out.Note = to
	out.Walks++
	return p.save(ctx, p.settingOut(who), &out)
}

func (srv server) WalkHidden(ctx context.Context, msg *MsgWalkHidden) (*MsgWalkHiddenResponse, error) {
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
	if err := p.goOn(ctx, who, out, msg.To, msg.Tide, msg.Proof); err != nil {
		return nil, err
	}
	fee := math.NewInt(WalkFee)
	if err := srv.bank.SendCoinsFromAccountToModule(ctx, who, ModuleName, coins(fee)); err != nil {
		return nil, err
	}
	return &MsgWalkHiddenResponse{}, srv.share(ctx, fee)
}

// unveil checks where a hidden way ended.
func (out SettingOut) unveil(place *SetDown, salt []byte) error {
	if place == nil || place.Raft {
		return errors.New("a trip from a hidden way names the place where that ended")
	}
	if out.Walks == 0 {
		return errors.New("take a first hidden walk, or let chance set you down again")
	}
	note, err := hidden.Note(hidden.Place{X: int(place.X), Y: int(place.Y)}, salt)
	if err != nil {
		return err
	}
	if !bytes.Equal(note[:], out.Note) {
		return errors.New("your hidden way did not end there")
	}
	return nil
}
