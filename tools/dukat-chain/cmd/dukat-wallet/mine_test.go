package main

import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"cosmossdk.io/math"
)

func TestTheMinerTakesOwnWorldsFirst(t *testing.T) {
	all := []claim{
		{id: "quiet", owner: "me", fee: math.NewInt(0)},
		{id: "poor", owner: "you", fee: math.NewInt(leastFee - 1), asked: true},
		{id: "good", owner: "you", fee: math.NewInt(leastFee), asked: true},
		{id: "best", owner: "you", fee: math.NewInt(9 * leastFee), asked: true},
		{id: "mine", owner: "me", fee: math.NewInt(1), asked: true},
	}
	require.Equal(t, "mine", choose(all, []string{"me"}, true, "good").id)
	require.Equal(t, "mine", choose(all, []string{"me"}, false, "").id)
	require.Equal(t, "best", choose(all, nil, true, "").id)
	require.Equal(t, "good", choose(all, nil, true, "good").id, "it stays with what it began")
	require.Equal(t, "best", choose(all, nil, true, "poor").id)
	require.Nil(t, choose(all, nil, false, "good"))
	require.Nil(t, choose(all[:2], []string{"me"}, true, ""))
}

func TestOnlyADrainingComputerIsOnBattery(t *testing.T) {
	dir := t.TempDir()
	put := func(name, what, text string) {
		require.NoError(t, os.MkdirAll(filepath.Join(dir, name), 0o700))
		require.NoError(t, os.WriteFile(filepath.Join(dir, name, what), []byte(text+"\n"), 0o600))
	}
	require.False(t, drains(dir))
	put("mouse", "type", "Battery")
	put("mouse", "scope", "Device")
	put("mouse", "status", "Discharging")
	put("BAT0", "type", "Battery")
	put("BAT0", "status", "Charging")
	require.False(t, drains(dir))
	put("BAT0", "status", "Discharging")
	require.True(t, drains(dir))
}

func TestTheMiningWalletIsApartAndGivesBackOnlyToItsOwner(t *testing.T) {
	dir := t.TempDir()
	mine := someone().String()
	require.NoError(t, writeAddresses(dir, map[string]string{"first": mine}))
	a := openApp(t, dir)
	is := a.done("mining", nil)
	require.Equal(t, false, is["on"])
	require.Nil(t, is["address"], "nothing is made before somebody wants it")
	a.refused("which of your wallets", "mining_set", object{"mining": object{"on": true}})
	a.refused("your own wallets", "mining_set", object{"mining": object{"on": true, "home": someone().String()}})
	require.NoDirExists(t, filepath.Join(dir, "mining"))

	is = a.done("mining_set", object{"mining": object{"on": true, "home": mine}})
	require.Equal(t, true, is["on"])
	require.Equal(t, false, is["half"])
	require.Equal(t, true, is["others"])
	at := is["address"]
	require.NotEmpty(t, at)
	require.NotEqual(t, mine, at)
	wallets, err := readAddresses(dir)
	require.NoError(t, err)
	require.Len(t, wallets, 1, "it is none of the owner's wallets")

	is = a.done("mining_set", object{"mining": object{"half": true}})
	require.Equal(t, at, is["address"])
	require.Equal(t, true, is["on"], "what is not said stays")
	require.Eventually(t, func() bool { s := a.done("mining", nil)["state"]; return s == "trouble" || s == "battery" }, 40*time.Second, 100*time.Millisecond, "no node runs here")
	is = a.done("mining_set", object{"mining": object{"on": false}})
	require.Equal(t, "off", is["state"])
	a.refused("", "mining_empty", nil)

	// The next start of the app knows all of it.
	d := newDigger(dir, "tcp://127.0.0.1:1", func() bool { return false })
	require.Equal(t, digging{Half: true, Others: true, Home: mine}, d.read())
	info, err := os.Stat(d.dir)
	require.NoError(t, err)
	require.Zero(t, info.Mode().Perm()&0o077, "for nobody else on this computer")
}
