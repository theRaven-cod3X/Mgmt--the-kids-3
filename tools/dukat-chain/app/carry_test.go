package app

import (
	"encoding/base64"
	"encoding/json"
	"os/exec"
	"testing"
	"time"

	"cosmossdk.io/log/v2"
	abci "github.com/cometbft/cometbft/abci/types"
	cmtproto "github.com/cometbft/cometbft/proto/tendermint/types"
	dbm "github.com/cosmos/cosmos-db"
	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/baseapp"
	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	simtestutil "github.com/cosmos/cosmos-sdk/testutil/sims"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

func TestWorldsAndLicencesMoveToANewChain(t *testing.T) {
	data, err := exec.Command("node", "../../../scripts/world-chain.mjs", "--fixtures").Output()
	require.NoError(t, err, "Node.js makes the synthetic worlds")
	var worlds []json.RawMessage
	require.NoError(t, json.Unmarshal(data, &worlds))

	c := newChain(t, 4, nil)
	guest := secp256k1.GenPrivKey()
	require.NoError(t, c.grant(guest, start.AddDate(1, 0, 0)))
	for _, w := range worlds {
		res := c.send(c.operators[0], &dukat.MsgRecordWorld{Sender: account(c.operators[0]).String(), World: string(w)})
		require.Zero(t, res.Code, res.Log)
	}
	c.block(5*time.Second, []abci.Misbehavior{{Type: abci.MisbehaviorType_DUPLICATE_VOTE, Height: 2, Time: c.now, TotalVotingPower: 4000,
		Validator: abci.Validator{Address: c.signers[3].PubKey().Address(), Power: 1000}}})
	c.block(5*time.Second, nil)
	carried, err := c.Carry("dukat-workshop-test")
	require.NoError(t, err)
	require.Len(t, carried.Worlds, 3)
	require.Len(t, carried.Licences, 5)

	card := func(i int) Identity {
		return Identity{Name: string(rune('a' + i)), Operator: account(c.operators[i]).String(), Signer: base64.StdEncoding.EncodeToString(c.signers[i].PubKey().Bytes())}
	}
	later := start.AddDate(0, 6, 0)
	try := func(id string, at time.Time, with *Carried, cards ...Identity) (*App, error) {
		next := New(log.NewNopLogger(), dbm.NewMemDB(), true, simtestutil.NewAppOptionsWithFlagHome(t.TempDir()), baseapp.SetChainID(id))
		genesis, err := next.WorkshopGenesis(id, at, cards, Start{Carried: with})
		if err != nil {
			return nil, err
		}
		params := genesis.Consensus.Params.ToProto()
		if _, err := next.InitChain(&abci.RequestInitChain{ChainId: id, Time: at, InitialHeight: 1, ConsensusParams: &params, AppStateBytes: genesis.AppState}); err != nil {
			return nil, err
		}
		_, err = next.FinalizeBlock(&abci.RequestFinalizeBlock{Height: 1, Time: at.Add(5 * time.Second)})
		require.NoError(t, err)
		_, err = next.Commit()
		require.NoError(t, err)
		return next, nil
	}
	next, err := try("dukat-workshop-next", later, carried, card(0), card(1))
	require.NoError(t, err)
	again, err := next.Carry("dukat-workshop-next")
	require.NoError(t, err)
	require.Equal(t, carried.Worlds, again.Worlds, "one to one")
	require.Equal(t, carried.Licences, again.Licences, "with the same end, and what each operator did")

	_, err = try("dukat-workshop-test", later, carried, card(0))
	require.ErrorContains(t, err, "new chain ID")
	_, err = try("dukat-workshop-next", later, carried, card(0), card(3))
	require.ErrorContains(t, err, "taken back", "whoever lied stays out")
	_, err = try("dukat-workshop-next", start.AddDate(4, 0, 0), carried, card(0))
	require.ErrorContains(t, err, "run out")

	// A world somebody changed on the way stops the new chain, and so does a child without its parent.
	broken := *carried
	broken.Worlds = append([]string{}, carried.Worlds...)
	broken.Worlds[0], broken.Worlds[1] = broken.Worlds[1], broken.Worlds[0]
	require.Panics(t, func() { _, _ = try("dukat-workshop-next", later, &broken, card(0)) })
}

func TestMembersMoveToANewChain(t *testing.T) {
	d := newDAO(t, 1, 27) // 30 members, some more than one page together with those who join
	worlds, ids := syntheticWorlds(t)
	d.ok(d.send(d.ana, &dukat.MsgRecordWorld{Sender: account(d.ana).String(), World: string(worlds[0])}))
	d.ok(d.proposeFact(d.ana, ids[0], "Myth", "Icarus"))
	d.answer(1, d.seat(1).Jury, times(15, "true")...)
	d.ok(d.proposeFact(d.ana, ids[0], "Myth", "Talos")) // its jury never answers

	var late []string
	for range 30 {
		late = append(late, account(secp256k1.GenPrivKey()).String())
	}
	d.decideByVote(3*day, "ordinary", object{"update_members": object{"add": late, "remove": []string{}}})
	joined := d.now.Unix()
	gone := account(d.ben).String()
	d.ok(d.call(d.ben, membersCode, object{"leave": object{}}))
	d.block(10*day, nil)

	carried, err := d.Carry("dukat-workshop-test")
	require.NoError(t, err)
	require.Equal(t, account(d.founder).String(), carried.Founder)
	require.Len(t, carried.Members, 59)
	require.Len(t, carried.Facts, 1, "only what was decided")
	require.Contains(t, carried.Members, Member{Address: account(d.ana).String()})
	require.Contains(t, carried.Members, Member{Address: late[0], JoinedAt: joined})
	require.NotContains(t, carried.Members, Member{Address: gone}, "who left stays away")

	// The file goes through JSON, as it does between two programs.
	move := func(at time.Time, change func(*Carried), operator *secp256k1.PrivKey) (*App, error) {
		data, err := json.Marshal(carried)
		require.NoError(t, err)
		var from Carried
		require.NoError(t, json.Unmarshal(data, &from))
		change(&from)
		next := New(log.NewNopLogger(), dbm.NewMemDB(), true, simtestutil.NewAppOptionsWithFlagHome(t.TempDir()), baseapp.SetChainID("dukat-workshop-next"))
		founding, err := NewFounding([]string{account(operator).String()}, false)
		require.NoError(t, err)
		card := Identity{Name: "next", Operator: account(operator).String(), Signer: base64.StdEncoding.EncodeToString(d.signers[0].PubKey().Bytes())}
		genesis, err := next.WorkshopGenesis("dukat-workshop-next", at, []Identity{card}, Start{Assembly: founding, Carried: &from})
		if err != nil {
			return nil, err
		}
		params := genesis.Consensus.Params.ToProto()
		if _, err := next.InitChain(&abci.RequestInitChain{ChainId: "dukat-workshop-next", Time: at, InitialHeight: 1, ConsensusParams: &params, AppStateBytes: genesis.AppState}); err != nil {
			return nil, err
		}
		_, err = next.FinalizeBlock(&abci.RequestFinalizeBlock{Height: 1, Time: at.Add(5 * time.Second)})
		require.NoError(t, err)
		_, err = next.Commit()
		require.NoError(t, err)
		return next, nil
	}
	same := func(*Carried) {}
	next, err := move(d.now, same, d.ana)
	require.NoError(t, err)
	again, err := next.Carry("dukat-workshop-next")
	require.NoError(t, err)
	require.Equal(t, carried.Members, again.Members, "one to one, each with the day they joined")
	require.Equal(t, carried.Facts, again.Facts)
	require.Equal(t, carried.Founder, again.Founder, "the first card does not make another Founder")

	// Nobody waits twice: 10 of the 30 days are over.
	votes := func(a *App, who string, at time.Time) (yes bool) {
		require.NoError(t, a.read(a.NewUncachedContext(false, cmtproto.Header{Height: 1, Time: at}), membersCode, object{"may_vote": object{"addr": who, "at": at.Unix()}}, &yes))
		return yes
	}
	require.True(t, votes(next, account(d.ana).String(), d.now))
	require.False(t, votes(next, late[0], d.now.Add(19*day)))
	require.True(t, votes(next, late[0], d.now.Add(20*day)))
	require.False(t, votes(next, gone, d.now.Add(90*day)))

	// An operator from outside becomes a member, and waits like everybody.
	next, err = move(d.now, same, d.outsider)
	require.NoError(t, err)
	again, err = next.Carry("dukat-workshop-next")
	require.NoError(t, err)
	require.Len(t, again.Members, 60)
	require.False(t, votes(next, account(d.outsider).String(), d.now.Add(29*day)))
	require.True(t, votes(next, account(d.outsider).String(), d.now.Add(30*day)))

	// A list somebody changed on the way does not start a chain.
	_, err = move(d.now, func(c *Carried) { c.Members = append(c.Members, c.Members[0]) }, d.ana)
	require.ErrorContains(t, err, "twice")
	_, err = move(d.now, func(c *Carried) { c.Members[3].JoinedAt = d.now.Unix() + 60 }, d.ana)
	require.ErrorContains(t, err, "choose a later one")
	_, err = move(d.now, func(c *Carried) { c.Facts[0].World = ids[1] }, d.ana)
	require.ErrorContains(t, err, "no such world")

	// A file from a program that did not carry members: the operators are the first ones, as before.
	next, err = move(d.now, func(c *Carried) { c.Founder, c.Members, c.Facts = "", nil, nil }, d.ben)
	require.NoError(t, err)
	again, err = next.Carry("dukat-workshop-next")
	require.NoError(t, err)
	require.Equal(t, []Member{{Address: gone}}, again.Members)
}

func TestThousandsOfMembersMove(t *testing.T) {
	key := secp256k1.GenPrivKey()
	f, err := NewFounding([]string{account(key).String()}, false)
	require.NoError(t, err)
	from := &Carried{Founder: account(key).String()}
	for i := range 5000 {
		from.Members = append(from.Members, Member{Address: account(secp256k1.GenPrivKey()).String(), JoinedAt: start.Unix() - int64(i%90)*24*3600})
	}
	f.Continue(from, start)
	began := time.Now()
	c := newChain(t, 1, func(state map[string]json.RawMessage, a *App) { require.NoError(t, a.addAssembly(state, f)) })
	t.Logf("the first block with 5,001 members took %s", time.Since(began))
	var n uint64
	require.NoError(t, c.read(c.ctx(), membersCode, object{"electorate": object{"at": start.Unix()}}, &n))
	voting := uint64(0)
	for i := range 5000 {
		if i%90 >= 30 {
			voting++
		}
	}
	require.Equal(t, voting, n)
}
