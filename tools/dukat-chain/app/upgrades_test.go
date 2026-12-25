package app

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"cosmossdk.io/log/v2"
	abci "github.com/cometbft/cometbft/abci/types"
	dbm "github.com/cosmos/cosmos-db"
	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/baseapp"
	"github.com/cosmos/cosmos-sdk/client/flags"
	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	"github.com/cosmos/cosmos-sdk/server"
	simtestutil "github.com/cosmos/cosmos-sdk/testutil/sims"
	"github.com/cosmos/cosmos-sdk/types/module"
	upgradetypes "github.com/cosmos/cosmos-sdk/x/upgrade/types"
)

func TestAChainGoesOnWithANewVersion(t *testing.T) {
	d := newDAO(t, 4)
	program := strings.Repeat("ab", 32)
	next := func(name, program string) object { return object{"upgrade": object{"name": name, "program": program}} }
	require.Contains(t, d.propose("ordinary", next("Second Version", program)).Log, "up to 30")
	require.Contains(t, d.propose("ordinary", next("second", program)).Log, "like a change to the Charter")
	d.decideByVote(14*day, "charter", next("second", program))
	plan, err := d.Upgrade.GetUpgradePlan(d.ctx())
	require.NoError(t, err)
	require.Equal(t, "second", plan.Name)
	require.Equal(t, program, plan.Info)
	require.Equal(t, d.LastBlockHeight()+17_280, plan.Height, "a day's blocks later")
}

func TestOnlyAGoodPlanIsTaken(t *testing.T) {
	c := newChain(t, 1, nil)
	plan := func(who, name, info string, in int64) error {
		return c.decide(&upgradetypes.MsgSoftwareUpgrade{Authority: who, Plan: upgradetypes.Plan{Name: name, Info: info, Height: c.LastBlockHeight() + in}})
	}
	assembly, sum := c.assembly.Authority, strings.Repeat("0f", 32)
	require.Error(t, plan(account(c.operators[0]).String(), "second", sum, 5), "no person's key")
	require.ErrorContains(t, plan(assembly, "second", "a better one", 5), "SHA-256")
	require.NoError(t, plan(assembly, "second", sum, 5))
	require.ErrorContains(t, plan(assembly, "third", sum, 9), "second begins first")
}

// TestTheNewProgramTakesOver stops one program at the planned block and opens its data with another.
func TestTheNewProgramTakesOver(t *testing.T) {
	was := versions
	t.Cleanup(func() { versions = was })
	home, db := t.TempDir(), dbm.NewMemDB()
	var c *chain
	open := func(skip ...int) *App {
		if c != nil {
			// The contracts' folder stays locked until this process ends, so each start gets a copy of the home.
			next := t.TempDir()
			require.NoError(t, os.CopyFS(next, os.DirFS(home)))
			home = next
		}
		options := simtestutil.AppOptionsMap{flags.FlagHome: home, server.FlagUnsafeSkipUpgrades: skip}
		return New(log.NewNopLogger(), db, true, options, baseapp.SetChainID("dukat-workshop-test"))
	}
	versions = nil
	member := account(secp256k1.GenPrivKey())
	c = newChainOn(t, open(), 1, func(state map[string]json.RawMessage, a *App) {
		f, err := NewFounding([]string{member.String()}, false, nil)
		require.NoError(t, err)
		f.Code[membersCode-1] = append(slices.Clone(f.Code[membersCode-1]), 0, 2, 1, 'x') // an older member list
		require.NoError(t, a.addAssembly(state, f))
	})
	mine := c.balance(account(c.operators[0]))
	at := c.LastBlockHeight() + 5
	require.NoError(t, c.decide(&upgradetypes.MsgSoftwareUpgrade{Authority: c.assembly.Authority,
		Plan: upgradetypes.Plan{Name: "second", Info: strings.Repeat("0f", 32), Height: at}}))
	c.block(5*time.Second, nil)
	stops := func(why string) {
		t.Helper()
		_, err := c.FinalizeBlock(&abci.RequestFinalizeBlock{Height: c.LastBlockHeight() + 1, Time: c.now.Add(5 * time.Second), ProposerAddress: c.signers[0].PubKey().Address()})
		require.ErrorContains(t, err, why)
	}

	// The new program too early: it refuses, and nothing is lost.
	began := 0
	second := step{name: "second", change: func(context.Context, *App) error { began++; return nil }}
	versions = []step{second}
	c.App = open()
	stops("BINARY UPDATED BEFORE TRIGGER")

	// The old one goes on to the block before, and stops there with a note for the next.
	versions = nil
	c.App = open()
	for c.LastBlockHeight() < at-1 {
		c.block(5*time.Second, nil)
	}
	stops("UPGRADE \"second\" NEEDED")
	note, err := os.ReadFile(filepath.Join(home, "data", "upgrade-info.json"))
	require.NoError(t, err)
	var said upgradetypes.Plan
	require.NoError(t, json.Unmarshal(note, &said))
	require.Equal(t, upgradetypes.Plan{Name: "second", Info: strings.Repeat("0f", 32), Height: at}, said)

	// All validators together may also decide to stay with the old program.
	c.App = open(int(at))
	res, err := c.FinalizeBlock(&abci.RequestFinalizeBlock{Height: at, Time: c.now.Add(5 * time.Second), ProposerAddress: c.signers[0].PubKey().Address()})
	require.NoError(t, err)
	require.NotNil(t, res)

	// A new one whose first step fails changes nothing: the old one still opens the same data.
	versions = []step{{name: "second", change: func(context.Context, *App) error { return fmt.Errorf("a fault") }}}
	c.App = open()
	stops("a fault")
	require.Equal(t, at-1, c.LastBlockHeight())

	versions = []step{second}
	c.App = open()
	c.block(5*time.Second, nil)
	c.block(5*time.Second, nil)
	require.Equal(t, 1, began)
	require.Equal(t, mine, c.balance(account(c.operators[0])))
	list := c.wasm.GetContractInfo(c.ctx(), contractAddress(membersCode))
	require.EqualValues(t, civicCode+1, list.CodeID, "the member list runs the code of the new program")
	require.EqualValues(t, timelockCode, c.wasm.GetContractInfo(c.ctx(), assemblyAddress()).CodeID, "the others had it already")
	votes, err := c.assembly.IsMember(c.ctx(), member)
	require.NoError(t, err)
	require.True(t, votes, "and it still knows its members")
	name, height, err := c.Upgrade.GetLastCompletedUpgrade(c.ctx())
	require.NoError(t, err)
	require.Equal(t, "second", name)
	require.Equal(t, at, height)
	require.ErrorContains(t, c.decide(&upgradetypes.MsgSoftwareUpgrade{Authority: c.assembly.Authority,
		Plan: upgradetypes.Plan{Name: "second", Info: strings.Repeat("0f", 32), Height: at + 10}}), "already")

	// Nobody goes back to the old program by mistake.
	versions = nil
	c.App = open()
	stops("upgrade handler is missing for second")
}

