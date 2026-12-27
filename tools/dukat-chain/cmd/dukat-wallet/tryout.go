package main

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"fmt"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// The job "worlds": a computer that serves the world game to members without a node. The question of the day is whether
// it really plays by the rules of today. It goes on a made-up trip over the first planet, drawn from the number of the
// day, and hands in a checksum of every step: where the player stood, what they carried, who struck them.

func (p *program) worldsOfTheDay(ctx context.Context, today *dukat.QueryJobsResponse) (string, error) {
	c, err := dial(ctx, p.node)
	if err != nil {
		return "", err
	}
	now, err := realm.NewQueryClient(c).Realm(ctx, &realm.QueryRealmRequest{})
	if err != nil {
		return "", plain(err)
	}
	if now.Realm.Seed == "" {
		return "none", nil // the founder has not made the first land yet, and everybody sees that
	}
	// Who holds a land can change during the day, so this planet is as its seed made it.
	return tryout(realm.World{Seed: now.Realm.Seed, Tide: now.Realm.MapTide(today.Day)}, today.Seed), nil
}

// tryout walks from every gate that is dry, one trip after the other, until it has gone on for as long as one trip can.
func tryout(w realm.World, seed string) string {
	sum := sha256.New()
	fmt.Fprintf(sum, "dukat-worlds/1\n%s\n", seed)
	draw := chanceFrom(seed)
	left := realm.MaxTicks
	for number, g := range realm.Gates(w.Seed) {
		t, err := realm.Begin(realm.Start{World: w, Player: "worlds " + seed, Number: uint64(number), X: g.X, Y: g.Y, Friend: -1, Room: realm.LandsEach}, nil, nil)
		if err != nil {
			fmt.Fprintf(sum, "gate %d is under water\n", number)
			continue
		}
		for left > 0 && !t.Over {
			act, times := byte(draw()%11), 1+draw()%32 // a wait, a step, a strike or gathering
			for range times {
				if t.Do(act, nil) != nil || t.Over {
					break
				}
				left--
			}
			left-- // also an act that was not possible takes its turn, so this ends
			fmt.Fprintln(sum, act, t.Tick, t.X, t.Y, t.Hearts, t.Wood, t.Stone, t.Beaten, t.Fell)
			for _, e := range t.Enemies() {
				fmt.Fprintln(sum, e.Kind, e.X, e.Y, e.Hearts, e.Awake, e.Raised)
			}
		}
	}
	return hex.EncodeToString(sum.Sum(nil))
}

// chanceFrom gives one number after the other, which all follow from the number of the day.
func chanceFrom(seed string) func() uint64 {
	n := uint64(0)
	return func() uint64 {
		n++
		sum := sha256.Sum256(binary.BigEndian.AppendUint64([]byte("dukat-worlds/1\n"+seed+"\n"), n))
		return binary.BigEndian.Uint64(sum[:8])
	}
}
