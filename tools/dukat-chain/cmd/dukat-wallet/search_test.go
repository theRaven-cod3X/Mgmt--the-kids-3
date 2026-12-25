package main

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

const searchChain = "dukat-workshop-test"

// endless is a question without an answer: a world this small settles long before generation 100,000.
func endless(world string) mining.Puzzle {
	return mining.Puzzle{Chain: searchChain, World: world, Head: "a", Solver: someone().String(), Revision: 1, Target: 100_000, Board: make([]byte, 32*32/8)}
}

func (m *miner) start(p mining.Puzzle) *search {
	m.mutex.Lock()
	defer m.mutex.Unlock()
	m.begin(p, noteOf(p))
	return m.now
}

// someTries waits until the search has made some tries.
func someTries(t *testing.T, s *search, more uint64) {
	t.Helper()
	from := s.tries.Load()
	require.Eventually(t, func() bool { return s.tries.Load() >= from+more }, 30*time.Second, time.Millisecond)
}

// One search at a time, and only while its question is asked.
func TestSearchEndsWithItsQuestion(t *testing.T) {
	p := endless("a")
	asked := []worldView{{ID: "a", Asked: &growth{Target: p.Target}}, {ID: "b", Asked: &growth{Target: p.Target}}}
	m := newMiner("") // nothing is kept
	require.Nil(t, m.look(searchChain, asked))
	first := m.start(p)
	require.False(t, m.look(searchChain, asked).Found)
	require.Same(t, first, m.start(p), "the same question goes on")
	second := m.start(endless("b"))
	<-first.done
	require.Equal(t, "b", m.look(searchChain, asked).World)
	require.Nil(t, m.look("dukat-workshop-other", asked), "another chain")
	<-second.done
	m.start(p)
	require.Nil(t, m.look(searchChain, []worldView{{ID: "a"}}), "the world has grown or its owner closed the request")
	third := m.start(p)
	m.end()
	<-third.done
	require.Nil(t, m.look(searchChain, asked))

	// A planet is found by its own search, which ends when nobody asks for it any more.
	q := realm.PlanetQuestion{Chain: searchChain, World: "a", Board: "b", Solver: someone().String()}
	seek := func() {
		m.mutex.Lock()
		defer m.mutex.Unlock()
		m.begin(q, noted{Question: "a planet", Chain: q.Chain, World: q.World, Solver: q.Solver, Planet: true})
	}
	seek()
	require.True(t, m.look(searchChain, []worldView{{ID: "a", Sought: &sought{}}}).Planet)
	seek()
	require.Nil(t, m.look(searchChain, asked), "a bigger board is another question")
}

// Whoever closes the app loses neither the place of a search nor what it has found.
func TestSearchOutlivesItsProgram(t *testing.T) {
	dir, p := t.TempDir(), endless("a")
	asked := []worldView{{ID: "a", Asked: &growth{Target: p.Target}}}
	app := newMiner(dir)
	s := app.start(p)
	someTries(t, s, 200)
	app.rest()
	<-s.done
	kept, ok := app.read()
	require.True(t, ok)
	require.GreaterOrEqual(t, kept.Tries, 200-uint64(processors()))
	info, err := os.Stat(app.file())
	require.NoError(t, err)
	require.Equal(t, os.FileMode(0o600), info.Mode().Perm())

	next := newMiner(dir)
	require.Equal(t, kept.Tries, next.look(searchChain, asked).Tries, "it shows before it goes on")
	_, waits := next.waits()
	require.True(t, waits)
	s = next.start(p)
	require.GreaterOrEqual(t, s.tries.Load(), kept.Tries)
	someTries(t, s, 50)

	// The page is a second program. It shows this search and leaves it alone.
	page := newMiner(dir)
	_, waits = page.waits()
	require.False(t, waits)
	require.NotNil(t, page.look(searchChain, asked))
	// "Stop" there reaches the app, and the place stays for the next time.
	page.end()
	require.Nil(t, page.look(searchChain, asked))
	select {
	case <-s.done:
	case <-time.After(3 * noteEvery):
		t.Fatal("the app still looks")
	}
	require.Nil(t, next.look(searchChain, asked))
	_, waits = next.waits()
	require.False(t, waits, "what a person stopped does not go on by itself")
	require.GreaterOrEqual(t, page.start(p).tries.Load(), kept.Tries)
	page.end()

	// Another question begins at the beginning.
	other := p
	other.Head = "grown"
	require.Zero(t, page.start(other).Tries)
	page.end()

	// The first board always lives long enough here, and the answer waits for whoever opens the app next.
	easy := p
	easy.Target, easy.Board = 1, []byte{}
	for range 32 * 32 / 8 {
		easy.Board = append(easy.Board, 0x5b)
	}
	s = app.start(easy)
	<-s.done
	app.rest()
	found := newMiner(dir).look(searchChain, []worldView{{ID: "a", Asked: &growth{Target: 1}}})
	require.True(t, found.Found)
	require.True(t, easy.Try(found.Nonce))
	require.True(t, newMiner(dir).start(easy).Found, "and nobody looks again")
}

// A node that does not answer yet costs nothing: the search waits for it.
func TestSearchWaitsForTheNode(t *testing.T) {
	m := newMiner(t.TempDir())
	m.put(noted{Question: "q", Chain: searchChain, World: "a", Solver: someone().String(), Tries: 7})
	ctx, stop := context.WithTimeout(context.Background(), time.Second)
	defer stop()
	m.whileOpen(ctx, "tcp://127.0.0.1:1")()
	n, ok := m.waits()
	require.True(t, ok)
	require.EqualValues(t, 7, n.Tries)
}
