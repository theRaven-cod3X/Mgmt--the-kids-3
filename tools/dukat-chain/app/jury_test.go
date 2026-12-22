package app

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os/exec"
	"slices"
	"strings"
	"testing"
	"time"

	abci "github.com/cometbft/cometbft/abci/types"
	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// What a jury's case looks like from outside.
type juryCase struct {
	Stage    string
	Seed     *string
	LotFirst uint64 `json:"lot_first"`
	LotLast  uint64 `json:"lot_last"`
	Seats    int
	Needed   int
	Jury     []string
	Yes, No  int
	Verdict  *string
}

type motion struct {
	Kind   string
	Rounds []struct {
		Opens, Closes int64
		Yes           int
	}
	Status any
	Void   int `json:"rounds_void"`
}

func (d *dao) look(code uint64, question object, answer any) {
	d.t.Helper()
	require.NoError(d.t, d.read(d.ctx(), code, question, answer))
}

func (d *dao) caseNow(id int) (c juryCase) {
	d.t.Helper()
	d.look(juryCode, object{"case": object{"id": id}}, &c)
	return c
}

func (d *dao) motion() (m motion) {
	d.t.Helper()
	d.look(assemblyCode, object{"proposal": object{"id": d.proposals}}, &m)
	return m
}

func (d *dao) claim(key *secp256k1.PrivKey) *abci.ExecTxResult {
	d.t.Helper()
	return d.call(key, juryCode, object{"claim": object{"proposal": d.proposals, "promise": 2, "reasons": "It gives one person a veto."}})
}

// seat waits for the lot and draws the jury.
func (d *dao) seat(id int) juryCase {
	d.t.Helper()
	for d.LastBlockHeight() < int64(d.caseNow(id).LotLast) {
		d.block(time.Second, nil)
	}
	d.ok(d.call(d.outsider, juryCode, object{"draw": object{"case": id}}))
	c := d.caseNow(id)
	require.Equal(d.t, "sitting", c.Stage)
	require.Len(d.t, c.Jury, c.Seats)
	return c
}

// answer lets so many of the jurors who have not answered yet give this answer.
func (d *dao) answer(id int, jury []string, answers ...string) {
	d.t.Helper()
	for i, a := range answers {
		key := d.all[slices.IndexFunc(d.all, func(k *secp256k1.PrivKey) bool { return account(k).String() == jury[i] })]
		d.ok(d.call(key, juryCode, object{"answer": object{"case": id, "answer": a}}))
	}
}

func times(n int, answer string) []string { return slices.Repeat([]string{answer}, n) }

func TestTheLotIsOneBitOfEveryBlock(t *testing.T) {
	c := newChain(t, 1, nil)
	bits := func(first uint64) string {
		out := make([]byte, 8)
		for i := range 64 {
			hash := blockHash(int64(first) + int64(i))
			out[i/8] = out[i/8]<<1 | hash[31]&1
		}
		return hex.EncodeToString(out)
	}
	for c.LastBlockHeight() < 191 {
		c.block(time.Second, nil)
	}
	for height, first := range map[uint64]uint64{0: 1, 1: 65, 64: 65, 65: 129, 127: 129, 128: 129} {
		lot, err := c.Dukat.LotAfter(c.ctx(), height)
		require.NoError(t, err)
		require.Equal(t, []uint64{first, first + 63}, []uint64{lot.First, lot.Last}, "after %d", height)
		if first == 129 {
			require.Nil(t, lot.Seed, "one block is missing")
		} else {
			require.Equal(t, bits(first), *lot.Seed)
		}
	}
	c.block(time.Second, nil)
	lot, err := c.Dukat.LotAfter(c.ctx(), 100)
	require.NoError(t, err)
	require.Equal(t, bits(129), *lot.Seed)
}

