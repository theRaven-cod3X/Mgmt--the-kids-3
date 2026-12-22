package rehearse

import (
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

// device is a signing device: a home of its own with the key, and no chain in it.
type device struct {
	t       *testing.T
	home    string
	public  string // the file with its public half
	node    string // whom it calls
	process *exec.Cmd
}

func newDevice(t *testing.T, home string) *device {
	d := &device{t: t, home: home, public: home + ".json"}
	out, err := exec.Command(program, "signer", "init", "--home", home).Output()
	require.NoError(t, err)
	require.NoError(t, os.WriteFile(d.public, out, 0o600))
	return d
}

func (d *device) command(node, chain string) *exec.Cmd {
	return exec.Command(program, "signer", "run", "--home", d.home, "--validator", node, "--chain-id", chain)
}

func (d *device) start() {
	d.process = d.command(d.node, chainID)
	logs, err := os.OpenFile(filepath.Join(d.home, "log"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	require.NoError(d.t, err)
	d.process.Stdout, d.process.Stderr = logs, logs
	require.NoError(d.t, d.process.Start())
	d.t.Cleanup(d.stop)
}

func (d *device) stop() {
	if d.process != nil {
		_ = d.process.Process.Kill()
		_ = d.process.Wait()
		d.process = nil
	}
}

func (d *device) said() string {
	logs, _ := os.ReadFile(filepath.Join(d.home, "log"))
	return string(logs)
}

func (d *device) link() string {
	data, err := os.ReadFile(d.public)
	require.NoError(d.t, err)
	var public struct{ Link string }
	require.NoError(d.t, json.Unmarshal(data, &public))
	return public.Link
}

// waits proves that no block is made.
func (v *node) waits(why string) {
	v.t.Helper()
	time.Sleep(3 * time.Second)
	at := v.height()
	time.Sleep(5 * time.Second)
	require.Equal(v.t, at, v.height(), why)
}

func (v *node) sync() (latest, earliest int64, hash string) {
	out := v.run("status")
	var s struct {
		Sync struct {
			Latest   string `json:"latest_block_height"`
			Earliest string `json:"earliest_block_height"`
			Hash     string `json:"latest_block_hash"`
		} `json:"sync_info"`
	}
	require.NoError(v.t, json.Unmarshal([]byte(out), &s), out)
	latest, _ = strconv.ParseInt(s.Sync.Latest, 10, 64)
	earliest, _ = strconv.ParseInt(s.Sync.Earliest, 10, 64)
	return latest, earliest, s.Sync.Hash
}

// One validator of four keeps its key on a device. Then its server is lost, and a new one takes its place.
func TestSigningDeviceAndLostServer(t *testing.T) {
	nodes := network(t, 4, 3)
	for _, v := range nodes {
		// With blocks this fast the usual two snapshots are gone within seconds, so a slow computer would ask for one
		// that is no longer there. 0 keeps them all.
		v.extra = []string{"DUKATD_STATE_SYNC_SNAPSHOT_INTERVAL=5", "DUKATD_STATE_SYNC_SNAPSHOT_KEEP_RECENT=0"}
	}
	last, d := nodes[3], nodes[3].device
	t.Cleanup(func() {
		if t.Failed() {
			homes := []string{d.home}
			for _, v := range nodes {
				homes = append(homes, v.home)
			}
			for _, home := range homes {
				logs, _ := os.ReadFile(filepath.Join(home, "log"))
				t.Logf("%s\n%s", home, logs[max(0, len(logs)-6000):])
			}
		}
	})
	d.start()
	for _, v := range nodes {
		v.start()
	}
	nodes[0].reach(3)

	// Three of four have to sign, so without node 2 every block needs the device.
	nodes[2].stop(syscall.SIGTERM)
	nodes[0].reach(nodes[0].height() + 4)
	d.stop()
	stranger := newDevice(t, filepath.Join(t.TempDir(), "stranger"))
	_, address, _ := strings.Cut(d.node, "@")
	stranger.node = stranger.link() + "@" + address
	stranger.start()
	require.True(t, assertWithin(20*time.Second, func() bool { return strings.Contains(stranger.said(), "not this validator's node") }),
		"a device speaks to its own node only: %s", stranger.said())
	stranger.stop()
	stranger.node = d.node
	stranger.start()
	nodes[0].waits("a block was made without the device, or with a stranger's")
	stranger.stop()
	d.start()
	nodes[0].reach(nodes[0].height() + 3)

	// The node restarts. The device calls it again by itself.
	last.stop(syscall.SIGTERM)
	last.start()
	nodes[0].reach(nodes[0].height() + 3)

	// A second signer in the same home is refused.
	out, err := d.command(d.node, chainID).CombinedOutput()
	require.Error(t, err)
	require.Contains(t, string(out), "a signer already runs in this home")

	// The key is nowhere on the server.
	signing := key(t, filepath.Join(d.home, "config", "priv_validator_key.json"))
	require.NoError(t, filepath.Walk(last.home, func(path string, info os.FileInfo, err error) error {
		if err == nil && info.Mode().IsRegular() && info.Size() < 1<<20 {
			data, _ := os.ReadFile(path)
			require.NotContains(t, string(data), signing, path)
		}
		return nil
	}))

	// The server burns down: every block and state is gone. A new one gets the settings, the genesis and the node's link key, takes a recent
	// snapshot from the others and checks it against a block hash that its operator got from them.
	nodes[2].start()
	nodes[0].reach(nodes[0].height() + 12)
	last.stop(syscall.SIGKILL)
	require.NoError(t, os.RemoveAll(filepath.Join(last.home, "data")))
	require.NoError(t, os.Mkdir(filepath.Join(last.home, "data"), 0o700))
	// The SDK writes this file into every home. This node never signs with it, and a new server has none.
	require.NoError(t, os.Remove(filepath.Join(last.home, "config", "priv_validator_key.json")))
	height, _, hash := nodes[0].sync()
	last.extra = append(last.extra, "DUKATD_STATESYNC_ENABLE=true", "DUKATD_STATESYNC_RPC_SERVERS=http://"+nodes[0].rpc+",http://"+nodes[1].rpc,
		"DUKATD_STATESYNC_TRUST_HEIGHT="+strconv.FormatInt(height, 10), "DUKATD_STATESYNC_TRUST_HASH="+hash, "DUKATD_STATESYNC_DISCOVERY_TIME=5s")
	nodes[0].reach(height + 8)
	last.start()
	// If node 1 is a block behind node 0 just then, CometBFT waits 30 seconds, gives this snapshot up and takes an older one.
	last.reachWithin(4*time.Minute, height+10)
	_, earliest, _ := last.sync()
	require.Greater(t, earliest, int64(1), "it started from a snapshot, not from the first block")

	// It is a validator again, with the same key.
	nodes[2].stop(syscall.SIGTERM)
	at := nodes[0].height()
	last.reach(at + 5)
	require.Equal(t, nodes[0].appHash(at+4), last.appHash(at+4))
}

func key(t *testing.T, path string) string {
	data, err := os.ReadFile(path)
	require.NoError(t, err)
	var k struct {
		Private struct{ Value string } `json:"priv_key"`
	}
	require.NoError(t, json.Unmarshal(data, &k))
	require.NotEmpty(t, k.Private.Value)
	return k.Private.Value
}
