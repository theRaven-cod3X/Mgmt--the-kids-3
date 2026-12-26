package rehearse

import (
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
	blst "github.com/supranational/blst/bindings/go"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
)

// testBeacon publishes rounds the way drand's servers do, signed with a key for tests. The genesis names that key.
func testBeacon(t *testing.T) (string, answers) {
	key := blst.KeyGen([]byte("a beacon for tests, not a secret"))
	genesis := time.Now().Unix() - 3000
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var chain string
		var round uint64
		if _, err := fmt.Sscanf(r.URL.Path, "/%64s/public/%d", &chain, &round); err != nil || time.Now().Unix() < genesis+int64(round-1)*3 {
			http.NotFound(w, r)
			return
		}
		message := sha256.Sum256(binary.BigEndian.AppendUint64(nil, round))
		signature := new(blst.P1Affine).Sign(key, message[:], []byte("BLS_SIG_BLS12381G1_XMD:SHA-256_SSWU_RO_NUL_")).Compress()
		_ = json.NewEncoder(w).Encode(answers{"round": round, "signature": hex.EncodeToString(signature)})
	}))
	t.Cleanup(server.Close)
	return server.URL, answers{"public_key": new(blst.P2Affine).From(key).Compress(), "genesis": genesis, "period": 3}
}

// changeAssembly rewrites the Assembly in the genesis of a chain of one.
func changeAssembly(t *testing.T, v *node, change func(assembly answers)) {
	path := filepath.Join(v.home, "config", "genesis.json")
	data, err := os.ReadFile(path)
	require.NoError(t, err)
	var genesis, state answers
	require.NoError(t, json.Unmarshal(data, &genesis))
	state = genesis["app_state"].(answers)
	change(state["assembly"].(answers))
	data, err = json.Marshal(genesis)
	require.NoError(t, err)
	require.NoError(t, os.WriteFile(path, data, 0o600))
}

