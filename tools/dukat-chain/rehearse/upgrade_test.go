package rehearse

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"

	"cosmossdk.io/log/v2"
	dbm "github.com/cosmos/cosmos-db"
	"github.com/stretchr/testify/require"

	simtestutil "github.com/cosmos/cosmos-sdk/testutil/sims"
	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/app"
)

// changed builds a dukatd from the program with some lines of app/ replaced: file, old text, new text.
func changed(t *testing.T, changes ...[3]string) string {
	t.Helper()
	return changedIn(t, "..", changes...)
}

// changedIn does the same with the program in another folder, such as an older commit's tools/dukat-chain.
func changedIn(t *testing.T, root string, changes ...[3]string) string {
	t.Helper()
	dir := t.TempDir()
	texts, replace := map[string]string{}, map[string]string{}
	for i, c := range changes {
		source, err := filepath.Abs(filepath.Join(root, "app", c[0]))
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
	build := exec.Command("go", "build", "-overlay", filepath.Join(dir, "overlay.json"), "-o", out, "./cmd/dukatd")
	build.Dir = root
	said, err := build.CombinedOutput()
	require.NoError(t, err, string(said))
	return out
}

// newer are the changes that make the next version: it has a part with a store of its own, and writes into it when it begins.
func newer(name string) [][3]string {
	return [][3]string{
		{"versions.go", "\n}\n", `
	{name: "` + name + `", stores: []string{"rehearsal"}, change: func(ctx context.Context, a *App) error {
			sdk.UnwrapSDKContext(ctx).KVStore(rehearsal).Set([]byte("began"), []byte("yes"))
			return nil
		}},
}

var rehearsal *storetypes.KVStoreKey
`},
		{"versions.go", "package app\n", `package app

import (
	"context"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
)
`},
		{"app.go", "daily.StoreKey, upgradetypes.StoreKey,\n\t)...)", "daily.StoreKey, upgradetypes.StoreKey, \"rehearsal\",\n\t)...)\n\trehearsal = keys[\"rehearsal\"]"},
	}
}

// decided makes a chain whose members have voted for a new program in its first block.
func decided(name string, sum [sha256.Size]byte, at int64) [3]string {
	return [3]string{"app.go", "\treturn res, a.startAssembly(ctx, state)\n", fmt.Sprintf(`	if err := a.Upgrade.ScheduleUpgrade(ctx, upgradetypes.Plan{Name: "%s", Info: "%x", Height: %d}); err != nil {
		return nil, err
	}
	return res, a.startAssembly(ctx, state)
`, name, sum, at)}
}

// took is how a chain says that it has every version in app/versions.go, and "more" that only the rehearsal knows.
func took(t *testing.T, more int) string {
	text, err := os.ReadFile("../app/versions.go")
	require.NoError(t, err)
	return fmt.Sprintf(`"name": ?"versions",\s*"version": ?"%d"`, strings.Count(string(text), "\n\t{name: ")+more)
}

// withoutDaily takes the module daily out of the program again, and puzzle, which came later and has a store of its own too.
var withoutDaily = [][3]string{
	{"app.go", "\"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/daily\"\n", "\n"},
	{"app.go", "realm.StoreKey, daily.StoreKey,", "realm.StoreKey,"},
	{"app.go", "\t\tdaily.NewAppModule(daily.NewKeeper(service(keys[daily.StoreKey]))),\n", ""},
	{"app.go", "daily.ModuleName, realm.ModuleName)", "realm.ModuleName)"},
	{"app.go", "realm.ModuleName, daily.ModuleName,", "realm.ModuleName,"},
	{"versions.go", "\nimport \"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/daily\"\n", ""},
	{"versions.go", "\t{name: \"world-of-the-day\", stores: []string{daily.StoreKey}},\n", ""},
	{"versions.go", "\t{name: \"open-jobs\"},", "\t"},
	{"versions.go", "\t{name: \"shared-planet\", change: silenceIsFree},\n", ""},
	{"versions.go", "\t{name: \"boards-to-planets\"},\n", ""},
	{"versions.go", "\t{name: \"fairer-pip\"},\n", ""},
	{"versions.go", "\t{name: \"the-lantern\"},\n", ""},
	{"versions.go", "\t{name: \"close-matches\"},\n", ""},
	{"versions.go", "\t{name: \"three-builders\"}, // a bridge in each age that three members build together (../realm/bridge.go)\n", ""},
	{"genesis.go", "\"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/daily\"\n", "\n"},
	{"genesis.go", ", daily.StoreKey}", "}"},
	{"app.go", "\"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/puzzle\"\n", "\n"},
	{"app.go", " puzzle.StoreKey,", ""},
	{"app.go", "\t\tpuzzle.NewAppModule(puzzle.NewKeeper(service(keys[puzzle.StoreKey]), a.Bank)),\n", ""},
	{"app.go", "mining.ModuleName, envelope.ModuleName, puzzle.ModuleName, realm.ModuleName, distrtypes", "mining.ModuleName, envelope.ModuleName, realm.ModuleName, distrtypes"},
	{"app.go", " puzzle.ModuleName,", ""},
	{"versions.go", "import \"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/puzzle\"\n", ""},
	{"versions.go", "\t{name: \"puzzle-of-the-day\", stores: []string{puzzle.StoreKey}},\n", ""},
	{"genesis.go", "\"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/puzzle\"\n", "\n"},
	{"genesis.go", ", puzzle.StoreKey}", "}"},
}

// TestAChainTakesTheVersionsBetween votes straight for the version after the world of the day. The chain begins as the
// practice chain of 25 December 2026 did, without a word about the versions it has.
func TestAChainTakesTheVersionsBetween(t *testing.T) {
	next := changed(t, newer("later")...)
	data, err := os.ReadFile(next)
	require.NoError(t, err)
	const at = 12
	before := program
	t.Cleanup(func() { program = before })
	program = changed(t, append([][3]string{decided("later", sha256.Sum256(data), at),
		{"app.go", "\tbegins[stepsKey] = uint64(len(versions))\n", ""}}, withoutDaily...)...)
	v := network(t, 1)[0]
	v.start()
	v.reach(at - 1)
	time.Sleep(3 * time.Second)
	require.EqualValues(t, at, v.height())
	require.NotContains(t, v.run("query", "upgrade", "module-versions", "--output", "json"), `"versions"`)
	v.stop(syscall.SIGTERM)

	program = next
	v.start()
	v.reach(at + 3)
	require.Contains(t, v.run("query", "daily", "day", "--output", "json"), fmt.Sprintf(`"height": "%d"`, at), "the version between came along")
	require.Regexp(t, took(t, 1), v.run("query", "upgrade", "module-versions", "--output", "json"))
	v.stop(syscall.SIGKILL)
	v.start()
	v.reach(at + 6)
}

// TestTheWorldOfTheDayComesToARunningChain takes a chain from the program without the module daily to this one.
func TestTheWorldOfTheDayComesToARunningChain(t *testing.T) {
	data, err := os.ReadFile(program)
	require.NoError(t, err)
	const at = 16
	next := program
	t.Cleanup(func() { program = next })
	// The members vote for the newest version with a store, so that every new store is opened.
	program = changed(t, append([][3]string{decided("puzzle-of-the-day", sha256.Sum256(data), at)}, withoutDaily...)...)

	v := network(t, 1)[0]
	v.start()
	v.reach(4)
	id := sendWorld(t, v)
	require.True(t, assertWithin(8*time.Second, func() bool { return v.command("query", "dukat", "world", id).Run() == nil }))
	v.reach(at - 1)
	time.Sleep(3 * time.Second)
	require.EqualValues(t, at, v.height(), "the program without it stops here")
	wallet := openWallet(t, v)
	today := func() (string, error) {
		out, err := exec.Command(wallet, "today", "--node", "http://"+v.rpc, "--home", t.TempDir()).CombinedOutput()
		return string(out), err
	}
	said, err := today()
	require.Error(t, err)
	require.Contains(t, said, "no world of the day yet")
	mine := sdk.AccAddress(v.operator.PubKey().Address()).String()
	coins := v.run("query", "bank", "balances", mine, "--output", "json")
	v.stop(syscall.SIGTERM)

	program = next
	v.start()
	v.reach(at + 3)
	require.Equal(t, coins, v.run("query", "bank", "balances", mine, "--output", "json"))
	require.Contains(t, v.run("query", "dukat", "world", id, "--output", "json"), id)
	said, err = today()
	require.NoError(t, err, said)
	require.Contains(t, said, "The world of "+time.Now().UTC().Format(time.DateOnly))
	require.Contains(t, said, "of 1440. Alive:")
	require.Contains(t, v.run("query", "puzzle", "today", "--output", "json"), `"wanted"`, "and the puzzle came along")

	// The same world is still there after a restart.
	v.stop(syscall.SIGKILL)
	v.start()
	v.reach(at + 6)
	require.Contains(t, v.run("query", "daily", "day", "--output", "json"), fmt.Sprintf(`"height": "%d"`, at))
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
	old := changed(t, decided("second", sha256.Sum256(data), at))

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

// TestARunningChainGetsTheOpenJobs needs OLD_SOURCE, the folder tools/dukat-chain of an earlier commit. A chain of that
// program takes this one, with all versions between, and then its computers do their jobs and grow the planet.
func TestARunningChainGetsTheOpenJobs(t *testing.T) {
	source := os.Getenv("OLD_SOURCE")
	if source == "" {
		t.Skip("OLD_SOURCE names no earlier commit")
	}
	const newest, day, at = "three-builders", 60, 30
	shortDays(t, "dukat/register.go", day)
	next := program
	data, err := os.ReadFile(next)
	require.NoError(t, err)
	program = changedIn(t, source, decided(newest, sha256.Sum256(data), at))

	nodes := network(t, 4)
	for _, v := range nodes {
		v.start()
	}
	nodes[0].reach(3)
	wallet := openWallet(t, nodes[0])
	id := sendWorld(t, nodes[0])
	helper := sdk.AccAddress(nodes[1].operator.PubKey().Address()).String()
	require.Empty(t, signAndSend(t, nodes[2].operator, answers{"do": "offer_jobs", "jobs": []string{"answer"}, "to": helper}))
	for _, v := range nodes {
		v.reach(at - 1)
	}
	time.Sleep(3 * time.Second)
	mine := sdk.AccAddress(nodes[3].operator.PubKey().Address()).String()
	coins := nodes[0].run("query", "bank", "balances", mine, "--output", "json")
	world := nodes[0].run("query", "dukat", "world", id, "--output", "json")
	require.Contains(t, nodes[0].run("query", "dukat", "jobs", "--output", "json"), helper)
	for _, v := range nodes {
		require.EqualValues(t, at, v.height(), "the older program stops here")
		v.stop(syscall.SIGTERM)
	}

	program = next
	for _, v := range nodes {
		v.start()
	}
	for _, v := range nodes {
		v.reach(at + 3)
		require.Equal(t, nodes[0].appHash(at+2), v.appHash(at+2))
	}
	require.Equal(t, coins, nodes[0].run("query", "bank", "balances", mine, "--output", "json"))
	require.Equal(t, world, nodes[0].run("query", "dukat", "world", id, "--output", "json"))
	require.Contains(t, nodes[0].run("query", "dukat", "jobs", "--output", "json"), helper, "an offer from before still stands")
	require.Contains(t, nodes[0].run("query", "daily", "day", "--output", "json"), `"height"`)
	require.Regexp(t, took(t, 0), nodes[0].run("query", "upgrade", "module-versions", "--output", "json"))
	require.Regexp(t, `"slash_fraction_downtime": ?"0\.0+"`, nodes[0].run("query", "slashing", "params", "--output", "json"), "silence is free")
	began := nodes[0].planet()
	require.Equal(t, 1, began.Planet.Number)
	require.Greater(t, began.generation(), 0, "and all of them grow the planet")
	theirJobs(t, nodes, wallet, day)
}

// TestWorldsFromBeforePipIsFairerGoOn needs OLD_SOURCE, the folder tools/dukat-chain of a commit without the version
// "fairer-pip". A match by the old rules and a growth that somebody asked for there both go on in this program.
func TestWorldsFromBeforePipIsFairerGoOn(t *testing.T) {
	source := os.Getenv("OLD_SOURCE")
	if source == "" {
		t.Skip("OLD_SOURCE names no earlier commit")
	}
	const at = 45
	next := program
	data, err := os.ReadFile(next)
	require.NoError(t, err)
	t.Cleanup(func() { program = next })
	program = changedIn(t, source, decided("three-builders", sha256.Sum256(data), at))

	nodes := network(t, 4)
	for _, v := range nodes {
		v.start()
	}
	nodes[0].reach(3)
	a := app.New(log.NewNopLogger(), dbm.NewMemDB(), true, simtestutil.EmptyAppOptions{})
	owner, solver := plays(nodes[0], a), plays(nodes[1], a)
	worlds := func() (ids []string) {
		var list struct {
			Worlds []struct {
				ID string `json:"id"`
			} `json:"worlds"`
		}
		require.NoError(t, json.Unmarshal([]byte(owner.run("query", "mining", "worlds", "--output", "json")), &list))
		for _, w := range list.Worlds {
			ids = append(ids, w.ID)
		}
		return ids
	}
	small, big := []byte(strings.Repeat("0", 64)), []byte(strings.Repeat("0", 256))
	for _, i := range []int{19, 20, 26, 27, 35} {
		small[i] = '1'
	}
	for _, i := range []int{100, 101, 115, 116, 132} {
		big[i] = '1'
	}
	owner.do("play", string(small), string(big), "3", "lives")
	id := worlds()[0]
	owner.reach(owner.height() + 2)
	solver.do("join", id, "1000000")
	owner.do("open", id, "1000000")
	solver.do("mine", id)
	owner.do("open", id, "1000000")
	require.Less(t, owner.height(), int64(at-1), "all of that was before the new version")
	for _, v := range nodes {
		v.reach(at - 1)
	}
	time.Sleep(3 * time.Second)
	before := owner.mined(id)
	require.NotEmpty(t, before.World.Match.Winner)
	require.Equal(t, 128, before.World.Round.Side)
	for _, v := range nodes {
		require.EqualValues(t, at, v.height(), "the older program stops here")
		v.stop(syscall.SIGTERM)
	}

	program = next
	for _, v := range nodes {
		v.start()
	}
	for _, v := range nodes {
		v.reach(at + 2)
	}
	require.Equal(t, before, owner.mined(id), "nothing changed by itself")
	solver.do("mine", id)
	require.Equal(t, 2, solver.mined(id).World.Revision, "the growth that was asked for before")
	owner.do("play", string(small), string(big), "3", "few")
	require.Len(t, worlds(), 2)
	owner.reach(owner.height() + 2)
	for _, w := range worlds() {
		require.NotEmpty(t, owner.mined(w).World.Match.Winner)
		require.Equal(t, w == id, owner.mined(w).World.Match.Guess == "lives")
	}
	last := owner.height()
	for _, v := range nodes {
		v.reach(last + 2)
		require.Equal(t, nodes[0].appHash(last), v.appHash(last))
	}
	require.Regexp(t, `"hand": ?48`, owner.run("query", "mining", "rules", "--output", "json"))
}

// TestTheWalletPlaysBeforeAndAfter needs OLD_SOURCE like the test above. The same wallet program plays by both rules, so
// it can be installed before the chain takes the version "fairer-pip" or after it.
func TestTheWalletPlaysBeforeAndAfter(t *testing.T) {
	source := os.Getenv("OLD_SOURCE")
	if source == "" {
		t.Skip("OLD_SOURCE names no earlier commit")
	}
	const at = 60
	next := program
	data, err := os.ReadFile(next)
	require.NoError(t, err)
	t.Cleanup(func() { program = next })
	program = changedIn(t, source, decided("three-builders", sha256.Sum256(data), at))
	v := network(t, 1)[0]
	v.start()
	v.reach(3)
	openWallet(t, v)
	me := sdk.AccAddress(v.operator.PubKey().Address()).String()
	small, big := strings.Repeat("0110", 16), strings.Repeat("0", 120)+strings.Repeat("1", 8)+strings.Repeat("0", 128)
	game := func() answers {
		all, problem := visit(t, "/api/game?address="+me, nil)
		require.Empty(t, problem)
		return all
	}
	play := func(guess string) (string, string) {
		found, problem := carry(t, v.operator, answers{"do": "play", "small": small, "big": big, "color": 2, "guess": guess})
		id, _ := found["world"].(string)
		return id, problem
	}
	grow := func(id string, field string) {
		world := func() answers {
			for _, w := range game()["worlds"].([]any) {
				if w.(answers)["id"] == id {
					return w.(answers)
				}
			}
			return nil
		}
		require.True(t, assertWithin(20*time.Second, func() bool { return world()["next"] != nil }), "the match is over")
		ask := answers{"do": "open_world", "world": id, "maxFee": world()["next"].(answers)["maxFee"], "amount": "1"}
		if field != "" {
			ask["drawing"] = field
		}
		require.Empty(t, signAndSend(t, v.operator, ask))
		_, problem := visit(t, "/api/search", answers{"address": me, "world": id})
		require.Empty(t, problem)
		var search answers
		require.True(t, assertWithin(30*time.Second, func() bool {
			search, _ = game()["search"].(answers)
			return search["found"] == true
		}))
		require.Empty(t, signAndSend(t, v.operator, answers{"do": "solve_world", "world": id, "nonce": search["nonce"]}))
		require.EqualValues(t, 64, world()["side"])
	}

	require.Nil(t, game()["hand"], "an older chain takes no drawings")
	_, problem := play("few")
	require.NotEmpty(t, problem)
	id, problem := play("lives")
	require.Empty(t, problem)
	grow(id, "")
	require.Less(t, v.height(), int64(at-1), "all of that was before the new version")
	v.reach(at - 1)
	time.Sleep(3 * time.Second)
	require.EqualValues(t, at, v.height())
	v.stop(syscall.SIGTERM)

	program = next
	v.start()
	v.reach(at + 2)
	require.EqualValues(t, 48, game()["hand"], "the same wallet, still open, sees the new rules")
	_, problem = play("lives")
	require.NotEmpty(t, problem)
	id, problem = play("few")
	require.Empty(t, problem)
	field := make([]byte, 512)
	field[5], field[13] = 7, 7
	grow(id, base64.StdEncoding.EncodeToString(field))
}
