package main

import (
	"errors"
	"strings"

	codectypes "github.com/cosmos/cosmos-sdk/codec/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	txtypes "github.com/cosmos/cosmos-sdk/types/tx"
)

// Lanterntide also runs inside the desktop app's window (page/in-app.js). The page then has no Keplr. It writes what
// the player wants to do, and this process, which holds the keys, reads it again and says in its own words what it is
// before anybody signs. So the page decides nothing: not the fee, not the words, and nothing outside the game.

// ofTheGame begins the name of every message that the page may ask for.
const ofTheGame = "/pip.realm.v1."

// bodyOf packs messages for the app.
func bodyOf(msgs []sdk.Msg) ([]byte, error) {
	body := txtypes.TxBody{}
	for _, m := range msgs {
		packed, err := codectypes.NewAnyWithValue(m)
		if err != nil {
			return nil, err
		}
		body.Messages = append(body.Messages, packed)
	}
	return body.Marshal()
}

// played unpacks them. Whatever else a body can hold is left out.
func (c *chain) played(body []byte) ([]sdk.Msg, error) {
	unread := errors.New("what the game asks for cannot be read. Nothing was signed")
	var b txtypes.TxBody
	if b.Unmarshal(body) != nil || len(b.Messages) == 0 {
		return nil, unread
	}
	var msgs []sdk.Msg
	strange := 0
	for _, m := range b.Messages {
		if !strings.HasPrefix(m.TypeUrl, ofTheGame) {
			strange++
		}
		var msg sdk.Msg
		if c.InterfaceRegistry.UnpackAny(m, &msg) != nil {
			return nil, unread
		}
		msgs = append(msgs, msg)
	}
	// Only the key for a day of city building is more than the game (mayors.go).
	if strange > 0 && !(strange == 2 && appoints(msgs)) {
		return nil, errors.New("the game may only ask for what belongs to the game. Nothing was signed")
	}
	return msgs, nil
}
