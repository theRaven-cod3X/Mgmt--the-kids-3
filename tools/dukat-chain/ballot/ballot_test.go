package ballot_test

import (
	"bytes"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/ballot"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/ballot/prove"
)

var vote = ballot.Vote{Chain: "dukat-workshop-test", Kind: ballot.Election, ID: 3, Stage: 1}

func TestAProofOpensASealedBallot(t *testing.T) {
	const voters = 1000
	paper := func(i int) string { return fmt.Sprintf("1=%d;2=", i%5) }
	secret := func(i int) ballot.Secret { return ballot.NewSecret(fmt.Sprint("salt ", i)) }
	list := make([]string, voters)
	for i := range list {
		list[i] = secret(i).Seal(paper(i))
	}
	seals, err := ballot.NewSeals(list)
	require.NoError(t, err)
	_, err = prove.Key()
	require.NoError(t, err)
	for _, i := range []int{0, 1, 998, 999} {
		begun := time.Now()
		proof, err := prove.Prove(seals, vote, paper(i), secret(i))
		require.NoError(t, err)
		made := time.Since(begun)
		require.Len(t, proof, ballot.ProofSize)
		begun = time.Now()
		require.NoError(t, seals.Verify(vote, paper(i), secret(i).Once(vote), proof))
		t.Log("made in", made, "and checked in", time.Since(begun))

		again := vote
		again.ID++
		require.NotEqual(t, secret(i).Once(vote), secret(i).Once(again))
		require.ErrorIs(t, seals.Verify(again, paper(i), secret(i).Once(vote), proof), ballot.ErrProof)
		require.ErrorIs(t, seals.Verify(vote, paper(i+1), secret(i).Once(vote), proof), ballot.ErrProof)
		require.ErrorIs(t, seals.Verify(vote, paper(i), secret(i+1).Once(vote), proof), ballot.ErrProof)
		other, err := ballot.NewSeals(list[:voters-1])
		require.NoError(t, err)
		require.ErrorIs(t, other.Verify(vote, paper(i), secret(i).Once(vote), proof), ballot.ErrProof)
	}
	_, err = prove.Prove(seals, vote, "1=4;2=", secret(0))
	require.ErrorIs(t, err, ballot.ErrSealed)
	_, err = prove.Prove(seals, vote, paper(0), secret(voters))
	require.ErrorIs(t, err, ballot.ErrSealed)
	_, err = ballot.NewSeals(nil)
	require.Error(t, err)
	_, err = ballot.NewSeals([]string{"zz"})
	require.Error(t, err)
	// Seals that are no numbers, or too large ones, spoil nothing for the others.
	odd := append([]string{strings.Repeat("ff", 32), strings.Repeat("00", 32)}, list[:3]...)
	seals, err = ballot.NewSeals(odd)
	require.NoError(t, err)
	_, err = prove.Prove(seals, vote, paper(1), secret(1))
	require.NoError(t, err)
}

func TestTheKeyBelongsToTheRule(t *testing.T) {
	key, err := prove.Key()
	require.NoError(t, err)
	var made bytes.Buffer
	_, err = key.WriteTo(&made)
	require.NoError(t, err)
	written, err := os.ReadFile("ballot.vk")
	require.NoError(t, err)
	require.True(t, bytes.Equal(written, made.Bytes()), "run go generate ./ballot")
}

// The largest vote that there can be.
func BenchmarkTheLargestTree(b *testing.B) {
	list := make([]string, 65_536)
	for i := range list {
		list[i] = ballot.NewSecret(fmt.Sprint(i)).Seal("yes")
	}
	for b.Loop() {
		_, _ = ballot.NewSeals(list)
	}
}
