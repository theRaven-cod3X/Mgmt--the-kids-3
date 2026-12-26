package rehearse

import (
	"encoding/base64"
	"testing"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"
)

// TestACityWithASpiritAnimal records an animal and saves a city on a land, on the page and with a wallet's signature.
func TestACityWithASpiritAnimal(t *testing.T) {
	v := network(t, 1)[0]
	v.start()
	v.reach(2)
	openWallet(t, v)
	key := v.operator
	me := sdk.AccAddress(key.PubKey().Address()).String()
	get := func(path string) answers {
		t.Helper()
		all, problem := visit(t, path+"?address="+me, nil)
		require.Empty(t, problem)
		return all
	}
	require.Empty(t, get("/api/spirit")["spirit"])
	require.Contains(t, signAndSend(t, key, answers{"do": "spirit", "spirit": answers{"animal": "cat"}}), "twelve animals")
	require.Contains(t, signAndSend(t, key, answers{"do": "spirit"}), "which animal")
	rat := answers{"animal": "rat", "element": "wood", "own": true}
	draft, problem := visit(t, "/api/prepare", answers{"address": me, "publicKey": key.PubKey().Bytes(), "intent": answers{"do": "spirit", "spirit": rat}})
	require.Empty(t, problem)
	require.Contains(t, draft["readable"], "I play as the wood rat, the animal of the year I was born in. Everybody can see it", "the wallet says what it signs")
	require.Empty(t, signAndSend(t, key, answers{"do": "spirit", "spirit": rat}))
	require.Equal(t, rat, get("/api/spirit")["spirit"])
	require.NotEmpty(t, signAndSend(t, key, answers{"do": "spirit", "spirit": rat}), "it is there already")
	require.Empty(t, signAndSend(t, key, answers{"do": "spirit", "spirit": answers{"animal": "rabbit"}}))
	require.Equal(t, answers{"animal": "rabbit"}, get("/api/spirit")["spirit"], "a changed one leaves nothing of the old behind")
	require.Empty(t, signAndSend(t, key, answers{"do": "spirit", "spirit": rat}))

	require.Empty(t, get("/api/cities")["lands"])
	start, trip := aTrip(t, me)
	_, problem = visit(t, "/api/realm/begin", answers{"address": me, "start": start})
	require.Empty(t, problem)
	walk(t, me, trip)
	require.Empty(t, signAndSend(t, key, answers{"do": "trip"}))
	land := func() answers {
		t.Helper()
		all := get("/api/cities")
		require.EqualValues(t, 10, all["days"])
		require.Len(t, all["lands"], 1)
		return all["lands"].([]any)[0].(answers)
	}
	one := land()
	require.Len(t, one["kinds"], 96*96)
	require.Len(t, one["heights"], 96*96)
	require.Nil(t, one["city"])
	save := func(number int, log ...byte) string {
		t.Helper()
		return signAndSend(t, key, answers{"do": "save_city", "land": one["land"], "number": number, "log": base64.StdEncoding.EncodeToString(log)})
	}
	require.Empty(t, save(0, 0xa0, 0x02, 0)) // a day in which nobody does anything
	city := land()["city"].(answers)
	require.EqualValues(t, 480+24*60, city["minutes"])
	require.Equal(t, answers{"animal": "rat", "yours": true}, city["turn"].(answers)["spirit"], "the animal comes along with the next number")
	require.Empty(t, save(1, 0, 1, 2, 50, 40)) // one plot of road, in a block of its own
	require.Len(t, land()["city"].(answers)["items"], len(city["items"].([]any))+1)
	require.Contains(t, save(1, 0xa0, 0x02, 0), "saved 2 times")

	// One signature of the wallet, and for a day a key on this computer hands the steps in.
	step := func(number int, log ...byte) answers {
		t.Helper()
		all, problem := visit(t, "/api/cities", answers{"address": me, "step": answers{"land": one["land"], "number": number, "log": base64.StdEncoding.EncodeToString(log)}})
		require.Empty(t, problem)
		return all
	}
	require.Equal(t, answers{"ended": true}, step(2, 0, 1, 2, 50, 39), "nobody has let a key do this")
	first := answers{"do": "save_city", "appoint": true, "land": one["land"], "number": 2, "log": base64.StdEncoding.EncodeToString([]byte{0, 1, 2, 50, 39})}
	draft, problem = visit(t, "/api/prepare", answers{"address": me, "publicKey": key.PubKey().Bytes(), "intent": first})
	require.Empty(t, problem)
	require.Contains(t, draft["readable"], "For one day, a key on this computer may hand in my cities' steps, 0.01 DUKT each")
	require.Empty(t, signAndSend(t, key, first))
	for k := range 3 {
		done := step(3+k, 0, 1, 2, 50, byte(38-k))
		require.NotZero(t, done["height"], done)
		t.Log("a step by the key costs the network's fee of", done["fee"])
	}
	require.Len(t, land()["city"].(answers)["items"], len(city["items"].([]any))+5)
	require.Contains(t, step(6, 0, 1, 2, 44, 44)["refused"], "not possible", "the chain says no, and that is an answer")
	require.Contains(t, step(3, 0, 1, 2, 50, 30)["refused"], "saved 6 times")
	require.EqualValues(t, 6, land()["saves"])
}
