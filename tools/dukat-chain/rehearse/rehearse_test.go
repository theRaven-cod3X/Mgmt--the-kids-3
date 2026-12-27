// Package rehearse runs the real dukatd program as separate processes on this computer: first the one
// validator of a workshop, then four. Everything listens on 127.0.0.1 only. Keys and data live in a
// temporary folder and are gone when the test ends.
package rehearse

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"math/rand"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"

	"cosmossdk.io/log/v2"
	dbm "github.com/cosmos/cosmos-db"
	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	simtestutil "github.com/cosmos/cosmos-sdk/testutil/sims"
	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/app"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

const chainID = "dukat-workshop-rehearsal"

var program string

func TestMain(m *testing.M) {
	app.SetPrefixes()
	dir, err := os.MkdirTemp("", "dukatd")
	if err != nil {
		panic(err)
	}
	// PROGRAM is a finished dukatd to rehearse, such as the one build.sh makes. It must have that name: the settings
	// below reach it through variables that start with the name.
	if program = os.Getenv("PROGRAM"); program == "" {
		program = filepath.Join(dir, "dukatd")
		if out, err := exec.Command("go", "build", "-o", program, "../cmd/dukatd").CombinedOutput(); err != nil {
			panic(string(out))
		}
	}
	code := m.Run()
	_ = os.RemoveAll(dir)
	os.Exit(code)
}

type node struct {
	t        *testing.T
	home     string
	card     app.Identity
	operator *secp256k1.PrivKey
	rpc, p2p string
	peers    string
	process  *exec.Cmd
	extra    []string // settings of one rehearsal
	prefix   []string // how to run on another machine (machines_test.go)
	device   *device
}

func freeAddress(t *testing.T) string {
	l, err := net.Listen("tcp", "127.0.0.1:0")
	require.NoError(t, err)
	defer l.Close()
	return l.Addr().String()
}

// network prepares n homes the way the guide does: a card from each, one genesis for all.
// Nodes named in signed keep their signing key on a device of its own.
func network(t *testing.T, n int, signed ...int) []*node {
	t.Helper()
	return begins(t, []string{"--ready-world"}, n, signed...)
}

// begins is a network whose first block is made with more options.
func begins(t *testing.T, options []string, n int, signed ...int) []*node {
	dir := t.TempDir()
	var nodes []*node
	var cards, peers []string
	for i := range n {
		v := &node{t: t, home: filepath.Join(dir, fmt.Sprintf("home-%d", i)), operator: secp256k1.GenPrivKey(), rpc: freeAddress(t), p2p: freeAddress(t)}
		setup := []string{"workshop", "identity", fmt.Sprintf("node-%d", i), sdk.AccAddress(v.operator.PubKey().Address()).String()}
		if slices.Contains(signed, i) {
			v.device = newDevice(t, filepath.Join(dir, fmt.Sprintf("device-%d", i)))
			setup = append(setup, "--signer", v.device.public, "--signer-listen", freeAddress(t))
		}
		var notes strings.Builder
		identity := v.command(setup...)
		identity.Stderr = &notes
		printed, err := identity.Output()
		out := string(printed)
		require.NoError(t, err, notes.String())
		require.NoError(t, json.Unmarshal(printed, &v.card), out)
		if v.device != nil {
			_, v.device.node, _ = strings.Cut(strings.TrimSpace(notes.String()), "--validator ")
		}
		card := filepath.Join(dir, fmt.Sprintf("card-%d.json", i))
		require.NoError(t, os.WriteFile(card, []byte(out), 0o600))
		nodes, cards, peers = append(nodes, v), append(cards, card), append(peers, v.card.Node+"@"+v.p2p)
	}
	var sum string
	for _, v := range nodes {
		v.peers = strings.Join(peers, ",")
		out := v.run(append([]string{"workshop", "genesis", "--chain-id", chainID, "--time", time.Now().UTC().Format("2006-01-02T15:00:00Z")}, append(options, cards...)...)...)
		require.Contains(t, out, "sha256 ")
		if sum == "" {
			sum = out
		}
		require.Equal(t, sum, out, "every validator writes the same genesis")
	}
	return nodes
}

