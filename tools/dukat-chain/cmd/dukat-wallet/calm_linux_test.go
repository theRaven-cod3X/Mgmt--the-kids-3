package main

import (
	"context"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

// ranks counts the threads of this program that stand behind everything else. The first thread is left out: Go never ends
// it, and only lays it aside for good when a search has used it.
func ranks(t *testing.T) (last int) {
	files, err := filepath.Glob("/proc/self/task/*/stat")
	require.NoError(t, err)
	for _, f := range files {
		if filepath.Base(filepath.Dir(f)) == strconv.Itoa(os.Getpid()) {
			continue
		}
		data, err := os.ReadFile(f)
		if err != nil { // the thread has just ended
			continue
		}
		if part := strings.Fields(string(data[strings.LastIndexByte(string(data), ')')+1:])); part[16] == "19" {
			last++
		}
	}
	return last
}

// A search leaves the computer to the validators, and its low rank ends with it.
func TestSearchStandsBehindEverythingElse(t *testing.T) {
	m := newMiner("")
	s := m.start(endless("a"))
	require.Eventually(t, func() bool { n := ranks(t); return n == processors() || n == processors()-1 }, 10*time.Second, 5*time.Millisecond)
	m.end()
	<-s.done
	require.Eventually(t, func() bool { return ranks(t) == 0 }, 10*time.Second, 5*time.Millisecond)
	_, err := seekCalmly(context.Background(), mining.Puzzle{Target: 1}, 1, &s.tries)
	require.Error(t, err)
	require.NotErrorIs(t, err, context.Canceled, "a wrong question is no search that was stopped")
}
