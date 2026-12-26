package main

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"math/rand/v2"
	"os"
	"path/filepath"
	"runtime"
	"sync"
	"sync/atomic"
	"time"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// The search for a bigger board, or for a planet. It outlives this program: a file says what is searched, how far it came
// and what was found, and the next program goes on from there. The desktop app and the wallet's page are two programs with
// one such file, so both show the search, and one of them does it.

const (
	noteEvery = 5 * time.Second  // what is lost at most when the program is killed
	goneAfter = 15 * time.Second // a search that nobody wrote down for so long has lost its program
	lookAgain = 3 * time.Second  // how often a program without a search asks whether one waits
)

// miner looks for one answer at a time. It holds no key: what it finds waits for the wallet's signature.
type miner struct {
	dir   string // of the wallets. Without one, nothing is kept
	id    uint64 // this program, among those that share the file
	mutex sync.Mutex
	now   *search
	most  func() int    // how many processors it may take
	hit   chan struct{} // something was found
}

func newMiner(dir string) *miner {
	return &miner{dir: dir, id: rand.Uint64(), most: processors, hit: make(chan struct{}, 1)}
}

// noted is a search as its file holds it. There is no secret in it.
type noted struct {
	Question string    `json:"question"` // all that is asked, as a hash: for another wallet or a grown world it differs
	Chain    string    `json:"chain"`
	World    string    `json:"world"`
	Solver   string    `json:"solver"`
	Target   uint64    `json:"target,omitempty"` // of a bigger board
	Planet   bool      `json:"planet,omitempty"` // it looks for a planet
	Tries    uint64    `json:"tries"`
	Seconds  int64     `json:"seconds"`
	Found    bool      `json:"found"`
	Nonce    uint64    `json:"nonce"`
	Stopped  bool      `json:"stopped"` // by a person, or because nobody asks any more. It does not go on by itself
	By       uint64    `json:"by"`
	At       time.Time `json:"at"` // zero when its program has ended
}

type search struct {
	noted // as it was when this program took it up, and as it ended once done closes
	began time.Time
	tries atomic.Uint64
	stop  context.CancelFunc
	done  chan struct{}
}

type searchView struct {
	World   string `json:"world"`
	Address string `json:"address"`
	Tries   uint64 `json:"tries"`
	Usual   uint64 `json:"usual,omitempty"` // how many tries such a board takes on average, where we know it
	Seconds int64  `json:"seconds"`
	Found   bool   `json:"found"`
	Nonce   uint64 `json:"nonce"`
	Planet  bool   `json:"planet,omitempty"`
}

// notAsked says that a question has no answer to look for any more.
type notAsked string

func (e notAsked) Error() string { return string(e) }

// question is something that has an answer among all numbers: a bigger board or a planet.
type question interface {
	Search(ctx context.Context, processors int, tries *atomic.Uint64) (uint64, error)
}

// seekCalmly tries one number after the other on so many processors, behind everything else on this computer: a
// validator, or several, that must sign in time run here too.
func seekCalmly(ctx context.Context, q question, processors int, tries *atomic.Uint64) (uint64, error) {
	var try func(uint64) bool
	switch q := q.(type) {
	case mining.Puzzle:
		try = q.Try
	case realm.PlanetQuestion:
		try = func(n uint64) bool { return realm.Good(q.Seed(n)) }
	default:
		return q.Search(ctx, processors, tries)
	}
	// A search that is over before it begins still says what is wrong with the question.
	over, stop := context.WithCancel(ctx)
	stop()
	if _, err := q.Search(over, 1, new(atomic.Uint64)); err != nil && !errors.Is(err, context.Canceled) {
		return 0, err
	}
	ctx, stop = context.WithCancel(ctx)
	defer stop()
	found := make(chan uint64, processors)
	var all sync.WaitGroup
	for range processors {
		all.Go(func() {
			runtime.LockOSThread() // never unlocked: the thread ends here, and nobody else gets its low rank
			calm()
			for ctx.Err() == nil {
				if n := tries.Add(1) - 1; try(n) {
					found <- n
					stop()
				}
			}
		})
	}
	all.Wait()
	select {
	case n := <-found:
		return n, nil
	default:
		return 0, ctx.Err()
	}
}

func asHash(parts ...any) string {
	return fmt.Sprintf("%x", sha256.Sum256(fmt.Appendf(nil, "%q", parts)))
}

// search makes the question of a world's bigger board, or of its planet.
func (c *chain) search(ctx context.Context, who sdk.AccAddress, world string, planet bool) (question, noted, error) {
	if planet {
		q, err := c.planetQuestion(ctx, who, world)
		return q, noted{Question: asHash("planet", q.Chain, q.World, q.Board, q.Solver), Chain: q.Chain, World: q.World, Solver: q.Solver, Planet: true}, err
	}
	p, err := c.puzzle(ctx, who, world)
	return p, noteOf(p), err
}

