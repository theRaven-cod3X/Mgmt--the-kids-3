package main

import (
	"context"
	"encoding/json"
	"errors"
	"io/fs"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"testing/fstest"
	"time"

	"cosmossdk.io/math"
	wasmtypes "github.com/CosmWasm/wasmd/x/wasm/types"
	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/puzzle"
)

func TestMain(m *testing.M) {
	setPrefixes()
	os.Exit(m.Run())
}

// someone is a new address each time. Its key is thrown away at once.
func someone() sdk.AccAddress { return sdk.AccAddress(secp256k1.GenPrivKey().PubKey().Address()) }

func TestAmounts(t *testing.T) {
	for text, want := range map[string]int64{"12.5": 12_500_000, "1": 1_000_000, " 0.000001 ": 1, "11666667": 11_666_667_000_000} {
		n, err := amount(text)
		require.NoError(t, err, text)
		require.Equal(t, sdk.NewInt64Coin(dukat.Denom, want), n)
	}
	for _, text := range []string{"", "0", "-1", "0.0000001", "1,5", "1 000", "ten", "1e3", "99999999999999999999"} {
		_, err := amount(text)
		require.Error(t, err, text)
	}
	for millionths, want := range map[int64]string{0: "0 DUKT", 1: "0.000001 DUKT", 1_500_000: "1.5 DUKT", 100_000_000: "100 DUKT"} {
		require.Equal(t, want, inDukaty(math.NewInt(millionths)))
	}
}

func TestAddresses(t *testing.T) {
	who := someone()
	same, err := sdk.Bech32ifyAddressBytes("cosmos", who)
	require.NoError(t, err)
	for _, text := range []string{who.String(), same, " " + who.String() + "\n"} {
		got, err := account(text)
		require.NoError(t, err)
		require.Equal(t, who, got)
	}
	osmosis, _ := sdk.Bech32ifyAddressBytes("osmo", who)
	wrong := []byte(who.String())
	wrong[10] ^= 1
	for _, text := range []string{"", "dukat1", osmosis, string(wrong), sdk.ValAddress(who).String()} {
		_, err := account(text)
		require.Error(t, err, text)
	}
}

// The contracts are not asked here, so a chain that already knows their addresses is enough.
func offline() *chain {
	return &chain{contracts: map[uint64]string{membersCode: someone().String(), assemblyCode: someone().String(), timelockCode: someone().String()}}
}

