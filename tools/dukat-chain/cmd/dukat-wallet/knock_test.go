package main

import (
	"net"
	"testing"

	"github.com/cometbft/cometbft/crypto/ed25519"
	"github.com/cometbft/cometbft/p2p"
	"github.com/cometbft/cometbft/p2p/conn"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// answering stands in for a node: it proves its key to whoever knocks. Without a key it takes the call and hangs up.
func answering(t *testing.T, key ed25519.PrivKey) string {
	in, err := net.Listen("tcp", "127.0.0.1:0")
	require.NoError(t, err)
	t.Cleanup(func() { in.Close() })
	go func() {
		for {
			line, err := in.Accept()
			if err != nil {
				return
			}
			if key != nil {
				_, _ = conn.MakeSecretConnection(line, key)
			}
			line.Close()
		}
	}()
	return in.Addr().String()
}

func TestAKnockFindsOutWhoAnswers(t *testing.T) {
	key, other := ed25519.GenPrivKey(), ed25519.GenPrivKey()
	node := string(p2p.PubKeyToID(key.PubKey()))
	at := func(address string) string { return node + "@" + address }
	gone, err := net.Listen("tcp", "127.0.0.1:0")
	require.NoError(t, err)
	gone.Close()
	all := []dukat.Worker{
		{Operator: "open", Duty: "gate", Door: at(answering(t, key))},
		{Operator: "another node", Duty: "gate", Door: at(answering(t, other))},
		{Operator: "no node", Duty: "gate", Door: at(answering(t, nil))},
		{Operator: "closed", Duty: "gate", Door: at(gone.Addr().String())},
		{Operator: "no door today", Duty: "answer", Door: at(answering(t, key))},
		{Operator: "me", Duty: "gate", Door: at(answering(t, key))},
		{Operator: "says nothing", Duty: "gate"},
	}
	p := &program{node: "http://127.0.0.1:1"}
	require.Equal(t, []string{"open"}, p.reached(t.Context(), "me", all))
}

func TestTheTripOfTheDayIsTheSameEverywhere(t *testing.T) {
	w := realm.World{Seed: "slovjacko", Tide: 3}
	first := tryout(w, "11")
	require.Len(t, first, 64)
	require.Equal(t, first, tryout(w, "11"))
	require.NotEqual(t, first, tryout(w, "12"), "another day")
	w.Tide = realm.LastTide
	require.NotEqual(t, first, tryout(w, "11"), "another sea")
}
