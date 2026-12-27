package app

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	abci "github.com/cometbft/cometbft/abci/types"
	"github.com/stretchr/testify/require"

	wasmtypes "github.com/CosmWasm/wasmd/x/wasm/types"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/ballot"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// These tests run the contracts the program carries, inside the real chain program.

const day = 24 * time.Hour

// dao is a chain with an Assembly: a Founder, two more members, and an outsider.
type dao struct {
	*chain
	founder, ana, ben, outsider *secp256k1.PrivKey
	proposals, queued           int
}

func newDAO(t *testing.T, validators int) *dao {
	d := &dao{founder: secp256k1.GenPrivKey(), ana: secp256k1.GenPrivKey(), ben: secp256k1.GenPrivKey(), outsider: secp256k1.GenPrivKey()}
	d.chain = newChain(t, validators, func(state map[string]json.RawMessage, a *App) {
		var members []string
		for _, key := range []*secp256k1.PrivKey{d.founder, d.ana, d.ben, d.outsider} {
			give(account(key), 5000)(state, a)
			if key != d.outsider {
				members = append(members, account(key).String())
			}
		}
		f, err := NewFounding(members, false, nil)
		require.NoError(t, err)
		require.NoError(t, a.addAssembly(state, f))
	})
	return d
}

func (d *dao) call(key *secp256k1.PrivKey, contract uint64, msg object) *abci.ExecTxResult {
	d.t.Helper()
	data, err := json.Marshal(msg)
	require.NoError(d.t, err)
	return d.send(key, &wasmtypes.MsgExecuteContract{Sender: account(key).String(), Contract: contractAddress(contract).String(), Msg: data})
}

func (d *dao) ok(res *abci.ExecTxResult) {
	d.t.Helper()
	require.Zero(d.t, res.Code, res.Log)
}

func (d *dao) propose(kind string, actions ...object) *abci.ExecTxResult {
	d.t.Helper()
	if actions == nil {
		actions = []object{}
	}
	res := d.call(d.founder, assemblyCode, object{"propose": object{"kind": kind, "title": "A decision", "summary": "What it does.", "actions": actions}})
	if res.Code == 0 {
		d.proposals++
	}
	return res
}

// adopt takes the last proposal through the deliberation, a vote and the queue.
func (d *dao) adopt() {
	d.t.Helper()
	d.block(21*day, nil)
	var p struct {
		Kind   string
		Rounds []object
	}
	require.NoError(d.t, d.read(d.ctx(), assemblyCode, object{"proposal": object{"id": d.proposals}}, &p))
	voters := []*secp256k1.PrivKey{d.founder, d.ana, d.ben}
	if len(p.Rounds) > 1 { // the second vote comes a month after the first
		for _, key := range voters {
			d.ok(d.call(key, assemblyCode, object{"vote": object{"id": d.proposals, "choice": "yes"}}))
		}
		d.block(44*day, nil)
	}
	for _, key := range voters {
		vote := object{"vote": object{"id": d.proposals, "choice": "yes"}}
		if p.Kind == "recall" { // a secret ballot
			vote = object{"seal": object{"id": d.proposals, "hash": testSecret(key).Seal("yes")}}
		}
		d.ok(d.call(key, assemblyCode, vote))
	}
	d.block(14*day, nil)
	if p.Kind == "recall" {
		for _, key := range voters {
			// On a computer that has just started and never saw this ballot before its block, not even the last one.
			tx := d.ballotTx(ballot.Proposal, uint64(d.proposals), testSecret(key), "yes")
			d.teller = ballot.Teller{Seals: d.teller.Seals, Opened: d.teller.Opened, Count: d.teller.Count}
			d.ok(d.block(5*time.Second, nil, tx).TxResults[0])
		}
	}
	d.ok(d.call(d.founder, assemblyCode, object{"queue": object{"id": d.proposals}}))
	d.queued++
}

// carryOut may be sent by anyone.
func (d *dao) carryOut() *abci.ExecTxResult {
	d.t.Helper()
	return d.call(d.outsider, timelockCode, object{"execute": object{"id": d.queued}})
}

func (d *dao) decideByVote(wait time.Duration, kind string, actions ...object) {
	d.t.Helper()
	d.ok(d.propose(kind, actions...))
	d.adopt()
	if wait > 0 {
		require.Contains(d.t, d.carryOut().Log, "Not before")
		d.block(wait, nil)
	}
	d.ok(d.carryOut())
}

