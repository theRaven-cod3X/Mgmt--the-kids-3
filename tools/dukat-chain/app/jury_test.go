package app

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"os/exec"
	"slices"
	"testing"
	"time"

	"cosmossdk.io/log/v2"
	abci "github.com/cometbft/cometbft/abci/types"
	dbm "github.com/cosmos/cosmos-db"
	"github.com/stretchr/testify/require"
	blst "github.com/supranational/blst/bindings/go"

	"github.com/cosmos/cosmos-sdk/baseapp"
	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	simtestutil "github.com/cosmos/cosmos-sdk/testutil/sims"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// The tests have a beacon of their own, so they need no network and can sign any round. It works as drand's does.
var beaconKey = blst.KeyGen([]byte("a beacon for tests, not a secret"))

func testBeacon() json.RawMessage {
	key := new(blst.P2Affine).From(beaconKey).Compress()
	return must1(json.Marshal(object{"public_key": key, "genesis": start.Unix() - 3000, "period": 3}))
}

func signRound(round uint64) []byte {
	message := sha256.Sum256(binary.BigEndian.AppendUint64(nil, round))
	return new(blst.P1Affine).Sign(beaconKey, message[:], []byte("BLS_SIG_BLS12381G1_XMD:SHA-256_SSWU_RO_NUL_")).Compress()
}

func must1[T any](v T, err error) T {
	must(err)
	return v
}

type juryCase struct {
	Round   uint64          `json:"round"`
	RoundAt int64           `json:"round_at"`
	Seats   int             `json:"seats"`
	Stage   json.RawMessage `json:"stage"`
	Jurors  []juror         `json:"jurors"`
}

type juror struct {
	Addr string `json:"addr"`
}

func (d *dao) jury(id int) (c juryCase) {
	d.t.Helper()
	require.NoError(d.t, d.read(d.ctx(), juryCode, object{"case": object{"id": id}}, &c))
	return c
}

// judge draws the jury of a case, lets everyone on it seal and open the same answer, and closes it.
func (d *dao) judge(id int, answer string, members []*secp256k1.PrivKey) {
	d.t.Helper()
	d.block(time.Unix(d.jury(id).RoundAt, 0).Sub(d.now), nil)
	d.ok(d.call(d.outsider, juryCode, object{"draw": object{"case": id, "signature": signRound(d.jury(id).Round)}}))
	c := d.jury(id)
	require.Equal(d.t, 25, c.Seats)
	for _, key := range members {
		if slices.Contains(c.Jurors, juror{account(key).String()}) {
			d.ok(d.call(key, juryCode, object{"seal": object{"case": id, "hash": testSeal("case", id, 1, account(key).String(), answer)}}))
		}
	}
	for _, key := range members {
		if slices.Contains(c.Jurors, juror{account(key).String()}) {
			d.ok(d.call(key, juryCode, object{"open_answer": object{"case": id, "answer": answer, "salt": testSalt}}))
		}
	}
	d.ok(d.call(d.outsider, juryCode, object{"close": object{"case": id}}))
}

// juryDAO is a chain with thirty members, enough for a jury of 25 beside whoever brings a case.
func juryDAO(t *testing.T) (*dao, []*secp256k1.PrivKey) {
	members := make([]*secp256k1.PrivKey, 30)
	for i := range members {
		members[i] = secp256k1.GenPrivKey()
	}
	d := &dao{founder: members[0], ana: members[1], ben: members[2], outsider: secp256k1.GenPrivKey()}
	d.chain = newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		names := []string{account(d.founder).String()}
		for _, key := range append(slices.Clone(members), d.outsider) {
			give(account(key), 100)(state, a)
			if key != d.outsider && key != d.founder {
				names = append(names, account(key).String())
			}
		}
		f, err := NewFounding(names, false, nil)
		require.NoError(t, err)
		f.Beacon = testBeacon()
		require.NoError(t, a.addAssembly(state, f))
	})
	return d, members
}

