package realm

import (
	"context"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// Once a day Beep may do something to the first planet. The validators' AIs choose it the day before (../dukat/event.go), it is
// the same for every player, and it holds for each trip that begins on that day.

const (
	NoEvent     = iota
	SleepyWatch // whoever guards or wanders notices a player later
	KeenWatch   // and sooner
	FallenTrees // a player sets out with some wood
)

const (
	eventSteps = 2 // squares
	eventWood  = 2
)

// Beeps tells what Beep did on a day, or that it is too long ago to know.
type Beeps func(ctx context.Context, day int64) (event uint32, known bool, err error)

// WithBeep gives the keeper Beep's events. Without them nothing ever happens.
func (k Keeper) WithBeep(beeps Beeps) Keeper {
	k.beeps = beeps
	return k
}

// event is what Beep did to this planet on a day. Day 0 is today, for a trip that does not say when it began.
func (k *site) event(ctx context.Context, day int64) (uint32, error) {
	if k.Id != 0 || k.beeps == nil {
		return NoEvent, nil
	}
	if day == 0 {
		day = today(ctx)
	}
	event, known, err := k.beeps(ctx, day)
	if err == nil && !known {
		err = sdkerrors.ErrInvalidRequest.Wrap("this trip began too long ago")
	}
	return event, err
}

func today(ctx context.Context) int64 { return sdk.UnwrapSDKContext(ctx).BlockTime().Unix() / dukat.Day }

// lateness is how many squares later than usual a player is noticed.
func (s *Start) lateness() int {
	switch s.Event {
	case SleepyWatch:
		return s.Quiet + eventSteps
	case KeenWatch:
		return s.Quiet - eventSteps
	}
	return s.Quiet
}

// wood is what a player sets out with.
func (s *Start) wood() int {
	if s.Event == FallenTrees {
		return s.Bag[0] + eventWood
	}
	return s.Bag[0]
}