func TestIntentsBecomeMessages(t *testing.T) {
	c, me, other := offline(), someone(), someone()
	validator := sdk.ValAddress(other).String()
	write := func(in intent) sdk.Msg {
		msg, err := c.message(context.Background(), me, in)
		require.NoError(t, err, in.Do)
		return msg
	}
	require.Equal(t, banktypes.NewMsgSend(me, other, sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, 2_500_000))),
		write(intent{Do: "send", To: other.String(), Amount: "2.5"}))
	require.Equal(t, stakingtypes.NewMsgDelegate(me.String(), validator, sdk.NewInt64Coin(dukat.Denom, 5_000_000)),
		write(intent{Do: "stake", Validator: validator, Amount: "5"}))
	require.Equal(t, stakingtypes.NewMsgUndelegate(me.String(), validator, sdk.NewInt64Coin(dukat.Denom, 5_000_000)),
		write(intent{Do: "unstake", Validator: validator, Amount: "5"}))

	for _, x := range []struct {
		in       intent
		contract uint64
		want     string
	}{
		{intent{Do: "vote", ID: 3, Choice: "abstain"}, assemblyCode, `{"vote":{"id":3,"choice":"abstain"}}`},
		{intent{Do: "endorse", ID: 3}, assemblyCode, `{"endorse":{"id":3}}`},
		{intent{Do: "queue", ID: 3}, assemblyCode, `{"queue":{"id":3}}`},
		{intent{Do: "carry_out", ID: 2}, timelockCode, `{"execute":{"id":2}}`},
		{intent{Do: "propose", Proposal: &proposal{Kind: "ordinary", Title: "Pay", Action: "pay", Who: other.String(), Amount: "50"}}, assemblyCode,
			`{"propose":{"kind":"ordinary","title":"Pay","summary":"","link":null,"actions":[{"spend":{"to":"` + other.String() + `","amount":{"denom":"udukat","amount":"50000000"}}}]}}`},
		{intent{Do: "propose", Proposal: &proposal{Kind: "charter", Title: "Welcome", Action: "add_member", Who: other.String()}}, assemblyCode,
			`{"propose":{"kind":"charter","title":"Welcome","summary":"","link":null,"actions":[{"update_members":{"add":["` + other.String() + `"],"remove":[]}}]}}`},
		{intent{Do: "leave_dao"}, membersCode, `{"leave":{}}`},
		{intent{Do: "stay"}, membersCode, `{"stay":{}}`},
	} {
		raw, err := json.Marshal(write(x.in))
		require.NoError(t, err)
		var sent struct {
			Sender, Contract string
			Msg              json.RawMessage
			Funds            []sdk.Coin
		}
		require.NoError(t, json.Unmarshal(raw, &sent))
		require.Equal(t, me.String(), sent.Sender)
		require.Equal(t, c.contracts[x.contract], sent.Contract)
		require.JSONEq(t, x.want, string(sent.Msg))
		require.Empty(t, sent.Funds)
	}

	for _, in := range []intent{
		{}, {Do: "mint"},
		{Do: "send", To: me.String(), Amount: "1"}, {Do: "send", To: other.String()}, {Do: "send", Amount: "1"},
		{Do: "stake", Amount: "1"}, {Do: "stake", Amount: "1", Validator: other.String()}, {Do: "collect"},
		{Do: "vote", ID: 1, Choice: "maybe"},
		{Do: "propose"}, {Do: "propose", Proposal: &proposal{Kind: "ordinary", Title: " "}}, {Do: "propose", Proposal: &proposal{Kind: "recall", Title: "x"}},
		{Do: "propose", Proposal: &proposal{Kind: "ordinary", Title: "x", Action: "pay", Who: other.String()}},
		{Do: "propose", Proposal: &proposal{Kind: "ordinary", Title: "x", Action: "set_timelock"}},
		{Do: "propose", Proposal: &proposal{Kind: "charter", Title: "x", Action: "remove_member", Who: other.String()}},
	} {
		_, err := c.message(context.Background(), me, in)
		require.Error(t, err, "%+v", in)
	}
}

func TestWhatTheContractsSay(t *testing.T) {
	for raw, want := range map[string]string{`"passed"`: "passed", `{"voting":{"round":2}}`: "voting", `"review"`: "review", `"stopped"`: "stopped", `7`: "unknown"} {
		state, round := readStatus(json.RawMessage(raw))
		require.Equal(t, want, state)
		require.Equal(t, want == "voting", round == 2)
	}
	for raw, want := range map[string]string{
		`{"spend":{"to":"dukat1x","amount":{"denom":"udukat","amount":"50000000"}}}`: "Pay 50 DUKT from the treasury to dukat1x",
		`{"spend":{"to":"dukat1x","amount":{"denom":"other","amount":"5"}}}`:         `Do exactly this: {"spend":{"to":"dukat1x","amount":{"denom":"other","amount":"5"}}}`,
		`{"update_members":{"add":["a","b"],"remove":["c"]}}`:                        "Make a member of a, b. End the membership of c",
		`{"stake_treasury":{"amount":"1000000"}}`:                                    "Stake 1 DUKT of the treasury, in equal parts with every validator",
		`{"something_new":{"far":true}}`:                                             `Do exactly this: {"something_new":{"far":true}}`,
	} {
		require.Equal(t, want, inWords(json.RawMessage(raw)))
	}
	now := time.Unix(1000, 0)
	require.Contains(t, standing(proposalView{State: "queued", Wait: &waitingView{ReadyAt: 2000}}, now), "can be carried out from")
	require.Contains(t, standing(proposalView{State: "queued", Wait: &waitingView{ReadyAt: 500}}, now), "carry-out")
	require.Contains(t, standing(proposalView{State: "voting", Round: 9}, now), "voting", "a round that is not there does not stop the list")
	require.Contains(t, standing(proposalView{State: "review"}, now), "A jury looks at it")
	require.Contains(t, standing(proposalView{State: "new"}, now), `"new"`)
}

