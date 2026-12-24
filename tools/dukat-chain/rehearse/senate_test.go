package rehearse

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
)

// sealBallot is what the page's own script works out (forms.js), and what the contracts check.
func sealBallot(vote string, id int, voter, ballot, salt string) string {
	sum := sha256.Sum256([]byte(strings.Join([]string{vote, fmt.Sprint(id), "1", voter, ballot, salt}, "\n")))
	return hex.EncodeToString(sum[:])
}

// TestSenateThroughTheWallet begins a quick chain just before its first election opens the vote. Members stand, back
// each other and hand in sealed ballots, the treasury pays for all of it, and the Founder acts in the Senate's place.
// The rest of the term is played with a clock of its own in app/senate_test.go.
func TestSenateThroughTheWallet(t *testing.T) {
	v := network(t, 1)[0]
	founder, ana, ben := v.operator, secp256k1.GenPrivKey(), secp256k1.GenPrivKey()
	name := func(key *secp256k1.PrivKey) string { return sdk.AccAddress(key.PubKey().Address()).String() }
	changeAssembly(t, v, func(a answers) {
		a["members"], a["quick_days"] = []string{name(founder), name(ana), name(ben)}, true
	})
	// Nominations close 70 minutes after the first block. The first block has the time of the genesis.
	path := filepath.Join(v.home, "config", "genesis.json")
	data, err := os.ReadFile(path)
	require.NoError(t, err)
	var genesis answers
	require.NoError(t, json.Unmarshal(data, &genesis))
	began := time.Now().UTC().Add(-69 * time.Minute).Truncate(time.Second)
	genesis["genesis_time"] = began.Format(time.RFC3339)
	data, err = json.Marshal(genesis)
	require.NoError(t, err)
	require.NoError(t, os.WriteFile(path, data, 0o600))
	v.start()
	v.reach(3)
	openWallet(t, v)

	look := func(key *secp256k1.PrivKey) answers {
		seen, problem := visit(t, "/api/look?address="+name(key), nil)
		require.Empty(t, problem)
		return seen
	}
	election := func(key *secp256k1.PrivKey) answers {
		return look(key)["senate"].(answers)["elections"].([]any)[0].(answers)
	}
	require.Len(t, look(ana)["senate"].(answers)["seats"], 27)
	require.Equal(t, "nominations", election(ana)["state"], "%v, and the chain began at %d", election(ana), began.Unix())

	// Ana and Ben have no coins at all. The treasury pays for what they do as members, and for nothing else.
	require.Empty(t, signAndSend(t, ana, answers{"do": "stand", "id": 1, "seat": 17, "name": "Ana", "text": "Words for everyone."}))
	require.Contains(t, signAndSend(t, ana, answers{"do": "endorse_candidate", "id": 1, "to": name(ana)}), "Others endorse")
	for _, key := range []*secp256k1.PrivKey{founder, ben} {
		require.Empty(t, signAndSend(t, key, answers{"do": "endorse_candidate", "id": 1, "to": name(ana)}))
	}
	require.Equal(t, "0 DUKT", look(ana)["balance"])
	require.NotEmpty(t, signAndSend(t, ana, answers{"do": "send", "to": name(ben), "amount": "1"}))
	standing := election(ben)["candidates"].([]any)[0].(answers)
	require.Equal(t, true, standing["backed"])
	require.Equal(t, standing["needed"], standing["endorsements"], "two others are enough on a chain of three")

	require.Empty(t, signAndSend(t, ben, answers{"do": "petition", "text": "What does seat 17 do?"}))
	require.NotEmpty(t, signAndSend(t, ben, answers{"do": "answer_petition", "id": 1, "text": "Nothing"}))
	require.Empty(t, signAndSend(t, founder, answers{"do": "answer_petition", "id": 1, "text": "It cares for languages."}))
	answer := look(ben)["senate"].(answers)["petitions"].([]any)[0].(answers)["answer"].(answers)
	require.Equal(t, "It cares for languages.", answer["text"])

	time.Sleep(time.Until(began.Add(70*time.Minute + 2*time.Second)))
	require.True(t, assertWithin(20*time.Second, func() bool { return election(ana)["state"] == "voting" }))
	salt := strings.Repeat("5e", 32)
	paper := answers{"do": "seal_ballot", "id": 1, "stage": 1, "ballot": "17=1", "salt": salt}
	require.Empty(t, signAndSend(t, ben, paper))
	paper["do"] = "open_ballot"
	require.Contains(t, signAndSend(t, ben, paper), "after a vote has closed")
	seen := election(ben)
	require.Equal(t, []any{1.0, 0.0}, seen["sealed"])
	require.Equal(t, true, seen["handed"])
	require.Equal(t, 0.0, seen["candidates"].([]any)[0].(answers)["approvals"], "nobody sees a vote before it is closed")
	found, problem := carry(t, founder, answers{"do": "seal_ballot", "id": 1, "stage": 1, "ballot": "17=", "salt": salt})
	require.Empty(t, problem)
	hash := sealBallot("election", 1, name(founder), "17=", salt)
	raw, err := v.command("query", "tx", found["hash"].(string), "--output", "json").Output()
	if err == nil { // the chain holds the fingerprint, and not what is on the ballot
		require.Contains(t, string(raw), hash)
		require.NotContains(t, string(raw), salt)
	}

	// The brake stops the game and nothing else.
	require.Empty(t, signAndSend(t, founder, answers{"do": "pause", "text": "A rehearsal"}))
	require.Equal(t, true, look(ana)["senate"].(answers)["pause"].(answers)["paused"])
	require.Contains(t, signAndSend(t, founder, answers{"do": "play", "small": strings.Repeat("1", 64), "big": strings.Repeat("0", 256), "color": 1, "guess": "dies"}), "paused")
	require.Empty(t, signAndSend(t, ben, answers{"do": "petition", "text": "Can I still write?"}))
	require.Empty(t, signAndSend(t, founder, answers{"do": "lift"}))
	require.Equal(t, false, look(ana)["senate"].(answers)["pause"].(answers)["paused"])
	require.Equal(t, "The first day", look(founder)["civic"].(answers)["honours"].([]any)[0].(answers)["name"])
}