func noteOf(p mining.Puzzle) noted {
	parts := []any{"board", p.Chain, p.World, p.Head, p.Solver, p.Revision, p.Target}
	if len(p.Drawing) > 0 {
		parts = append(parts, mining.Drawn(p.Drawing))
	}
	if p.Beep {
		parts = append(parts, "beep")
	}
	if len(p.Chance) > 0 {
		parts = append(parts, p.Chance)
	}
	return noted{Question: asHash(parts...), Chain: p.Chain, World: p.World, Solver: p.Solver, Target: p.Target}
}

// seek begins the search a person asked for. It goes on when the page is closed.
func (m *miner) seek(ctx context.Context, c *chain, who sdk.AccAddress, world string, planet bool) error {
	q, n, err := c.search(ctx, who, world, planet)
	if err != nil {
		return err
	}
	m.mutex.Lock()
	defer m.mutex.Unlock()
	m.begin(q, n)
	return nil
}

// begin goes on with the search in the file if it is for the same question, and ends any other. The caller holds the mutex.
func (m *miner) begin(q question, n noted) {
	if m.now != nil {
		if m.now.Question == n.Question {
			return
		}
		m.now.stop()
	}
	if old, ok := m.read(); ok && old.Question == n.Question {
		n.Found, n.Nonce = old.Found, old.Nonce
		if n.Found || !n.Planet { // a planet's search counts from the beginning, and is short
			n.Tries, n.Seconds = old.Tries, old.Seconds
		}
	}
	ctx, stop := context.WithCancel(context.Background())
	s := &search{noted: n, began: time.Now(), stop: stop, done: make(chan struct{})}
	s.tries.Store(n.Tries)
	m.now = s
	m.write(s.note())
	if n.Found {
		stop()
		close(s.done)
		return
	}
	most := m.most()
	go func() {
		nonce, err := seekCalmly(ctx, q, most, &s.tries)
		m.mutex.Lock()
		defer m.mutex.Unlock()
		defer stop()
		defer close(s.done)
		if err == nil {
			s.Tries, s.Seconds, s.Found, s.Nonce = s.tries.Load(), s.Seconds+int64(time.Since(s.began).Seconds()), true, nonce
			select {
			case m.hit <- struct{}{}:
			default:
			}
		}
		if m.now == s {
			n := s.note()
			if err != nil { // the question itself is wrong, so nobody goes on with it
				n.Stopped, m.now = true, nil
			}
			m.write(n)
		}
	}()
	go func() {
		clock := time.NewTicker(noteEvery)
		defer clock.Stop()
		for {
			select {
			case <-s.done:
				return
			case <-clock.C:
				m.mutex.Lock()
				if m.now == s && !s.Found {
					if last, ok := m.read(); ok && last.By != m.id { // the other program was told to look for something, or to stop
						s.stop()
						m.now = nil
					} else {
						m.write(s.note())
					}
				}
				m.mutex.Unlock()
			}
		}
	}()
}

func processors() int { return max(1, runtime.NumCPU()/2) }

// note is where the search stands. Numbers that are being tried now are tried again by whoever goes on.
func (s *search) note() noted {
	n := s.noted
	if !n.Found {
		n.Tries = max(n.Tries, s.tries.Load()-min(s.tries.Load(), uint64(processors())))
		n.Seconds += int64(time.Since(s.began).Seconds())
	}
	return n
}

func (m *miner) file() string { return filepath.Join(m.dir, "search.json") }

func (m *miner) read() (n noted, ok bool) {
	if m.dir == "" {
		return n, false
	}
	data, err := os.ReadFile(m.file())
	return n, err == nil && json.Unmarshal(data, &n) == nil
}

// write keeps a search as this program's own. When the disk refuses, the search goes on and a restart costs it.
func (m *miner) write(n noted) {
	if m.dir == "" {
		return
	}
	n.By, n.At = m.id, time.Now()
	m.put(n)
}

func (m *miner) put(n noted) {
	data, err := json.Marshal(n)
	if err == nil {
		err = os.MkdirAll(m.dir, 0o700)
	}
	fresh := fmt.Sprintf("%s.%x", m.file(), m.id) // two programs may write at once
	if err == nil {
		err = os.WriteFile(fresh, data, 0o600)
	}
	if err == nil {
		err = os.Rename(fresh, m.file())
	}
	if err != nil {
		fmt.Fprintf(os.Stderr, "The search could not be written down: %v.\n", err)
	}
}

// end is a person's word that nobody looks any more, in whichever program. The place is kept for the next time.
func (m *miner) end() {
	m.mutex.Lock()
	defer m.mutex.Unlock()
	n, ok := m.read()
	if m.now != nil {
		n, ok = m.now.note(), true
		m.now.stop()
		m.now = nil
	}
	if ok {
		n.Stopped = true
		m.write(n)
	}
}