func TestJuryIntents(t *testing.T) {
	c, me, other, third := offline(), someone(), someone(), someone()
	c.contracts[juryCode] = someone().String()
	same, _ := sdk.Bech32ifyAddressBytes("cosmos", third)
	for _, x := range []struct {
		in   intent
		want string
	}{
		{intent{Do: "open_case", Matter: &matter{Fact: &factMatter{World: " ab ", Kind: "Myth", Value: " Icarus"}}},
			`{"open":{"matter":{"fact":{"world":"ab","kind":"Myth","value":"Icarus"}}}}`},
		{intent{Do: "open_case", Matter: &matter{Review: &reviewMatter{Proposal: 3, Reason: "Democracy is free."}}},
			`{"open":{"matter":{"review":{"proposal":3,"reason":"Democracy is free."}}}}`},
		{intent{Do: "open_case", Matter: &matter{Double: &doubleMatter{Keep: other.String(), Extra: []string{same}}}},
			`{"open":{"matter":{"double":{"keep":"` + other.String() + `","extra":["` + third.String() + `"]}}}}`},
		{intent{Do: "answer", ID: 4, Choice: "between"}, `{"answer":{"case":4,"answer":"contested"}}`},
		{intent{Do: "open_case", Matter: &matter{Urgent: &urgentMatter{Proposal: 3, Reason: "It stops the chain."}}},
			`{"open":{"matter":{"urgent":{"proposal":3,"reason":"It stops the chain."}}}}`},
		{intent{Do: "seal_answer", ID: 4, Stage: 1, Choice: "between", Salt: strings.Repeat("ab", 32)},
			`{"seal":{"case":4,"hash":"` + seal("case", 4, 1, me.String(), "contested", strings.Repeat("ab", 32)) + `"}}`},
		{intent{Do: "open_answer", ID: 4, Stage: 1, Choice: "between", Salt: strings.Repeat("ab", 32)},
			`{"open_answer":{"case":4,"answer":"contested","salt":"` + strings.Repeat("ab", 32) + `"}}`},
		{intent{Do: "close_case", ID: 4}, `{"close":{"case":4}}`},
		{intent{Do: "claim_pay"}, `{"claim_pay":{}}`},
		{intent{Do: "write_against", ID: 3, Text: " It can wait. "}, `{"against":{"proposal":3,"text":"It can wait."}}`},
	} {
		msg, err := c.message(context.Background(), me, x.in)
		require.NoError(t, err)
		call := msg.(*wasmtypes.MsgExecuteContract)
		require.Equal(t, c.contracts[juryCode], call.Contract)
		require.JSONEq(t, x.want, string(call.Msg))
	}
	for _, in := range []intent{
		{Do: "open_case"}, {Do: "open_case", Matter: &matter{}}, {Do: "answer", ID: 1, Choice: "yes"},
		{Do: "seal_answer", ID: 1, Stage: 1, Choice: "yes", Salt: strings.Repeat("ab", 32)}, {Do: "seal_answer", ID: 1, Stage: 1, Choice: "true"},
		{Do: "open_case", Matter: &matter{Fact: &factMatter{}, Review: &reviewMatter{}}},
		{Do: "open_case", Matter: &matter{Double: &doubleMatter{Keep: other.String(), Extra: []string{"nobody"}}}},
		{Do: "propose", Proposal: &proposal{Kind: "ordinary", Title: "x", Action: "set_verdict", Verdict: "true"}},
	} {
		_, err := c.message(context.Background(), me, in)
		require.Error(t, err, "%+v", in)
	}
	appeal, err := (&proposal{Action: "set_verdict", Fact: &factMatter{"ab", "Myth", "Icarus"}, Verdict: "between"}).actions()
	require.NoError(t, err)
	raw, err := json.Marshal(appeal[0])
	require.NoError(t, err)
	require.JSONEq(t, `{"set_verdict":{"world":"ab","kind":"Myth","value":"Icarus","verdict":"contested"}}`, string(raw))
	require.Equal(t, "Write down as contested: Myth, Icarus, of the world ab", inWords(raw))
	require.Equal(t, "Give juries 9 seats and 5 days, with 60% needed to agree", inWords(json.RawMessage(`{"set_jury_rules":{"rules":{"seats":9,"days":5,"share":"0.6"}}}`)))
	next := proposal{Action: "upgrade", Who: "second", Text: strings.Repeat("ab", 32)}
	does, err := next.actions()
	require.NoError(t, err)
	raw, err = json.Marshal(does[0])
	require.NoError(t, err)
	require.JSONEq(t, `{"upgrade":{"name":"second","program":"`+strings.Repeat("ab", 32)+`"}}`, string(raw))
	require.Contains(t, inWords(raw), "Go on with version second of the chain's program, SHA-256 abab")
	require.Equal(t, "Let juries judge these kinds of facts: Myth, Colour", inWords(json.RawMessage(`{"set_fact_kinds":{"kinds":["Myth","Colour"]}}`)))

	// Pay for jury duty: a vote names it and keeps the other rules, and the words say what it does.
	j := &juriesView{Seats: 25, Days: 7, share: "0.6", Pay: "0 DUKT", Purse: "0 DUKT"}
	text, err := j.payRules("2.5")
	require.NoError(t, err)
	require.JSONEq(t, `[{"set_jury_rules":{"rules":{"seats":25,"days":7,"share":"0.6","pay":"2500000"}}}]`, text)
	does, err = (&proposal{Action: "exactly", Text: text}).actions()
	require.NoError(t, err)
	raw, err = json.Marshal(does[0])
	require.NoError(t, err)
	require.Equal(t, "Give juries 25 seats and 7 days, with 60% needed to agree, and pay each juror who answers 2.5 DUKT for a case", inWords(raw))
	text, err = j.payRules("0")
	require.NoError(t, err)
	require.Contains(t, text, `"pay":"0"`)
	require.Equal(t, "Give juries 25 seats and 7 days, with 60% needed to agree, and no pay", inWords(json.RawMessage(`{"set_jury_rules":{"rules":{"seats":25,"days":7,"share":"0.6","pay":"0"}}}`)))
	_, err = j.payRules("a lot")
	require.Error(t, err)
	_, err = (&juriesView{Seats: 25, Days: 7}).payRules("1")
	require.ErrorContains(t, err, "know no pay", "a chain from before there was pay")
	require.Contains(t, j.payWords(), "not paid until the members vote")
	j.Pay, j.Purse, j.Short = "2.5 DUKT", "1 DUKT", true
	require.Contains(t, j.payWords(), "less than the jurors are owed")
	require.Equal(t, "This chain's juries know no pay.", (&juriesView{}).payWords())
}

