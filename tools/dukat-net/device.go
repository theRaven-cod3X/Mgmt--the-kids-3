package main

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"tailscale.com/ipn"
	"tailscale.com/ipn/ipnstate"
	"tailscale.com/tsnet"
	"tailscale.com/types/logger"
)

const (
	guestTag = "tag:dukat-guest"
	nodeTag  = "tag:dukat-node"
	// The only port that a guest may reach.
	port = 8121
	// How long a way through the network may take to come up.
	patience = 90 * time.Second
)

// device is this app's own place in the network. The rest of the computer is not in it: nothing else here can be
// reached through it, and nothing else here uses it.
func device(dir, name, control string) *tsnet.Server {
	return &tsnet.Server{Dir: dir, Hostname: name, ControlURL: control, Logf: logger.Discard, UserLogf: logger.Discard}
}

// up waits until the device is in the network, or says why it is not.
func up(ctx context.Context, s *tsnet.Server) (*ipnstate.Status, error) {
	ctx, stop := context.WithTimeout(ctx, patience)
	defer stop()
	lc, err := s.LocalClient()
	if err != nil {
		return nil, err
	}
	watch, err := lc.WatchIPNBus(ctx, ipn.NotifyInitialState)
	if err != nil {
		return nil, err
	}
	defer watch.Close()
	last := ""
	for {
		n, err := watch.Next()
		if err != nil {
			if last != "" {
				return nil, errors.New(last)
			}
			return nil, errors.New("the private network does not answer. Is this device connected to the internet?")
		}
		if n.ErrMessage != nil {
			said := strings.ToLower(*n.ErrMessage)
			switch {
			case strings.Contains(said, "key") && (strings.Contains(said, "invalid") || strings.Contains(said, "not valid") || strings.Contains(said, "expired") || strings.Contains(said, "not found") || strings.Contains(said, "used")):
				return nil, errKey
			case strings.Contains(said, "tag"):
				return nil, errors.New("the network does not know the tags of this app. Look at its rules again")
			}
			// Said in the network's own words, and never with a key in them.
			return nil, fmt.Errorf("the private network refused this device: %s", hide(*n.ErrMessage))
		}
		if n.State == nil {
			continue
		}
		switch *n.State {
		case ipn.Running:
			return lc.Status(ctx)
		case ipn.NeedsLogin:
			last = errKey.Error()
		case ipn.NeedsMachineAuth:
			last = "this device waits to be approved in the network's settings"
		case ipn.Starting:
			last = ""
		}
	}
}

var errKey = errors.New("this invitation was used already, or it is too old. Ask for a new one")

func hide(text string) string {
	words := strings.Fields(text)
	for i, w := range words {
		if strings.Contains(w, "tskey-") {
			words[i] = "(a key)"
		}
	}
	return strings.Join(words, " ")
}