// syntheticWorld is one world for tests, as text, and its ID.
func syntheticWorld(t *testing.T) (id, text string) {
	data, err := exec.Command("node", "../../../scripts/world-chain.mjs", "--fixtures").Output()
	require.NoError(t, err, "Node.js makes the synthetic worlds")
	var worlds []json.RawMessage
	require.NoError(t, json.Unmarshal(data, &worlds))
	var world struct {
		ID string `json:"id"`
	}
	require.NoError(t, json.Unmarshal(worlds[0], &world))
	return world.ID, string(worlds[0])
}

func TestJuriesJudgeAndTheAssemblyMoves(t *testing.T) {
	d, members := juryDAO(t)

	// A fact needs a world this chain has replayed itself.
	world, text := syntheticWorld(t)
	ask := object{"open": object{"matter": object{"fact": object{"world": world, "kind": "Myth", "value": "Icarus"}}}}
	require.Contains(t, d.call(d.ana, juryCode, ask).Log, "no such world")
	d.ok(d.send(d.ana, &dukat.MsgRecordWorld{Sender: account(d.ana).String(), World: text}))
	require.Contains(t, d.call(d.outsider, juryCode, ask).Log, "whose vote counts")
	d.ok(d.call(d.ana, juryCode, ask))
	early := d.call(d.outsider, juryCode, object{"draw": object{"case": 1, "signature": signRound(d.jury(1).Round - 1)}})
	require.Contains(t, early.Log, "not round")
	d.judge(1, "true", members)
	require.JSONEq(t, `{"decided":{"verdict":"true"}}`, string(d.jury(1).Stage))

	// A decision that already waits is stopped by a jury, and the treasury keeps its coins.
	treasury := d.balance(assemblyAddress())
	d.ok(d.propose("ordinary", object{"fund_pool": object{"pool": "training", "amount": object{"denom": dukat.Denom, "amount": "1000000"}}}))
	vote := func() {
		for _, key := range members[:5] {
			d.ok(d.call(key, assemblyCode, object{"vote": object{"id": d.proposals, "choice": "yes"}}))
		}
		d.block(14*day, nil)
		d.ok(d.call(d.founder, assemblyCode, object{"queue": object{"id": d.proposals}}))
		d.queued++
	}
	d.block(21*day, nil)
	vote()
	d.ok(d.call(d.ana, juryCode, object{"open": object{"matter": object{"review": object{"proposal": d.proposals, "reason": "Democracy is free."}}}}))
	d.block(8*day, nil)
	require.Contains(t, d.carryOut().Log, "jury is looking")
	d.judge(2, "true", members)
	require.Contains(t, d.carryOut().Log, "dropped")
	require.Equal(t, treasury, d.balance(assemblyAddress()))

	// The members change a rule, one joins and one leaves. Then all of it moves to a new chain.
	d.ok(d.propose("ordinary",
		object{"set_maturity": object{"days": 40}},
		object{"set_jury_rules": object{"rules": object{"seats": 27, "days": 9, "share": "0.65"}}},
		object{"set_fact_kinds": object{"kinds": []string{"Myth", "Colour"}}},
		object{"update_members": object{"add": []string{account(d.outsider).String()}, "remove": []string{}}}))
	d.block(21*day, nil)
	vote()
	d.block(3*day, nil)
	d.ok(d.carryOut())
	joined := d.now.Unix()
	d.ok(d.call(members[7], membersCode, object{"leave": object{}}))
	carried, err := d.Carry("dukat-workshop-test")
	require.NoError(t, err)
	moved := carried.Assembly
	require.Len(t, moved.Members, 30)
	require.Equal(t, CarriedMember{Addr: account(d.outsider).String(), JoinedAt: joined}, moved.Members[29], "the time somebody waited is not lost")
	require.Equal(t, uint64(40), moved.MaturityDays)
	require.Equal(t, []string{"Myth", "Colour"}, moved.FactKinds)
	require.Len(t, moved.Facts, 1)
	require.Contains(t, string(moved.JuryRules), `"seats":27`)

	// It goes through a file, as it does between two servers.
	file, err := json.Marshal(carried)
	require.NoError(t, err)
	begin := func(at time.Time, first *secp256k1.PrivKey) (*App, error) {
		var with Carried
		require.NoError(t, json.Unmarshal(file, &with))
		f, err := NewFounding([]string{account(first).String()}, false, with.Assembly)
		if err != nil {
			return nil, err
		}
		next := New(log.NewNopLogger(), dbm.NewMemDB(), true, simtestutil.NewAppOptionsWithFlagHome(t.TempDir()), baseapp.SetChainID("dukat-workshop-next"))
		card := Identity{Name: "a", Operator: account(first).String(), Signer: base64.StdEncoding.EncodeToString(d.signers[0].PubKey().Bytes())}
		genesis, err := next.WorkshopGenesis("dukat-workshop-next", at, []Identity{card}, Start{Assembly: f, Carried: &with})
		if err != nil {
			return nil, err
		}
		params := genesis.Consensus.Params.ToProto()
		_, err = next.InitChain(&abci.RequestInitChain{ChainId: "dukat-workshop-next", Time: at, InitialHeight: 1, ConsensusParams: &params, AppStateBytes: genesis.AppState})
		require.NoError(t, err)
		_, err = next.FinalizeBlock(&abci.RequestFinalizeBlock{Height: 1, Time: at.Add(5 * time.Second)})
		require.NoError(t, err)
		_, err = next.Commit()
		require.NoError(t, err)
		return next, nil
	}
	later := d.now.Add(day)
	next, err := begin(later, members[3])
	require.NoError(t, err)
	again, err := next.Carry("dukat-workshop-next")
	require.NoError(t, err)
	require.Equal(t, moved, again.Assembly, "one to one")
	require.Equal(t, account(d.founder).String(), again.Assembly.Founder, "the first operator is not the Founder")

	_, err = begin(later, members[7])
	require.ErrorContains(t, err, "is not a member", "whoever left does not come back this way")
	_, err = begin(start, members[3])
	require.ErrorContains(t, err, "starts before")
}