func TestStagesOfACase(t *testing.T) {
	closes := uint64(2000)
	for raw, want := range map[string]string{
		`"lot"`: "comes on", `"open"`: "15 of 25 must agree", `"ready"`: "jury close", `"lapsed"`: "no jury was drawn",
		`{"decided":{"verdict":"contested"}}`: "did not agree", `{"decided":{"verdict":"true"}}`: "says yes", `"new"`: `"new"`, `7`: "unknown",
	} {
		x := caseView{RawStage: json.RawMessage(raw), RoundAt: 1500, Closes: &closes, Seats: 25, Needed: 15}
		x.stage()
		require.Contains(t, x.sitting(time.Unix(1000, 0)), want, raw)
	}
	out := caseView{Stage: "lot", RoundAt: 1500}
	require.Contains(t, out.sitting(time.Unix(1500, 0)), "jury draw")
}

// The first place that has the right round is enough, and one that is wrong or silent is passed over.
func TestTheBeaconIsAsked(t *testing.T) {
	give := func(text string) *httptest.Server {
		s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path != "/"+quicknet+"/public/123" {
				http.NotFound(w, r)
				return
			}
			_, _ = w.Write([]byte(text))
		}))
		t.Cleanup(s.Close)
		return s
	}
	before := beacons
	defer func() { beacons = before }()
	beacons = []string{"http://127.0.0.1:1", give(`{"round":122,"signature":"b75c"}`).URL, give(`{"round":123,"signature":"no"}`).URL,
		give(`{"round":123,"randomness":"00","signature":"b75c69"}`).URL}
	got, err := fetchRound(context.Background(), 123)
	require.NoError(t, err)
	require.Equal(t, []byte{0xb7, 0x5c, 0x69}, got)
	_, err = fetchRound(context.Background(), 124)
	require.ErrorContains(t, err, "no public beacon answers")
	_, err = fetchRoundFrom(context.Background(), "http://beacon.example", 123)
	require.ErrorContains(t, err, "https")
	for _, at := range before {
		require.True(t, strings.HasPrefix(at, "https://"), at)
	}
}

