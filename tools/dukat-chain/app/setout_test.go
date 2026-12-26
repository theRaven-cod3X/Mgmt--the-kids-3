package app

import (
	"bytes"
	"encoding/json"
	"testing"
	"time"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/envelope"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

func (w walkers) settingOut(who *secp256k1.PrivKey) *realm.SettingOut {
	var res realm.QueryPlayerResponse
	w.ask("Player", &realm.QueryPlayerRequest{Address: account(who).String()}, &res)
	return res.SettingOut
}

func TestChanceSetsAPlayerDownWhereOnlyTheyKnow(t *testing.T) {
	player, rival := secp256k1.GenPrivKeyFromSecret([]byte("set down")), secp256k1.GenPrivKey()
	w := walkers{miners{newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		give(account(player), 50)(state, a)
		give(account(rival), 50)(state, a)
	}), t}}
	purse := func() int64 { return w.balance(authtypes.NewModuleAddress(envelope.PurseName)) }
	me := account(player).String()
	secret := bytes.Repeat([]byte{7}, realm.SecretSize)

	require.Nil(t, w.settingOut(player))
	require.NotZero(t, w.send(player, &realm.MsgSetOut{Player: me, Seal: secret[:5]}).Code, "no seal")
	had, saved := w.balance(account(player)), purse()
	w.must(player, &realm.MsgSetOut{Player: me, Seal: realm.Seal(secret)})
	require.Equal(t, int64(realm.SetOutFee+sendFee), had-w.balance(account(player)))
	require.Equal(t, int64(realm.SetOutFee/2), purse()-saved)
	require.Empty(t, w.settingOut(player).Chance, "the block with the seal says nothing yet")
	w.block(time.Second, nil)
	drawn := w.settingOut(player)
	require.Len(t, drawn.Chance, 32)
	w.block(time.Second, nil)
	require.Equal(t, drawn, w.settingOut(player), "it is drawn once")
	require.NotZero(t, w.send(player, &realm.MsgSetOut{Player: me, Seal: realm.Seal([]byte("another"))}).Code, "nobody asks until a place suits them")

	world := realm.World{Seed: "Pip"}
	at, err := world.SetDown(secret, drawn.Chance)
	require.NoError(t, err)
	begin := realm.Start{World: world, Player: me, Number: 1, X: int(at.X), Y: int(at.Y), Raft: at.Raft, Friend: -1, Room: realm.LandsEach}
	p, err := pilot.Trip(begin)
	require.NoError(t, err)
	trip := &realm.MsgTrip{Player: me, Number: 1, Start: uint32(at.Land()), Log: p.Log, Secret: secret}
	for what, change := range map[string]func(*realm.MsgTrip){
		"no secret":      func(m *realm.MsgTrip) { m.Secret = nil },
		"another secret": func(m *realm.MsgTrip) { m.Secret = bytes.Repeat([]byte{8}, realm.SecretSize) },
		"another land":   func(m *realm.MsgTrip) { m.Start++ },
	} {
		bad := *trip
		change(&bad)
		require.NotZero(t, w.send(player, &bad).Code, what)
	}
	stolen := *trip
	stolen.Player = account(rival).String()
	require.NotZero(t, w.send(rival, &stolen).Code, "a secret opens only its own wallet's place")

	had = w.balance(account(player))
	w.must(player, trip)
	require.Len(t, w.lands(), 1)
	require.Len(t, w.animals(), 1)
	require.Equal(t, int64(21*10_000+sendFee), had-w.balance(account(player)), "20 groše for the first camp and one for the animal")
	require.True(t, w.settingOut(player).Used)
	trip.Number = 2
	require.NotZero(t, w.send(player, trip).Code, "one trip begins there")

	// A day later chance sets the wallet down again, and the next camp costs twice as much.
	w.block(25*time.Hour, nil)
	require.NotZero(t, w.send(player, &realm.MsgSetOut{Player: me, Seal: realm.Seal(secret)}).Code, "a new place takes a new secret")
	w.must(player, &realm.MsgSetOut{Player: me, Seal: realm.Seal([]byte("another"))})
	require.False(t, w.settingOut(player).Used)
}
