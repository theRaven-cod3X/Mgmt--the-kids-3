package rehearse

import (
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

// TestThreeWalletsBuildABridge plays it on the page: three wallets walk, harvest and take a role each. One alone cannot
// finish it, and a wallet without a vote cannot help. Then a trip begins that knows the bridge.
func TestThreeWalletsBuildABridge(t *testing.T) {
	shortDays(t, "realm/build.go", 1)
	v := network(t, 1)[0]
	mayor, ferryman, puzzler, stranger := v.operator, secp256k1.GenPrivKey(), secp256k1.GenPrivKey(), secp256k1.GenPrivKey()
	name := func(key *secp256k1.PrivKey) string { return sdk.AccAddress(key.PubKey().Address()).String() }
	changeAssembly(t, v, func(a answers) { a["members"] = []string{name(mayor), name(ferryman), name(puzzler)} })
	v.start()
	v.reach(2)
	openWallet(t, v)
	do := func(key *secp256k1.PrivKey, intent answers) answers {
		t.Helper()
		out, problem := carry(t, key, intent)
		require.Empty(t, problem, intent["do"])
		return out
	}
	look := func(key *secp256k1.PrivKey) answers {
		t.Helper()
		all, problem := visit(t, "/api/realm?address="+name(key), nil)
		require.Empty(t, problem)
		return all
	}
	role := func(key *secp256k1.PrivKey, n int) answers { return look(key)["roles"].([]any)[n-1].(answers) }
	help := func(n int, more answers) answers {
		ask := answers{"do": "help_bridge", "role": n, "name": "Bohuš", "swap": true}
		for k, one := range more {
			ask[k] = one
		}
		return ask
	}

	require.Contains(t, role(mayor, 1)["why"], "own land")
	require.Contains(t, role(mayor, 2)["why"], "own ship")
	require.Contains(t, role(mayor, 3)["why"], "animal")
	gates := realm.Gates("Pip")[2:]
	for i, key := range []*secp256k1.PrivKey{mayor, ferryman, puzzler} {
		if key != mayor {
			do(mayor, answers{"do": "send", "to": name(key), "amount": "2"})
		}
		for _, gate := range gates[i:] {
			p, err := pilot.Trip(realm.Start{World: realm.World{Seed: "Pip"}, Player: name(key), Number: 1, X: gate.X, Y: gate.Y, Friend: -1, Room: realm.LandsEach})
			if err != nil {
				continue // too little around this temple
			}
			_, problem := visit(t, "/api/realm/begin", answers{"address": name(key), "start": gate.Land()})
			require.Empty(t, problem)
			walk(t, name(key), p.Log)
			if do(key, answers{"do": "trip"})["lands"] == 1.0 {
				break
			}
		}
	}
	land := func(key *secp256k1.PrivKey) any { return role(key, 1)["with"] }
	for range 7 { // a harvest waits for two of these weeks, and here a day is a second
		time.Sleep(12 * time.Second)
		for _, key := range []*secp256k1.PrivKey{mayor, ferryman} {
			do(key, answers{"do": "harvest", "lands": []any{land(key)}})
		}
	}
	do(ferryman, answers{"do": "launch", "name": "Vltava"})

	do(mayor, answers{"do": "send", "to": name(stranger), "amount": "2"})
	require.Equal(t, false, look(stranger)["votes"])
	require.Contains(t, signAndSend(t, stranger, help(1, nil)), "only members of the Assembly")
	require.Equal(t, true, look(mayor)["votes"])

	do(mayor, help(1, answers{"land": land(mayor)}))
	seen := look(mayor)
	require.Nil(t, seen["roles"], "one role is enough")
	bridge := func(key *secp256k1.PrivKey) answers { return look(key)["bridges"].([]any)[0].(answers) }
	require.Equal(t, true, bridge(mayor)["builders"].([]any)[0].(answers)["mine"])
	require.Equal(t, false, bridge(ferryman)["builders"].([]any)[0].(answers)["mine"])
	require.Contains(t, signAndSend(t, mayor, help(2, answers{"ship": 1})), "three different members")
	do(mayor, answers{"do": "leave_bridge"})
	require.Empty(t, bridge(mayor)["builders"])
	require.Equal(t, seen["bridge"], look(mayor)["bridge"])
	do(mayor, help(1, answers{"land": land(mayor)}))

	about := answers{"address": name(puzzler)}
	puzzle, problem := visit(t, "/api/realm/bridge", about)
	require.Empty(t, problem)
	require.EqualValues(t, 2, puzzle["missing"])
	added := pilot.Answer(realm.BridgePuzzle("Pip", 0, name(puzzler)))
	about["added"] = [][2]int{{0, 0}}
	said, _ := visit(t, "/api/realm/bridge", about)
	require.Equal(t, false, said["solved"])
	about["added"] = added
	said, _ = visit(t, "/api/realm/bridge", about)
	require.Equal(t, true, said["solved"])
	answer := []byte{}
	for _, c := range added {
		answer = append(answer, byte(c[1]<<4|c[0]))
	}
	require.Equal(t, false, do(puzzler, help(3, answers{"answer": answer}))["finished"])

	begin := answers{"address": name(puzzler), "start": gates[0].Land()}
	first, problem := visit(t, "/api/realm/begin", begin)
	require.Empty(t, problem)
	require.EqualValues(t, 0, first["bridges"])
	require.Equal(t, true, do(ferryman, help(2, answers{"ship": role(ferryman, 2)["with"]}))["finished"])
	require.Equal(t, true, bridge(stranger)["stands"])
	walk(t, name(puzzler), realm.Log{realm.Home})
	do(puzzler, answers{"do": "trip"}) // it began before the bridge stood, and still counts

	next, problem := visit(t, "/api/realm/begin", begin)
	require.Empty(t, problem)
	require.EqualValues(t, 1, next["bridges"])
	walk(t, name(puzzler), realm.Log{realm.Home})
	do(puzzler, answers{"do": "trip"})
	require.EqualValues(t, 3, look(puzzler)["trips"])
}