func TestTheAssemblyGrantsAndRecallsAValidator(t *testing.T) {
	d := newDAO(t, 4)
	grant := func(key *secp256k1.PrivKey) object {
		return object{"grant_licence": object{"operator": operator(key), "until": start.AddDate(3, 0, 0).Unix()}}
	}
	require.Contains(t, d.send(d.ana, create(d.ana, 1000, 1000, "0.1")).Log, "needs a licence")
	d.decideByVote(3*day, "ordinary", grant(d.ana))
	d.ok(d.send(d.ana, create(d.ana, 1000, 1000, "0.1")))
	require.False(t, d.jailed(d.ana))

	// A vote cannot make an outsider a validator: the chain asks the member list.
	d.ok(d.propose("ordinary", grant(d.outsider)))
	d.adopt()
	d.block(3*day, nil)
	require.Contains(t, d.carryOut().Log, "only a member")

	// Taking a licence back needs two thirds, and then it happens at once.
	recall := object{"revoke_licence": object{"operator": operator(d.ana)}}
	require.Contains(t, d.propose("ordinary", recall).Log, "two thirds")
	require.Contains(t, d.propose("recall", grant(d.ana)).Log, "removes a person")
	d.decideByVote(0, "recall", recall)
	require.False(t, d.jailed(d.ana), "in the same block nothing moves yet")
	d.block(5*time.Second, nil)
	require.True(t, d.jailed(d.ana))
}

func TestTheAssemblyPaysForTraining(t *testing.T) {
	d := newDAO(t, 1)
	treasury := d.balance(assemblyAddress())
	require.Equal(t, int64(supply-reserve-1100*udukat-4*5000*udukat), treasury, "the timelock holds the treasury")
	fund := func(pool string, dukaty int64) object {
		return object{"fund_pool": object{"pool": pool, "amount": object{"denom": dukat.Denom, "amount": fmt.Sprint(dukaty * udukat)}}}
	}
	result := strings.Repeat("a1", 32)
	d.decideByVote(7*day, "ordinary", fund("training", 100), object{"post_task": object{"id": "faq-1", "reward": fmt.Sprint(60 * udukat),
		"spec_hash": result, "auditor": account(d.founder).String(), "trainers_needed": 2}})
	require.Equal(t, treasury-100*udukat, d.balance(assemblyAddress()))

	submit := func(key *secp256k1.PrivKey) *abci.ExecTxResult {
		return d.send(key, &dukat.MsgSubmitWork{Trainer: account(key).String(), Id: "faq-1", Seal: dukat.Seal("faq-1", account(key), result)})
	}
	require.Contains(t, submit(d.outsider).Log, "trainers are members")
	d.ok(submit(d.ana))
	d.ok(submit(d.ben))
	before := d.balance(account(d.ana))
	d.ok(d.send(d.founder, &dukat.MsgAcceptWork{Auditor: account(d.founder).String(), Id: "faq-1", ResultHash: result}))
	require.Equal(t, before+30*udukat, d.balance(account(d.ana)))

	// The validators' reserve gets at most 3% of the treasury a year, however it is split.
	require.Contains(t, d.propose("ordinary", fund("validators", 400_000)).Log, "At most 3%")
	d.decideByVote(7*day, "ordinary", fund("validators", 200_000))
	require.Contains(t, d.propose("ordinary", fund("validators", 200_000)).Log, "At most 3%")
}

func TestCodeComesOnlyByVote(t *testing.T) {
	d := newDAO(t, 1)
	// New code the chain has not seen: the member list with one more, empty section.
	list, err := compiledContracts.ReadFile("wasm/dao_members.wasm")
	require.NoError(t, err)
	code := append(slices.Clone(list), 0, 2, 1, 'x')
	sum := fmt.Sprintf("%x", sha256.Sum256(code))
	who := account(d.founder).String()
	store := func() *abci.ExecTxResult { return d.send(d.founder, &dukat.MsgStoreContract{Sender: who, Wasm: code}) }

	require.NotZero(t, d.send(d.founder, &wasmtypes.MsgStoreCode{Sender: who, WASMByteCode: code}).Code, "x/wasm lets nobody upload")
	require.Contains(t, store().Log, "has not approved this code")
	require.Contains(t, d.propose("ordinary", object{"approve_code": object{"checksum": sum}}).Log, "like a change to the Charter")
	d.decideByVote(14*day, "charter", object{"approve_code": object{"checksum": sum}})
	d.ok(store())
	info := d.wasm.GetCodeInfo(d.ctx(), civicCode+1)
	require.NotNil(t, info)
	require.Equal(t, sum, fmt.Sprintf("%x", info.CodeHash))

	// A vote can start it. The timelock is its admin, and the approval of other code does not count.
	begin := func(code uint64, label string) object {
		init, err := json.Marshal(object{"timelock": assemblyAddress().String(), "founder": who, "initial": []string{who}, "daily_cap": 0})
		require.NoError(t, err)
		return object{"instantiate": object{"code_id": code, "label": label, "msg": init}}
	}
	require.Contains(t, d.propose("ordinary", begin(civicCode+1, " ")).Log, "has a name")
	d.decideByVote(3*day, "ordinary", begin(civicCode+1, "guests"))
	var guests []string
	d.wasm.IterateContractsByCode(d.ctx(), civicCode+1, func(at sdk.AccAddress) bool { guests = append(guests, at.String()); return false })
	require.Len(t, guests, 1)
	made := d.wasm.GetContractInfo(d.ctx(), sdk.MustAccAddressFromBech32(guests[0]))
	require.Equal(t, []string{"guests", assemblyAddress().String(), assemblyAddress().String()}, []string{made.Label, made.Admin, made.Creator})
	d.ok(d.propose("ordinary", begin(membersCode, "a copy")))
	d.adopt()
	d.block(3*day, nil)
	require.Contains(t, d.carryOut().Log, "approved by vote")

	// Nobody else can, not even the Founder.
	init := []byte(`{"timelock":"` + who + `","founder":"` + who + `","initial":[],"daily_cap":0}`)
	require.NotZero(t, d.send(d.founder, &wasmtypes.MsgInstantiateContract{Sender: who, Admin: who, CodeID: civicCode + 1, Label: "books", Msg: init}).Code)
	require.NotZero(t, d.send(d.founder, &wasmtypes.MsgInstantiateContract{Sender: who, Admin: who, CodeID: timelockCode, Label: "mine", Msg: init}).Code)
	require.NotZero(t, d.send(d.founder, &wasmtypes.MsgUpdateAdmin{Sender: who, NewAdmin: who, Contract: contractAddress(membersCode).String()}).Code)
	for code := uint64(membersCode); code <= civicCode; code++ {
		require.Equal(t, assemblyAddress().String(), d.wasm.GetContractInfo(d.ctx(), contractAddress(code)).Admin)
	}
}

