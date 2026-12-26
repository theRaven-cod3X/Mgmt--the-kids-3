package rehearse

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"io"
	"maps"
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

// signAndSend stands in for Keplr: it signs exactly what the page hands to Keplr's signDirect or signAmino.
func signAndSend(t *testing.T, key *secp256k1.PrivKey, intent answers) string {
	t.Helper()
	_, problem := carry(t, key, intent)
	return problem
}

// keplrText writes a readable transaction the way Keplr does before it signs: read as JSON, its fields in order.
func keplrText(t *testing.T, text string) []byte {
	t.Helper()
	var all any
	require.NoError(t, json.Unmarshal([]byte(text), &all))
	doc, err := json.Marshal(all)
	require.NoError(t, err)
	return doc
}

func carry(t *testing.T, key *secp256k1.PrivKey, intent answers) (found answers, problem string) {
	t.Helper()
	draft, problem := visit(t, "/api/prepare", answers{
		"address": sdk.AccAddress(key.PubKey().Address()).String(), "publicKey": key.PubKey().Bytes(), "intent": intent})
	if problem != "" {
		return nil, problem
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
	if text, ok := draft["readable"].(string); ok {
		doc = keplrText(t, text)
	}
	signature, err := key.Sign(doc)
	require.NoError(t, err)
	sent, problem := visit(t, "/api/send", answers{"body": draft["body"], "authInfo": draft["authInfo"], "signature": signature})
	require.Empty(t, problem)
	require.True(t, assertWithin(20*time.Second, func() bool {
		found, problem = visit(t, "/api/result?hash="+sent["hash"].(string), nil)
		return problem != "" || found["height"] != nil
	}), "no block has the transaction")
	return found, problem
}

// openWallet builds dukat-wallet and opens its page beside this node.
func openWallet(t *testing.T, v *node, settings ...string) (program string) {
	t.Helper()
	wallet := filepath.Join(t.TempDir(), "dukat-wallet")
	build := exec.Command("go", append(append([]string{"build"}, quickly...), "-o", wallet, "../cmd/dukat-wallet")...)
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
	return wallet
}

func balanceOf(t *testing.T, address string) string {
	t.Helper()
	seen, problem := visit(t, "/api/look?address="+address, nil)
	require.Empty(t, problem)
	return seen["balance"].(string)
}

// TestWallet drives dukat-wallet's page and Keplr's REST door against a real node.
func TestWallet(t *testing.T) {
	v := network(t, 1)[0]
	v.start()
	v.reach(2)
	program := openWallet(t, v)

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
	// The node carries it out on a copy of the chain. The chain itself pays nothing.
	out, err := exec.Command(program, "try", "1", "--node", "http://"+v.rpc, "--home", t.TempDir()).CombinedOutput()
	require.NoError(t, err, string(out))
	require.Contains(t, string(out), "it worked. After a won vote it waits 7 days")
	require.Contains(t, string(out), theirs+": 14.99")
	require.Contains(t, string(out), ", then 64.99")
	require.NotContains(t, balanceOf(t, theirs), "64.")
	lookFromThePhone(t, program, v)

	count := answers{"answer": 7, "characters": 2}
	require.Contains(t, signAndSend(t, me, answers{"do": "report_day", "waited": count}), "offers no jobs")
	require.NotEmpty(t, signAndSend(t, other, answers{"do": "offer_jobs", "jobs": []string{"answer"}}), "only a validator's operator offers jobs")
	require.Empty(t, signAndSend(t, me, answers{"do": "offer_jobs", "jobs": []string{"answer", "characters"}}))
	before := balanceOf(t, mine)
	require.Empty(t, signAndSend(t, me, answers{"do": "report_day", "waited": count}))
	require.Equal(t, before, balanceOf(t, mine), "a report is free")
	out, err = exec.Command(program, "jobs", "--node", "http://"+v.rpc, "--home", t.TempDir()).CombinedOutput()
	require.NoError(t, err, string(out))
	require.Regexp(t, `answer, characters +yes +0 DUKT`, string(out))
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

// TestGamePage plays Pip on the page, asks for a bigger board, and lets another wallet's computer find it.
func TestGamePage(t *testing.T) {
	v := network(t, 1)[0]
	v.start()
	v.reach(2)
	openWallet(t, v)
	owner, solver := v.operator, secp256k1.GenPrivKey()
	address := func(key *secp256k1.PrivKey) string { return sdk.AccAddress(key.PubKey().Address()).String() }
	do := func(key *secp256k1.PrivKey, what string, more answers) answers {
		t.Helper()
		ask := answers{"do": what}
		for k, x := range more {
			ask[k] = x
		}
		found, problem := carry(t, key, ask)
		require.Empty(t, problem, what)
		return found
	}
	game := func(key *secp256k1.PrivKey) (all answers, world answers) {
		t.Helper()
		all, problem := visit(t, "/api/game?address="+address(key), nil)
		require.Empty(t, problem)
		return all, all["worlds"].([]any)[0].(answers)
	}
	do(owner, "send", answers{"to": address(solver), "amount": "5"})

	drawing := answers{"small": "00000000000110000011000000010000" + strings.Repeat("0", 32), "big": strings.Repeat("0", 100) + "11" + strings.Repeat("0", 13) + "11" + strings.Repeat("0", 15) + "1" + strings.Repeat("0", 123), "color": 2}
	_, problem := carry(t, owner, answers{"do": "play", "small": drawing["small"], "big": drawing["big"], "color": 2, "guess": "perhaps"})
	require.Contains(t, problem, "prophecy")
	drawing["guess"] = "more"
	id := do(owner, "play", drawing)["world"].(string)
	var world answers
	require.True(t, assertWithin(20*time.Second, func() bool {
		world, _ = visit(t, "/api/world?id="+id, nil)
		return world["settled"] == true
	}), "Pip does not answer")
	boards := world["boards"].([]any)
	require.Len(t, boards, int(world["generations"].(float64))+1)
	require.Contains(t, boards[0], "4", "Pip has squares")

	ask := world["next"].(answers)
	require.EqualValues(t, 64, ask["side"])
	_, problem = carry(t, owner, answers{"do": "open_world", "world": id, "maxFee": "1"})
	require.Contains(t, problem, "costs", "never more than the player saw")
	do(owner, "open_world", answers{"world": id, "maxFee": ask["maxFee"]})
	_, problem = carry(t, owner, answers{"do": "give_world", "world": id, "to": address(solver)})
	require.NotEmpty(t, problem, "not while somebody may be solving it")

	do(solver, "join_world", answers{"world": id, "amount": "1"})
	_, world = game(solver)
	require.Equal(t, "1 DUKT", world["stake"])
	_, problem = visit(t, "/api/search", answers{"address": address(solver), "world": id})
	require.Empty(t, problem)
	var search answers
	require.True(t, assertWithin(60*time.Second, func() bool {
		all, _ := game(solver)
		search, _ = all["search"].(answers)
		return search["found"] == true
	}), "no answer")
	result := do(solver, "solve_world", answers{"world": id, "nonce": search["nonce"]})
	require.Equal(t, true, result["accepted"])
	require.Equal(t, "0.000613 DUKT", ask["fee"])
	require.Equal(t, "0.000409 DUKT", result["paid"], "six ninths of the fee are the solver's")

	all, world := game(owner)
	require.EqualValues(t, 64, world["side"])
	require.Nil(t, all["search"], "the search ends with the question")
	film, problem := visit(t, "/api/film?id="+id, nil)
	require.Empty(t, problem)
	require.Equal(t, boards, film["boards"], "the first game is still there to watch")
	grown := film["grown"].([]any)
	require.Len(t, grown, 1)
	require.Len(t, grown[0].(answers)["boards"], int(ask["target"].(float64))+1, "every generation of a 64 by 64 board")
	require.Equal(t, film["board"], grown[0].(answers)["boards"].([]any)[int(ask["target"].(float64))])
	do(solver, "leave_world", answers{"world": id})

	// A payment travels in the world, and its owner collects what that earned.
	do(solver, "send", answers{"to": address(owner), "amount": "0.5"})
	_, world = game(owner)
	carries := world["carries"].(answers)
	require.NotZero(t, carries["carried"])
	require.NotEqual(t, "0 DUKT", carries["earned"])
	do(owner, "collect_world", answers{"world": id})
	do(owner, "automate_world", answers{"world": id, "amount": "0.25"})
	_, world = game(owner)
	carries = world["carries"].(answers)
	require.Equal(t, "0 DUKT", carries["earned"])
	require.Equal(t, "0.25 DUKT", carries["deposit"])
	require.Equal(t, "alive", carries["holds"])
	do(owner, "pause_world", answers{"world": id})
	_, problem = carry(t, owner, answers{"do": "pause_world", "world": id})
	require.NotEmpty(t, problem)

	// The owner asks and stakes in one transaction, so that the own computer can look at once.
	// They also draw on the next board, on the new ground right of the corner.
	field := make([]byte, 512)
	field[5], field[13] = 7, 7
	everything, _ := game(owner)
	require.EqualValues(t, 48, everything["hand"])
	byHand := base64.StdEncoding.EncodeToString(field)
	do(owner, "open_world", answers{"world": id, "maxFee": world["next"].(answers)["maxFee"], "amount": "1", "drawing": byHand})
	_, world = game(owner)
	require.Equal(t, "1 DUKT", world["stake"])
	require.Equal(t, byHand, world["asked"].(answers)["drawing"])
	_, problem = visit(t, "/api/search", answers{"address": address(owner), "world": id})
	require.Empty(t, problem)
	require.True(t, assertWithin(60*time.Second, func() bool {
		all, _ := game(owner)
		search, _ = all["search"].(answers)
		return search["found"] == true
	}), "no answer")
	require.Equal(t, true, do(owner, "solve_world", answers{"world": id, "nonce": search["nonce"]})["accepted"])
	_, world = game(owner)
	require.EqualValues(t, 128, world["side"])
	do(owner, "leave_world", answers{"world": id})

	do(owner, "open_world", answers{"world": id, "maxFee": world["next"].(answers)["maxFee"]})
	do(owner, "close_world", answers{"world": id})
	do(owner, "give_world", answers{"world": id, "to": address(solver)})
	_, world = game(solver)
	require.Equal(t, address(solver), world["owner"])
	require.Nil(t, world["stake"])
}

// TestAWorldFromTheGameIsBroughtAndGrows takes the file the website's game saves all the way to a bigger board.
func TestAWorldFromTheGameIsBroughtAndGrows(t *testing.T) {
	fixtures, err := exec.Command("node", "../../../scripts/world-chain.mjs", "--fixtures").Output()
	require.NoError(t, err, "Node.js makes the synthetic worlds")
	var saved []answers
	require.NoError(t, json.Unmarshal(fixtures, &saved))
	file := func(worlds []answers) string {
		data, err := json.Marshal(worlds)
		require.NoError(t, err)
		return string(data)
	}
	v := network(t, 1)[0]
	v.start()
	v.reach(2)
	openWallet(t, v)
	me := v.operator
	mine := sdk.AccAddress(me.PubKey().Address()).String()
	bring := func(text string) (answers, string) { return carry(t, me, answers{"do": "bring_world", "file": text}) }

	forged := maps.Clone(saved[0])
	forged["generations"] = 1
	_, problem := bring(file([]answers{forged}))
	require.NotEmpty(t, problem, "a changed world fails before anything is signed")
	_, problem = bring("not a world")
	require.Contains(t, problem, "not a world the game saved")
	_, problem = bring(file(saved[1:]))
	require.NotEmpty(t, problem, "a history needs its beginning")

	// First the world as it was after one board, then again after it had grown twice on the website.
	got, problem := bring(file(saved[:1]))
	require.Empty(t, problem)
	id := saved[0]["id"].(string)
	require.Equal(t, id, got["world"])
	_, problem = bring(file(saved[:1]))
	require.Contains(t, problem, "on the chain already")
	_, problem = bring(file(saved))
	require.Empty(t, problem, "only what is new is sent")
	for _, w := range saved {
		out := v.run("query", "dukat", "world", w["id"].(string), "--output", "json")
		require.Contains(t, out, w["end"].(string)[:64])
	}

	game, problem := visit(t, "/api/game?address="+mine, nil)
	require.Empty(t, problem)
	worlds := game["worlds"].([]any)
	require.Len(t, worlds, 1, "one NFT, for the first board")
	world := worlds[0].(answers)
	require.Equal(t, mine, world["owner"])
	require.Equal(t, true, world["settled"])
	film, problem := visit(t, "/api/film?id="+id, nil)
	require.Empty(t, problem)
	require.Equal(t, saved[0]["end"], film["boards"].([]any)[int(saved[0]["generations"].(float64))], "it can be watched")
	require.Equal(t, []any{}, film["grown"], "a list, though nothing has grown yet")
	next := world["next"].(answers)
	_, problem = carry(t, me, answers{"do": "open_world", "world": id, "maxFee": next["maxFee"]})
	require.Empty(t, problem, "a world from the game can be mined")
}

// lookFromThePhone opens the phone's page on this computer, types the code and reads what it shows.
func lookFromThePhone(t *testing.T, program string, v *node) {
	page := exec.Command(program, "phone", "--here", "--with-app", "--node", "http://"+v.rpc, "--home", t.TempDir())
	in, err := page.StdinPipe()
	require.NoError(t, err)
	out, err := page.StdoutPipe()
	require.NoError(t, err)
	require.NoError(t, page.Start())
	defer func() {
		_ = in.Close() // the app is gone, so the page closes by itself
		require.NoError(t, page.Wait())
	}()
	var door struct{ URL, Code string }
	require.NoError(t, json.NewDecoder(out).Decode(&door))
	ask, err := http.NewRequest("POST", door.URL+"/api/join", strings.NewReader(`{"code":"`+door.Code+`"}`))
	require.NoError(t, err)
	ask.Header.Set("Origin", door.URL)
	joined, err := http.DefaultClient.Do(ask)
	require.NoError(t, err)
	defer joined.Body.Close()
	require.Equal(t, 200, joined.StatusCode)
	ask, err = http.NewRequest("GET", door.URL+"/api/now", nil)
	require.NoError(t, err)
	ask.AddCookie(joined.Cookies()[0])
	res, err := http.DefaultClient.Do(ask)
	require.NoError(t, err)
	defer res.Body.Close()
	var now struct {
		Height    int64
		Behind    bool
		Mine      string
		Seats     []struct{ Operator string }
		Proposals []struct{ Title, State string }
	}
	require.Equal(t, 200, res.StatusCode)
	require.NoError(t, json.NewDecoder(res.Body).Decode(&now))
	require.Positive(t, now.Height)
	require.False(t, now.Behind)
	require.NotEmpty(t, now.Mine)
	require.Equal(t, now.Seats[0].Operator, now.Mine)
	require.Len(t, now.Proposals, 1)
	require.Equal(t, "Pay a tester", now.Proposals[0].Title)
}