func TestAJuryIsDrawnByALotAnyoneCanRedo(t *testing.T) {
	d := newDAO(t, 1, 107) // 110 members, so the draw takes two pages
	d.ok(d.propose("ordinary", object{"set_maturity": object{"days": 10}}))
	require.Contains(t, d.claim(d.outsider).Log, "Only a member")
	require.NotZero(t, d.call(d.ana, assemblyCode, object{"hold": object{"id": 1, "case": 1}}).Code, "only the juries' contract holds a proposal")
	require.NotZero(t, d.call(d.ana, assemblyCode, object{"settle": object{"id": 1, "verdict": "true"}}).Code)
	d.ok(d.claim(d.ana))
	require.Contains(t, d.claim(d.ben).Log, "One review")

	c := d.caseNow(1)
	require.Equal(t, "lot", c.Stage)
	require.Greater(t, int64(c.LotFirst), d.LastBlockHeight()-1, "no block of the lot was there when the names were fixed")
	require.Equal(t, []int{25, 15}, []int{c.Seats, c.Needed})
	draw := func() *abci.ExecTxResult {
		return d.call(d.outsider, juryCode, object{"draw": object{"case": 1}})
	}
	require.Contains(t, draw().Log, "The lot is known after block")
	for d.LastBlockHeight() < int64(c.LotLast) {
		d.block(time.Second, nil)
	}
	require.Equal(t, "draw", d.caseNow(1).Stage)

	first := draw()
	d.ok(first)
	t.Logf("a page of 100 members costs %d gas", first.GasUsed)
	require.Equal(t, "draw", d.caseNow(1).Stage)
	d.ok(draw())
	require.Contains(t, draw().Log, "has its jury")

	c = d.caseNow(1)
	var tickets []string
	for _, key := range d.all {
		who := account(key).String()
		sum := sha256.Sum256([]byte("dukat-workshop-test:1:" + *c.Seed + ":" + who))
		tickets = append(tickets, hex.EncodeToString(sum[:])+who)
	}
	slices.Sort(tickets)
	for i, who := range c.Jury {
		require.Equal(t, tickets[i][64:], who)
	}
	require.Len(t, c.Jury, 25)

	// Nobody else answers, and nobody twice.
	i := slices.IndexFunc(d.all, func(k *secp256k1.PrivKey) bool { return !slices.Contains(c.Jury, account(k).String()) })
	require.Contains(t, d.call(d.all[i], juryCode, object{"answer": object{"case": 1, "answer": "true"}}).Log, "drawn for this case")
	d.answer(1, c.Jury, "true")
	i = slices.IndexFunc(d.all, func(k *secp256k1.PrivKey) bool { return account(k).String() == c.Jury[0] })
	require.Contains(t, d.call(d.all[i], juryCode, object{"answer": object{"case": 1, "answer": "false"}}).Log, "it is final")
	require.NotZero(t, d.call(d.outsider, juryCode, object{"count": object{"case": 1}}).Code, "not before the seven days are over")
}

func TestAVerdictStopsOrSendsBackAProposal(t *testing.T) {
	d := newDAO(t, 1, 25)
	quiet := object{"set_maturity": object{"days": 10}}
	at := func() int64 { return d.now.Unix() }

	// True: it never goes to the vote.
	d.ok(d.propose("ordinary", quiet))
	d.ok(d.claim(d.ana))
	jury := d.seat(1).Jury
	d.answer(1, jury, times(14, "true")...)
	require.Equal(t, "review", d.motion().Status)
	d.answer(1, jury[14:], "true")
	require.Equal(t, "true", *d.caseNow(1).Verdict)
	require.Equal(t, "stopped", d.motion().Status)
	d.block(21*day, nil)
	require.NotZero(t, d.call(d.ana, assemblyCode, object{"vote": object{"id": 1, "choice": "yes"}}).Code)

	// False: it goes on as proposed. The vote waited for the jury, and is as long as ever.
	d.ok(d.propose("ordinary", quiet))
	opens := d.motion().Rounds[0].Opens
	d.block(21*day-time.Minute, nil)
	d.ok(d.claim(d.ana))
	jury = d.seat(2).Jury
	d.block(3*day, nil)
	require.Equal(t, "review", d.motion().Status, "no vote opens while the jury sits")
	d.answer(2, jury, times(15, "false")...)
	m := d.motion()
	require.Greater(t, m.Rounds[0].Opens, opens+3*24*3600)
	require.Equal(t, at(), m.Rounds[0].Opens)
	require.Equal(t, int64(14*24*3600), m.Rounds[0].Closes-m.Rounds[0].Opens)
	d.vote()
	d.block(14*day, nil)
	d.queue()
	require.Contains(t, d.claim(d.ben).Log, "One review")
	d.block(3*day, nil)
	d.ok(d.carryOut())

	// A verdict before the vote would have opened anyway moves nothing.
	d.ok(d.propose("ordinary", quiet))
	opens = d.motion().Rounds[0].Opens
	d.ok(d.claim(d.ana))
	d.answer(3, d.seat(3).Jury, times(15, "false")...)
	require.Equal(t, opens, d.motion().Rounds[0].Opens)
	require.Equal(t, "deliberation", d.motion().Status)

	// Missing answers do not lower the bar: 14 of 25 is contested, and then it needs the Charter's two votes.
	d.ok(d.propose("ordinary", quiet))
	d.ok(d.claim(d.ana))
	d.answer(4, d.seat(4).Jury, times(14, "false")...)
	d.block(7*day, nil)
	require.Equal(t, "count", d.caseNow(4).Stage)
	d.ok(d.call(d.outsider, juryCode, object{"count": object{"case": 4}}))
	require.NotZero(t, d.call(d.outsider, juryCode, object{"count": object{"case": 4}}).Code, "counted once")
	require.Equal(t, "contested", *d.caseNow(4).Verdict)
	m = d.motion()
	require.Equal(t, "charter", m.Kind)
	require.Len(t, m.Rounds, 2)
	require.Equal(t, int64(30*24*3600), m.Rounds[1].Opens-m.Rounds[0].Closes)

	// Eleven in between leave no way to 15, so the verdict comes at once.
	d.ok(d.propose("ordinary", quiet))
	d.ok(d.claim(d.ana))
	d.answer(5, d.seat(5).Jury, times(11, "between")...)
	require.Equal(t, "contested", *d.caseNow(5).Verdict)
}