func TestErrorsInPlainWords(t *testing.T) {
	for text, want := range map[string]string{
		"rpc error: code = Unknown desc = failed to execute message; message index: 0: Generic error: voting is not open: execute wasm contract failed [x/wasm]": "voting is not open",
		"spendable balance 5udukat is smaller than 9udukat: insufficient funds":                                                                                  "this wallet has less than that to spend",
	} {
		require.EqualError(t, plain(errors.New(text)), want)
	}
	require.Equal(t, "a [2Jb  c", printable("a\x1b[2Jb\n\u202ec"), "a name cannot steer the terminal")
}

// Only a node with test coins, on this computer.
func TestNodes(t *testing.T) {
	name := "cosmoshub-4"
	node := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var ask struct{ ID json.RawMessage }
		_ = json.NewDecoder(r.Body).Decode(&ask)
		_, _ = w.Write([]byte(`{"jsonrpc":"2.0","id":` + string(ask.ID) + `,"result":{"node_info":{"network":"` + name + `"}}}`))
	}))
	defer node.Close()
	_, err := dial(context.Background(), node.URL)
	require.ErrorContains(t, err, "only works with practice chains")
	name = "dukat-workshop-laptop-7"
	c, err := dial(context.Background(), node.URL)
	require.NoError(t, err)
	require.Equal(t, name, c.ChainID, "the name comes from the node")
	for _, at := range []string{"http://192.0.2.1:26657", "http://rpc.example.org:443", "26657", ""} {
		_, err := dial(context.Background(), at)
		require.Error(t, err, at)
	}
}

func TestPageAnswersOnlyThisComputer(t *testing.T) {
	files, err := fs.Sub(pageFiles, "page")
	require.NoError(t, err)
	page := pageHandler("http://127.0.0.1:1", "", files, fstest.MapFS{"index.html": {Data: []byte("a game")}}, placeHere(""), newMiner("")) // no node there
	get := func(host, path string, headers ...string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("GET", path, nil)
		r.Host = host
		for i := 0; i < len(headers); i += 2 {
			r.Header.Set(headers[i], headers[i+1])
		}
		w := httptest.NewRecorder()
		page.ServeHTTP(w, r)
		return w
	}
	first := get(pageAt, "/")
	require.Equal(t, 200, first.Code)
	require.Contains(t, first.Header().Get("Content-Security-Policy"), "default-src 'none'")
	require.Equal(t, 200, get("localhost:8119", "/page.js").Code)
	require.Equal(t, 200, get(pageAt, "/game.html").Code)
	require.Equal(t, 200, get(pageAt, "/realm.html").Code)
	require.Equal(t, 200, get(pageAt, "/life.html").Code)
	require.NotContains(t, first.Header().Get("Content-Security-Policy"), "wasm")
	shell := get(pageAt, "/shell/")
	require.Equal(t, "a game", shell.Body.String())
	require.Contains(t, shell.Header().Get("Content-Security-Policy"), "'wasm-unsafe-eval'")
	require.Equal(t, http.StatusNotFound, get(pageAt, "/shell/realm.html").Code)
	require.Equal(t, 400, get(pageAt, "/api/realm/map?x=0&y=0&step=64&tide=0").Code, "no world before a chain was seen")
	require.Equal(t, http.StatusNotFound, get(pageAt, "/api/realm/do").Code, "a link cannot walk")
	require.Equal(t, http.StatusMisdirectedRequest, get("attacker.example:8119", "/").Code)
	require.Equal(t, http.StatusForbidden, get(pageAt, "/api/look", "Origin", "https://attacker.example").Code)
	w := get(pageAt, "/api/look", "Origin", "http://"+pageAt)
	require.Equal(t, 400, w.Code)
	require.Contains(t, w.Body.String(), "no node answers")
	require.Equal(t, http.StatusNotFound, get(pageAt, "/api/send").Code, "a link cannot send")
	require.Equal(t, http.StatusNotFound, get(pageAt, "/api/search").Code, "a link cannot make this computer work")
}

