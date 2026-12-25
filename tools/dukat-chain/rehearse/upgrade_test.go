package rehearse

import (
	"crypto/sha256"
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

	sdk "github.com/cosmos/cosmos-sdk/types"
)

// changed builds a dukatd from the program with some lines of app/ replaced: file, old text, new text.
func changed(t *testing.T, changes ...[3]string) string {
	t.Helper()
	dir := t.TempDir()
	texts, replace := map[string]string{}, map[string]string{}
	for i, c := range changes {
		source, err := filepath.Abs("../app/" + c[0])
		require.NoError(t, err)
		if texts[source] == "" {
			data, err := os.ReadFile(source)
			require.NoError(t, err)
			texts[source] = string(data)
		}
		require.Equal(t, 1, strings.Count(texts[source], c[1]), c[1])
		texts[source] = strings.Replace(texts[source], c[1], c[2], 1)
		if replace[source] == "" {
			replace[source] = filepath.Join(dir, fmt.Sprintf("%d.go", i))
		}
	}
	for source, to := range replace {
		require.NoError(t, os.WriteFile(to, []byte(texts[source]), 0o600))
	}
	overlay, err := json.Marshal(map[string]any{"Replace": replace})
	require.NoError(t, err)
	require.NoError(t, os.WriteFile(filepath.Join(dir, "overlay.json"), overlay, 0o600))
	out := filepath.Join(dir, "dukatd")
	said, err := exec.Command("go", "build", "-overlay", filepath.Join(dir, "overlay.json"), "-o", out, "../cmd/dukatd").CombinedOutput()
	require.NoError(t, err, string(said))
	return out
}

// newer are the changes that make the next version: it has a part with a store of its own, and writes into it when it begins.
func newer(name string) [][3]string {
	return [][3]string{
		{"versions.go", "\t{name: \"shared-jobs\"},\n}", `	{name: "shared-jobs"},
	{name: "` + name + `", stores: []string{"rehearsal"}, change: func(ctx context.Context, a *App) error {
			sdk.UnwrapSDKContext(ctx).KVStore(rehearsal).Set([]byte("began"), []byte("yes"))
			return nil
		}},
}

var rehearsal *storetypes.KVStoreKey`},
		{"versions.go", "package app\n", `package app

import (
	"context"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
)
`},
		{"app.go", "realm.StoreKey, upgradetypes.StoreKey,\n\t)...)", "realm.StoreKey, upgradetypes.StoreKey, \"rehearsal\",\n\t)...)\n\trehearsal = keys[\"rehearsal\"]"},
	}
}

// TestFourValidatorsTakeANewVersion runs a chain whose members have decided for a new program from its first block. The
// vote itself is in app/upgrades_test.go.
func TestFourValidatorsTakeANewVersion(t *testing.T) {
	next := changed(t, newer("second")...)
	data, err := os.ReadFile(next)
	require.NoError(t, err)
	const at = 14
	before := program
	t.Cleanup(func() { program = before })
	old := changed(t, [3]string{"app.go", "\treturn res, a.startAssembly(ctx, state)\n", fmt.Sprintf(`	if err := a.Upgrade.ScheduleUpgrade(ctx, upgradetypes.Plan{Name: "second", Info: "%x", Height: %d}); err != nil {
		return nil, err
	}
	return res, a.startAssembly(ctx, state)
`, sha256.Sum256(data), at)})

	program = old
	nodes := network(t, 4)
	for _, v := range nodes {
		v.start()
	}
	nodes[0].reach(4)
	id := sendWorld(t, nodes[0])
	for _, v := range nodes {
		v.reach(at - 1)
	}
	time.Sleep(3 * time.Second)
	mine := sdk.AccAddress(nodes[0].operator.PubKey().Address()).String()
	was := map[string]string{}
	for _, v := range nodes {
		require.EqualValues(t, at, v.height(), "every node has this block, and none carries it out")
		log, err := os.ReadFile(filepath.Join(v.home, "log"))
		require.NoError(t, err)
		require.Contains(t, string(log), "UPGRADE \\\"second\\\" NEEDED")
		note, err := os.ReadFile(filepath.Join(v.home, "data", "upgrade-info.json"))
		require.NoError(t, err)
		require.Contains(t, string(note), fmt.Sprintf("%x", sha256.Sum256(data)))
	}
	ask := map[string][]string{
		"coins":  {"query", "bank", "balances", mine, "--output", "json"},
		"supply": {"query", "bank", "total", "--output", "json"},
		"world":  {"query", "dukat", "world", id, "--output", "json"},
	}
	for name, question := range ask {
		was[name] = nodes[0].run(question...)
	}

	// Two of four is not enough. With the third the chain goes on, and the last one catches up.
	for i, v := range nodes {
		v.stop(syscall.SIGTERM)
		if i == 0 { // the old program stays where it stopped, however often it is started
			v.start()
			_ = assertWithin(5*time.Second, func() bool { return v.process.ProcessState != nil })
			v.stop(syscall.SIGKILL)
		}
	}
	program = next
	nodes[0].start()
	nodes[1].start()
	time.Sleep(5 * time.Second)
	require.EqualValues(t, at, max(nodes[0].height(), nodes[1].height()))
	nodes[2].start()
	nodes[2].reach(at + 3)
	nodes[3].start()
	nodes[3].reach(at + 3)
	require.Equal(t, nodes[0].appHash(at+2), nodes[3].appHash(at+2))
	require.Contains(t, nodes[0].run("query", "upgrade", "applied", "second", "--output", "json"), fmt.Sprint(at))
	for name, question := range ask {
		if name == "supply" { // the fees of the world were burned before, and validators' pay comes from the reserve
			require.Equal(t, was[name], nodes[0].run(question...), name)
			continue
		}
		require.Equal(t, was[name], nodes[3].run(question...), name)
	}

	// It is an ordinary chain again: it survives a restart, takes transactions, and no longer opens for the old program.
	nodes[3].stop(syscall.SIGKILL)
	nodes[3].start()
	nodes[3].reach(at + 6)
	nodes[3].stop(syscall.SIGTERM)
	program = old
	nodes[3].start()
	time.Sleep(4 * time.Second)
	log, err := os.ReadFile(filepath.Join(nodes[3].home, "log"))
	require.NoError(t, err)
	require.Contains(t, string(log), "upgrade handler is missing for second")
}
