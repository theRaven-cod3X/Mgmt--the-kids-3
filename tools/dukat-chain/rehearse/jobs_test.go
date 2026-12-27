package rehearse

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"cosmossdk.io/log/v2"
	dbm "github.com/cosmos/cosmos-db"
	simtestutil "github.com/cosmos/cosmos-sdk/testutil/sims"
	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/app"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

// TestFourComputersDoTheirJobs lets "dukat-wallet work" run beside four validators for a few short days: one speaks for
// Pip, one keeps the chronicle, one watches both, and one speaks for Pip and is asleep. A stand-in plays Pip's model.
func TestFourComputersDoTheirJobs(t *testing.T) {
	const day = 60
	shortDays(t, "dukat/register.go", day)
	nodes := network(t, 4)
	for _, v := range nodes {
		v.start()
	}
	nodes[0].reach(3)
	theirJobs(t, nodes, openWallet(t, nodes[0]), day)
}

func theirJobs(t *testing.T, nodes []*node, wallet string, day time.Duration) {
	t.Helper()

	pip, err := net.Listen("tcp", "127.0.0.1:26680")
	require.NoError(t, err)
	model := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/status" {
			fmt.Fprintf(w, `{"model":"ready","waited":{"day":%d,"answer":4,"characters":0}}`, time.Now().Unix()/86_400)
			return
		}
		var ask struct {
			Job, Seed string
			Menus     [][]string
		}
		_ = json.NewDecoder(r.Body).Decode(&ask)
		if ask.Job == "story" {
			fmt.Fprintf(w, `{"answer":%q}`, strings.Repeat("b", len(ask.Menus))) // the cat tells everything
			return
		}
		if ask.Job == "beep" {
			fmt.Fprint(w, `{"answer":"abcdabcdabcdc"}`)
			return
		}
		fmt.Fprintf(w, `{"answer":%q}`, ask.Seed[:32])
	})}
	go func() { _ = model.Serve(pip) }()
	t.Cleanup(func() { _ = model.Close() })

	// A stand-in for the teacher too: dukat-pip learns the lesson of the day and prints its diary.
	bin := t.TempDir()
	require.NoError(t, os.WriteFile(filepath.Join(bin, "dukat-pip"), []byte("#!/bin/sh\n[ \"$1\" = lesson ] && echo \"$2\" | cut -c 1-32\n"), 0o755))
	t.Setenv("PATH", bin+string(os.PathListSeparator)+os.Getenv("PATH"))

	jobs := [][]string{{"answer"}, {"chronicle"}, {"watch", "answer", "chronicle", "story", "teach", "beep"}, {"answer"}}
	var helpers []string
	var said []*bytes.Buffer
	for i, v := range nodes {
		home := filepath.Join(t.TempDir(), "wallet")
		operator := sdk.ValAddress(v.operator.PubKey().Address()).String()
		out, err := exec.Command(wallet, "helper", operator, "--home", home).Output() // a newer Go adds a warning beside it
		require.NoError(t, err, string(out))
		helpers, said = append(helpers, strings.TrimSpace(string(out))), append(said, &bytes.Buffer{})
		require.Empty(t, signAndSend(t, v.operator, answers{"do": "offer_jobs", "jobs": jobs[i], "to": helpers[i]}))
		if i == 3 {
			continue // asleep
		}
		work := exec.Command(wallet, "work", "--node", "http://"+v.rpc, "--home", home)
		work.Stdout, work.Stderr = said[i], said[i]
		require.NoError(t, work.Start())
		t.Cleanup(func() {
			_ = work.Process.Signal(syscall.SIGTERM)
			_ = work.Wait()
			t.Logf("computer %d said:\n%s", i, said[i])
		})
	}
	p := plays(nodes[3], app.New(log.NewNopLogger(), dbm.NewMemDB(), true, simtestutil.EmptyAppOptions{}))
	p.landed(p.send([]sdk.Msg{&dukat.MsgFundPool{Sender: p.card.Operator, Pool: "training", Amount: "50000000"}}, sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, 1000)), 300_000))

	// One game against Pip, for the storyteller to count on the day after.
	p.landed(p.send([]sdk.Msg{&mining.MsgPlayPip{Player: p.card.Operator, Small: strings.Repeat("01", 32), Big: strings.Repeat("0001", 64), Color: 1, Guess: "few"}},
		sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, 20_000)), 10_000_000))
	told := func(i int) string {
		out, err := exec.Command(wallet, "news", "--node", "http://"+nodes[i].rpc, "--home", t.TempDir()).CombinedOutput()
		if err != nil && strings.Contains(string(out), "no longer") {
			t.Fatal(string(out))
		}
		return string(out)
	}
	require.True(t, assertWithin(3*day*time.Second, func() bool {
		time.Sleep(time.Second)
		return strings.Contains(told(0), "games against Pip      1\n")
	}), "the news tells of the game: %s", told(0))
	require.Equal(t, told(0), told(2), "every computer counts alike")
	t.Logf("\n%s", told(0))

	type list struct {
		Workers []struct{ Operator, Duty, Earned string }
		Agreed  []struct {
			Job          string
			Opened, Same int
		}
	}
	var got list
	earned := func(i int) string {
		for _, w := range got.Workers {
			if w.Operator == sdk.ValAddress(nodes[i].operator.PubKey().Address()).String() {
				return w.Earned
			}
		}
		return ""
	}
	require.True(t, assertWithin(6*day*time.Second, func() bool {
		time.Sleep(2 * time.Second)
		got = list{}
		require.NoError(t, json.Unmarshal([]byte(nodes[1].run("query", "dukat", "jobs", "--output", "json")), &got))
		return earned(0) != "" && earned(1) != "" && earned(2) != ""
	}), "three computers are paid: %+v", got)
	require.Empty(t, earned(3), "who sleeps earns nothing")
	require.Len(t, got.Agreed, 2)
	for _, a := range got.Agreed {
		require.Equal(t, 2, a.Same, a.Job)
	}
	for i, who := range helpers[:3] {
		require.Equal(t, "0 DUKT", balanceOf(t, who), "helper %d holds nothing", i)
	}
	out, err := exec.Command(wallet, "jobs", "--node", "http://"+nodes[0].rpc, "--home", t.TempDir()).CombinedOutput()
	require.NoError(t, err, string(out))
	require.Contains(t, string(out), "2 of 2 alike")
	t.Logf("\n%s", out)

	// The chronicler becomes the storyteller, and the watchdog checks the news.
	require.Empty(t, signAndSend(t, nodes[1].operator, answers{"do": "offer_jobs", "jobs": []string{"story"}, "to": helpers[1]}))
	news := ""
	require.True(t, assertWithin(5*day*time.Second, func() bool {
		time.Sleep(time.Second)
		news = told(0)
		return strings.Contains(news, "Pip as the cat: Blocks since the last news: ")
	}), "the news is told: %s", news)
	t.Logf("\n%s", news)
	require.NoError(t, json.Unmarshal([]byte(nodes[1].run("query", "dukat", "jobs", "--output", "json")), &got))
	for _, a := range got.Agreed {
		if a.Job == "story" {
			require.Equal(t, 2, a.Same)
		}
	}

	// Then she teaches, and at last she chooses Beep's plans. The watchdog does the same each time.
	for _, job := range []string{"teach", "beep"} {
		require.Empty(t, signAndSend(t, nodes[1].operator, answers{"do": "offer_jobs", "jobs": []string{job}, "to": helpers[1]}))
		require.True(t, assertWithin(5*day*time.Second, func() bool {
			time.Sleep(time.Second)
			require.NoError(t, json.Unmarshal([]byte(nodes[1].run("query", "dukat", "jobs", "--output", "json")), &got))
			return slices.ContainsFunc(got.Agreed, func(a struct {
				Job          string
				Opened, Same int
			}) bool {
				return a.Job == job && a.Same == 2
			})
		}), "two computers agree on %s: %+v", job, got)
	}
	out, err = exec.Command(wallet, "news", "--language", "sk", "--node", "http://"+nodes[0].rpc, "--home", t.TempDir()).CombinedOutput()
	require.NoError(t, err, string(out))
	require.Contains(t, string(out), "Bloky od posledných správ")
}