func (v *node) command(args ...string) *exec.Cmd {
	args = append(args, "--home", v.home)
	if v.prefix != nil {
		cmd := exec.Command(v.prefix[0], append(append(slices.Clone(v.prefix[1:]), program), args...)...)
		cmd.Env = append(os.Environ(), v.extra...)
		return cmd
	}
	cmd := exec.Command(program, args...)
	cmd.Env = append(os.Environ(),
		"DUKATD_RPC_LADDR=tcp://"+v.rpc, "DUKATD_P2P_LADDR=tcp://"+v.p2p, "DUKATD_P2P_PERSISTENT_PEERS="+v.peers,
		"DUKATD_P2P_ADDR_BOOK_STRICT=false", "DUKATD_P2P_ALLOW_DUPLICATE_IP=true", "DUKATD_CONSENSUS_TIMEOUT_COMMIT=300ms",
		"DUKATD_NODE=tcp://"+v.rpc)
	cmd.Env = append(cmd.Env, v.extra...)
	return cmd
}

func (v *node) run(args ...string) string {
	v.t.Helper()
	// A library may warn on the side, as one does with a Go newer than it knows. Only an empty answer is looked for there.
	var out, aside bytes.Buffer
	c := v.command(args...)
	c.Stdout, c.Stderr = &out, &aside
	require.NoError(v.t, c.Run(), "%s%s", &out, &aside)
	if out.Len() == 0 {
		return aside.String()
	}
	return out.String()
}

