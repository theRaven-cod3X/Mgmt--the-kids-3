package dukat

import (
	"context"
	"strings"
)

// Beep's event of the day. Behind his twelve plans the computers with the job "beep" write one more letter: what he does to the
// first planet tomorrow (../realm/event.go). It counts if more than half of them wrote the same one. Otherwise nothing happens.

const (
	beepsPlans  = 12
	beepsEvents = "abc" // the letter's place is the event's number, from 1. Every other letter is a day without one
	keptEvents  = 14    // days: longer than two steps of the sea, after which a trip that has not come home is lost anyway
)

var eventsKey = append([]byte{agreedPrefix[0]}, "beep-events"...) // an Agreed that nobody lists: Day is its last letter's day

// beepsEvent notes what happens on a day, from the answers of the day before.
func (k Keeper) beepsEvent(ctx context.Context, answers []string, day int64) error {
	letter, counts := ".", map[byte]int{} // looked up, never walked through
	for _, a := range answers {
		if len(a) != beepsPlans+1 {
			continue
		}
		if last := a[beepsPlans]; strings.IndexByte(beepsEvents, last) >= 0 {
			if counts[last]++; 2*counts[last] > len(answers) {
				letter = string(last)
			}
		}
	}
	past, err := k.beepsPast(ctx)
	if err != nil {
		return err
	}
	if quiet := day - past.Day - 1; past.Day > 0 && quiet > 0 { // the chain stood still
		past.Answer += strings.Repeat(".", int(min(quiet, keptEvents)))
	}
	past.Answer += letter
	past.Answer, past.Job, past.Day = past.Answer[max(0, len(past.Answer)-keptEvents):], jobBeep, day
	data, err := past.Marshal()
	if err != nil {
		return err
	}
	return k.store.OpenKVStore(ctx).Set(eventsKey, data)
}

func (k Keeper) beepsPast(ctx context.Context) (past Agreed, err error) {
	data, err := k.store.OpenKVStore(ctx).Get(eventsKey)
	if err != nil || data == nil {
		return past, err
	}
	return past, past.Unmarshal(data)
}

// BeepsEvent is what Beep did on one of the last days. Another day is not known.
func (k Keeper) BeepsEvent(ctx context.Context, day int64) (event uint32, known bool, err error) {
	if ago := today(ctx) - day; ago < 0 || ago >= keptEvents {
		return 0, false, nil
	}
	past, err := k.beepsPast(ctx)
	if err != nil {
		return 0, false, err
	}
	if at := int64(len(past.Answer)) - 1 - (past.Day - day); at >= 0 && at < int64(len(past.Answer)) {
		return uint32(strings.IndexByte(beepsEvents, past.Answer[at]) + 1), true, nil
	}
	return 0, true, nil
}
