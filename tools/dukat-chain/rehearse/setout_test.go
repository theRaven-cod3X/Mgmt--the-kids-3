package rehearse

import (
	"fmt"
	"testing"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

// TestChanceSetsAWalletDown asks for a sealed place on the page, walks from it to a first camp and hands the trip in.
func TestChanceSetsAWalletDown(t *testing.T) {
	v := network(t, 1)[0]
	v.start()
	v.reach(2)
	openWallet(t, v)
	key := v.operator
	me, other := sdk.AccAddress(key.PubKey().Address()).String(), sdk.AccAddress(secp256k1.GenPrivKey().PubKey().Address()).String()
	look := func() answers {
		t.Helper()
		all, problem := visit(t, "/api/realm?address="+me, nil)
		require.Empty(t, problem)
		return all
	}
	all := look()
	require.Equal(t, "none", all["setOut"].(answers)["state"])
	require.Equal(t, []any{"0.2 DUKT", "0.4 DUKT", "0.8 DUKT", "1.6 DUKT"}, all["campFees"])
	_, problem := visit(t, "/api/realm/begin", answers{"address": me, "sealed": true})
	require.Contains(t, problem, "chance has not set you down")

	require.Empty(t, signAndSend(t, key, answers{"do": "set_out"}))
	v.reach(v.height() + 2)
	out := look()["setOut"].(answers)
	require.Equal(t, "ready", out["state"])
	require.NotZero(t, out["again"])
	place := out["place"].(answers)
	number := func(k string) int { n, _ := place[k].(float64); return int(n) }
	raft, _ := place["raft"].(bool)
	t.Logf("chance chose %d %d, on a raft: %v", number("x"), number("y"), raft)
	require.Contains(t, signAndSend(t, key, answers{"do": "set_out"}), "once a day")

	p, err := pilot.Trip(realm.Start{World: realm.World{Seed: "Pip"}, Player: me, Number: 1, X: number("x"), Y: number("y"), Raft: raft, Friend: -1, Room: realm.LandsEach})
	require.NoError(t, err)
	first, problem := visit(t, "/api/realm/begin", answers{"address": me, "sealed": true})
	require.Empty(t, problem)
	require.Equal(t, []any{place["x"], place["y"], raft, true}, []any{first["x"], first["y"], first["afloat"], first["sealed"]})
	require.Equal(t, true, walk(t, me, p.Log)["over"])
	result, problem := carry(t, key, answers{"do": "trip"})
	require.Empty(t, problem)
	require.EqualValues(t, 1, result["lands"])
	all = look()
	require.Equal(t, "used", all["setOut"].(answers)["state"])
	require.Nil(t, all["setOut"].(answers)["place"])
	require.Equal(t, []any{"0.4 DUKT", "0.8 DUKT", "1.6 DUKT"}, all["campFees"])

	// Now that it is over, others may meet the trip as an echo.
	heard, problem := visit(t, fmt.Sprintf("/api/realm/echoes?address=%s&start=%v", other, first["start"]), nil)
	require.Empty(t, problem)
	require.Len(t, heard["echoes"], 1)
}
