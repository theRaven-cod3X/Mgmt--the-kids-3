package main

import (
	"context"
	"math/rand/v2"
	"slices"
	"time"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

// A computer that took the job "beep" also sends the decisions of Pip and Beep for lantern games that wait for them
// (../../mining/moves.go). There is nothing to choose in them: the plan was agreed the day before and the seed is fixed.
// Usually the player's own program is faster. This is for the games whose player closed it.

const gamesEvery = 3 * time.Second

type decider struct {
	waiting func(context.Context) ([]mining.WaitingLantern, error)
	jobs    func(context.Context) (*dukat.QueryJobsResponse, error)
	send    func(ctx context.Context, msgs []sdk.Msg) error
	who     string // the helper
	say     func(string, ...any)

	seen []mining.WaitingLantern // at the last look
}

// step decides for every game that already waited at the last look.
func (d *decider) step(ctx context.Context) error {
	now, err := d.waiting(ctx)
	if err != nil {
		return err
	}
	var late []mining.WaitingLantern
	for _, g := range now {
		if slices.Contains(d.seen, g) {
			late = append(late, g)
		}
	}
	d.seen = now
	if len(late) == 0 {
		return nil
	}
	today, err := d.jobs(ctx)
	if err != nil {
		return err
	}
	if !slices.ContainsFunc(today.Workers, func(w dukat.Worker) bool { return w.Helper == d.who && slices.Contains(w.Jobs, "beep") }) {
		return nil
	}
	// Several computers look at the same list. In any order but the same one they share the work.
	rand.Shuffle(len(late), func(i, j int) { late[i], late[j] = late[j], late[i] })
	sent := 0
	var trouble error
	for _, g := range late {
		var msgs []sdk.Msg
		for _, who := range []string{"pip", "beep"} {
			if who == "beep" || g.Who == who {
				msgs = append(msgs, &mining.MsgDecideLanterns{Sender: d.who, Player: g.Player, Board: g.Board, Half: g.Half, Who: who})
			}
		}
		if err := d.send(ctx, msgs); err != nil {
			trouble = err // perhaps somebody else was first. The next look tells, and the other games go on
			continue
		}
		sent++
	}
	if sent > 0 {
		d.say("Sent what Pip and Beep decide in %d lantern games that waited.", sent)
	}
	if sent == len(late) {
		return nil
	}
	return trouble
}

// run looks for waiting games until the program ends. One refusal is no trouble, because somebody else may have been
// first. The same one twice in a row is told, once.
func (d *decider) run(ctx context.Context) {
	last, told := "", ""
	for {
		trouble := ""
		if err := d.step(ctx); err != nil && ctx.Err() == nil {
			trouble = err.Error()
		}
		if trouble != "" && trouble == last && trouble != told {
			d.say("Pip and Beep could not decide yet in a game that waits: %s", trouble)
			told = trouble
		}
		last = trouble
		select {
		case <-ctx.Done():
			return
		case <-time.After(gamesEvery):
		}
	}
}

func (p *program) waitingGames(ctx context.Context) ([]mining.WaitingLantern, error) {
	c, err := dial(ctx, p.node)
	if err != nil {
		return nil, err
	}
	res, err := mining.NewQueryClient(c).WaitingLanterns(ctx, &mining.QueryWaitingLanternsRequest{})
	if err != nil {
		return nil, plain(err)
	}
	return res.Waiting, nil
}
