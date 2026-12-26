package rehearse

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// TestTheFounderMakesTheFirstPlanet begins a chain as the laptop does. Nobody can walk on Slovjacko until its founder has
// played six boards. The next chain begins with the same land.
func TestTheFounderMakesTheFirstPlanet(t *testing.T) {
	all := begins(t, nil, 2)
	for _, v := range all {
		v.start()
	}
	v, founder, other := all[0], all[0].operator, all[1].operator
	v.reach(2)
	openWallet(t, v)
	at := func(key *secp256k1.PrivKey) string { return sdk.AccAddress(key.PubKey().Address()).String() }
	plays := func(key *secp256k1.PrivKey, color int) string {
		t.Helper()
		_, id := playLanterns(t, at(key), beginLanterns(t, key, color), color)
		return id
	}
	spots := func() (found map[string]answers) {
		t.Helper()
		all, problem := visit(t, "/api/map?address="+at(other), nil)
		require.Empty(t, problem)
		found = map[string]answers{}
		for _, one := range all["spots"].([]any) {
			world, _ := one.(answers)["world"].(string)
			found[world] = one.(answers)
		}
		return found
	}
	took := func(v *node, key *secp256k1.PrivKey) string {
		return strings.Join(strings.Fields(v.run("query", "dukat", "took", at(key), "--output", "json")), "")
	}
	_, problem := visit(t, "/api/map?address="+at(founder), nil)
	require.Contains(t, problem, "Slovjacko has no land yet")
	_, problem = visit(t, "/api/realm?address="+at(founder), nil)
	require.Contains(t, problem, "Slovjacko has no land yet")

	theirs := plays(other, 3)
	require.Contains(t, took(v, other), `"world":true`)
	require.NotContains(t, took(v, founder), `"world":true`)
	at0 := v.height()
	v.reach(at0 + 4)
	_, problem = visit(t, "/api/map?address="+at(founder), nil)
	require.Contains(t, problem, "Slovjacko has no land yet", "another player's world waits")

	mine := plays(founder, 2)
	var land answers
	require.True(t, assertWithin(time.Minute, func() bool {
		if _, problem := visit(t, "/api/map?address="+at(founder), nil); problem != "" {
			return false
		}
		land = spots()[""]
		return len(spots()) > 1
	}), "the other world finds its place")
	for _, one := range spots() {
		if one["e"].(float64) == 0 && one["s"].(float64) == 0 {
			land = one
		}
	}
	require.Equal(t, "Slovjacko", land["name"])
	require.Contains(t, land["seed"], "~", "the land of the founder's game")
	require.Contains(t, spots(), theirs)

	// Two spots or more, and none of them a second copy of the founder's world.
	require.NotEmpty(t, signAndSend(t, founder, answers{"do": "join_map", "world": mine, "name": "Tarn"}), "Slovjacko keeps its name")

	// A name for adults: others see the ready one until they ask for it.
	require.Empty(t, signAndSend(t, other, answers{"do": "join_map", "world": theirs, "name": "Naked Hill", "adult": true}))
	require.Equal(t, []any{realm.ReadyName(theirs), true}, []any{spots()[theirs]["name"], spots()[theirs]["adult"]})
	_, problem = visit(t, "/api/names", answers{"adult": true})
	require.Empty(t, problem)
	require.Equal(t, "Naked Hill", spots()[theirs]["name"])
	show(t, "first", founder.Bytes())

	for _, v := range all {
		v.stop(syscall.SIGTERM)
	}
	dir := t.TempDir()
	out, err := v.command("workshop", "carry").Output()
	require.NoError(t, err)
	var moved struct {
		First realm.Made `json:"first_planet"`
	}
	require.NoError(t, json.Unmarshal(out, &moved))
	require.Equal(t, land["seed"], moved.First.Seed)
	carried, card := filepath.Join(dir, "carried.json"), filepath.Join(dir, "card.json")
	require.NoError(t, os.WriteFile(carried, out, 0o600))
	next := &node{t: t, home: filepath.Join(dir, "home"), card: v.card, rpc: freeAddress(t), p2p: freeAddress(t)}
	out, err = next.command("workshop", "identity", "next", next.card.Operator).Output()
	require.NoError(t, err)
	require.NoError(t, os.WriteFile(card, out, 0o600))
	require.Contains(t, next.run("workshop", "genesis", card, "--chain-id", "dukat-workshop-next", "--quick-days",
		"--time", time.Now().UTC().Format("2006-01-02T15:00:00Z"), "--first-from", carried), "Slovjacko has the land")
	next.start()
	next.reach(3)
	require.Contains(t, next.run("query", "realm", "seed", "--output", "json"), moved.First.Seed)
	require.Contains(t, took(next, founder), `"world":true`)
	require.NotContains(t, next.run("query", "mining", "worlds", "--output", "json"), mine, "worlds stay behind")
}
