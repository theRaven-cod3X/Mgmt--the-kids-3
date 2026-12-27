package main

import (
	"context"
	"errors"
	"net"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/cometbft/cometbft/crypto/ed25519"
	"github.com/cometbft/cometbft/p2p"
	"github.com/cometbft/cometbft/p2p/conn"
	coretypes "github.com/cometbft/cometbft/rpc/core/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// The job "gate": a validator's node stands open for the other computers. Whether it does, the others find out. Each
// one knocks at its door before it reports the day (../../dukat/door.go).

// ownDoor is where this computer's node can be reached, as the node says itself.
func (c *chain) ownDoor(ctx context.Context) (string, error) {
	is, err := c.Client.Status(ctx)
	if err != nil {
		return "", plain(err)
	}
	door := string(is.NodeInfo.ID()) + "@" + strings.TrimPrefix(is.NodeInfo.ListenAddr, "tcp://")
	d, err := dukat.ReadDoor(door)
	// A node that was never opened listens on this computer only. That is enough where all the others run on it too.
	if err != nil || d.At.Addr().IsLoopback() && !c.allHere(ctx) {
		return "", errors.New("your node is not open to others yet. Open it in your Tailscale network first")
	}
	return door, nil
}

// reached lists the validators whose job today is to let others in, and who did.
func (p *program) reached(ctx context.Context, own string, all []dukat.Worker) []string {
	var peers []string
	if c, err := dial(ctx, p.node); err == nil {
		for _, p := range c.peers(ctx) {
			peers = append(peers, string(p.NodeInfo.ID()))
		}
	}
	did := make([]bool, len(all))
	var knocking sync.WaitGroup
	for i, w := range all {
		door, err := dukat.ReadDoor(w.Door)
		if err != nil || w.Operator == own || !dukat.HasDoor(w.Duty) {
			continue
		}
		// This computer's node already checked the key of everybody it is connected to.
		if did[i] = slices.Contains(peers, door.Node); !did[i] {
			knocking.Go(func() { did[i] = knock(ctx, door) == nil })
		}
	}
	knocking.Wait()
	var names []string
	for i, w := range all {
		if did[i] {
			names = append(names, w.Operator)
		}
	}
	return names
}

// peers are the nodes to which this computer's node is connected. A node that does not tell has none.
func (c *chain) peers(ctx context.Context) []coretypes.Peer {
	node, ok := c.Client.(interface {
		NetInfo(context.Context) (*coretypes.ResultNetInfo, error)
	})
	if !ok {
		return nil
	}
	is, err := node.NetInfo(ctx)
	if err != nil {
		return nil
	}
	return is.Peers
}

// allHere says whether every node this one is connected to runs on this computer, and there is one.
func (c *chain) allHere(ctx context.Context) bool {
	all := c.peers(ctx)
	return len(all) > 0 && !slices.ContainsFunc(all, func(p coretypes.Peer) bool { return !net.ParseIP(p.RemoteIP).IsLoopback() })
}

// knock begins a connection as a node does, up to where the other side has proved with its key that it is the node of
// that ID. It says nothing more and goes. The key on this side is made up for this one knock.
func knock(ctx context.Context, door dukat.Door) error {
	ctx, stop := context.WithTimeout(ctx, 10*time.Second)
	defer stop()
	line, err := (&net.Dialer{}).DialContext(ctx, "tcp", door.At.String())
	if err != nil {
		return err
	}
	defer line.Close()
	until, _ := ctx.Deadline()
	if err := line.SetDeadline(until); err != nil {
		return err
	}
	safe, err := conn.MakeSecretConnection(line, ed25519.GenPrivKey())
	if err != nil {
		return err
	}
	if string(p2p.PubKeyToID(safe.RemotePubKey())) != door.Node {
		return errors.New("another node answers at this door")
	}
	return nil
}
