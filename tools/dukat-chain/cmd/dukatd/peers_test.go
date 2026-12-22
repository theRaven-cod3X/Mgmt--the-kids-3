package main

import (
	"os"
	"path/filepath"
	"testing"

	cmtcfg "github.com/cometbft/cometbft/config"
	"github.com/cometbft/cometbft/p2p"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/app"
)

func TestOnlyTheCardsMeet(t *testing.T) {
	cfg := cmtcfg.DefaultConfig().SetRoot(t.TempDir())
	require.NoError(t, os.MkdirAll(filepath.Join(cfg.RootDir, "config"), 0o700))
	key, err := p2p.LoadOrGenNodeKey(cfg.NodeKeyFile())
	require.NoError(t, err)
	a := app.Identity{Name: "a", Node: string(key.ID()), Address: "203.0.113.7:26656"}
	b := app.Identity{Name: "b", Node: "81227b85df4a906193d52461f2396fc7304a7985", Address: "198.51.100.4:26656"}
	change := func(c app.Identity, f func(*app.Identity)) app.Identity { f(&c); return c }

	for why, cards := range map[string][]app.Identity{
		"none has":                 {a, change(b, func(c *app.Identity) { c.Address = "" })},
		"not an address":           {a, change(b, func(c *app.Identity) { c.Address = "example.org:26656" })},
		"share an address":         {a, change(b, func(c *app.Identity) { c.Address = a.Address })},
		"has no valid node":        {a, change(b, func(c *app.Identity) { c.Node = "x,y@1.2.3.4:1" })},
		"own card is not among":    {b},
		"\"127.0.0.1:1\" is not":   {a, change(b, func(c *app.Identity) { c.Address = "127.0.0.1:1" })},
		"\"0.0.0.0:26656\" is not": {a, change(b, func(c *app.Identity) { c.Address = "0.0.0.0:26656" })},
	} {
		require.ErrorContains(t, meet(cfg, cards), why)
	}
	require.Empty(t, cfg.P2P.PersistentPeers)

	require.NoError(t, meet(cfg, []app.Identity{a, b}))
	require.Equal(t, b.Node+"@"+b.Address, cfg.P2P.PersistentPeers)
	require.Equal(t, b.Node, cfg.P2P.UnconditionalPeerIDs)
	require.Equal(t, "tcp://0.0.0.0:26656", cfg.P2P.ListenAddress)
	require.Zero(t, cfg.P2P.MaxNumInboundPeers, "no seat for a stranger")
}
