package rehearse

import (
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
)

// Every node gets a network of its own, with its own address and ports, joined by a cable that the test can
// cut. That is as near to separate machines as one computer comes. It needs root and Linux's ip command:
//
//	sudo env "PATH=$PATH" "HOME=$HOME" DUKAT_MACHINES=1 go test -run Machines ./rehearse
//
// Nothing here touches the computer's own network.

func ip(t *testing.T, args ...string) {
	t.Helper()
	out, err := exec.Command("ip", args...).CombinedOutput()
	require.NoError(t, err, "ip %s: %s", strings.Join(args, " "), out)
}

type machine struct {
	*node
	name, hub string
	address   string
}

func machines(t *testing.T, n int) []*machine {
	hub := fmt.Sprintf("dukat%d", os.Getpid())
	space := func(name string) {
		ip(t, "netns", "add", name)
		t.Cleanup(func() { _ = exec.Command("ip", "netns", "del", name).Run() })
		ip(t, "-n", name, "link", "set", "lo", "up")
	}
	space(hub)
	ip(t, "-n", hub, "link", "add", "switch", "type", "bridge")
	ip(t, "-n", hub, "link", "set", "switch", "up")
	var all []*machine
	for i := range n {
		m := &machine{name: fmt.Sprintf("%s-%d", hub, i), hub: hub, address: fmt.Sprintf("10.77.0.%d", i+1)}
		space(m.name)
		ip(t, "-n", hub, "link", "add", m.cable(), "type", "veth", "peer", "name", "eth0", "netns", m.name)
		ip(t, "-n", hub, "link", "set", m.cable(), "master", "switch")
		ip(t, "-n", hub, "link", "set", m.cable(), "up")
		ip(t, "-n", m.name, "addr", "add", m.address+"/24", "dev", "eth0")
		ip(t, "-n", m.name, "link", "set", "eth0", "up")
		// The settings are the program's own. Only the blocks come faster.
		m.node = &node{t: t, home: filepath.Join(t.TempDir(), "home"), operator: secp256k1.GenPrivKey(),
			prefix: []string{"ip", "netns", "exec", m.name}, extra: []string{"DUKATD_CONSENSUS_TIMEOUT_COMMIT=300ms"}}
		all = append(all, m)
	}
	return all
}

func (m *machine) cable() string { return "to-" + m.address[strings.LastIndex(m.address, ".")+1:] }

func (m *machine) line(state string) { ip(m.t, "-n", m.hub, "link", "set", m.cable(), state) }

func (m *machine) makeCard() string {
	out, err := m.command("workshop", "identity", "node "+m.cable(), sdk.AccAddress(m.operator.PubKey().Address()).String(),
		"--address", m.address+":26656").Output()
	require.NoError(m.t, err)
	require.NoError(m.t, json.Unmarshal(out, &m.card))
	path := m.home + ".card.json"
	require.NoError(m.t, os.WriteFile(path, out, 0o600))
	return path
}

func (m *machine) knows() (ids []string) {
	out, err := exec.Command("ip", "netns", "exec", m.name, "curl", "-sS", "--noproxy", "*", "http://127.0.0.1:26657/net_info").Output()
	require.NoError(m.t, err)
	var info struct {
		Result struct {
			Peers []struct {
				Node struct{ ID string } `json:"node_info"`
			}
		}
	}
	require.NoError(m.t, json.Unmarshal(out, &info), string(out))
	for _, p := range info.Result.Peers {
		ids = append(ids, p.Node.ID)
	}
	return ids
}

func TestFourMachines(t *testing.T) {
	if os.Getenv("DUKAT_MACHINES") == "" {
		t.Skip("set DUKAT_MACHINES=1 and run as root")
	}
	all := machines(t, 5)
	four, stranger := all[:4], all[4]
	var cards []string
	for _, m := range four {
		cards = append(cards, m.makeCard())
	}
	when := time.Now().UTC().Format("2006-01-02T15:04:00Z")
	genesis := func(m *machine, cards ...string) string {
		return m.run(append([]string{"workshop", "genesis", "--chain-id", chainID, "--time", when, "--ready-world"}, cards...)...)
	}
	sum := genesis(four[0], cards...)
	for _, m := range four[1:] {
		require.Equal(t, sum, genesis(m, cards...), "every validator writes the same genesis")
	}
	for _, m := range four {
		m.start()
	}
	for _, m := range four {
		m.reach(4)
		require.Len(t, m.knows(), 3)
		require.ElementsMatch(t, []string{"127.0.0.1:26657", "*:26656"}, m.listening(), "one door to the others, one for this machine only")
	}

	// A stranger has the genesis and knows where everybody is. Nobody lets it in.
	stranger.makeCard()
	data, err := os.ReadFile(filepath.Join(four[0].home, "config", "genesis.json"))
	require.NoError(t, err)
	require.NoError(t, os.WriteFile(filepath.Join(stranger.home, "config", "genesis.json"), data, 0o600))
	var peers []string
	for _, m := range four {
		peers = append(peers, m.card.Node+"@"+m.address+":26656")
	}
	stranger.extra = append(stranger.extra, "DUKATD_P2P_PERSISTENT_PEERS="+strings.Join(peers, ","))
	stranger.start()
	time.Sleep(12 * time.Second)
	require.Zero(t, stranger.height(), "a stranger got the chain's blocks")
	for _, m := range four {
		require.NotContains(t, m.knows(), stranger.card.Node)
	}
	stranger.stop(syscall.SIGKILL)

	// One line is cut. The machine behind it runs on, alone, and makes no block. The others go on.
	four[3].line("down")
	four[0].reach(four[0].height() + 6)
	four[3].waits("a validator on its own made a block")

	// A second line is cut. Now nobody has enough.
	four[2].line("down")
	four[0].waits("two of four validators made a block")

	// Both lines come back, and all four agree again.
	at := four[0].height()
	four[2].line("up")
	four[3].line("up")
	for _, m := range four {
		require.True(t, assertWithin(90*time.Second, func() bool { return m.height() >= at+5 }), "%s is still at %d", m.card.Name, m.height())
	}
	for _, m := range four[1:] {
		require.Equal(t, four[0].appHash(at+4), m.appHash(at+4))
	}
}