func TestNobodySpeaksForTheAssembly(t *testing.T) {
	d := newDAO(t, 1)
	term := start.AddDate(3, 0, 0).Unix()
	for name, res := range map[string]*abci.ExecTxResult{
		"the timelock's own queue": d.call(d.founder, timelockCode, object{"queue": object{"proposal_id": 1, "kind": "ordinary", "counted_at": 0,
			"actions": []object{{"grant_licence": object{"operator": operator(d.founder), "until": term}}}}}),
		"the message itself": d.send(d.founder, &dukat.MsgGrantLicence{Authority: account(d.founder).String(), Operator: operator(d.founder), Until: term}),
		"the member list":    d.call(d.founder, membersCode, object{"update_members": object{"add": []string{account(d.outsider).String()}, "remove": []string{}}}),
	} {
		require.NotZero(t, res.Code, name)
	}
	require.Contains(t, d.propose("ordinary", object{"set_inflation": object{"rate": "0.01"}}).Log, "no contract")
}

func TestTheAssemblyStakesTheTreasury(t *testing.T) {
	d := newDAO(t, 4)
	treasury := d.balance(assemblyAddress())
	stake := func(dukaty int64) object {
		return object{"stake_treasury": object{"amount": fmt.Sprint(dukaty * udukat)}}
	}
	require.Contains(t, d.propose("ordinary", stake(1_000_000)).Log, "change to the Charter")
	d.decideByVote(7*day, "ordinary", stake(400_000))
	require.Equal(t, treasury-400_000*udukat, d.balance(assemblyAddress()))
	for _, key := range d.operators {
		require.Equal(t, int64(101_000*udukat), d.stake(key))
	}
}

func TestQuickDaysAreForWorkshops(t *testing.T) {
	members := []string{account(secp256k1.GenPrivKey()).String()}
	f, err := NewFounding(members, true, nil)
	require.NoError(t, err)
	c := newChain(t, 1, func(state map[string]json.RawMessage, a *App) { require.NoError(t, a.addAssembly(state, f)) })
	answer, err := c.wasm.QuerySmart(c.ctx(), assemblyAddress(), []byte(`{"config":{}}`))
	require.NoError(t, err)
	require.Contains(t, string(answer), `"day_secs":60`)
}

func TestALostFounderWalletStopsNoDecision(t *testing.T) {
	d := newDAO(t, 4)
	d.ok(d.propose("ordinary", object{"update_members": object{"add": []string{account(d.outsider).String()}, "remove": []string{}}}))
	// From here on the Founder's key is gone.
	d.block(21*day, nil)
	for _, key := range []*secp256k1.PrivKey{d.ana, d.ben} {
		d.ok(d.call(key, assemblyCode, object{"vote": object{"id": d.proposals, "choice": "yes"}}))
	}
	queue := object{"queue": object{"id": d.proposals}}
	d.block(14*day, nil)
	require.Contains(t, d.call(d.ana, assemblyCode, queue).Log, "14 days after the vote")
	d.block(14*day, nil)
	require.Contains(t, d.call(d.outsider, assemblyCode, queue).Log, "Only a member")
	d.ok(d.call(d.ana, assemblyCode, queue))
	d.queued++
	require.Contains(t, d.carryOut().Log, "Not before")
	d.block(3*day, nil)
	d.ok(d.carryOut())
}