// A chain begun before there were juries answers only the first questions about its members. They still all move.
func TestMembersOfAnOlderChainMoveToo(t *testing.T) {
	names := []string{}
	for range 230 {
		names = append(names, account(secp256k1.GenPrivKey()).String())
	}
	c := newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		waiting := []CarriedMember{}
		for i, n := range names {
			waiting = append(waiting, CarriedMember{Addr: n, JoinedAt: int64(i / 100), ByRegistrar: i > 200})
		}
		f, err := NewFounding(names[:1], false, &CarriedAssembly{Founder: names[0], MaturityDays: 30, Members: waiting, Facts: []json.RawMessage{}})
		require.NoError(t, err)
		require.NoError(t, a.addAssembly(state, f))
	})
	now, err := c.carryAssembly(c.ctx())
	require.NoError(t, err)
	require.Len(t, now.Members, 230)
	older := &CarriedAssembly{}
	require.NoError(t, c.carryFirstMembers(c.ctx(), older))
	require.ElementsMatch(t, now.Members, older.Members)
	require.True(t, slices.IsSortedFunc(older.Members, func(a, b CarriedMember) int { return int(a.JoinedAt - b.JoinedAt) }), "the new list takes them in this order")
}

// The largest jury the Charter allows must fit into one block.
func TestTheLargestJuryFitsIntoABlock(t *testing.T) {
	d := &dao{founder: secp256k1.GenPrivKey(), ana: secp256k1.GenPrivKey(), outsider: secp256k1.GenPrivKey()}
	d.chain = newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		names := []string{account(d.founder).String(), account(d.ana).String()}
		for range 2000 {
			names = append(names, account(secp256k1.GenPrivKey()).String())
		}
		give(account(d.ana), 100)(state, a)
		give(account(d.outsider), 100)(state, a)
		f, err := NewFounding(names, false, &CarriedAssembly{Founder: names[0], MaturityDays: 30, FactKinds: []string{"Myth"},
			VoteRules: json.RawMessage("null"), TimelockRules: json.RawMessage("null"),
			JuryRules: json.RawMessage(`{"seats":501,"days":7,"share":"0.6"}`), Facts: []json.RawMessage{},
			Members: func() (all []CarriedMember) {
				for _, n := range names {
					all = append(all, CarriedMember{Addr: n})
				}
				return all
			}()})
		require.NoError(t, err)
		f.Beacon = testBeacon()
		require.NoError(t, a.addAssembly(state, f))
	})
	d.ok(d.call(d.ana, juryCode, object{"open": object{"matter": object{"double": object{
		"keep": account(d.founder).String(), "extra": []string{d.first(5)}}}}}))
	c := d.jury(1)
	d.block(time.Unix(c.RoundAt, 0).Sub(d.now), nil)
	res := d.call(d.outsider, juryCode, object{"draw": object{"case": 1, "signature": signRound(c.Round)}})
	d.ok(res)
	require.Equal(t, 501, d.jury(1).Seats)
	t.Log("gas for 501 seats:", res.GasUsed)
	require.Less(t, res.GasUsed, int64(maxBlockGas))
}