func TestPageForAPhoneAnswersUnderItsOwnNameOnly(t *testing.T) {
	const at = "https://dukat-node.lamp-post.ts.net"
	p, err := placeAway(at)
	require.NoError(t, err)
	for _, wrong := range []string{"", "http://dukat-node.lamp-post.ts.net", "https://dukat-node.lamp-post.ts.net:8443", "https://example.org", at + "/x"} {
		_, err := placeAway(wrong)
		require.Error(t, err, wrong)
	}
	files, err := fs.Sub(pageFiles, "page")
	require.NoError(t, err)
	page := awayHandler("http://127.0.0.1:1", "", files, p, newMiner(""))
	get := func(host, path, origin string) int {
		r := httptest.NewRequest("GET", path, nil)
		r.Host = host
		r.Header.Set("Origin", origin)
		w := httptest.NewRecorder()
		page.ServeHTTP(w, r)
		return w.Code
	}
	name := p.hosts[0]
	require.Equal(t, 200, get(name, "/", ""))
	require.Equal(t, 400, get(name, "/api/look", at), "it asks the node, and there is none")
	require.Equal(t, http.StatusForbidden, get(name, "/api/look", "https://attacker.example"))
	require.Equal(t, http.StatusForbidden, get(name, "/api/look", "http://"+name))
	require.Equal(t, http.StatusServiceUnavailable, get(name, "/rest/cosmos/base/tendermint/v1beta1/node_info", ""))
	for _, path := range []string{"/", "/api/look", "/rest/cosmos/base/tendermint/v1beta1/node_info"} {
		require.Equal(t, http.StatusMisdirectedRequest, get(pageAt, path, ""), path)
	}
	chain := keplrChain("dukat-workshop-lamp-1", p)
	require.Equal(t, at+"/rpc", chain["rpc"])
	require.Equal(t, at+"/rest", chain["rest"])
}

func TestKeplrMayReadBalances(t *testing.T) {
	rest := (&restDoor{node: "http://127.0.0.1:1"}).handler()
	for from, allowed := range map[string]string{"chrome-extension://keplr": "chrome-extension://keplr", "https://attacker.example": "", "": ""} {
		for _, method := range []string{"GET", "OPTIONS"} {
			r := httptest.NewRequest(method, "/cosmos/base/tendermint/v1beta1/node_info", nil)
			r.Host = restAt
			r.Header.Set("Origin", from)
			w := httptest.NewRecorder()
			rest.ServeHTTP(w, r)
			require.Equal(t, allowed, w.Header().Get("Access-Control-Allow-Origin"), "%s from %q", method, from)
		}
	}
}

// The page is ours alone: nothing from another address, and no field a secret could go into.
func TestPageAsksForNoSecret(t *testing.T) {
	require.NoError(t, fs.WalkDir(pageFiles, "page", func(path string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() || !strings.Contains(".html.css.js", filepath.Ext(path)) {
			return err
		}
		data, err := pageFiles.ReadFile(path)
		text := strings.ToLower(string(data))
		require.NotContains(t, text, `type="password"`, path)
		require.NotContains(t, text, "innerhtml =", path)
		require.NotContains(t, strings.ReplaceAll(text, "https://www.keplr.app/get", ""), "https://", path)
		return err
	}))
}