func (v *node) start() {
	v.process = v.command("start")
	logs, err := os.OpenFile(filepath.Join(v.home, "log"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	require.NoError(v.t, err)
	v.process.Stdout, v.process.Stderr = logs, logs
	require.NoError(v.t, v.process.Start())
	v.t.Cleanup(func() { v.stop(syscall.SIGKILL) })
}

func (v *node) stop(how syscall.Signal) {
	if v.process == nil {
		return
	}
	_ = v.process.Process.Signal(how)
	_ = v.process.Wait()
	v.process = nil
}

func (v *node) height() int64 {
	out, err := v.command("status").Output()
	if err != nil {
		return 0
	}
	var s struct {
		Sync struct {
			Height string `json:"latest_block_height"`
		} `json:"sync_info"`
	}
	if json.Unmarshal(out, &s) != nil {
		return 0
	}
	h, _ := strconv.ParseInt(s.Sync.Height, 10, 64)
	return h
}

func (v *node) reach(height int64) {
	v.t.Helper()
	v.reachWithin(40*time.Second, height)
}

func (v *node) reachWithin(limit time.Duration, height int64) {
	v.t.Helper()
	ok := assertWithin(limit, func() bool { return v.height() >= height })
	if !ok {
		logs, _ := os.ReadFile(filepath.Join(v.home, "log"))
		v.t.Fatalf("%s stayed at height %d, wanted %d\n%s", v.card.Name, v.height(), height, logs[max(0, len(logs)-6000):])
	}
}

func assertWithin(limit time.Duration, done func() bool) bool {
	for end := time.Now().Add(limit); time.Now().Before(end); time.Sleep(200 * time.Millisecond) {
		if done() {
			return true
		}
	}
	return false
}

func (v *node) appHash(height int64) string {
	v.t.Helper()
	b := v.block(height)
	require.NotEmpty(v.t, b.Header.AppHash)
	return b.Header.AppHash
}

func (v *node) blockTime(height int64) time.Time { return v.block(height).Header.Time }

type block struct {
	Header struct {
		AppHash string    `json:"app_hash"`
		Time    time.Time `json:"time"`
	} `json:"header"`
}

func (v *node) block(height int64) (b block) {
	v.t.Helper()
	out := v.run("query", "block", "--type=height", strconv.FormatInt(height, 10), "--output", "json")
	if i := strings.Index(out, "{"); i > 0 {
		out = out[i:]
	}
	require.NoError(v.t, json.Unmarshal([]byte(out), &b), out)
	return b
}

func TestOneValidator(t *testing.T) {
	v := network(t, 1)[0]
	v.start()
	v.reach(5)
	require.Contains(t, v.run("query", "dukat", "licences"), sdk.ValAddress(v.operator.PubKey().Address()).String())

	require.ElementsMatch(t, []string{v.rpc, v.p2p}, v.listening(), "two doors, both on this machine only")

	v.stop(syscall.SIGTERM) // what systemd sends
	before := v.lastSigned()
	v.start()
	v.reach(before + 3)

	v.stop(syscall.SIGKILL) // what a power cut looks like
	before = v.lastSigned()
	v.start()
	v.reach(before + 3)

	// A second start in the same home would sign twice. The database lock refuses it.
	second := v.command("start")
	second.Env = append(second.Env, "DUKATD_RPC_LADDR=tcp://"+freeAddress(t), "DUKATD_P2P_LADDR=tcp://"+freeAddress(t))
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	done := make(chan error, 1)
	require.NoError(t, second.Start())
	go func() { done <- second.Wait() }()
	select {
	case err := <-done:
		require.Error(t, err)
	case <-ctx.Done():
		_ = second.Process.Kill()
		t.Fatal("a second node ran in the same home")
	}

	// Nothing the setup commands do may replace a key or a genesis that is there.
	out, err := v.command("workshop", "identity", "again", v.card.Operator).CombinedOutput()
	require.Error(t, err)
	require.Contains(t, string(out), "already has a signing key")
}

// listening reads the process's open TCP ports from Linux itself.
func (v *node) listening() []string {
	dir := fmt.Sprintf("/proc/%d/", v.process.Process.Pid)
	links, err := filepath.Glob(dir + "fd/*")
	require.NoError(v.t, err)
	mine := map[string]bool{}
	for _, link := range links {
		if to, err := os.Readlink(link); err == nil && strings.HasPrefix(to, "socket:[") {
			mine[strings.Trim(to, "socket:[]")] = true
		}
	}
	var open []string
	for _, table := range []string{"tcp", "tcp6"} {
		data, _ := os.ReadFile(dir + "net/" + table)
		for _, line := range strings.Split(string(data), "\n") {
			f := strings.Fields(line)
			if len(f) < 10 || f[3] != "0A" || !mine[f[9]] { // 0A means listening
				continue
			}
			host, port, _ := strings.Cut(f[1], ":")
			n, _ := strconv.ParseInt(port, 16, 32)
			switch host {
			case "0100007F":
				host = "127.0.0.1"
			case "00000000", strings.Repeat("0", 32): // where there is IPv6, Go opens one door for both
				host = "*"
			}
			open = append(open, fmt.Sprintf("%s:%d", host, n))
		}
	}
	return open
}

func (v *node) lastSigned() int64 {
	data, err := os.ReadFile(filepath.Join(v.home, "data", "priv_validator_state.json"))
	require.NoError(v.t, err)
	var s struct {
		Height string `json:"height"`
	}
	require.NoError(v.t, json.Unmarshal(data, &s))
	h, err := strconv.ParseInt(s.Height, 10, 64)
	require.NoError(v.t, err)
	return h
}

func TestFourValidators(t *testing.T) {
	nodes := network(t, 4)
	for _, v := range nodes {
		v.start()
	}
	for _, v := range nodes {
		v.reach(4)
	}

	// A world sent to one node is replayed and kept by all four.
	id := sendWorld(t, nodes[0])
	for _, v := range nodes {
		require.True(t, assertWithin(20*time.Second, func() bool {
			out, err := v.command("query", "dukat", "world", id).CombinedOutput()
			return err == nil && strings.Contains(string(out), id)
		}), "%s does not know the world", v.card.Name)
	}

	// One of four may fail. The others go on.
	nodes[3].stop(syscall.SIGKILL)
	at := nodes[0].height()
	nodes[0].reach(at + 5)

	// Two of four may not. The chain waits, and no block is made.
	nodes[2].stop(syscall.SIGKILL)
	time.Sleep(3 * time.Second)
	at = nodes[0].height()
	time.Sleep(6 * time.Second)
	require.Equal(t, at, nodes[0].height(), "two of four validators made a block")

	// They come back, catch up and agree on every number.
	nodes[2].start()
	nodes[3].start()
	for _, v := range nodes {
		v.reach(at + 5)
	}
	for _, v := range nodes[1:] {
		require.Equal(t, nodes[0].appHash(at+4), v.appHash(at+4))
	}
	moveOn(t, nodes, id)
}

// moveOn stops the four and begins a new chain with one of the operators, their worlds, licences and members.
func moveOn(t *testing.T, nodes []*node, world string) {
	if nodes[0].process != nil {
		_, err := nodes[0].command("workshop", "carry").Output()
		require.Error(t, err, "a running node carries nothing")
	}
	for _, v := range nodes {
		v.stop(syscall.SIGTERM)
	}
	dir := t.TempDir()
	carried, card := filepath.Join(dir, "carried.json"), filepath.Join(dir, "card.json")
	var why strings.Builder
	carry := nodes[0].command("workshop", "carry")
	carry.Stderr = &why
	out, err := carry.Output()
	require.NoError(t, err, why.String())
	require.Contains(t, string(out), world)
	require.NoError(t, os.WriteFile(carried, out, 0o600))

	next := &node{t: t, home: filepath.Join(dir, "home"), card: nodes[0].card, rpc: freeAddress(t), p2p: freeAddress(t)}
	out, err = next.command("workshop", "identity", "next", next.card.Operator).Output()
	require.NoError(t, err)
	require.NoError(t, os.WriteFile(card, out, 0o600))
	made := next.run("workshop", "genesis", card, "--chain-id", "dukat-workshop-next", "--quick-days",
		"--time", time.Now().UTC().Format("2006-01-02T15:00:00Z"), "--carry", carried)
	require.Contains(t, made, "1 worlds, 4 licences")
	require.Contains(t, made, "4 members, 0 verdicts")
	next.start()
	next.reach(3)
	require.Contains(t, next.run("query", "dukat", "world", world), world)
	require.Equal(t, 4, strings.Count(next.run("query", "dukat", "licences"), "operator:"))

	// The Assembly is there, with every member of the chain before.
	require.Contains(t, next.run("query", "wasm", "list-code"), "code_id: \"4\"")
	list := next.run("query", "wasm", "list-contract-by-code", "1", "--output", "json")
	var lists struct{ Contracts []string }
	require.NoError(t, json.Unmarshal([]byte(list), &lists), list)
	members := next.run("query", "wasm", "contract-state", "smart", lists.Contracts[0], `{"list_members":{}}`)
	for _, v := range nodes {
		require.Contains(t, members, v.card.Operator)
	}
}

// TestAChainOfAnOlderProgramMovesOn needs OLD_PROGRAM, a dukatd built from an earlier commit. A chain it made
// hands its members, licences and worlds to a chain of this one.
func TestAChainOfAnOlderProgramMovesOn(t *testing.T) {
	old := os.Getenv("OLD_PROGRAM")
	if old == "" {
		t.Skip("OLD_PROGRAM names no earlier dukatd")
	}
	current := program
	program = old
	defer func() { program = current }()
	nodes := network(t, 4)
	for _, v := range nodes {
		v.start()
	}
	nodes[0].reach(3)
	id := sendWorld(t, nodes[0])
	at := nodes[0].height()
	nodes[0].reach(at + 3)
	for _, v := range nodes {
		v.stop(syscall.SIGTERM)
	}
	program = current
	moveOn(t, nodes, id)
}

// sendWorld signs one synthetic world with the test's own throwaway key and hands it to a node.
func sendWorld(t *testing.T, v *node) string {
	data, err := exec.Command("node", "../../../scripts/world-chain.mjs", "--fixtures").Output()
	require.NoError(t, err, "Node.js makes the synthetic worlds")
	var worlds []json.RawMessage
	require.NoError(t, json.Unmarshal(data, &worlds))
	var world struct{ ID string }
	require.NoError(t, json.Unmarshal(worlds[0], &world))

	var info struct {
		Account struct {
			Number string `json:"account_number"`
		} `json:"info"`
	}
	out := v.run("query", "auth", "account-info", v.card.Operator, "--output", "json")
	require.NoError(t, json.Unmarshal([]byte(out), &info), out)
	number, _ := strconv.ParseUint(info.Account.Number, 10, 64) // left out when it is 0
	a := app.New(log.NewNopLogger(), dbm.NewMemDB(), true, simtestutil.EmptyAppOptions{})
	tx, err := simtestutil.GenSignedMockTx(rand.New(rand.NewSource(1)), a.TxConfig(),
		[]sdk.Msg{&dukat.MsgRecordWorld{Sender: v.card.Operator, World: string(worlds[0])}},
		sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, 1000)), 1_000_000, chainID, []uint64{number}, []uint64{0}, v.operator)
	require.NoError(t, err)
	signed, err := a.TxConfig().TxJSONEncoder()(tx)
	require.NoError(t, err)
	path := filepath.Join(t.TempDir(), "signed.json")
	require.NoError(t, os.WriteFile(path, signed, 0o600))
	out = v.run("broadcast", path, "--output", "json")
	require.Contains(t, out, `"code":0`, out)
	return world.ID
}
