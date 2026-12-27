package app

import (
	"encoding/hex"
	"strings"
	"testing"
	"time"

	abci "github.com/cometbft/cometbft/abci/types"
	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/ballot"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/ballot/prove"
)

func testSecret(key *secp256k1.PrivKey) ballot.Secret {
	return ballot.NewSecret(hex.EncodeToString(key.Bytes()))
}

// ballotTx is what a wallet makes: a proof from the seals that everybody can read.
func (d *dao) ballotTx(kind string, id uint64, s ballot.Secret, paper string) []byte {
	d.t.Helper()
	v := ballot.Vote{Chain: "dukat-workshop-test", Kind: kind, ID: id, Stage: 1}
	list, err := d.teller.Seals(d.ctx(), v)
	require.NoError(d.t, err)
	seals, err := ballot.NewSeals(list)
	require.NoError(d.t, err)
	proof, err := prove.Prove(seals, v, paper, s)
	require.NoError(d.t, err)
	once := s.Once(v)
	return d.tx(&ballot.MsgOpenBallot{Teller: ballot.Address(), Vote: kind, Id: id, Stage: 1, Paper: paper, Once: once[:], Proof: proof})
}

func (d *dao) tx(m *ballot.MsgOpenBallot) []byte {
	d.t.Helper()
	tx, err := ballot.Transaction(m)
	require.NoError(d.t, err)
	return tx
}

func (d *dao) check(tx []byte) string {
	d.t.Helper()
	res, err := d.CheckTx(&abci.RequestCheckTx{Tx: tx, Type: abci.CheckTxType_New})
	require.NoError(d.t, err)
	if res.Code != 0 {
		require.NotEmpty(d.t, res.Log)
	}
	return res.Log
}

func (d *dao) openBallot(kind string, id uint64, s ballot.Secret, paper string) *abci.ExecTxResult {
	d.t.Helper()
	tx := d.ballotTx(kind, id, s, paper)
	require.Empty(d.t, d.check(tx))
	return d.block(5*time.Second, nil, tx).TxResults[0]
}

func TestBallotsAreCountedWithoutNames(t *testing.T) {
	d, members := quickDAO(t)
	ana, ben := members[1], members[2]
	d.until(d.election(1).Opens)
	for i, key := range []*secp256k1.PrivKey{ana, ben} {
		d.ok(d.call(key, senateCode, object{"stand": object{"election": 1, "seat": 1, "name": []string{"Ana", "Ben"}[i], "statement": strings.Repeat("I will listen. ", 133)}}))
		for _, by := range members[3:13] {
			d.ok(d.call(by, senateCode, object{"endorse": object{"election": 1, "candidate": account(key).String()}}))
		}
	}
	d.until(d.election(1).Closes)
	papers := map[*secp256k1.PrivKey]string{members[3]: "1=1", members[4]: "1=1", members[5]: "1=2", members[6]: "1=1"}
	seal := func(key *secp256k1.PrivKey, paper string) *abci.ExecTxResult {
		return d.call(key, senateCode, object{"seal": object{"election": 1, "hash": testSecret(key).Seal(paper)}})
	}
	d.ok(seal(members[3], "1=2")) // and changes their mind
	for key, paper := range papers {
		d.ok(seal(key, paper))
	}
	// Somebody copies a seal. That adds no vote.
	d.ok(d.call(members[7], senateCode, object{"seal": object{"election": 1, "hash": testSecret(members[3]).Seal("1=1")}}))
	require.NotZero(t, seal(d.outsider, "1=1").Code, "only members vote")

	v := ballot.Vote{Chain: "dukat-workshop-test", Kind: ballot.Election, ID: 1, Stage: 1}
	_, err := d.teller.Seals(d.ctx(), v)
	require.ErrorContains(t, err, "after a vote has closed")
	d.until(d.election(1).VotesEnd)
	require.Contains(t, d.call(members[3], senateCode, object{"open": object{"election": 1, "ballot": "1=1", "salt": strings.Repeat("5a", 32)}}).Log, "nobody learns whose")
	require.Contains(t, d.call(members[3], senateCode, object{"open_hidden": object{"election": 1, "stage": 1, "once": "x", "ballot": "1=1"}}).Log, "Only the chain's teller")

	good := d.ballotTx(ballot.Election, 1, testSecret(members[3]), "1=1")
	require.NotContains(t, string(good), account(members[3]).String())
	decoded, err := d.TxConfig().TxDecoder()(good)
	require.NoError(t, err)
	m := *decoded.GetMsgs()[0].(*ballot.MsgOpenBallot)
	for name, change := range map[string]func(*ballot.MsgOpenBallot){
		"another paper":  func(m *ballot.MsgOpenBallot) { m.Paper = "1=2" },
		"another number": func(m *ballot.MsgOpenBallot) { m.Once = append([]byte{1}, m.Once[1:]...) },
		"a broken proof": func(m *ballot.MsgOpenBallot) { m.Proof = append([]byte{1}, m.Proof[1:]...) },
		"another vote":   func(m *ballot.MsgOpenBallot) { m.Vote, m.Paper = ballot.Proposal, "yes" },
		"the runoff":     func(m *ballot.MsgOpenBallot) { m.Stage = 2 },
		"no teller":      func(m *ballot.MsgOpenBallot) { m.Teller = account(members[3]).String() },
		"a long paper":   func(m *ballot.MsgOpenBallot) { m.Paper = strings.Repeat("1=1;", 600) },
	} {
		wrong := m
		change(&wrong)
		require.NotEmpty(t, d.check(d.tx(&wrong)), name)
		require.NotZero(t, d.block(5*time.Second, nil, d.tx(&wrong)).TxResults[0].Code, "%s, from a validator who does not look", name)
	}
	// Signed by a member, it is an ordinary transaction, and the teller did not sign it.
	require.NotZero(t, d.send(members[3], &m).Code)
	require.NotEmpty(t, d.check(append(good, 0x1a, 0)), "one way only to write it")

	require.Empty(t, d.check(good))
	require.Contains(t, d.check(good), "on its way")
	res := d.block(5*time.Second, nil, good, good).TxResults
	require.Zero(t, res[0].Code, res[0].Log)
	require.Contains(t, res[1].Log, "open already")
	require.Contains(t, d.check(good), "open already")
	require.Less(t, 2*uint64(res[0].GasUsed), ballot.Gas("1=1"))
	t.Log("gas for one ballot:", res[0].GasUsed)
	for _, key := range members[4:7] {
		d.ok(d.openBallot(ballot.Election, 1, testSecret(key), papers[key]))
	}

	var e struct {
		Candidates []struct{ Approvals int }
		Sealed     [2]int
		Opened     [2]int
	}
	require.NoError(t, d.read(d.ctx(), senateCode, object{"election": object{"id": 1}}, &e))
	require.Equal(t, 3, e.Candidates[0].Approvals)
	require.Equal(t, 1, e.Candidates[1].Approvals)
	require.Equal(t, [][2]int{{5, 0}, {4, 0}}, [][2]int{e.Sealed, e.Opened}, "the copied one opens only once")
	d.until(d.election(1).OpenedBy)
	require.NotEmpty(t, d.check(d.tx(&m)))
	require.NotZero(t, d.block(5*time.Second, nil, good).TxResults[0].Code)
}