// Without a person at a terminal there are no secret words: not in a pipe, not in a service.
func TestSecretWordsNeedATerminal(t *testing.T) {
	if os.Getenv("WALLET_CHILD") != "" {
		w, err := onTerminal(t.TempDir())
		if w != nil || err == nil {
			t.Fatal("a pipe was taken for a person")
		}
		return
	}
	cmd := exec.Command(os.Args[0], "-test.run=^TestSecretWordsNeedATerminal$")
	cmd.Env = append(os.Environ(), "WALLET_CHILD=1")
	cmd.Stdin = strings.NewReader("yes\nyes\n")
	cmd.SysProcAttr = &syscall.SysProcAttr{Setsid: true}
	out, err := cmd.CombinedOutput()
	require.NoError(t, err, string(out))
}

func TestNamesAndAddressesOnDisk(t *testing.T) {
	dir, who := t.TempDir(), someone()
	require.NoError(t, writeAddresses(dir, map[string]string{"first": who.String()}))
	info, err := os.Stat(filepath.Join(dir, "addresses.json"))
	require.NoError(t, err)
	require.Equal(t, os.FileMode(0o600), info.Mode().Perm())
	got, err := find(dir, "first")
	require.NoError(t, err)
	require.Equal(t, who, got)
	_, err = find(dir, "second")
	require.Error(t, err)
	w := &wallets{dir: dir}
	require.Error(t, w.free("first"), "a wallet is never replaced")
	require.Error(t, w.free("../first"))
	require.NoError(t, w.free("second"))
}

// A saved world is a chain of boards, and only the first starts one. What is inside each is the chain's to check.
func TestSavedWorldsHaveOneHistory(t *testing.T) {
	out, err := exec.Command("node", "../../../../scripts/world-chain.mjs", "--fixtures").Output()
	require.NoError(t, err, "Node.js makes the synthetic worlds")
	all, err := history(string(out))
	require.NoError(t, err)
	require.Len(t, all, 3)
	file := func(x any) string {
		data, err := json.Marshal(x)
		require.NoError(t, err)
		return string(data)
	}
	_, err = history(file(all[:1]))
	require.NoError(t, err)
	for name, text := range map[string]string{"nothing": "", "no list": file(all[0]), "empty": "[]", "no start": file(all[1:]),
		"a gap": file([]any{all[0], all[2]}), "backwards": file([]any{all[1], all[0]}), "twice": file([]any{all[0], all[0]}),
		"too many": file([]any{all[0], all[1], all[2], all[2]}), "another field": `[{"version":1,"name":"me"}]`} {
		_, err := history(text)
		require.Error(t, err, name)
	}
	other := all[1]
	other.Parent = strings.Repeat("0", 64)
	_, err = history(file([]any{all[0], other}))
	require.Error(t, err, "somebody else's history")
}

func TestWorldsAreFoundByTheirFirstLetters(t *testing.T) {
	all := []worldView{{ID: "abc1"}, {ID: "abd2"}, {ID: "ffff"}}
	w, err := pickWorld(all, "ABD")
	require.NoError(t, err)
	require.Equal(t, "abd2", w.ID)
	for _, start := range []string{"", "ab", "0"} {
		_, err := pickWorld(all, start)
		require.Error(t, err, start)
	}
	require.Len(t, draw(16), 256)
	require.Equal(t, "\n  ■ · \n  · ■ ", picture("1001", 2))
}

