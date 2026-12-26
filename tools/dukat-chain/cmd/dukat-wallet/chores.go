package main

import (
	"context"
	"sync"
	"time"
)

// While the desktop app runs, it does the jobs that its owner's validator offers, as "dukat-wallet work" does (worker.go).
// Offering them in the app makes the helper's key. If that program runs as well, it keeps the work.

const choresEvery = 15 * time.Second

type chores struct {
	program

	mutex sync.Mutex
	snag  string // what is in the way now
}

func (c *chores) say(trouble bool, words string) {
	if !trouble {
		words = ""
	}
	c.mutex.Lock()
	defer c.mutex.Unlock()
	c.snag = words
}

// whileOpen works until the app ends. Before the first offer there is no key, so there is nothing to do.
func (c *chores) whileOpen(ctx context.Context) (ended func()) {
	var all sync.WaitGroup
	all.Go(func() {
		for ctx.Err() == nil {
			if _, err := readWorkday(c.helperDir()); err == nil {
				if err := c.work(ctx, c.say); err != nil {
					c.say(true, err.Error())
				}
			}
			select {
			case <-ctx.Done():
			case <-time.After(choresEvery):
			}
		}
	})
	return all.Wait
}

// tell adds what this computer does of a validator's jobs, if the chain knows its key.
func (c *chores) tell(now *jobsNow) *jobsNow {
	if now.Mine == nil || len(now.Mine.Jobs) == 0 || now.Mine.helper == "" {
		return now
	}
	list, err := readAddresses(c.helperDir())
	if err != nil || list[helperName] != now.Mine.helper {
		return now
	}
	c.mutex.Lock()
	defer c.mutex.Unlock()
	now.Self, now.Snag = true, c.snag
	return now
}