func TestAJuryStillReviewsAnAdoptedDecision(t *testing.T) {
	d := newDAO(t, 1, 25)
	before := d.balance(account(d.outsider))
	spend := object{"spend": object{"to": account(d.outsider).String(), "amount": object{"denom": dukat.Denom, "amount": "5000000"}}}

	// While ballots are open nobody calls one.
	d.ok(d.propose("ordinary", spend))
	d.block(21*day, nil)
	require.Contains(t, d.claim(d.ana).Log, "before a vote opens")
	d.vote()
	d.block(14*day, nil)
	d.queue()
	d.ok(d.claim(d.ana))
	jury := d.seat(1).Jury
	d.block(6*day, nil)
	d.block(day-time.Hour, nil)
	d.answer(1, jury, times(14, "true")...)
	d.block(2*time.Hour, nil)
	require.Contains(t, d.carryOut().Log, "A jury reviews", "the wait is over and the jury is not")
	d.ok(d.call(d.outsider, juryCode, object{"count": object{"case": 1}}))

	// Contested. The vote it had was an ordinary one, so it is voted again, twice, and the old order is void.
	m := d.motion()
	require.Equal(t, []any{"charter", 1, 3}, []any{m.Kind, m.Void, len(m.Rounds)})
	require.Equal(t, len(d.all), m.Rounds[0].Yes, "the old vote stays in the record")
	require.Contains(t, d.carryOut().Log, "A jury reviews")
	d.vote()
	d.block(14*day, nil)
	require.Equal(t, "gap", d.motion().Status)
	d.block(30*day, nil)
	d.vote()
	d.block(14*day, nil)
	d.queue()
	d.block(14*day, nil)
	d.queued--
	require.Contains(t, d.carryOut().Log, "A jury reviews", "the first order never runs")
	d.queued++
	balance := d.balance(account(d.outsider))
	d.ok(d.carryOut())
	require.Greater(t, d.balance(account(d.outsider)), balance+4_900_000)
	require.Contains(t, d.carryOut().Log, "Already carried out")

	// A broken promise found during the wait: the money never moves.
	d.ok(d.propose("ordinary", spend))
	d.adopt()
	d.ok(d.claim(d.ana))
	d.answer(2, d.seat(2).Jury, times(15, "true")...)
	d.block(30*day, nil)
	balance = d.balance(account(d.outsider))
	require.Contains(t, d.carryOut().Log, "A jury reviews")
	require.LessOrEqual(t, d.balance(account(d.outsider)), balance)
	require.Less(t, before-balance, int64(1_000_000), "only fees were paid")

	// Too late: it was carried out.
	d.decideByVote(3*day, "ordinary", object{"set_maturity": object{"days": 20}})
	require.Contains(t, d.claim(d.ana).Log, "before a vote opens")
	// A text with nothing to carry out can be reviewed in its three days.
	d.ok(d.propose("ordinary"))
	d.block(21*day, nil)
	d.vote()
	d.block(14*day, nil)
	require.Equal(t, "passed", d.motion().Status)
	d.block(3*day, nil)
	require.Contains(t, d.claim(d.ana).Log, "before a vote opens")
	d.ok(d.propose("ordinary"))
	d.block(21*day, nil)
	d.vote()
	d.block(14*day, nil)
	d.ok(d.claim(d.ana))
}

func TestARecallTakesEffectAtOnce(t *testing.T) {
	d := newDAO(t, 1, 25)
	d.ok(d.propose("recall", object{"revoke_licence": object{"operator": operator(d.operators[0])}}))
	d.block(21*day, nil)
	d.vote()
	d.block(14*day, nil)
	require.Contains(t, d.claim(d.ana).Log, "before a vote opens", "no review slows it")
}

func syntheticWorlds(t *testing.T) (all []json.RawMessage, ids []string) {
	data, err := exec.Command("node", "../../../scripts/world-chain.mjs", "--fixtures").Output()
	require.NoError(t, err, "Node.js makes the synthetic worlds")
	require.NoError(t, json.Unmarshal(data, &all))
	for _, w := range all {
		var world struct{ ID string }
		require.NoError(t, json.Unmarshal(w, &world))
		ids = append(ids, world.ID)
	}
	return all, ids
}

