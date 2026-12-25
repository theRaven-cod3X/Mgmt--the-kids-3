package main

import (
	"io/fs"
	"net/http/httptest"
	"testing"

	"github.com/cometbft/cometbft/crypto/secp256k1"
	"github.com/cosmos/cosmos-sdk/client"
	sdk "github.com/cosmos/cosmos-sdk/types"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"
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
