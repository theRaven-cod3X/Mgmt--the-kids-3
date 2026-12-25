package main

import (
	"bufio"
	"context"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	abci "github.com/cometbft/cometbft/abci/types"
	"github.com/stretchr/testify/require"

	"cosmossdk.io/math"

	"github.com/cosmos/cosmos-sdk/crypto/keys/ed25519"
	sdk "github.com/cosmos/cosmos-sdk/types"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// app talks to the program as the desktop app does. No node runs here.
type app struct {
	t    *testing.T
	in   io.Writer
	out  *bufio.Reader
	last int
}

func openApp(t *testing.T, dir string) *app {
	t.Helper()
	inR, inW := io.Pipe()
	outR, outW := io.Pipe()
	stderr := os.Stderr
	ended := make(chan error)
	go func() { ended <- serveDesktop(context.Background(), dir, "tcp://127.0.0.1:1", inR, outW) }()
	t.Cleanup(func() {
		require.NoError(t, inW.Close())
		require.NoError(t, <-ended)
		os.Stderr = stderr
	})
	return &app{t: t, in: inW, out: bufio.NewReader(outR)}
}

func (a *app) ask(do string, with object) (out map[string]any, problem string) {
	a.t.Helper()
	a.last++
	line, err := json.Marshal(object{"id": a.last, "do": do, "with": with})
	require.NoError(a.t, err)
	_, err = a.in.Write(append(line, '\n'))
	require.NoError(a.t, err)
	answer, err := a.out.ReadBytes('\n')
	require.NoError(a.t, err)
	var got struct {
		ID    int
		Out   map[string]any
		Error string
	}
	require.NoError(a.t, json.Unmarshal(answer, &got))
	require.Equal(a.t, a.last, got.ID)
	return got.Out, got.Error
}

func (a *app) refused(why, do string, with object) {
	a.t.Helper()
	_, problem := a.ask(do, with)
	require.Contains(a.t, problem, why, do)
}

func (a *app) done(do string, with object) map[string]any {
	a.t.Helper()
	out, problem := a.ask(do, with)
	require.Empty(a.t, problem, do)
	return out
}

func TestTheAppMakesKeepsAndForgetsAWallet(t *testing.T) {
	const pass = "a tall lighthouse sings"
	dir := t.TempDir()
	a := openApp(t, dir)
	require.Equal(t, map[string]any{"wallets": []any{}, "open": false, "hasPassphrase": false, "oldLock": false}, a.done("wallets", nil))
	a.refused("no wallet here", "unlock", object{"passphrase": pass})
	a.refused("make the words first", "keep", object{"answers": []string{"a", "b", "c"}, "passphrase": pass})
	a.refused("small letters", "words", object{"name": "../x"})

	made := a.done("words", object{"name": "first"})
	words := made["words"].([]any)
	require.Len(t, words, 24)
	answers := []string{}
	for _, place := range made["ask"].([]any) {
		answers = append(answers, words[int(place.(float64))].(string))
	}
	a.refused("is another one", "keep", object{"answers": []string{"no", "no", "no"}, "passphrase": pass})
	a.refused("three words", "keep", object{"answers": []string{}, "passphrase": pass})
	a.refused("at least 12", "keep", object{"answers": answers, "passphrase": "short"})
	a.refused("no space", "keep", object{"answers": answers, "passphrase": pass + " "})
	kept := a.done("keep", object{"answers": answers, "passphrase": pass})
	require.True(t, strings.HasPrefix(kept["address"].(string), "dukat1"))
	require.Equal(t, true, a.done("wallets", nil)["open"])
	a.refused("make the words first", "keep", object{"answers": answers, "passphrase": pass})
	a.refused("already a wallet", "words", object{"name": "first"})

	// What is on the disk is of no use to anybody without the passphrase.
	phrase := []string{}
	for _, w := range words {
		phrase = append(phrase, w.(string))
	}
	require.NoError(t, filepath.WalkDir(dir, func(path string, e os.DirEntry, err error) error {
		if err != nil || e.IsDir() {
			return err
		}
		data, err := os.ReadFile(path)
		require.NotContains(t, string(data), strings.Join(phrase, " "), path)
		require.NotContains(t, string(data), pass, path)
		return err
	}))

	a.done("lock", nil)
	require.Equal(t, false, a.done("wallets", nil)["open"])
	a.refused("not the passphrase", "unlock", object{"passphrase": "another tall lighthouse"})
	require.Equal(t, false, a.done("wallets", nil)["open"])
	require.Equal(t, true, a.done("unlock", object{"passphrase": pass})["open"])

	a.refused("not the passphrase", "forget", object{"name": "first", "passphrase": "another tall lighthouse"})
	a.done("forget", object{"name": "first", "passphrase": pass})
	require.Empty(t, a.done("wallets", nil)["wallets"])
	back := a.done("restore", object{"name": "again", "words": strings.ToUpper(strings.Join(phrase, "  ")), "passphrase": pass})
	require.Equal(t, kept["address"], back["address"])
	a.refused("", "restore", object{"name": "wrong", "words": "one two three", "passphrase": pass})
}

// A signature needs the number of the draft that was shown last, and open wallets.
func TestOnlyTheDraftOnTheScreenIsSigned(t *testing.T) {
	dir := t.TempDir()
	d := &desk{dir: dir}
	who := someone()
	require.NoError(t, writeAddresses(dir, map[string]string{"first": who.String()}))
	_, err := d.prepare(context.Background(), offline(), "first", intent{Do: "send"})
	require.ErrorIs(t, err, errLocked)
	_, err = d.prepare(context.Background(), offline(), "second", intent{Do: "send"})
	require.ErrorContains(t, err, "no wallet called")
	d.draft = &waitingDraft{number: 4, wallet: "first", who: who}
	_, err = d.send(context.Background(), offline(), 3)
	require.ErrorContains(t, err, "not what you looked at last")
	require.Nil(t, d.draft, "a wrong number throws the draft away")
	_, err = d.send(context.Background(), offline(), 4)
	require.ErrorContains(t, err, "not what you looked at last")
}

func TestHowAPaymentTravelled(t *testing.T) {
	paid := func(world, how string) abci.Event {
		return abci.Event{Type: "payment_carried", Attributes: []abci.EventAttribute{{Key: "world", Value: world}, {Key: "how", Value: how}, {Key: "fee", Value: "100"}}}
	}
	require.Equal(t, []ride{{"abab", "waits"}, {"", "common"}}, ridesOf([]abci.Event{{Type: "transfer"}, paid("abab", "waits"), paid("", "common")}))
	require.Nil(t, ridesOf(nil), "a chain from before payments travelled in worlds")
}

func TestValidatorIntents(t *testing.T) {
	c, me := offline(), someone()
	a, b := sdk.ValAddress(someone()).String(), sdk.ValAddress(someone()).String()
	signer := publicText(ed25519.GenPrivKey().PubKey().Bytes())
	write := func(in intent) (sdk.Msg, error) { return c.message(context.Background(), me, in) }

	msg, err := write(intent{Do: "move", From: a, Validator: b, Amount: "5"})
	require.NoError(t, err)
	require.Equal(t, stakingtypes.NewMsgBeginRedelegate(me.String(), a, b, sdk.NewInt64Coin(dukat.Denom, 5_000_000)), msg)

	msg, err = write(intent{Do: "create_validator", Signer: signer, Name: "Second", Keeps: "2.5", Amount: "1000"})
	require.NoError(t, err)
	begin := msg.(*stakingtypes.MsgCreateValidator)
	require.Equal(t, sdk.ValAddress(me).String(), begin.ValidatorAddress)
	require.Equal(t, "Second", begin.Description.Moniker)
	require.Equal(t, "0.025000000000000000", begin.Commission.Rate.String())
	require.Equal(t, sdk.NewInt64Coin(dukat.Denom, 1_000_000_000), begin.Value)
	require.Contains(t, validatorNames{}.tell(msg, me.String()), "It keeps 2.5% of the pay")

	for _, in := range []intent{
		{Do: "move", From: a, Validator: a, Amount: "5"}, {Do: "move", Validator: b, Amount: "5"}, {Do: "move", From: a, Validator: b},
		{Do: "create_validator", Signer: signer, Name: "Second", Keeps: "11", Amount: "1000"},
		{Do: "create_validator", Signer: signer, Name: "Second", Keeps: "-1", Amount: "1000"},
		{Do: "create_validator", Signer: signer, Name: "Second", Keeps: "5", Amount: "999"},
		{Do: "create_validator", Signer: signer, Name: " ", Keeps: "5", Amount: "1000"},
		{Do: "create_validator", Signer: "nonsense", Name: "Second", Keeps: "5", Amount: "1000"},
	} {
		_, err := write(in)
		require.Error(t, err, "%+v", in)
	}
}

// The chain gives a licence only to a member of 30 days, so a stranger takes two decisions.
func TestAStrangerIsAMemberFirst(t *testing.T) {
	who := someone()
	p := proposal{Who: who.String(), Amount: "1001", until: 1_900_000_000}
	does := func() string {
		do, err := p.letIn()
		require.NoError(t, err)
		raw, err := json.Marshal(do)
		require.NoError(t, err)
		return string(raw)
	}
	require.JSONEq(t, `[{"update_members":{"add":["`+who.String()+`"],"remove":[]}}]`, does())
	p.member = true
	licence := `{"grant_licence":{"operator":"` + sdk.ValAddress(who).String() + `","until":1900000000}}`
	require.JSONEq(t, `[`+licence+`,{"spend":{"to":"`+who.String()+`","amount":{"denom":"udukat","amount":"1001000000"}}}]`, does())
	p.Amount = ""
	require.JSONEq(t, `[`+licence+`]`, does())
	require.Equal(t, "Let "+sdk.ValAddress(who).String()+" run a validator until 17 March 2030", inWords([]byte(licence)))
}

// A validator begins with the key on its own card, and never with one made for somebody else.
func TestACardBelongsToOneOperator(t *testing.T) {
	me, path := someone(), filepath.Join(t.TempDir(), "card.json")
	write := func(text string) { require.NoError(t, os.WriteFile(path, []byte(text), 0o600)) }
	write(`{"name":"machine-1","operator":"` + me.String() + `","signer":"abc","node":"x","address":"127.0.0.11:26656"}`)
	c, err := cardOf(path, me)
	require.NoError(t, err)
	require.Equal(t, card{Name: "machine-1", Operator: me.String(), Signer: "abc"}, c)
	_, err = cardOf(path, someone())
	require.ErrorContains(t, err, "names another operator")
	write(`{"name":"machine-1"}`)
	_, err = cardOf(path, me)
	require.ErrorContains(t, err, "no validator's card")
}

// Taking an operator's own stake below the bond puts the validator out, and the last one would stop the chain.
func TestAnOperatorKeepsTheBond(t *testing.T) {
	needed := math.NewInt(bond * millionth)
	words, err := bondWarning(needed, needed, true)
	require.NoError(t, err)
	require.Empty(t, words)
	words, err = bondWarning(needed.SubRaw(1), needed, false)
	require.NoError(t, err)
	require.Contains(t, words, "puts your validator out: it needs 1000 DUKT")
	_, err = bondWarning(needed.SubRaw(1), needed, true)
	require.ErrorContains(t, err, "the chain would stop for good")
	require.Contains(t, jail{until: time.Unix(0, 0)}.String(), "it needs 1000 DUKT")
	require.Contains(t, jail{until: time.Unix(1_900_000_000, 0)}.String(), "It may return from")
}
