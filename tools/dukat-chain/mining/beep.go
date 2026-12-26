package mining

import (
	"context"

	sdk "github.com/cosmos/cosmos-sdk/types"
)

// How Beep plays a lantern game. The plan says what he goes for. The validators' model chose it the day before, one for
// each animal a world can begin with (../dukat/proof.go), or else chance does. How many squares he may draw follows from
// the player's games before this one, so that a game stays close for everybody. Both are written down when a game begins,
// and the player sees them. A BeepsWay with nothing in it is how he plays on the website.

const (
	beepChases     = iota // stays near the player's squares
	beepLanterns          // goes for the lanterns
	beepEverywhere        // spreads over the board
	beepAfterPip          // stays near Pip's squares
	beepPlans
)

// Beep's squares, in eighths of what the player and Pip draw together.
const (
	fewestBeeps = 6
	usualBeeps  = 8
	mostBeeps   = 10
)

var beepPrefix = []byte{0x16} // how many squares Beep draws against each player, while it is not the usual number

// most is how many squares Beep may draw when the player has drawn so many.
func (w BeepsWay) most(used int) int {
	eighths := int(w.Squares)
	if eighths == 0 {
		eighths = usualBeeps
	}
	return (3*used*eighths + 8) / 16
}

// aim lists the squares that he stays near, on the board as he finds it. None means anywhere.
func (w BeepsWay) aim(board []byte, color byte, lamps []int) []int {
	switch w.Plan {
	case beepLanterns:
		return lamps
	case beepEverywhere:
		return nil
	case beepAfterPip:
		if pips := cellsOf(board, pipCell); len(pips) > 0 {
			return pips
		}
	}
	return cellsOf(board, color)
}

// beepsWay is how Beep plays in a game that begins now.
func (k Keeper) beepsWay(ctx context.Context, player sdk.AccAddress, world uint32) (w BeepsWay, err error) {
	if w.Squares, err = k.beepsSquares(ctx, player); err != nil {
		return w, err
	}
	plans, err := k.games.BeepsPlans(ctx)
	if err != nil {
		return w, err
	}
	w.Plan = uint32(rolled(ctx, "beep "+player.String())[0]) % beepPlans
	if animal := int(world % uint32(len(lanternAnimals))); animal < len(plans) && plans[animal] >= 'a' && plans[animal] < 'a'+beepPlans {
		w.Plan = uint32(plans[animal] - 'a')
	}
	return w, nil
}

func (k Keeper) beepsSquares(ctx context.Context, player sdk.AccAddress) (uint32, error) {
	data, err := k.store.OpenKVStore(ctx).Get(key(beepPrefix, "", player...))
	if err != nil || len(data) != 1 {
		return usualBeeps, err
	}
	return uint32(data[0]), nil
}

// adapts gives Beep more squares after a game that was easy, and fewer after a hard one. A game that nobody hands in
// changes nothing.
func (k Keeper) adapts(ctx context.Context, player sdk.AccAddress, played BeepsWay, won int) error {
	next := played.Squares
	switch {
	case won >= lanternBoards-1:
		next = min(next+1, mostBeeps)
	case won <= 2:
		next = max(next-1, fewestBeeps)
	}
	kv, at := k.store.OpenKVStore(ctx), key(beepPrefix, "", player...)
	if next == usualBeeps {
		return kv.Delete(at)
	}
	return kv.Set(at, []byte{byte(next)})
}
