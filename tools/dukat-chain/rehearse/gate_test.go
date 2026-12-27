package rehearse

import (
	"bytes"
	"encoding/json"
	"net"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/cometbft/cometbft/crypto/ed25519"
	"github.com/cometbft/cometbft/p2p"
	"github.com/cometbft/cometbft/p2p/conn"
	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"
)

// TestAComputerLetsTheOthersIn gives three real nodes short days. One stands open, and the other two find that out. They
// also go on the made-up trip of the day through the first planet, and come to the same end.
func TestAComputerLetsTheOthersIn(t *testing.T) {
	const day = 60
	before := program
	t.Cleanup(func() { program, quickly = before, nil })
	program = times(t, 16_384, 1000, 1000, 40, "10_000", [3]string{"../dukat/register.go", "const Day = 86_400\n", "const Day = 60\n"})
	quickly = []string{"-overlay", filepath.Join(filepath.Dir(program), "overlay.json")} // the wallet has the same short days
	nodes := network(t, 3)
	for _, v := range nodes {
		v.start()
	}
	nodes[0].reach(2)
	wallet := openWallet(t, nodes[0])
	operator := func(v *node) string { return sdk.ValAddress(v.operator.PubKey().Address()).String() }
	for i, jobs := range [][]string{{"gate"}, {"worlds"}, {"watch", "worlds"}} {
		v, home := nodes[i], filepath.Join(t.TempDir(), "wallet")
		helper, err := exec.Command(wallet, "helper", operator(v), "--home", home).Output()
		require.NoError(t, err)
		require.Empty(t, signAndSend(t, v.operator, answers{"do": "offer_jobs", "jobs": jobs, "to": string(bytes.TrimSpace(helper))}))
		said := &bytes.Buffer{}
		work := exec.Command(wallet, "work", "--node", "http://"+v.rpc, "--home", home)
		work.Stdout, work.Stderr = said, said
		require.NoError(t, work.Start())
		t.Cleanup(func() {
			_ = work.Process.Signal(syscall.SIGTERM)
			_ = work.Wait()
			t.Logf("computer %d said:\n%s", i, said)
		})
	}
	type worker struct {
		Operator, Duty, Door string
		Reached              []string
	}
	open, answer := "", ""
	require.True(t, assertWithin(6*day*time.Second, func() bool {
		time.Sleep(2 * time.Second)
		var got struct {
			Workers []worker
			Agreed  []struct {
				Job, Answer string
				Same        int
			}
		}
		require.NoError(t, json.Unmarshal([]byte(nodes[0].run("query", "dukat", "jobs", "--output", "json")), &got))
		found := 0
		for _, w := range got.Workers {
			if w.Operator == operator(nodes[0]) {
				open = w.Door
			} else if len(w.Reached) == 1 && w.Reached[0] == operator(nodes[0]) {
				found++
			}
		}
		for _, a := range got.Agreed {
			if a.Job == "worlds" && a.Same == 2 {
				answer = a.Answer
			}
		}
		return found == 2 && answer != ""
	}), "both reach the open node, and agree on the trip")
	require.Len(t, answer, 64, "there is a land to walk on")
	t.Log(open, answer)

	// They are connected to that node anyway. Somebody new, from another address, can knock as well.
	id, at, _ := strings.Cut(open, "@")
	line, err := (&net.Dialer{Timeout: 5 * time.Second, LocalAddr: &net.TCPAddr{IP: net.IPv4(127, 0, 0, 2)}}).Dial("tcp", at)
	require.NoError(t, err)
	defer line.Close()
	require.NoError(t, line.SetDeadline(time.Now().Add(10*time.Second)))
	safe, err := conn.MakeSecretConnection(line, ed25519.GenPrivKey())
	require.NoError(t, err)
	require.Equal(t, id, string(p2p.PubKeyToID(safe.RemotePubKey())))
}