// first is the address of the nth member to have joined.
func (d *dao) first(n int) string {
	var page struct {
		Members []CarriedMember `json:"members"`
	}
	require.NoError(d.t, d.read(d.ctx(), membersCode, object{"carry": object{"after": n - 1, "limit": 1}}, &page))
	return page.Members[0].Addr
}

// A jury that is split, an appeal to the Assembly, and one person with two memberships.
func TestASplitJuryAnAppealAndADoubleMembership(t *testing.T) {
	d, members := juryDAO(t)
	world, text := syntheticWorld(t)
	d.ok(d.send(d.ana, &dukat.MsgRecordWorld{Sender: account(d.ana).String(), World: text}))
	fact := object{"world": world, "kind": "Myth", "value": "Icarus"}
	open := func(matter object) *abci.ExecTxResult {
		return d.call(d.ana, juryCode, object{"open": object{"matter": matter}})
	}
	verdicts := func() (all []string) {
		var list []struct {
			Verdict string `json:"verdict"`
		}
		require.NoError(t, d.read(d.ctx(), juryCode, object{"facts": object{"after": 0, "limit": 10}}, &list))
		for _, x := range list {
			all = append(all, x.Verdict)
		}
		return all
	}
	count := func() uint64 {
		var n struct{ Weight uint64 }
		require.NoError(t, d.read(d.ctx(), membersCode, object{"total_weight": object{}}, &n))
		return n.Weight
	}

	// Nobody on the jury is sure. The fact stays contested, and the same question is not asked again.
	d.ok(open(object{"fact": fact}))
	d.judge(1, "contested", members)
	require.JSONEq(t, `{"decided":{"verdict":"contested"}}`, string(d.jury(1).Stage))
	require.Contains(t, open(object{"fact": fact}).Log, "already decided")

	// The Assembly hears the appeal. The jury's verdict stays in the record, below the Assembly's.
	appeal := object{"set_verdict": object{"world": world, "kind": "Myth", "value": "Icarus", "verdict": "true"}}
	d.ok(d.propose("ordinary", appeal))
	d.block(21*day, nil)
	for _, key := range members[:5] {
		d.ok(d.call(key, assemblyCode, object{"vote": object{"id": d.proposals, "choice": "yes"}}))
	}
	d.block(14*day, nil)
	d.ok(d.call(d.founder, assemblyCode, object{"queue": object{"id": d.proposals}}))
	d.queued++
	d.block(3*day, nil)
	d.ok(d.carryOut())
	require.Equal(t, []string{"contested", "true"}, verdicts())

	// Neither of the two memberships in question sits on the jury. Only the extra one ends.
	keep, extra := account(members[8]).String(), account(members[9]).String()
	d.ok(open(object{"double": object{"keep": keep, "extra": []string{extra}}}))
	d.judge(2, "true", members)
	for _, j := range d.jury(2).Jurors {
		require.NotContains(t, []string{keep, extra, account(d.ana).String()}, j.Addr)
	}
	require.Equal(t, uint64(29), count())
	d.ok(d.propose("ordinary", []object{}...))
	d.block(21*day, nil)
	ballot := object{"vote": object{"id": d.proposals, "choice": "yes"}}
	d.ok(d.call(members[8], assemblyCode, ballot))
	require.NotZero(t, d.call(members[9], assemblyCode, ballot).Code, "the second membership votes no more")
}