func (d *dao) proposeFact(key *secp256k1.PrivKey, world, kind, value string) *abci.ExecTxResult {
	d.t.Helper()
	return d.call(key, juryCode, object{"propose_fact": object{"world": world, "kind": kind, "value": value, "reasons": "Look at it."}})
}

func TestJuriesDecideFactsAboutWorlds(t *testing.T) {
	d := newDAO(t, 1, 25)
	worlds, ids := syntheticWorlds(t)
	require.Contains(t, d.proposeFact(d.ana, ids[0], "Myth", "Icarus").Log, "no such world")
	d.ok(d.send(d.outsider, &dukat.MsgRecordWorld{Sender: account(d.outsider).String(), World: string(worlds[0])}))
	require.Contains(t, d.proposeFact(d.outsider, ids[0], "Myth", "Icarus").Log, "Only a member")
	require.Contains(t, d.proposeFact(d.ana, ids[0], "Colour", "Red").Log, "not approved this kind")
	require.Contains(t, d.proposeFact(d.ana, ids[0], "Myth", strings.Repeat("a", 81)).Log, "at most 80")
	d.ok(d.proposeFact(d.ana, ids[0], "Myth", " Icarus "))
	require.Contains(t, d.proposeFact(d.ana, ids[0], "Myth", "Talos").Log, "One fact at a time")
	require.Contains(t, d.proposeFact(d.ben, ids[0], "Myth", "ICARUS").Log, "has its case")
	d.answer(1, d.seat(1).Jury, times(15, "false")...)

	type fact struct {
		Value    string
		Verdicts []struct {
			Verdict    string
			ByAssembly bool `json:"by_assembly"`
		}
	}
	var facts []fact
	of := object{"facts_of": object{"world": ids[0]}}
	d.look(juryCode, of, &facts)
	require.Len(t, facts, 1)
	require.Equal(t, "Icarus", facts[0].Value)
	require.Equal(t, "false", facts[0].Verdicts[0].Verdict)
	require.Contains(t, d.proposeFact(d.ana, ids[0], "Myth", "Icarus").Log, "has its case")

	// The Assembly may decide it again, and choose the kinds of facts. The old verdict stays.
	juries := func(msg object) object {
		data, err := json.Marshal(msg)
		require.NoError(t, err)
		return object{"execute": object{"contract": contractAddress(juryCode).String(), "msg": data, "funds": []object{}}}
	}
	overrule, kinds := object{"overrule": object{"fact": 1, "verdict": "true"}}, object{"set_kinds": object{"kinds": []string{"Myth", "Colour"}}}
	require.Contains(t, d.call(d.founder, juryCode, overrule).Log, "Only the timelock")
	require.Contains(t, d.call(d.founder, juryCode, kinds).Log, "Only the timelock")
	d.decideByVote(3*day, "ordinary", juries(overrule), juries(kinds),
		juries(object{"set_rules": object{"rules": object{"seats": 9, "days": 3, "share": "0.6"}}}))
	d.look(juryCode, of, &facts)
	require.Len(t, facts[0].Verdicts, 2)
	require.True(t, facts[0].Verdicts[1].ByAssembly)
	d.ok(d.proposeFact(d.ana, ids[0], "Colour", "Red"))
	c := d.caseNow(2)
	require.Equal(t, []int{9, 6}, []int{c.Seats, c.Needed})
	d.ok(d.propose("ordinary", juries(object{"set_rules": object{"rules": object{"seats": 8, "days": 3, "share": "0.6"}}})))
	d.adopt()
	d.block(3*day, nil)
	require.Contains(t, d.carryOut().Log, "between 9 and 501", "a bound no vote moves")
}

func TestASmallWorkshopPractisesWithEverybody(t *testing.T) {
	d := newDAO(t, 1)
	d.ok(d.propose("ordinary", object{"set_maturity": object{"days": 10}}))
	require.Contains(t, d.claim(d.ana).Log, "only 3 can be drawn", "with real days a jury has 25")

	key := secp256k1.GenPrivKey()
	f, err := NewFounding([]string{account(key).String()}, true)
	require.NoError(t, err)
	d = &dao{founder: key, ana: key, outsider: key, all: []*secp256k1.PrivKey{key}}
	d.chain = newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		give(account(key), 5000)(state, a)
		require.NoError(t, a.addAssembly(state, f))
	})
	d.ok(d.propose("ordinary", object{"set_maturity": object{"days": 10}}))
	d.ok(d.claim(key))
	c := d.seat(1)
	require.Equal(t, []int{1, 1}, []int{c.Seats, c.Needed})
	d.answer(1, c.Jury, "false")
	require.Equal(t, "false", *d.caseNow(1).Verdict)
	require.NotEqual(t, "review", fmt.Sprint(d.motion().Status))
}
