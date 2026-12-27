package main

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/ballot"
)

// TestSeal holds the fingerprint of a ballot against the one the contracts work out (contracts/dao-common/src/life.rs).
func TestSeal(t *testing.T) {
	require.Equal(t, "7cd6a11ef682630ccb5be82e9ddec774f26a837b6a450b6f32855b8feaae3f8d", seal("election", 1, 1, "dukat1abc", "3=1,2;14=", strings.Repeat("ab", 32)))
	require.True(t, saltOK(strings.Repeat("ab", 32)))
	for _, bad := range []string{"", "ab", strings.Repeat("AB", 32), strings.Repeat("xy", 32)} {
		require.False(t, saltOK(bad), bad)
	}
}

func TestSenateIntentsBecomeMessages(t *testing.T) {
	me, other := sdk.AccAddress(secp256k1.GenPrivKey().PubKey().Address()), sdk.AccAddress(secp256k1.GenPrivKey().PubKey().Address())
	c := &chain{contracts: map[uint64]string{assemblyCode: "assembly", senateCode: "senate", civicCode: "civic"}}
	salt := strings.Repeat("ab", 32)
	for want, in := range map[string]intent{
		`senate {"stand":{"election":1,"seat":17,"name":"Ana","statement":"Words","link":null}}`:                                    {Do: "stand", ID: 1, Seat: 17, Name: " Ana ", Text: "Words"},
		`senate {"endorse":{"election":1,"candidate":"` + other.String() + `"}}`:                                                    {Do: "endorse_candidate", ID: 1, To: other.String()},
		`senate {"open":{"election":1,"ballot":"3=1","salt":"` + salt + `"}}`:                                                       {Do: "open_ballot", ID: 1, Ballot: "3=1", Salt: salt},
		`senate {"position":{"proposal":4,"stance":"amended","reasons":"Shorter"}}`:                                                 {Do: "position", ID: 4, Choice: "amended", Text: "Shorter"},
		`senate {"petition":{"text":"Why?","link":"https://example.org"}}`:                                                          {Do: "petition", Text: "Why?", Link: "https://example.org"},
		`civic {"claim":{"honour":"juror","fact":"jury:3"}}`:                                                                        {Do: "claim", Honour: "juror", Fact: "jury:3"},
		`civic {"approve":{"entries":[]}}`:                                                                                          {Do: "approve"},
		`assembly {"propose":{"kind":"recall","title":"Home","summary":"","link":null,"actions":[{"censure":{}}]}}`:                 {Do: "propose", Proposal: &proposal{Kind: "recall", Title: "Home", Action: "censure"}},
		`assembly {"propose":{"kind":"ordinary","title":"Rule","summary":"","link":null,"actions":[{"set_maturity":{"days":40}}]}}`: {Do: "propose", Proposal: &proposal{Kind: "ordinary", Title: "Rule", Action: "exactly", Text: `{"set_maturity":{"days":40}}`}},
		`assembly {"propose":{"kind":"ordinary","title":"Songs","summary":"","link":null,"actions":[{"programme":{"seat":22,"grants":[{"to":"` + other.String() + `","amount":"25000000","purpose":"Ten songs"}]}}]}}`: {
			Do: "propose", Proposal: &proposal{Kind: "ordinary", Title: "Songs", Action: "programme", Seat: 22, Grants: []grant{{To: other.String(), Amount: "25", Purpose: "Ten songs"}}}},
	} {
		msg, err := c.message(context.Background(), me, in)
		require.NoError(t, err, want)
		raw, err := json.Marshal(msg)
		require.NoError(t, err)
		var sent struct {
			Contract string
			Msg      json.RawMessage
		}
		require.NoError(t, json.Unmarshal(raw, &sent))
		contract, call, _ := strings.Cut(want, " ")
		require.Equal(t, contract, sent.Contract)
		require.JSONEq(t, call, string(sent.Msg))
	}
	for _, in := range []intent{
		{Do: "seal_ballot", ID: 1, Stage: 1, Ballot: "3=1"}, {Do: "seal_ballot", ID: 1, Stage: 1, Salt: salt}, {Do: "seal_vote", ID: 1, Choice: "maybe", Salt: salt},
		{Do: "position", ID: 1, Choice: "perhaps", Text: "x"}, {Do: "publish", Choice: "poem", Text: "x"}, {Do: "endorse_candidate", ID: 1, To: "Ana"},
		{Do: "propose", Proposal: &proposal{Kind: "ordinary", Title: "x", Action: "censure"}}, {Do: "propose", Proposal: &proposal{Kind: "recall", Title: "x", Action: "pay", Who: other.String(), Amount: "1"}},
		{Do: "propose", Proposal: &proposal{Kind: "ordinary", Title: "x", Action: "exactly", Text: "set the days to 40"}},
	} {
		_, err := c.message(context.Background(), me, in)
		require.Error(t, err, "%+v", in)
	}
}

