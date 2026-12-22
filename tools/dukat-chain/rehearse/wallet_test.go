package rehearse

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"

	"cosmossdk.io/math"
	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
	txtypes "github.com/cosmos/cosmos-sdk/types/tx"
)

const (
	walletPage = "http://127.0.0.1:8119"
	walletREST = "http://127.0.0.1:1317"
)

type answers = map[string]any

// visit asks the wallet page something the way its script does, and gives the answer or the error in it.
func visit(t *testing.T, path string, ask any) (answers, string) {
	t.Helper()
	var res *http.Response
	var err error
	if ask == nil {
		res, err = http.Get(walletPage + path)
	} else {
		data, merr := json.Marshal(ask)
		require.NoError(t, merr)
		res, err = http.Post(walletPage+path, "application/json", bytes.NewReader(data))
	}
	require.NoError(t, err)
	defer res.Body.Close()
	var out answers
	require.NoError(t, json.NewDecoder(res.Body).Decode(&out))
	problem, _ := out["error"].(string)
	require.Equal(t, problem == "", res.StatusCode == http.StatusOK)
	return out, problem
}

// signAndSend stands in for Keplr: it signs exactly the bytes the page hands to Keplr's signDirect.
func signAndSend(t *testing.T, key *secp256k1.PrivKey, intent answers) string {
	t.Helper()
	draft, problem := visit(t, "/api/prepare", answers{
		"address": sdk.AccAddress(key.PubKey().Address()).String(), "publicKey": key.PubKey().Bytes(), "intent": intent})
	if problem != "" {
		return problem
	}
	read := func(name string) []byte {
		data, err := base64.StdEncoding.DecodeString(draft[name].(string))
		require.NoError(t, err)
		return data
	}
	number, ok := math.NewIntFromString(draft["accountNumber"].(string))
	require.True(t, ok, "the account number travels as text")
	doc, err := (&txtypes.SignDoc{BodyBytes: read("body"), AuthInfoBytes: read("authInfo"), ChainId: draft["chainId"].(string), AccountNumber: number.Uint64()}).Marshal()
	require.NoError(t, err)
	signature, err := key.Sign(doc)
	require.NoError(t, err)
	sent, problem := visit(t, "/api/send", answers{"body": draft["body"], "authInfo": draft["authInfo"], "signature": signature})
	require.Empty(t, problem)
	require.True(t, assertWithin(20*time.Second, func() bool {
		var found answers
		found, problem = visit(t, "/api/result?hash="+sent["hash"].(string), nil)
		return problem != "" || found["height"] != nil
	}), "no block has the transaction")
	return problem
}

// openWallet builds dukat-wallet and opens its page beside this node.
func openWallet(t *testing.T, v *node, settings ...string) {
	t.Helper()
	wallet := filepath.Join(t.TempDir(), "dukat-wallet")
	build := exec.Command("go", "build", "-o", wallet, "../cmd/dukat-wallet")
	build.Env = append(build.Environ(), "CGO_ENABLED=0")
	out, err := build.CombinedOutput()
	require.NoError(t, err, string(out))
	page := exec.Command(wallet, append([]string{"page", "--node", "http://" + v.rpc, "--home", t.TempDir()}, settings...)...)
	require.NoError(t, page.Start())
	t.Cleanup(func() { _ = page.Process.Signal(syscall.SIGTERM); _ = page.Wait() })
	require.True(t, assertWithin(10*time.Second, func() bool {
		res, err := http.Get(walletPage)
		if err == nil {
			res.Body.Close()
		}
		return err == nil && res.StatusCode == http.StatusOK
	}), "the page does not open")
}

// TestWallet drives dukat-wallet's page and Keplr's REST door against a real node.
func TestWallet(t *testing.T) {
	v := network(t, 1)[0]
	v.start()
	v.reach(2)
	openWallet(t, v)

	about, _ := visit(t, "/api/chain", nil)
	require.Equal(t, chainID, about["chainId"])
	me, other := v.operator, secp256k1.GenPrivKey()
	mine, theirs := sdk.AccAddress(me.PubKey().Address()).String(), sdk.AccAddress(other.PubKey().Address()).String()

	seen, _ := visit(t, "/api/look?address="+mine, nil)
	require.Equal(t, "100 DUKT", seen["balance"])
	require.Equal(t, true, seen["founder"])
	validator := seen["validators"].([]any)[0].(answers)["operator"].(string)

	require.Contains(t, signAndSend(t, other, answers{"do": "send", "to": mine, "amount": "1"}), "no test coins yet")
	require.Empty(t, signAndSend(t, me, answers{"do": "send", "to": theirs, "amount": "20"}))
	require.Contains(t, signAndSend(t, me, answers{"do": "send", "to": theirs, "amount": "5000"}), "less than that to spend")
	require.Empty(t, signAndSend(t, other, answers{"do": "stake", "validator": validator, "amount": "5"}))
	require.Empty(t, signAndSend(t, other, answers{"do": "collect", "validator": validator}))
	require.Empty(t, signAndSend(t, other, answers{"do": "unstake", "validator": validator, "amount": "1.5"}))

	pay := answers{"kind": "ordinary", "title": "Pay a tester", "summary": "A rehearsal", "action": "pay", "who": theirs, "amount": "50"}
	require.NotEmpty(t, signAndSend(t, other, answers{"do": "propose", "proposal": pay}), "only a member proposes")
	require.Empty(t, signAndSend(t, me, answers{"do": "propose", "proposal": pay}))
	// The contract reads these and says that it is too early, 21 days before the vote.
	require.NotEmpty(t, signAndSend(t, me, answers{"do": "vote", "id": 1, "choice": "yes"}))
	require.NotEmpty(t, signAndSend(t, me, answers{"do": "queue", "id": 1}))

	seen, _ = visit(t, "/api/look?address="+theirs, nil)
	require.Equal(t, "3.5 DUKT", seen["staked"])
	require.Len(t, seen["leaving"], 1)
	require.Equal(t, false, seen["votes"])
	first := seen["proposals"].([]any)[0].(answers)
	require.Equal(t, "deliberation", first["state"])
	require.Equal(t, []any{"Pay 50 DUKT from the treasury to " + theirs}, first["does"])

	// What Keplr asks to show a balance.
	for path, want := range map[string]string{
		"/cosmos/bank/v1beta1/spendable_balances/" + theirs:              `"udukat"`,
		"/cosmos/auth/v1beta1/accounts/" + theirs:                        theirs,
		"/cosmos/staking/v1beta1/delegations/" + theirs:                  validator,
		"/cosmos/base/tendermint/v1beta1/node_info":                      chainID,
		"/cosmos/distribution/v1beta1/delegators/" + theirs + "/rewards": validator,
	} {
		res, err := http.Get(walletREST + path)
		require.NoError(t, err)
		data, err := io.ReadAll(res.Body)
		res.Body.Close()
		require.NoError(t, err)
		require.Equal(t, http.StatusOK, res.StatusCode, path)
		require.True(t, strings.Contains(string(data), want), "%s: %s", path, data)
	}
}