// rest ends the search with the program. The next one goes on at once.
func (m *miner) rest() {
	m.mutex.Lock()
	defer m.mutex.Unlock()
	if m.now == nil {
		return
	}
	n := m.now.note()
	m.now.stop()
	m.now = nil
	if last, ok := m.read(); ok && last.By == m.id {
		n.By = m.id
		m.put(n)
	}
}

// whileOpen goes on with a search that has lost its program, until the context ends. What it gives waits for that.
func (m *miner) whileOpen(ctx context.Context, node string) (ended func()) {
	var all sync.WaitGroup
	all.Go(func() {
		defer m.rest()
		for ctx.Err() == nil {
			m.goOn(ctx, node)
			select {
			case <-ctx.Done():
			case <-time.After(lookAgain):
			}
		}
	})
	return all.Wait
}

// waits is the search in the file if nobody does it now, although somebody should.
func (m *miner) waits() (noted, bool) {
	n, ok := m.read()
	return n, ok && m.now == nil && !n.Stopped && !n.Found && time.Since(n.At) > goneAfter
}

func (m *miner) goOn(ctx context.Context, node string) {
	m.mutex.Lock()
	n, ok := m.waits()
	m.mutex.Unlock()
	if !ok {
		return
	}
	who, err := account(n.Solver)
	if err != nil {
		return
	}
	c, err := dial(ctx, node)
	if err != nil || c.ChainID != n.Chain { // the node may still be starting
		return
	}
	q, asked, err := c.search(ctx, who, n.World, n.Planet)
	m.mutex.Lock()
	defer m.mutex.Unlock()
	if again, ok := m.waits(); !ok || again.Question != n.Question {
		return // a person was faster
	}
	var gone notAsked
	if errors.As(err, &gone) || err == nil && asked.Question != n.Question {
		n.Stopped = true
		m.write(n)
	} else if err == nil {
		m.begin(q, asked)
	}
}

// found gives a sign when a search of this program has come to its end.
func (m *miner) found() <-chan struct{} { return m.hit }

// answer is what this program's search has found.
func (m *miner) answer() (uint64, bool) {
	m.mutex.Lock()
	defer m.mutex.Unlock()
	if m.now == nil || !m.now.Found {
		return 0, false
	}
	return m.now.Nonce, true
}

// stands says how far this program's search is.
func (m *miner) stands() (world string, tries uint64, seconds int64) {
	m.mutex.Lock()
	defer m.mutex.Unlock()
	if m.now == nil {
		return "", 0, 0
	}
	n := m.now.note()
	return n.World, n.Tries, n.Seconds
}

func (m *miner) world() string {
	world, _, _ := m.stands()
	return world
}

// runs says that somebody still looks here: this program, or another one with the same file.
func (m *miner) runs() bool {
	m.mutex.Lock()
	defer m.mutex.Unlock()
	if m.now != nil {
		return !m.now.Found
	}
	n, ok := m.read()
	return ok && !n.Stopped && !n.Found && time.Since(n.At) < goneAfter
}

// look shows the search, whichever program does it. One whose question is no longer asked ends here.
func (m *miner) look(chainID string, worlds []worldView) *searchView {
	m.mutex.Lock()
	defer m.mutex.Unlock()
	n, ok := m.read()
	if m.now != nil {
		n, ok = m.now.noted, true
		if !n.Found {
			n.Tries, n.Seconds = m.now.tries.Load(), n.Seconds+int64(time.Since(m.now.began).Seconds())
		}
	}
	if !ok || n.Stopped {
		return nil
	}
	for _, w := range worlds {
		if w.ID != n.World || n.Chain != chainID {
			continue
		}
		if n.Planet && w.Sought != nil || !n.Planet && w.Asked != nil && w.Asked.Target == n.Target {
			v := &searchView{World: n.World, Address: n.Solver, Planet: n.Planet, Tries: n.Tries, Seconds: n.Seconds, Found: n.Found, Nonce: n.Nonce}
			if !n.Planet {
				v.Usual = usual(w.Asked)
			}
			return v
		}
	}
	if m.now != nil {
		m.now.stop()
		m.now = nil
	}
	return nil
}

// usual is how many tries a board takes on average (docs/LIFE-MINING.md), or 0 where it is quick or we have not measured it.
func usual(g *growth) uint64 {
	switch {
	case g.Play > 0: // four times as many with each step, from 10,000 at 1,024 by 1,024
		return 10_000 * uint64(g.Side/1024) * uint64(g.Side/1024)
	case g.Round > 0:
		return 2500 * min(g.Round, 1024)
	case g.Side == 256 && g.Target >= 17_000: // a world that lived for less is easier
		return 2400
	}
	return 0
}
