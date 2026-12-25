package rehearse

import (
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

// quickly is what "go build" needs besides, to make programs with short days.
var quickly []string

// shortDays builds a dukatd with other days: a harvest's in realm/build.go, because a ship is paid for by days of harvest,
// or a job's in dukat/register.go. Nothing else differs from the real program. The wallet of this test is built the
// same way.
func shortDays(t *testing.T, file string, seconds int) {
	t.Helper()
	dir := t.TempDir()
	source, err := filepath.Abs("../" + file)
	require.NoError(t, err)
	code, err := os.ReadFile(source)
	require.NoError(t, err)
	short := strings.Replace(string(code), "Day = 86_400\n", fmt.Sprintf("Day = %d\n", seconds), 1)
	require.NotEqual(t, string(code), short)
	require.NoError(t, os.WriteFile(filepath.Join(dir, "build.go"), []byte(short), 0o600))
	overlay, err := json.Marshal(map[string]any{"Replace": map[string]string{source: filepath.Join(dir, "build.go")}})
	require.NoError(t, err)
	require.NoError(t, os.WriteFile(filepath.Join(dir, "overlay.json"), overlay, 0o600))

	before := program
	program, quickly = filepath.Join(dir, "dukatd"), []string{"-overlay", filepath.Join(dir, "overlay.json")}
	t.Cleanup(func() { program, quickly = before, nil })
	out, err := exec.Command("go", append(append([]string{"build"}, quickly...), "-o", program, "../cmd/dukatd")...).CombinedOutput()
	require.NoError(t, err, string(out))
}

// TestAShipCrossesTheOcean builds a ship from the harvest of a planet, gives it away, and sails it there and back on the page.
func TestAShipCrossesTheOcean(t *testing.T) {
	shortDays(t, "realm/build.go", 1)
	v := network(t, 1)[0]
	v.start()
	v.reach(2)
	openWallet(t, v)
	opensPlanet(t, v)
	key, friend := v.operator, secp256k1.GenPrivKey()
	me, other := sdk.AccAddress(key.PubKey().Address()).String(), sdk.AccAddress(friend.PubKey().Address()).String()
	do := func(key *secp256k1.PrivKey, intent answers) answers {
		t.Helper()
		out, problem := carry(t, key, intent)
		require.Empty(t, problem, intent["do"])
		return out
	}
	there := func(address string) answers {
		t.Helper()
		all, problem := visit(t, "/api/realm?planet=1&address="+address, nil)
		require.Empty(t, problem)
		return all
	}

	require.Contains(t, signAndSend(t, key, answers{"do": "launch", "planet": 1, "name": "Argo"}), "200 wood")
	has := func(goods any, name string) float64 { n, _ := goods.(answers)[name].(float64); return n }
	land := there(me)["lands"].([]any)[0].(answers)
	t.Log("a day on the first land gives", land["daily"])
	for range 40 { // it may take more than the two weeks a harvest waits
		all := there(me)
		if has(all["goods"], "wood") >= 200 && has(all["goods"], "fish") >= 40 {
			break
		}
		time.Sleep(10 * time.Second)
		do(key, answers{"do": "harvest", "planet": 1, "lands": []any{land["number"]}})
	}
	do(key, answers{"do": "launch", "planet": 1, "name": "Argo"})
	do(key, answers{"do": "send", "to": other, "amount": "1"})
	do(key, answers{"do": "give_ship", "ship": 1, "to": other})
	require.Contains(t, signAndSend(t, key, answers{"do": "give_ship", "ship": 1, "to": other}), "not your ship")

	// Until the ship comes, its new owner can only look at the planet.
	all := there(other)
	require.Equal(t, false, all["reached"])
	begin := answers{"address": other, "planet": 1, "start": realm.Gates(all["seed"].(string))[0].Land()}
	_, problem := visit(t, "/api/realm/begin", begin)
	require.Contains(t, problem, "Sail there first")

	first, _ := visit(t, "/api/realm", nil)
	seeds := []string{first["seed"].(string), all["seed"].(string)}
	sail := func(from, to uint32, number uint64) {
		t.Helper()
		_, problem := visit(t, "/api/ships/sail", answers{"address": other, "ship": 1, "to": from})
		require.Contains(t, problem, "lies there already")
		_, problem = visit(t, "/api/ships/sail", answers{"address": other, "ship": 1, "to": to})
		require.Empty(t, problem)
		require.Contains(t, signAndSend(t, friend, answers{"do": "sail"}), "has not reached the other coast")
		_, log, err := pilot.Cross(realm.Passage{From: seeds[from], To: seeds[to], Length: realm.SeaLong(from, to), Player: other, Ship: 1, Number: number})
		require.NoError(t, err)
		var last answers
		for _, b := range log {
			for left := int(b>>4) + 1; left > 0; left -= 10 {
				last, problem = visit(t, "/api/ships/steer", answers{"address": other, "way": b & 15, "times": min(left, 10)})
				require.Empty(t, problem)
			}
		}
		require.Equal(t, true, last["arrived"])
		require.Equal(t, to > 0, do(friend, answers{"do": "sail"})["first"] == true)
		require.NotEmpty(t, signAndSend(t, friend, answers{"do": "sail"}), "a voyage counts once")
	}
	sail(1, 0, 1)
	sail(0, 1, 2)
	harbour, problem := visit(t, "/api/ships?address="+other, nil)
	require.Empty(t, problem)
	require.Nil(t, harbour["voyage"])
	ship := harbour["ships"].([]any)[0].(answers)
	require.Equal(t, []any{"Argo", 1.0, 2.0, 256.0}, []any{ship["name"], ship["planet"], ship["voyages"], ship["longest"]})
	require.Equal(t, true, there(other)["reached"])
	_, problem = visit(t, "/api/realm/begin", begin)
	require.Empty(t, problem)

	// Past the eastern edge lies a part that nobody has seen. The planet grows by it.
	east, _ := realm.PartSeed(seeds[1], 1, 0)
	_, problem = visit(t, "/api/ships/sail", answers{"address": other, "ship": 1, "beyond": 2})
	require.Empty(t, problem)
	_, log, err := pilot.Cross(realm.Passage{From: seeds[1], To: east, Length: 256, Player: other, Ship: 1, Number: 3})
	require.NoError(t, err)
	for _, b := range log {
		for left := int(b>>4) + 1; left > 0; left -= 10 {
			_, problem = visit(t, "/api/ships/steer", answers{"address": other, "way": b & 15, "times": min(left, 10)})
			require.Empty(t, problem)
		}
	}
	found := do(friend, answers{"do": "sail"})
	require.Equal(t, []any{true, true, 2.0}, []any{found["first"], found["found"], found["planet"]})
	planets, problem := visit(t, "/api/planets?address="+other, nil)
	require.Empty(t, problem)
	require.Equal(t, true, planets["endless"])
	part := planets["planets"].([]any)[2].(answers)
	require.Equal(t, []any{1.0, 1.0, 0.0, true, false}, []any{part["of"], part["east"], part["south"], part["found"], part["mine"]})
	require.Contains(t, part["name"], ", 1 east")
	_, problem = visit(t, "/api/realm/begin", answers{"address": other, "planet": 2, "start": realm.Gates(east)[0].Land()})
	require.Empty(t, problem)
}
