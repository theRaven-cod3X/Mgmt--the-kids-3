package main

import (
	"errors"
	"fmt"
	"net/netip"
	"path/filepath"
	"strings"

	cmtcfg "github.com/cometbft/cometbft/config"
	"github.com/cometbft/cometbft/p2p"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/app"
)

// reachable reads an address the others can call. A name would let whoever runs the DNS move a validator.
func reachable(address string) (netip.AddrPort, error) {
	at, err := netip.ParseAddrPort(address)
	if err != nil || at.Port() == 0 || at.Addr().IsUnspecified() || at.Addr().IsLoopback() || at.Addr().Zone() != "" {
		return at, fmt.Errorf("%q is not an address the other validators can call, such as 203.0.113.7:26656", address)
	}
	return at, nil
}

// meet opens this node to the validators on the cards. There is no peer exchange and no seat for a stranger, so
// a node that is on no card is turned away after it has shown its ID.
func meet(cfg *cmtcfg.Config, cards []app.Identity) error {
	with := 0
	for _, c := range cards {
		if c.Address != "" {
			with++
		}
	}
	if with == 0 {
		return nil // everything on this machine, as before
	}
	if with != len(cards) {
		return errors.New("either every card has an address or none has")
	}
	key, err := p2p.LoadNodeKey(cfg.NodeKeyFile())
	if err != nil {
		return errors.New("make this node's own card first: workshop identity")
	}
	own, seen := netip.AddrPort{}, map[string]bool{}
	var peers, ids []string
	for _, c := range cards {
		at, err := reachable(c.Address)
		if err != nil {
			return err
		}
		if seen[at.String()] || seen[c.Node] {
			return errors.New("every validator needs its own machine: two cards share an address or a node")
		}
		seen[at.String()], seen[c.Node] = true, true
		if c.Node == string(key.ID()) {
			own = at
			continue
		}
		if _, err := p2p.NewNetAddressString(p2p.IDAddressString(p2p.ID(c.Node), at.String())); err != nil {
			return fmt.Errorf("the card of %q has no valid node", c.Name)
		}
		peers, ids = append(peers, c.Node+"@"+at.String()), append(ids, c.Node)
	}
	if !own.IsValid() {
		return errors.New("this node's own card is not among them")
	}
	every := netip.IPv4Unspecified()
	if own.Addr().Is6() {
		every = netip.IPv6Unspecified()
	}
	cfg.P2P.ListenAddress = "tcp://" + netip.AddrPortFrom(every, own.Port()).String()
	cfg.P2P.ExternalAddress = own.String()
	cfg.P2P.PersistentPeers = strings.Join(peers, ",")
	cfg.P2P.UnconditionalPeerIDs = strings.Join(ids, ",")
	cfg.P2P.MaxNumInboundPeers, cfg.P2P.MaxNumOutboundPeers = 0, 0
	cmtcfg.WriteConfigFile(filepath.Join(cfg.RootDir, "config", "config.toml"), cfg)
	return nil
}
