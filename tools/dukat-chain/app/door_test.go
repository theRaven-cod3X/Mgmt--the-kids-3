package app

import (
	"encoding/hex"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// TestADoorIsNamedOnlyForAJobThatNeedsIt keeps the address of a home off the chain.
func TestADoorIsNamedOnlyForAJobThatNeedsIt(t *testing.T) {
	c := newChain(t, 2, nil)
	a, b := c.operators[0], c.operators[1]
	node := hex.EncodeToString(account(a))
	say := func(door string, jobs ...string) string {
		msg := offer(a, "", jobs...)
		msg.Door = door
		return c.send(a, msg).Log
	}
	for _, door := range []string{"100.64.0.7:26656", "[fd7a:115c:a1e0::7]:26656", "127.0.0.1:26656"} {
		require.Empty(t, say(node+"@"+door, "gate", "answer"), door)
		require.Equal(t, node+"@"+door, c.workers()[operator(a)].Door)
	}
	for _, door := range []string{"203.0.113.7:26656", "192.168.1.7:26656", "[2001:db8::7]:26656"} {
		require.Contains(t, say(node+"@"+door, "gate"), "has to be an address in your Tailscale network", door)
	}
	for _, door := range []string{"", node, "@100.64.0.7:26656", "ABCD@100.64.0.7:26656", node[2:] + "@100.64.0.7:26656", node + "@home:26656", node + "@100.64.0.7:80",
		node + "@100.64.0.7:026656", node + "@[fd7a:115c:a1e0::7%lo]:26656", node + "@[::ffff:100.64.0.7]:26656"} {
		require.NotEmpty(t, say(door, "gate"), door)
	}
	require.Contains(t, say(node+"@100.64.0.7:26656", "answer"), "none of these jobs has a door")

	// Nobody else is paid for this node, as long as it stands there.
	copied := offer(b, "", "gate")
	copied.Door = node + "@100.64.0.8:26656"
	require.Contains(t, c.send(b, copied).Log, "another validator names this node")
	require.Empty(t, say("", "answer"))
	require.Empty(t, c.workers()[operator(a)].Door, "the address goes with the job")
	require.Zero(t, c.send(b, copied).Code)
	require.True(t, dukat.HasDoor("post"))
	require.False(t, dukat.HasDoor("answer"))
}