// TestNoVersionIsSkipped lets the members vote straight for the last of three new versions.
func TestNoVersionIsSkipped(t *testing.T) {
	was := versions
	t.Cleanup(func() { versions = was })
	var ran []string
	runs := func(name string) step {
		return step{name: name, change: func(context.Context, *App) error { ran = append(ran, name); return nil }}
	}
	home, db := t.TempDir(), dbm.NewMemDB()
	open := func() *App {
		next := t.TempDir() // the contracts' folder stays locked until this process ends
		require.NoError(t, os.CopyFS(next, os.DirFS(home)))
		home = next
		return New(log.NewNopLogger(), db, true, simtestutil.AppOptionsMap{flags.FlagHome: home}, baseapp.SetChainID("dukat-workshop-test"))
	}
	versions = []step{runs("first")}
	c := newChainOn(t, open(), 1, nil)
	take := func(name string, all ...step) {
		t.Helper()
		at := c.LastBlockHeight() + 3
		require.NoError(t, c.decide(&upgradetypes.MsgSoftwareUpgrade{Authority: c.assembly.Authority,
			Plan: upgradetypes.Plan{Name: name, Info: strings.Repeat("0f", 32), Height: at}}))
		for c.LastBlockHeight() < at-1 {
			c.block(5*time.Second, nil)
		}
		_, err := c.FinalizeBlock(&abci.RequestFinalizeBlock{Height: at, Time: c.now.Add(5 * time.Second), ProposerAddress: c.signers[0].PubKey().Address()})
		require.ErrorContains(t, err, "NEEDED")
		versions = all
		c.App = open()
		c.block(5*time.Second, nil)
		c.block(5*time.Second, nil)
	}
	four := []step{runs("first"), runs("second"), runs("third"), runs("fourth")}
	take("fourth", four...)
	require.Equal(t, []string{"second", "third", "fourth"}, ran, "the oldest first, and not the one it began with")
	take("sixth", append(four, runs("fifth"), runs("sixth"))...)
	require.Equal(t, []string{"second", "third", "fourth", "fifth", "sixth"}, ran, "none twice")

	// A chain from before this was written down began with "red-banners" at the latest.
	versions = append(was[:3:3], runs("sixth"), runs("seventh"))
	had, err := c.had(c.ctx(), module.VersionMap{})
	require.NoError(t, err)
	require.Equal(t, 4, had, "it took the sixth")
	versions = append(was[:3:3], runs("other"), runs("seventh"))
	had, err = c.had(c.ctx(), module.VersionMap{})
	require.NoError(t, err)
	require.Equal(t, 3, had)
	_, err = c.had(c.ctx(), module.VersionMap{stepsKey: 9})
	require.ErrorContains(t, err, "9 versions")
}