// The node answers with the whole transaction, and a history shows it too.
func TestTheWalletReadsAnOpenedBallot(t *testing.T) {
	_, config, _, err := language()
	require.NoError(t, err)
	raw, err := ballot.Transaction(&ballot.MsgOpenBallot{Teller: ballot.Address(), Vote: ballot.Proposal, Id: 1, Stage: 1, Paper: "yes", Once: make([]byte, 32), Proof: make([]byte, ballot.ProofSize)})
	require.NoError(t, err)
	tx, err := config.TxDecoder()(raw)
	require.NoError(t, err)
	require.IsType(t, &ballot.MsgOpenBallot{}, tx.GetMsgs()[0])
}

func TestOpenedBallotsAreForgotten(t *testing.T) {
	dir, me := t.TempDir(), "me"
	v := &view{ChainID: "chain", Address: me, Proposals: []proposalView{{ID: 4, Handed: true}, {ID: 5, Handed: true}},
		Senate: &senateView{Elections: []electionView{{ID: 1, Vote: 1, Handed: true}, {ID: 1, Vote: 2, Handed: true}}}}
	require.NoError(t, keepBallot(dir, ballotKey("chain", me, 1, 1), "3=1"))
	require.NoError(t, keepBallot(dir, ballotKey("chain", me, 1, 2), "3=2"))
	require.NoError(t, openedOne(dir, voteKey("chain", me, intent{Do: "open_ballot", ID: 1, Stage: 1})))
	require.NoError(t, openedOne(dir, voteKey("chain", me, intent{Do: "open_vote", ID: 5})))
	require.NoError(t, v.remember(dir))
	first, second := v.Senate.Elections[0], v.Senate.Elections[1]
	require.True(t, first.Shown)
	require.Empty(t, first.Kept, "what was on it is gone")
	require.False(t, second.Shown)
	require.Equal(t, "3=2", second.Kept)
	require.Equal(t, []bool{false, true}, []bool{v.Proposals[0].Shown, v.Proposals[1].Shown})
	kept, err := keptBallots(dir)
	require.NoError(t, err)
	require.Len(t, kept, 3)
}

func TestBallotsAreRemembered(t *testing.T) {
	dir := t.TempDir()
	all, err := keptBallots(dir)
	require.NoError(t, err)
	require.Empty(t, all)
	first, second := ballotKey("chain", "me", 1, 1), ballotKey("chain", "me", 1, 2)
	require.NoError(t, keepBallot(dir, first, "3=1"))
	require.NoError(t, keepBallot(dir, second, "3=2"))
	require.NoError(t, keepBallot(dir, first, "3=1,2"))
	all, err = keptBallots(dir)
	require.NoError(t, err)
	require.Equal(t, map[string]string{first: "3=1,2", second: "3=2"}, all)
}

func TestABallotInWords(t *testing.T) {
	e := electionView{Candidates: []candidateView{{Number: 1, Name: "Ana", Seat: 3}, {Number: 2, Name: "Ben", Seat: 3}}}
	require.Equal(t, "Seat 3, Chemistry and materials: Ana, Ben\nSeat 14, Education and teaching: nobody", e.read("3=1,2;14="))
	for raw, want := range map[string]string{`"nominations"`: "nominations 1", `{"voting":{"stage":2}}`: "voting 2", `7`: "unknown 1"} {
		e.RawStage = json.RawMessage(raw)
		state, vote := e.state()
		require.Equal(t, want, state+" "+string('0'+rune(vote)))
	}
}

func TestHonoursInWords(t *testing.T) {
	for of, want := range map[[2]string]string{
		{"juror", "jury:7"}:              "The pebble. For sitting on the jury of case 7",
		{"senator", "term:2"}:            "The seat. For a whole term in the Senate, term 2",
		{"wreath", "games:0:long-life"}:  "The wreath. For winning the long life in the Games of Life of the founding term",
		{"translator", "Game in Polish"}: "The bridge. For Game in Polish",
	} {
		name, reason := honourWords(of[0], of[1])
		require.Equal(t, want, name+". "+reason)
	}
}