// TestWalletAndJuries brings two cases, draws both juries by the beacon and lets them answer, all through dukat-wallet.
func TestWalletAndJuries(t *testing.T) {
	v := network(t, 1)[0]
	founder, ana, ben := v.operator, secp256k1.GenPrivKey(), secp256k1.GenPrivKey()
	name := func(key *secp256k1.PrivKey) string { return sdk.AccAddress(key.PubKey().Address()).String() }
	at, beacon := testBeacon(t)
	changeAssembly(t, v, func(a answers) {
		a["members"], a["quick_days"], a["beacon"] = []string{name(founder), name(ana), name(ben)}, true, beacon
	})
	v.start()
	v.reach(2)
	world := sendWorld(t, v)
	openWallet(t, v, "--beacon", at)
	for _, key := range []*secp256k1.PrivKey{ana, ben} {
		require.Empty(t, signAndSend(t, founder, answers{"do": "send", "to": name(key), "amount": "5"}))
	}
	look := func(key *secp256k1.PrivKey) (juries, proposal answers) {
		seen, problem := visit(t, "/api/look?address="+name(key), nil)
		require.Empty(t, problem)
		if all := seen["proposals"].([]any); len(all) > 0 {
			proposal = all[0].(answers)
		}
		return seen["juries"].(answers), proposal
	}
	one := func(key *secp256k1.PrivKey, id int) answers { // the newest comes first
		juries, _ := look(key)
		cases := juries["cases"].([]any)
		return cases[len(cases)-id].(answers)
	}

	juries, _ := look(ana)
	require.Equal(t, []any{"Pattern", "Myth", "Epoch"}, juries["kinds"])
	require.Empty(t, juries["cases"])
	require.Equal(t, []any{"0 DUKT", "0 DUKT", nil}, []any{juries["pay"], juries["purse"], juries["owed"]}, "no pay until a vote names it")
	fact := answers{"world": world, "kind": "Myth", "value": "Icarus"}
	require.Empty(t, signAndSend(t, founder, answers{"do": "open_case", "matter": answers{"fact": fact}}))
	require.Empty(t, signAndSend(t, founder, answers{"do": "propose", "proposal": answers{"kind": "ordinary", "title": "Sell the votes", "summary": ""}}))
	require.Empty(t, signAndSend(t, ana, answers{"do": "open_case", "matter": answers{"review": answers{"proposal": 1, "reason": "Democracy is free."}}}))
	require.Contains(t, signAndSend(t, ben, answers{"do": "draw", "id": 1}), "Nobody knows it before")
	_, proposal := look(ana)
	require.Equal(t, "review", proposal["state"])

	time.Sleep(time.Until(time.Unix(int64(one(ana, 2)["round_at"].(float64)), 0)) + time.Second)
	require.Empty(t, signAndSend(t, ben, answers{"do": "draw", "id": 1}))
	require.Empty(t, signAndSend(t, ben, answers{"do": "draw", "id": 2}))
	require.Equal(t, false, one(founder, 1)["juror"], "whoever brings a case does not judge it")
	require.Equal(t, true, one(ana, 1)["juror"])
	salt := strings.Repeat("5a", 32)
	hand := func(what string, id int) answers {
		return answers{"do": what + "_answer", "id": id, "choice": "true", "stage": 1, "salt": salt}
	}
	require.Contains(t, signAndSend(t, founder, hand("seal", 1)), "did not draw you")
	require.Contains(t, signAndSend(t, ana, answers{"do": "answer", "id": 1, "choice": "true"}), "seal", "only a panel answers openly")
	require.Empty(t, signAndSend(t, ana, hand("seal", 1)))
	require.Equal(t, true, one(ana, 1)["handed"])
	require.Nil(t, one(ana, 1)["mine"])
	require.Equal(t, 0.0, one(ben, 1)["true"], "nobody sees an answer before all are in")
	require.NotEmpty(t, signAndSend(t, ana, hand("open", 1)), "Ben may still seal his")
	require.Empty(t, signAndSend(t, ben, hand("seal", 1)))
	require.Empty(t, signAndSend(t, ben, hand("seal", 2)))
	require.Equal(t, "opening", one(ben, 1)["state"], "nobody waits once everyone has sealed")
	require.Empty(t, signAndSend(t, ana, hand("open", 1)))
	require.Empty(t, signAndSend(t, ben, hand("open", 1)))
	require.Empty(t, signAndSend(t, ben, hand("open", 2)))
	require.Equal(t, "true", one(ben, 1)["mine"])
	require.Equal(t, "ready", one(ben, 1)["state"])
	for id := 1; id <= 2; id++ {
		require.Empty(t, signAndSend(t, founder, answers{"do": "close_case", "id": id}))
		require.Equal(t, "decided", one(founder, id)["state"])
		require.Equal(t, "true", one(founder, id)["verdict"])
	}
	_, proposal = look(ana)
	require.Equal(t, "stopped", proposal["state"])

	require.Contains(t, signAndSend(t, ana, answers{"do": "claim_pay"}), "No pay for jury duty waits")

	// The page shows today's rules, and says before anything is signed what an ordinary vote cannot decide.
	seen, _ := visit(t, "/api/look", nil)
	rules := seen["rules"].(answers)
	require.Equal(t, []any{30.0, 21.0, 3.0}, []any{rules["maturityDays"], rules["votes"].(answers)["opinion_days"], rules["timelock"].(answers)["delay_ordinary_days"]})
	rule := func(kind string, days int) answers {
		return answers{"do": "propose", "proposal": answers{"kind": kind, "title": "Another wait", "summary": "", "action": "exactly", "text": fmt.Sprintf(`{"set_maturity":{"days":%d}}`, days)}}
	}
	require.Contains(t, signAndSend(t, founder, rule("ordinary", 10)), "like a change to the Charter")
	require.Empty(t, signAndSend(t, founder, rule("ordinary", 40)))

	// An appeal is a proposal, and says in words what it would write down.
	require.Empty(t, signAndSend(t, founder, answers{"do": "propose", "proposal": answers{
		"kind": "ordinary", "title": "Not Icarus", "summary": "", "action": "set_verdict", "fact": fact, "verdict": "false"}}))
	seen, _ = visit(t, "/api/look", nil)
	require.Equal(t, []any{"Write down as false: Myth, Icarus, of the world " + world}, seen["proposals"].([]any)[2].(answers)["does"])

	// The lot gives Ana or Ben the lantern of the last proposal. Nothing waits for them.
	last := func(key *secp256k1.PrivKey) (int, answers) {
		seen, _ := visit(t, "/api/look?address="+name(key), nil)
		all := seen["proposals"].([]any)
		return len(all), all[len(all)-1].(answers)["lantern"].(answers)
	}
	id, lantern := last(ana)
	time.Sleep(time.Until(time.Unix(int64(lantern["round_at"].(float64)), 0)) + time.Second)
	require.Empty(t, signAndSend(t, founder, answers{"do": "light_lantern", "id": id}))
	bearer, other := ana, ben
	if _, l := last(ana); l["mine"] != true {
		bearer, other = ben, ana
	}
	require.Contains(t, signAndSend(t, other, answers{"do": "write_against", "id": id, "text": "No."}), "did not give you")
	require.Empty(t, signAndSend(t, bearer, answers{"do": "write_against", "id": id, "text": "The world looks like wings to me."}))
	_, lantern = last(founder)
	require.Equal(t, []any{"The world looks like wings to me.", name(bearer)}, []any{lantern["text"], lantern["bearer"]})

	// The app's button for a new version sends this file (apps/dukat/test/version.test.js). It takes the Charter's vote.
	version := answers{}
	data, err := os.ReadFile("testdata/propose-version.json")
	require.NoError(t, err)
	require.NoError(t, json.Unmarshal(data, &version))
	version["kind"] = "ordinary"
	require.Contains(t, signAndSend(t, founder, answers{"do": "propose", "proposal": version}), "like a change to the Charter")
	version["kind"] = "charter"
	require.Empty(t, signAndSend(t, founder, answers{"do": "propose", "proposal": version}))
	seen, _ = visit(t, "/api/look", nil)
	require.Len(t, seen["proposals"].([]any)[3].(answers)["rounds"], 2)

	// Ana leaves, and nothing but her membership goes.
	require.Empty(t, signAndSend(t, ana, answers{"do": "leave_dao"}))
	seen, _ = visit(t, "/api/look?address="+name(ana), nil)
	require.Equal(t, false, seen["member"])
	require.NotEqual(t, "0 DUKT", seen["balance"])
}
