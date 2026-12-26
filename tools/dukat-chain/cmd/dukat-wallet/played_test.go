package main

import (
	"io/fs"
	"net/http/httptest"
	"slices"
	"testing"
	"time"

	"github.com/cometbft/cometbft/crypto/secp256k1"
	"github.com/cosmos/cosmos-sdk/client"
	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/cosmos/cosmos-sdk/x/authz"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"
	"github.com/cosmos/cosmos-sdk/x/feegrant"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

func TestTheGameInTheAppAsksOnlyForTheGame(t *testing.T) {
	_, _, registry, err := language()
	require.NoError(t, err)
	c := &chain{Context: client.Context{}.WithInterfaceRegistry(registry)}
	me := sdk.AccAddress(secp256k1.GenPrivKey().PubKey().Address()).String()

	patron := &realm.MsgPatron{Player: me, God: 3}
	body, err := bodyOf([]sdk.Msg{patron, &realm.MsgCollect{Owner: me, Numbers: []uint32{7}}})
	require.NoError(t, err)
	msgs, err := c.played(body)
	require.NoError(t, err)
	require.Len(t, msgs, 2)
	require.Equal(t, patron, msgs[0])
	require.NotEmpty(t, gameWords(msgs[:1]))

	coins := &banktypes.MsgSend{FromAddress: me, ToAddress: me, Amount: sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, 1))}
	body, err = bodyOf([]sdk.Msg{patron, coins})
	require.NoError(t, err)
	_, err = c.played(body)
	require.ErrorContains(t, err, "only ask for what belongs to the game")
	for _, bad := range [][]byte{nil, {}, []byte("not a transaction")} {
		_, err = c.played(bad)
		require.Error(t, err)
	}
}

func TestOnlyTheAppShowsThePagesInItsWindow(t *testing.T) {
	files, err := fs.Sub(pageFiles, "page")
	require.NoError(t, err)
	rule := func(at place) string {
		r := httptest.NewRequest("GET", "/realm.html", nil)
		r.Host = pageAt
		w := httptest.NewRecorder()
		pageHandler("http://127.0.0.1:1", "", files, nil, at, newMiner("")).ServeHTTP(w, r)
		return w.Header().Get("Content-Security-Policy")
	}
	at := placeHere("")
	require.Contains(t, rule(at), "frame-ancestors 'none'")
	at.frame = appWindow
	require.Contains(t, rule(at), "frame-ancestors tauri://localhost ")
	require.NotContains(t, rule(at), "*")
}

func TestTheGameMayAskForAKeyThatBuildsForADay(t *testing.T) {
	_, _, registry, err := language()
	require.NoError(t, err)
	c := &chain{Context: client.Context{}.WithInterfaceRegistry(registry)}
	me, key := sdk.AccAddress(secp256k1.GenPrivKey().PubKey().Address()), sdk.AccAddress(secp256k1.GenPrivKey().PubKey().Address())
	step := &realm.MsgSaveCity{Owner: me.String(), Land: 7, Log: []byte{0, 1, 2, 50, 40}}
	asks := func(msgs ...sdk.Msg) error {
		body, err := bodyOf(msgs)
		require.NoError(t, err)
		_, err = c.played(body)
		return err
	}
	grants := func(may string, most int64, fees string, long time.Duration) []sdk.Msg {
		until := time.Now().Add(long)
		acts, err := authz.NewMsgGrant(me, key, authz.NewGenericAuthorization(may), &until)
		require.NoError(t, err)
		some, err := feegrant.NewAllowedMsgAllowance(&feegrant.BasicAllowance{SpendLimit: coinsOf(most), Expiration: &until}, []string{fees})
		require.NoError(t, err)
		pays, err := feegrant.NewMsgGrantAllowance(some, me, key)
		require.NoError(t, err)
		return []sdk.Msg{acts, pays}
	}
	msgs, err := appoint(me, key.String(), time.Now().Add(mayorStays))
	require.NoError(t, err)
	require.NoError(t, asks(append(msgs, step)...))
	words := gameWords(append(msgs, &realm.MsgSaveCity{Owner: me.String(), Planet: 4_000_000_000, Land: 65_000}))
	require.Contains(t, words, "Save my city")
	require.LessOrEqual(t, len(words), 256, "a memo holds no more")
	for what, bad := range map[string][]sdk.Msg{
		"sending coins":        grants("/cosmos.bank.v1beta1.MsgSend", mayorFees, execs, mayorStays),
		"more fees":            grants(saves, mayorFees+1, execs, mayorStays),
		"no limit":             grants(saves, 0, execs, mayorStays),
		"fees of anything":     grants(saves, mayorFees, "/cosmos.bank.v1beta1.MsgSend", mayorStays),
		"a week":               grants(saves, mayorFees, execs, 7*mayorStays),
		"half of it":           msgs[:1],
		"twice":                append(slices.Clone(msgs), msgs...),
		"after a step":         {step, msgs[0], msgs[1]},
		"in another order":     {msgs[1], msgs[0]},
		"with a coin transfer": {msgs[0], msgs[1], &banktypes.MsgSend{FromAddress: me.String(), ToAddress: key.String(), Amount: coinsOf(1)}},
	} {
		require.Error(t, asks(bad...), what)
		require.False(t, len(bad) == 2 && appoints(bad), what)
	}
}
