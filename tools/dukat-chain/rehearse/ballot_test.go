package rehearse

import (
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
)

// TestASecretVoteThroughTheApp is about 40 minutes long, because a Charter day is a minute at the shortest. The program behind
// the desktop app, the wallet page and the ten practice members seal their ballots in an election and in a recall, and open
// them without a name. Four computers count them.
func TestASecretVoteThroughTheApp(t *testing.T) {
	if os.Getenv("DUKAT_WHOLE_VOTE") == "" {
		t.Skip("DUKAT_WHOLE_VOTE=1 runs it, in 40 minutes")
	}
	all := network(t, 4)
	v := all[0]
	founder := v.operator
	name := func(key *secp256k1.PrivKey) string { return sdk.AccAddress(key.PubKey().Address()).String() }
	wallet, home := filepath.Join(t.TempDir(), "dukat-wallet"), filepath.Join(t.TempDir(), "members")
	build := exec.Command("go", "build", "-o", wallet, "../cmd/dukat-wallet")
	build.Env = append(build.Environ(), "CGO_ENABLED=0")
	out, err := build.CombinedOutput()
	require.NoError(t, err, string(out))
	made, err := exec.Command(wallet, "practice", "make", "--members-home", home).Output()
	require.NoError(t, err)

	const phrase = "a tall lighthouse sings"
	ask, end := openDesk(t, wallet, v, t.TempDir())
	defer end()
	words := ask("words", answers{"name": "cyril"})
	var back []string
	for _, place := range words["ask"].([]any) {
		back = append(back, words["words"].([]any)[int(place.(float64))].(string))
	}
	cyril := ask("keep", answers{"answers": back, "passphrase": phrase})["address"].(string)

	at, beacon := testBeacon(t)
	changeAssembly(t, v, func(a answers) {
		a["members"], a["quick_days"], a["beacon"] = append([]string{name(founder), cyril}, strings.Fields(string(made))...), true, beacon
	})
	path := func(v *node) string { return filepath.Join(v.home, "config", "genesis.json") }
	data, err := os.ReadFile(path(v))
	require.NoError(t, err)
	var genesis answers
	require.NoError(t, json.Unmarshal(data, &genesis))
	began := time.Now().UTC().Add(-65 * time.Minute).Truncate(time.Second) // the vote opens at minute 70
	genesis["genesis_time"] = began.Format(time.RFC3339)
	data, err = json.Marshal(genesis)
	require.NoError(t, err)
	for _, v := range all {
		require.NoError(t, os.WriteFile(path(v), data, 0o600))
		v.start()
	}
	v.reach(3)
	openWallet(t, v, "--beacon", at)

	app := func(intent answers) answers {
		t.Helper()
		ask("unlock", answers{"passphrase": phrase}) // it locks itself after ten idle minutes
		draft := ask("prepare", answers{"wallet": "cyril", "intent": intent})
		landed := ask("send", answers{"draft": draft["draft"]})
		require.NotZero(t, landed["height"])
		return draft
	}
	look := func() answers { return ask("look", answers{"address": cyril}) }
	recall := func() answers { return look()["proposals"].([]any)[0].(answers) }
	election := func() answers {
		all := look()["senate"].(answers)["elections"].([]any)
		return all[len(all)-1].(answers)
	}
	app(answers{"do": "stand", "id": 1, "seat": 17, "name": "Cyril", "text": "Words for everyone."})
	require.Empty(t, signAndSend(t, founder, answers{"do": "propose", "proposal": answers{"kind": "recall", "title": "Another validator", "summary": "To try a secret vote.",
		"action": "recall_validator", "who": name(founder)}}))

	var said lines
	run := exec.Command(wallet, "practice", "run", "--members-home", home, "--node", "http://"+v.rpc, "--beacon", at)
	run.Stdout, run.Stderr = &said, &said
	require.NoError(t, run.Start())
	t.Cleanup(func() {
		_ = run.Process.Signal(syscall.SIGTERM)
		_ = run.Wait()
		t.Log("what the practice members said:\n" + said.String())
	})

	require.True(t, assertWithin(8*time.Minute, func() bool { return election()["state"] == "voting" }))
	number := election()["candidates"].([]any)[0].(answers)["number"]
	require.EqualValues(t, 1, number)
	app(answers{"do": "seal_ballot", "id": 1, "ballot": "17=1"})
	require.Equal(t, "17=1", election()["kept"])
	paper := answers{"do": "seal_ballot", "id": 1, "stage": 1, "ballot": "17=", "salt": strings.Repeat("5e", 32)}
	require.Empty(t, signAndSend(t, founder, paper))
	paper["do"] = "open_ballot"
	// open is what the page does.
	open := func(intent answers) string {
		got, problem := visit(t, "/api/ballot", answers{"intent": intent})
		if problem != "" {
			return problem
		}
		require.True(t, assertWithin(30*time.Second, func() bool {
			landed, why := visit(t, "/api/result?hash="+got["hash"].(string), nil)
			require.Empty(t, why)
			return landed["height"] != nil
		}))
		return ""
	}
	require.Contains(t, open(paper), "after a vote has closed")
	opened := func(draft answers) {
		t.Helper()
		require.Equal(t, true, draft["nameless"])
		require.Equal(t, "0 DUKT", draft["fee"])
		t.Log(draft["does"])
	}
	voted := false
	require.True(t, assertWithin(25*time.Minute, func() bool {
		if !voted && recall()["state"] == "voting" {
			app(answers{"do": "seal_vote", "id": 1, "choice": "no"})
			voted = true
		}
		return election()["state"] == "opening"
	}))
	opened(app(answers{"do": "open_ballot", "id": 1}))
	require.Equal(t, true, election()["shown"])
	require.Nil(t, election()["kept"])
	require.Contains(t, signAndSend(t, founder, paper), "nobody learns whose")
	require.Contains(t, open(answers{"do": "open_ballot", "id": 1, "stage": 1, "ballot": "17=1", "salt": paper["salt"]}), "not what you sealed")
	require.Empty(t, open(paper))
	require.Contains(t, open(paper), "open already")
	require.True(t, assertWithin(6*time.Minute, func() bool {
		if !voted && recall()["state"] == "voting" {
			app(answers{"do": "seal_vote", "id": 1, "choice": "no"})
			voted = true
		}
		e := election()
		return e["sealed"].([]any)[0] == e["opened"].([]any)[0]
	}), "the practice members open theirs")
	require.Greater(t, election()["sealed"].([]any)[0], 5.0)
	require.True(t, assertWithin(12*time.Minute, func() bool { return recall()["state"] == "opening" }))
	require.True(t, voted)
	opened(app(answers{"do": "open_vote", "id": 1}))
	require.Equal(t, true, recall()["shown"])
	require.True(t, assertWithin(4*time.Minute, func() bool {
		secret, _ := recall()["secret"].(answers)
		return secret == nil || secret["sealed"] == secret["opened"]
	}))
	head := v.height() + 3
	for _, other := range all {
		other.reach(head)
		require.Equal(t, v.appHash(head), other.appHash(head))
	}
	t.Log("the recall:", recall()["secret"], recall()["rounds"], "the election:", election()["sealed"], election()["opened"])
}