// Keplr has never heard of the game's messages, so each comes with a sentence. Payments and votes stay as they are.
func TestGameMessagesSayWhatTheyDo(t *testing.T) {
	c, me, other := offline(), someone(), someone()
	id := strings.Repeat("ab", 32)
	for in, want := range map[*intent]string{
		{Do: "begin_lanterns", Color: 1}:                                    "Begin a lantern game. Its six boards cost 0.21 DUKT, and 0.27 DUKT are set aside for them and for the fees. What is not used comes back",
		{Do: "begin_lanterns", World: id, Board: 6}:                         "Play the lanterns of world ababab. Its board of 512 by 512 costs 0.07 DUKT, and 0.12 DUKT are set aside for it and for the fees. What is not used comes back",
		{Do: "leave_lanterns"}:                                              "End my open lantern game, and take back what it has not used",
		{Do: "play", Guess: "lives"}:                                        "Play Pip. My prophecy: life goes on",
		{Do: "play", Guess: "few"}:                                          "Play Pip. My prophecy: far fewer squares",
		{Do: "open_world", World: id, MaxFee: "613"}:                        "Ask for a bigger board for world ababab, for at most 0.000613 DUKT",
		{Do: "open_world", World: id, MaxFee: "613", Drawing: []byte{0, 7}}: "Ask for a bigger board for world ababab, with my drawing of 3 squares on it, for at most 0.000613 DUKT",
		{Do: "open_world", World: id, MaxFee: "613", Amount: "1"}:           "Ask for a bigger board for world ababab, for at most 0.000613 DUKT. Stake 1 DUKT behind world ababab",
		{Do: "close_world", World: id}:                                      "Close the request of world ababab and take the fee back",
		{Do: "give_world", World: id, To: other.String()}:                   "Give world ababab to " + other.String(),
		{Do: "join_world", World: id, Amount: "1.5"}:                        "Stake 1.5 DUKT behind world ababab",
		{Do: "leave_world", World: id}:                                      "Take my whole stake back from world ababab. It arrives 7 days later",
		{Do: "automate_world", World: id, Amount: "0.5"}:                    "Let world ababab grow by itself, and add 0.5 DUKT to its deposit",
		{Do: "automate_world", World: id}:                                   "Let world ababab grow by itself, and add 0 DUKT to its deposit",
		{Do: "pause_world", World: id}:                                      "World ababab no longer grows by itself. Give the unused deposit back",
		{Do: "collect_world", World: id}:                                    "Collect what world ababab has earned by carrying payments",
		{Do: "send", To: other.String(), Amount: "1"}:                       "",
		{Do: "vote", ID: 1, Choice: "yes"}:                                  "",
	} {
		msgs, err := c.messages(context.Background(), me, *in)
		require.NoError(t, err, in.Do)
		words := gameWords(msgs)
		require.Equal(t, want, words)
		require.LessOrEqual(t, len(words), 256, "the most a memo holds")
	}
	require.NotEmpty(t, gameWords([]sdk.Msg{&mining.MsgSolveWorld{Id: id}}))
	require.NotEmpty(t, gameWords([]sdk.Msg{&dukat.MsgRecordWorld{}}))
	require.Contains(t, gameWords([]sdk.Msg{&puzzle.MsgSolvePuzzle{}}), "for 0.01 DUKT")
	require.NotEmpty(t, gameWords([]sdk.Msg{&puzzle.MsgFindPuzzle{}}))
	// An ID can come from a stranger, and a short one is no reason to fall over.
	require.NotEmpty(t, gameWords([]sdk.Msg{&mining.MsgLeaveWorld{Id: "a"}}))
}

func TestAGrownWorldKeepsItsColours(t *testing.T) {
	first := strings.Repeat("0", 1000) + "0012" + strings.Repeat("0", 20)
	f := &film{oneWorld: oneWorld{Boards: []string{first, strings.Repeat("2", 1024)}}}
	require.Equal(t, f.Boards[1], f.now(), "the first board as it ended")

	f.Boards[0] = strings.Repeat("0", 1020) + "0042"
	bits := func(b ...byte) []byte { return append(b, make([]byte, 64*64/8-len(b))...) }
	begun, all := bits(255), bits(0b1111)
	f.Grown = []mining.Growth{{Side: 64, Boards: [][]byte{begun, all}, Pip: [][]byte{begun, bits(0b0010)}, Solvers: [][]byte{bits(0), bits(0b0100)}}}
	now := f.now()
	require.Len(t, now, 64*64)
	require.Equal(t, "24520000", now[:8], "the player, Pip, another solver, the player")
	require.NotContains(t, now, "3", "nobody here plays in blue")
}

func TestAProphecyFitsTheChain(t *testing.T) {
	for _, guess := range []string{"few", "same", "more"} {
		require.NoError(t, foretells(guess, 48))
		require.ErrorContains(t, foretells(guess, 0), "older")
	}
	for _, guess := range []string{"lives", "dies"} {
		require.NoError(t, foretells(guess, 0))
		require.Error(t, foretells(guess, 48))
	}
	require.Error(t, foretells("perhaps", 48))
	require.Error(t, foretells("perhaps", 0))
}
