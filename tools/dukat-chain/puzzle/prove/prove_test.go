package prove

import (
	"bytes"
	"os"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/puzzle"
)

func TestASolutionIsProvedForOnePlayer(t *testing.T) {
	s := puzzle.Search{Seed: []byte("a day"), Shape: 0, Finder: "somebody"}
	nonce, ok := s.Look(3_900_000, 1<<28)
	require.True(t, ok)
	f, _ := s.Try(nonce)
	answer := f.Answer()
	me, other := puzzle.Bind("chain", "me", 5), puzzle.Bind("chain", "other", 5)
	_, err := Prove(f, []int{answer[0], answer[0]}, me)
	require.ErrorContains(t, err, "not the answer")
	began := time.Now()
	proof, err := Prove(f, answer, me)
	require.NoError(t, err)
	t.Log("first proof, with the keys", time.Since(began))
	began = time.Now()
	again, err := Prove(f, answer, me)
	require.NoError(t, err)
	t.Log("another one", time.Since(began))
	require.NotEqual(t, proof, again, "each proof is hidden anew")
	require.Len(t, proof, puzzle.ProofSize)
	began = time.Now()
	for range 20 {
		require.NoError(t, f.Verify(me, proof))
	}
	t.Log("checked in", time.Since(began)/20)
	require.Error(t, f.Verify(other, proof))
	require.Error(t, f.Verify(puzzle.Bind("chain", "me", 6), proof))
	turned := puzzle.Found{Given: f.End, End: f.Given}
	require.Error(t, turned.Verify(me, proof))
	for i := range proof {
		if i%37 == 0 {
			bad := append([]byte{}, proof...)
			bad[i] ^= 1
			require.Error(t, f.Verify(me, bad), i)
		}
	}
	require.Error(t, f.Verify(me, nil))
}

func TestTheChainHasTheKeyOfThisRule(t *testing.T) {
	vk, err := Key()
	require.NoError(t, err)
	var out bytes.Buffer
	_, err = vk.WriteTo(&out)
	require.NoError(t, err)
	kept, err := os.ReadFile("../puzzle.vk")
	require.NoError(t, err)
	require.True(t, bytes.Equal(kept, out.Bytes()), "run: go generate ./puzzle")
}
