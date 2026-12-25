package app

import (
	"encoding/json"
	"slices"
	"testing"

	wasmtypes "github.com/CosmWasm/wasmd/x/wasm/types"
	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// Pay for jury duty (the Charter, Part IX), on the chain itself with the compiled contracts: a vote names the amount
// and fills the juries' purse, a verdict makes the pay owed, and each juror takes it without paying a fee.
func TestJurorsArePaidFromAPurseTheAssemblyFills(t *testing.T) {
	d, members := juryDAO(t)
	purse := contractAddress(juryCode)
	type owed struct {
		Owed      string `json:"owed"`
		OwedToAll string `json:"owed_to_all"`
		Purse     string `json:"purse"`
	}
	pay := func(who string) (p owed) {
		require.NoError(t, d.read(d.ctx(), juryCode, object{"pay": object{"addr": who}}, &p))
		return p
	}
	claim := func(key *secp256k1.PrivKey) *wasmtypes.MsgExecuteContract {
		return &wasmtypes.MsgExecuteContract{Sender: account(key).String(), Contract: purse.String(), Msg: must1(json.Marshal(object{"claim_pay": object{}}))}
	}
	decide := func(actions ...object) {
		d.ok(d.propose("ordinary", actions...))
		d.block(21*day, nil)
		for _, key := range members[:5] {
			d.ok(d.call(key, assemblyCode, object{"vote": object{"id": d.proposals, "choice": "yes"}}))
		}
		d.block(14*day, nil)
		d.ok(d.call(d.founder, assemblyCode, object{"queue": object{"id": d.proposals}}))
		d.queued++
	}
	rules := func(pay string) object {
		return object{"set_jury_rules": object{"rules": object{"seats": 25, "days": 7, "share": "0.6", "pay": pay}}}
	}

	// The first rules name no pay, and no vote can name more than 10 dukáty.
	var config struct {
		Rules struct{ Pay string }
	}
	require.NoError(t, d.read(d.ctx(), juryCode, object{"config": object{}}, &config))
	require.Equal(t, "0", config.Rules.Pay)
	require.Contains(t, d.propose("ordinary", rules("10000001")).Log, "at most 10")

	// One vote names 2 dukáty for each juror and moves 6 to the purse. A spend waits seven days.
	treasury := d.balance(assemblyAddress())
	decide(rules("2000000"), object{"spend": object{"to": purse.String(), "amount": object{"denom": dukat.Denom, "amount": "6000000"}}})
	d.block(3*day, nil)
	require.Contains(t, d.carryOut().Log, "Not before")
	d.block(4*day, nil)
	d.ok(d.carryOut())
	require.Equal(t, int64(6_000_000), d.balance(purse))
	require.Equal(t, treasury-6_000_000, d.balance(assemblyAddress()))

	// A jury of 25 gives its verdict. Each juror is owed 2 dukáty, and the member who brought the case nothing.
	world, text := syntheticWorld(t)
	d.ok(d.send(d.ana, &dukat.MsgRecordWorld{Sender: account(d.ana).String(), World: text}))
	d.ok(d.call(d.ana, juryCode, object{"open": object{"matter": object{"fact": object{"world": world, "kind": "Myth", "value": "Icarus"}}}}))
	d.judge(1, "true", members)
	var jurors []*secp256k1.PrivKey
	for _, key := range members {
		if slices.Contains(d.jury(1).Jurors, juror{account(key).String()}) {
			jurors = append(jurors, key)
		}
	}
	require.Len(t, jurors, 25)
	require.Equal(t, owed{"2000000", "50000000", "6000000"}, pay(account(jurors[0]).String()))
	require.Equal(t, "0", pay(account(d.ana).String()).Owed)

	// Taking the pay is free, like the duty itself: the treasury pays the fee.
	for _, key := range jurors[:3] {
		mine, treasury := d.balance(account(key)), d.balance(assemblyAddress())
		d.ok(d.free(key, 1_000_000, 1_100, claim(key)))
		require.Equal(t, mine+2_000_000, d.balance(account(key)))
		require.Equal(t, treasury-1_100, d.balance(assemblyAddress()))
	}
	require.Contains(t, d.send(jurors[0], claim(jurors[0])).Log, "No pay", "nobody is paid twice")
	require.Contains(t, d.send(d.ana, claim(d.ana)).Log, "No pay")

	// The purse is empty, and what it could not pay stays owed until the next vote fills it.
	require.Contains(t, d.send(jurors[3], claim(jurors[3])).Log, "purse is empty")
	require.Equal(t, owed{"2000000", "44000000", "0"}, pay(account(jurors[3]).String()))
	decide(object{"spend": object{"to": purse.String(), "amount": object{"denom": dukat.Denom, "amount": "44000000"}}})
	d.block(7*day, nil)
	d.ok(d.carryOut())
	for _, key := range jurors[3:] {
		d.ok(d.send(key, claim(key)))
	}
	require.Equal(t, owed{"0", "0", "0"}, pay(account(jurors[3]).String()))
	require.Zero(t, d.balance(purse))
}
