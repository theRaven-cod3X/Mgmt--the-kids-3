package main

import (
	"context"
	"errors"
	"slices"
	"testing"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden/prove"
)

func TestAProverWorksOnlyForItsOwnPlayers(t *testing.T) {
	dir := t.TempDir()
	key, err := letterKey(dir)
	require.NoError(t, err)
	again, err := letterKey(dir)
	require.NoError(t, err)
	require.Equal(t, key.Public(), again.Public(), "the key outlives a restart")

	var now realm.QueryProofsResponse
	jobs := []string{"maps"}
	var sent []sdk.Msg
	tried := 0
	h := &prover{operator: "op", who: "helper", key: key, say: t.Logf,
		look: func(_ context.Context, operator string) (*realm.QueryProofsResponse, error) {
			require.Equal(t, "op", operator)
			return &now, nil
		},
		jobs: func(context.Context) (*dukat.QueryJobsResponse, error) {
			return &dukat.QueryJobsResponse{Workers: []dukat.Worker{{Operator: "op", Helper: "helper", Jobs: jobs}, {Operator: "other", Jobs: []string{"proofs"}}}}, nil
		},
		prove: func(_ context.Context, wish realm.ProofWish, _ prove.LetterKey) ([]byte, error) {
			if wish.Player == "liar" {
				tried++
				return nil, errors.New("this letter holds no walk")
			}
			return []byte("proof"), nil
		},
		send: func(_ context.Context, msg sdk.Msg) error { sent = append(sent, msg); return nil }}
	step := func() error { t.Helper(); return h.step(context.Background()) }

	require.NoError(t, step())
	require.Empty(t, sent, "this computer did not take the job")
	jobs = []string{"maps", "proofs"}
	require.NoError(t, step())
	require.Equal(t, []sdk.Msg{&realm.MsgOfferProofs{Sender: "helper", Operator: "op", Key: key.Public()}}, sent)

	sent, now = nil, realm.QueryProofsResponse{Helpers: []realm.ProofHelper{{Operator: "op", Key: key.Public()}},
		Wishes: []realm.ProofWish{{Player: "liar", To: []byte{1}}, {Player: "anna", Planet: 0, To: []byte{2}}}}
	require.ErrorContains(t, step(), "no walk")
	require.Equal(t, []sdk.Msg{&realm.MsgHandProof{Sender: "helper", Operator: "op", Player: "anna", Proof: []byte("proof")}}, sent, "a bad letter does not stop the others")
	now.Wishes = now.Wishes[:1]
	for range 5 {
		_ = step()
	}
	require.Equal(t, proofTries, tried)
	now.Wishes = nil
	require.NoError(t, step())
	require.Empty(t, h.tried)

	now.Helpers[0].Key = make([]byte, hidden.LetterKey) // another key of this validator, from before
	sent = nil
	require.NoError(t, step())
	require.Len(t, sent, 1)
}

func TestAskingAHelperFitsAMemo(t *testing.T) {
	operator := sdk.ValAddress(make([]byte, 20)).String()
	words := gameWords([]sdk.Msg{&realm.MsgAskProof{Operator: operator, Planet: 4_000_000_000}})
	require.Contains(t, words, operator)
	require.Contains(t, words, "0.02 DUKT")
	require.Contains(t, words, "learns where I walk")
	require.LessOrEqual(t, len(words), 256)
	require.NotEmpty(t, gameWords([]sdk.Msg{&realm.MsgDropProof{}}))
}

func TestAHelperSeesBeyondTheFirstHundredWishes(t *testing.T) {
	for _, n := range []int{0, 3, 100, 101, 250} {
		var stored []realm.ProofWish
		for k := range n {
			stored = append(stored, realm.ProofWish{Walk: uint32(k)})
		}
		all, err := everyWish(func(from uint32) (*realm.QueryProofsResponse, error) {
			left := stored[from:]
			return &realm.QueryProofsResponse{Wishes: slices.Clone(left[:min(len(left), realm.WishesShown)])}, nil
		})
		require.NoError(t, err)
		require.Equal(t, n, len(all.Wishes))
		for k, w := range all.Wishes {
			require.EqualValues(t, k, w.Walk)
		}
	}
}
