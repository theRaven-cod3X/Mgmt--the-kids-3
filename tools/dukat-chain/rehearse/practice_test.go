package rehearse

import (
	"bytes"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
)

// TestPracticeMembers puts the ten made-up members of "dukat-wallet practice" beside two people. They back what a
// person proposes and who stands, and two of them stand against her. PRACTICE_MEMBERS=jury also brings them a case, which
// takes about ten minutes more. PRACTICE_MEMBERS=whole stays for an hour more: a
// vote that is lost, one that is won, a jury, and an election up to the first Senate.
func TestPracticeMembers(t *testing.T) {
	whole := os.Getenv("PRACTICE_MEMBERS") == "whole"
	v := network(t, 1)[0]
	founder, ana := v.operator, secp256k1.GenPrivKey()
	name := func(key *secp256k1.PrivKey) string { return sdk.AccAddress(key.PubKey().Address()).String() }
	wallet, home := filepath.Join(t.TempDir(), "dukat-wallet"), filepath.Join(t.TempDir(), "members")
	build := exec.Command("go", append(append([]string{"build"}, quickly...), "-o", wallet, "../cmd/dukat-wallet")...)
	build.Env = append(build.Environ(), "CGO_ENABLED=0")
	out, err := build.CombinedOutput()
	require.NoError(t, err, string(out))
	made, err := exec.Command(wallet, "practice", "make", "--members-home", home).Output()
	require.NoError(t, err)
	ten := strings.Fields(string(made))
	require.Len(t, ten, 10)

	at, beacon := testBeacon(t)
	changeAssembly(t, v, func(a answers) {
		a["members"], a["quick_days"], a["beacon"] = append([]string{name(founder), name(ana)}, ten...), true, beacon
	})
	path := filepath.Join(v.home, "config", "genesis.json")
	data, err := os.ReadFile(path)
	require.NoError(t, err)
	var genesis answers
	require.NoError(t, json.Unmarshal(data, &genesis))
	began := time.Now().UTC().Add(-60 * time.Minute).Truncate(time.Second) // nominations close at minute 70
	genesis["genesis_time"] = began.Format(time.RFC3339)
	data, err = json.Marshal(genesis)
	require.NoError(t, err)
	require.NoError(t, os.WriteFile(path, data, 0o600))
	v.start()
	v.reach(3)
	openWallet(t, v, "--beacon", at)

	world := sendWorld(t, v) // the founder's first transaction
	// She stands before they come. So late in the nominations they would not wait for anybody.
	require.Empty(t, signAndSend(t, ana, answers{"do": "stand", "id": 1, "seat": 17, "name": "Ana", "text": "Words for everyone."}))

	var said lines
	run := exec.Command(wallet, "practice", "run", "--members-home", home, "--node", "http://"+v.rpc, "--beacon", at)
	run.Stdout, run.Stderr = &said, &said
	require.NoError(t, run.Start())
	t.Cleanup(func() {
		_ = run.Process.Signal(syscall.SIGTERM)
		_ = run.Wait()
		t.Log("what the practice members said:\n" + said.String())
	})
	require.True(t, assertWithin(20*time.Second, func() bool { return said.String() != "" }), "they begin")
	second, err := exec.Command(wallet, "practice", "run", "--members-home", home, "--node", "http://"+v.rpc).CombinedOutput()
	require.Error(t, err)
	require.Contains(t, string(second), "at work already")

	look := func() answers {
		seen, problem := visit(t, "/api/look?address="+name(ana), nil)
		require.Empty(t, problem)
		return seen
	}
	proposal := func(id int) answers { return look()["proposals"].([]any)[id-1].(answers) }
	election := func() answers { return look()["senate"].(answers)["elections"].([]any)[0].(answers) }
	candidates := func() (all []answers) {
		for _, c := range election()["candidates"].([]any) {
			all = append(all, c.(answers))
		}
		return all
	}

	require.Empty(t, signAndSend(t, ana, answers{"do": "propose", "proposal": answers{"kind": "ordinary", "title": "A summer party", "summary": ""}}))
	require.Equal(t, "initiative", proposal(1)["state"])
	require.True(t, assertWithin(3*time.Minute, func() bool { return proposal(1)["state"] == "deliberation" }), "ten of them back it")
	require.True(t, assertWithin(4*time.Minute, func() bool {
		all, against := candidates(), 0
		for _, c := range all[1:] {
			if c["seat"] == 17.0 && strings.Contains(c["name"].(string), "(practice member)") {
				against++
			}
		}
		return against == 2 && all[0]["endorsements"].(float64) >= 10
	}), "they back Ana, and two stand against her")
	verdict := func() any {
		cases := look()["juries"].(answers)["cases"].([]any)
		return cases[len(cases)-1].(answers)["state"]
	}
	if whole || os.Getenv("PRACTICE_MEMBERS") == "jury" {
		require.Empty(t, signAndSend(t, founder, answers{"do": "open_case", "matter": answers{"fact": answers{"world": world, "kind": "Myth", "value": "Icarus"}}}))
	}
	if !whole {
		if os.Getenv("PRACTICE_MEMBERS") == "jury" {
			require.True(t, assertWithin(12*time.Minute, func() bool { return verdict() == "decided" }), "they seal, open and close")
		}
		return
	}

	// Ana and the Founder back whoever stands, so there is somebody to choose from.
	require.Empty(t, signAndSend(t, founder, answers{"do": "propose", "proposal": answers{"kind": "ordinary", "title": "Some coins", "summary": "", "action": "pay", "who": name(ana), "amount": "5"}}))
	require.Empty(t, signAndSend(t, founder, answers{"do": "propose", "proposal": answers{"kind": "ordinary", "title": "A prize", "action": "pay", "who": name(ana), "amount": "5",
		"summary": "Five dukáty for Ana, who wrote the guide that every new member of this chain reads first."}}))
	for time.Now().Before(began.Add(70 * time.Minute)) {
		for _, c := range candidates() {
			for _, key := range []*secp256k1.PrivKey{founder, ana} {
				if c["addr"] != name(key) && c["endorsements"].(float64) < c["needed"].(float64) {
					_ = signAndSend(t, key, answers{"do": "endorse_candidate", "id": 1, "to": c["addr"]})
				}
			}
		}
		time.Sleep(5 * time.Second)
	}
	require.True(t, assertWithin(10*time.Minute, func() bool { return verdict() == "decided" }), "the jury is drawn, answers and is closed")
	time.Sleep(time.Until(began.Add(131 * time.Minute)))
	require.Equal(t, "rejected", proposal(2)["state"], "nobody said what the coins are for")
	require.Equal(t, "passed", proposal(3)["state"])
	seen := look()["senate"].(answers)
	require.Equal(t, false, seen["founding"])
	require.NotZero(t, seen["seated"])
	// The newest comes first, and with the Senate in its seats that is the next one.
	elections := seen["elections"].([]any)
	first := elections[len(elections)-1].(answers)
	t.Log("seats taken:", seen["seated"], "sealed and opened ballots:", first["sealed"], first["opened"])
	require.Equal(t, 1.0, first["id"])
	require.Equal(t, "counted", first["state"])
	won := 0
	for _, r := range first["results"].([]any) {
		if r.(answers)["won"] != nil {
			won++
		}
	}
	require.EqualValues(t, won, seen["seated"], "whoever won sits")
}

// lines collects what a program prints while the test reads it.
type lines struct {
	sync.Mutex
	bytes.Buffer
}

func (l *lines) Write(p []byte) (int, error) {
	l.Lock()
	defer l.Unlock()
	return l.Buffer.Write(p)
}

func (l *lines) String() string {
	l.Lock()
	defer l.Unlock()
	return l.Buffer.String()
}
