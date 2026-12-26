package rehearse

import (
	"bytes"
	"encoding/json"
	"os/exec"
	"path/filepath"
	"syscall"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"
)

// TestTwoComputersMakeTheWeather lets a small network finish short planets and share short days. One computer makes the
// weather, the other one watches, and the page tells what the sky over a land is like.
func TestTwoComputersMakeTheWeather(t *testing.T) {
	const day = 60
	before := program
	t.Cleanup(func() { program, quickly = before, nil })
	program = times(t, 16_384, 1000, 1000, 40, "10_000", [3]string{"../dukat/register.go", "const Day = 86_400\n", "const Day = 60\n"})
	quickly = []string{"-overlay", filepath.Join(filepath.Dir(program), "overlay.json")} // the wallet has the same short days
	nodes := network(t, 2)
	for _, v := range nodes {
		v.start()
	}
	nodes[0].reach(2)
	wallet := openWallet(t, nodes[0])
	before2, problem := visit(t, "/api/realm/weather?number=5", nil)
	require.Empty(t, problem)
	require.Nil(t, before2["days"], "no planet is finished yet")
	for i, jobs := range [][]string{{"weather"}, {"watch", "weather"}} {
		v, home := nodes[i], filepath.Join(t.TempDir(), "wallet")
		helper, err := exec.Command(wallet, "helper", sdk.ValAddress(v.operator.PubKey().Address()).String(), "--home", home).Output()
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
	var answer string
	require.True(t, assertWithin(6*day*time.Second, func() bool {
		time.Sleep(2 * time.Second)
		var got struct {
			Agreed []struct {
				Job, Answer string
				Same        int
			}
		}
		require.NoError(t, json.Unmarshal([]byte(nodes[0].run("query", "dukat", "jobs", "--output", "json")), &got))
		for _, a := range got.Agreed {
			if a.Job == "weather" && a.Same == 2 && len(a.Answer) == 128 {
				answer = a.Answer
			}
		}
		return answer != ""
	}), "two computers agree on the weather")
	t.Log(answer)
	sky, problem := visit(t, "/api/realm/weather?number=5", nil)
	require.Empty(t, problem)
	require.Len(t, sky["days"], 3)
	t.Log(sky)
	_, problem = visit(t, "/api/realm/weather?number=4096", nil)
	require.NotEmpty(t, problem)
}
