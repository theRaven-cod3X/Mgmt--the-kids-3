package dukat

import (
	"encoding/hex"
	"net/netip"
	"slices"
	"strings"

	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// The door of a validator's node: where the others knock to see whether it lets anybody in (reachedBy in proof.go).
// What stands on a chain stays there, and an address on the open internet tells where somebody lives. So only an address
// in a Tailscale network is taken, which leads nowhere for everybody else, or one on the same computer for a practice.

var private = []netip.Prefix{netip.MustParsePrefix("100.64.0.0/10"), netip.MustParsePrefix("fd7a:115c:a1e0::/48"), netip.MustParsePrefix("127.0.0.0/8")}

// Door is a node's ID, the first 20 bytes of its key's hash in hexadecimal, and its address.
type Door struct {
	Node string
	At   netip.AddrPort
}

func (d Door) String() string { return d.Node + "@" + d.At.String() }

// ReadDoor reads "ID@ADDRESS:PORT". There is one way to write each door.
func ReadDoor(text string) (Door, error) {
	node, address, _ := strings.Cut(text, "@")
	at, err := netip.ParseAddrPort(address)
	id, bad := hex.DecodeString(node)
	d := Door{Node: node, At: at}
	if err != nil || bad != nil || len(id) != 20 || at.Port() < 1024 || d.String() != text || strings.ToLower(node) != node {
		return Door{}, sdkerrors.ErrInvalidRequest.Wrap("a door is a node's ID and its address, as in ID@100.64.0.7:26656")
	}
	if !slices.ContainsFunc(private, func(p netip.Prefix) bool { return p.Contains(at.Addr()) }) {
		return Door{}, sdkerrors.ErrInvalidRequest.Wrap("a door has to be an address in your Tailscale network. A public one would stay on the chain for good")
	}
	return d, nil
}

// HasDoor says whether a job is to let others in.
func HasDoor(job string) bool {
	j, ok := dailyNamed(job)
	return ok && j.door
}

// fits says whether an offer names a door exactly when one of its jobs needs it, and one that no other validator names.
func fits(all []Worker, operator string, jobs []string, door string) error {
	if !slices.ContainsFunc(jobs, HasDoor) {
		if door != "" {
			return sdkerrors.ErrInvalidRequest.Wrap("none of these jobs has a door, so do not tell where your node is")
		}
		return nil
	}
	d, err := ReadDoor(door)
	if err != nil {
		return err
	}
	for _, w := range all {
		if other, err := ReadDoor(w.Door); err == nil && w.Operator != operator && other.Node == d.Node {
			return sdkerrors.ErrInvalidRequest.Wrap("another validator names this node as its own")
		}
	}
	return nil
}
