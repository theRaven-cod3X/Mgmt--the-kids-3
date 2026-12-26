package rehearse

import (
	"bytes"
	"os/exec"
	"path/filepath"
	"syscall"
	"testing"
	"time"

	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

// TestAWalletGoesOnUnseen lets a validator's computer map the planet as its job of a short day. Then a wallet is set down
// on the page, goes on twice with proofs and a third time with one that the validator's computer makes, takes what it finds, and begins a
// trip where its way ended.
func TestAWalletGoesOnUnseen(t *testing.T) {
	const day = 150
	shortDays(t, "dukat/register.go", day)
	v := network(t, 1)[0]
	v.start()
	v.reach(2)
	wallet := openWallet(t, v)
	key := v.operator
	me := sdk.AccAddress(key.PubKey().Address()).String()
	look := func() answers {
		t.Helper()
		all, problem := visit(t, "/api/realm?address="+me, nil)
		require.Empty(t, problem)
		return all["setOut"].(answers)
	}
	require.Equal(t, false, look()["mayHide"])
	require.Contains(t, signAndSend(t, key, answers{"do": "set_out", "unseen": true}), "no map of this planet yet")

	home, operator := filepath.Join(t.TempDir(), "wallet"), sdk.ValAddress(key.PubKey().Address()).String()
	helper, err := exec.Command(wallet, "helper", operator, "--home", home).Output()
	require.NoError(t, err)
	require.Empty(t, signAndSend(t, key, answers{"do": "offer_jobs", "jobs": []string{"maps", "proofs"}, "to": string(bytes.TrimSpace(helper))}))
	said := &bytes.Buffer{}
	work := exec.Command(wallet, "work", "--node", "http://"+v.rpc, "--home", home)
	work.Stdout, work.Stderr = said, said
	require.NoError(t, work.Start())
	t.Cleanup(func() {
		_ = work.Process.Signal(syscall.SIGTERM)
		_ = work.Wait()
		t.Logf("the computer said:\n%s", said)
	})
	require.True(t, assertWithin(4*day*time.Second, func() bool {
		time.Sleep(2 * time.Second)
		return look()["mayHide"] == true
	}), "the chain has a map")

	require.Empty(t, signAndSend(t, key, answers{"do": "set_out", "unseen": true}))
	v.reach(v.height() + 2)
	at := func() (x, y int) {
		t.Helper()
		place := look()["place"].(answers)
		return int(place["x"].(float64)), int(place["y"].(float64))
	}
	require.Equal(t, "ready", look()["state"])
	x, y := at()
	_, problem := visit(t, "/api/realm/begin", answers{"address": me, "sealed": true})
	require.Contains(t, problem, "first hidden walk")
	require.Contains(t, signAndSend(t, key, answers{"do": "walk_hidden"}), "choose where to walk first")
	_, problem = visit(t, "/api/realm/unseen", answers{"address": me, "x": x + 400, "y": y})
	require.Contains(t, problem, "cannot reach")

	taken := false
	for i := range 3 {
		by := ""
		if i == 2 {
			helpers := look()["unseen"].(answers)["helpers"].([]any)
			require.Len(t, helpers, 1)
			by = helpers[0].(answers)["operator"].(string)
			require.Equal(t, operator, by)
		}
		var made answers
		steps := 0
		ways := [][2]int{{80, 0}, {0, 80}, {-80, 0}, {0, -80}, {30, 0}, {0, 30}, {-30, 0}, {0, -30}}
		if !taken { // to what lies nearest, which can take more than one walk: a proof holds only so many blocks of the map
			sign := look()["unseen"].(answers)["found"].(answers)["signs"].([]any)[0].(answers)
			ways = [][2]int{{int(sign["x"].(float64)) - x, int(sign["y"].(float64)) - y}}
		}
		for _, way := range ways {
			ask := answers{"address": me, "x": x + way[0], "y": y + way[1], "helper": by}
			if made, problem = visit(t, "/api/realm/unseen", ask); problem != "" {
				continue // water or snow
			}
			began := time.Now()
			require.True(t, assertWithin(2*time.Minute, func() bool {
				time.Sleep(300 * time.Millisecond)
				made, problem = visit(t, "/api/realm/unseen", ask)
				return problem != "" || made["making"] == false
			}))
			require.Empty(t, problem)
			steps = int(made["steps"].(float64))
			t.Logf("proof %d of %d steps took %s", i+1, steps, time.Since(began))
			break
		}
		require.NotZero(t, steps)
		require.Empty(t, signAndSend(t, key, answers{"do": "walk_hidden"}))
		if by != "" {
			began := time.Now()
			require.True(t, assertWithin(3*time.Minute, func() bool {
				time.Sleep(time.Second)
				return look()["unseen"].(answers)["wish"] == nil
			}), "the validator's computer hands in the proof")
			t.Logf("the validator's computer took %s", time.Since(began))
		}
		nx, ny := at()
		require.NotEqual(t, [2]int{x, y}, [2]int{nx, ny})
		x, y = nx, ny
		require.EqualValues(t, i+1, look()["unseen"].(answers)["walks"])
		if taken {
			continue
		}
		good, _ := look()["unseen"].(answers)["found"].(answers)["good"].(string)
		if good == "" && i < 2 {
			continue
		}
		taken = true
		require.NotEmpty(t, good)
		require.Contains(t, signAndSend(t, key, answers{"do": "open_store", "goods": answers{"wood": 1}}), "not so much")
		require.Empty(t, signAndSend(t, key, answers{"do": "take_find"}))
		require.Equal(t, answers{"goods": answers{good: 5.0}}, look()["store"])
		require.Nil(t, look()["unseen"].(answers)["found"].(answers)["good"])
		require.Contains(t, signAndSend(t, key, answers{"do": "take_find"}), "taken this find already")
		require.Contains(t, signAndSend(t, key, answers{"do": "open_store", "goods": answers{good: 6}}), "not so much")
		require.Empty(t, signAndSend(t, key, answers{"do": "open_store", "goods": answers{good: 3}}))
		require.Equal(t, answers{"goods": answers{good: 2.0}}, look()["store"])
	}

	p, err := pilot.Trip(realm.Start{World: realm.World{Seed: "Pip"}, Player: me, Number: 1, X: x, Y: y, Friend: -1, Room: realm.LandsEach})
	require.NoError(t, err)
	first, problem := visit(t, "/api/realm/begin", answers{"address": me, "sealed": true})
	require.Empty(t, problem)
	require.EqualValues(t, []any{float64(x), float64(y)}, []any{first["x"], first["y"]})
	require.Equal(t, true, walk(t, me, p.Log)["over"])
	result, problem := carry(t, key, answers{"do": "trip"})
	require.Empty(t, problem)
	require.EqualValues(t, 1, result["lands"])
	require.Equal(t, "used", look()["state"])
}
