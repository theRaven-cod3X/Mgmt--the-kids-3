package rehearse

import (
	"encoding/json"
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

// shorter makes staying away count after a few blocks, not after most of a day. Everything else stays.
func shorter(t *testing.T, nodes []*node) {
	for _, v := range nodes {
		path := filepath.Join(v.home, "config", "genesis.json")
		data, err := os.ReadFile(path)
		require.NoError(t, err)
		var g answers
		require.NoError(t, json.Unmarshal(data, &g))
		params := g["app_state"].(answers)["slashing"].(answers)["params"].(answers)
		params["signed_blocks_window"], params["min_signed_per_window"], params["downtime_jail_duration"] = "20", "0.500000000000000000", "20s"
		data, err = json.Marshal(g)
		require.NoError(t, err)
		require.NoError(t, os.WriteFile(path, data, 0o600))
	}
}

type standing struct {
	Jailed bool   `json:"jailed"`
	Tokens string `json:"tokens"`
	Status string `json:"status"`
}

// standing asks v what the chain holds against another validator.
func (v *node) standing(of *node) (s standing) {
	v.t.Helper()
	var res struct{ Validator standing }
	out := v.run("query", "staking", "validator", of.valoper(), "--output", "json")
	require.NoError(v.t, json.Unmarshal([]byte(out), &res), out)
	return res.Validator
}

func (v *node) valoper() string { return sdk.ValAddress(v.operator.PubKey().Address()).String() }

// twin copies a stopped node to a second machine, key and all, which the guide forbids.
func (v *node) twin() *node {
	home := filepath.Join(v.t.TempDir(), "twin")
	out, err := exec.Command("cp", "-r", v.home, home).CombinedOutput()
	require.NoError(v.t, err, string(out))
	require.NoError(v.t, os.Remove(filepath.Join(home, "config", "node_key.json"))) // it calls itself something else
	return &node{t: v.t, home: home, card: v.card, operator: v.operator, rpc: freeAddress(v.t), p2p: freeAddress(v.t), peers: v.peers}
}

// TestOneSignsTwiceAndOneStaysAway plays both faults of the Charter on five real nodes. One operator runs a copy
// of its validator on a second machine, and loses 5% and the licence. Another is switched off, loses 0.01%, and
// comes back with "dukat-wallet return".
func TestOneSignsTwiceAndOneStaysAway(t *testing.T) {
	nodes := network(t, 5)
	shorter(t, nodes)
	for _, v := range nodes {
		v.start()
	}
	for _, v := range nodes {
		v.reach(3)
	}
	honest, away, liar := nodes[0], nodes[3], nodes[4]
	openPage(t, honest)
	returns := answers{"do": "return"}
	require.Contains(t, signAndSend(t, liar.operator, returns), "not in jail")

	liar.stop(syscall.SIGTERM)
	twin := liar.twin()
	liar.start()
	twin.start()
	require.True(t, assertWithin(90*time.Second, func() bool { return honest.standing(liar).Jailed }), "two copies of one key were not caught")
	liar.stop(syscall.SIGKILL)
	twin.stop(syscall.SIGKILL)
	require.Equal(t, "950000000", honest.standing(liar).Tokens, "a lie costs 5%")
	require.Contains(t, signAndSend(t, liar.operator, returns), "gone for good")
	honest.reach(honest.height() + 2) // the licence goes one block after the stake
	var held struct {
		Licences []struct {
			Operator string `json:"operator"`
			Revoked  bool   `json:"revoked"`
			Lied     bool   `json:"lied"`
		} `json:"licences"`
	}
	out := honest.run("query", "dukat", "licences", "--output", "json")
	require.NoError(t, json.Unmarshal([]byte(out), &held), out)
	for _, l := range held.Licences {
		require.Equal(t, l.Operator == liar.valoper(), l.Revoked && l.Lied, out)
	}

	// The four that are left go on, and one of them is switched off.
	away.stop(syscall.SIGTERM)
	require.True(t, assertWithin(60*time.Second, func() bool { return honest.standing(away).Jailed }), "nobody noticed that it was away")
	require.Equal(t, "999900000", honest.standing(away).Tokens, "staying away costs 0.01%")
	require.Contains(t, signAndSend(t, away.operator, returns), "too early")
	seen, _ := visit(t, "/api/look", nil)
	said := map[string]string{}
	for _, x := range seen["validators"].([]any) {
		text, _ := x.(answers)["standing"].(string)
		said[x.(answers)["name"].(string)] = text
	}
	require.Contains(t, said[liar.card.Name], "out for good")
	require.Contains(t, said[away.card.Name], "It may return from")
	require.Empty(t, said[honest.card.Name])

	// It starts again, catches up, and its operator sends one transaction.
	away.start()
	away.reach(honest.height())
	require.True(t, assertWithin(40*time.Second, func() bool {
		problem := signAndSend(t, away.operator, returns)
		if problem != "" {
			require.Contains(t, problem, "too early")
		}
		return problem == ""
	}), "it could not come back")
	back := honest.standing(away)
	require.False(t, back.Jailed)
	require.Equal(t, "BOND_STATUS_BONDED", back.Status)
	require.Equal(t, "1000000001", back.Tokens)

	// The chain counts it two blocks later. From then on it is needed: with another one gone, three of four make
	// blocks only if it signs.
	honest.reach(honest.height() + 3)
	nodes[1].stop(syscall.SIGKILL)
	at := honest.height()
	honest.reach(at + 4)
	away.reach(at + 4)
	require.Equal(t, honest.appHash(at+3), away.appHash(at+3))
	require.False(t, strings.Contains(honest.run("query", "staking", "validators"), "BOND_STATUS_UNBONDED"), "a jailed validator's stake waits 21 days")
}
