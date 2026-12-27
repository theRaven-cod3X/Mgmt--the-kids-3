package app

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os/exec"
	"slices"
	"strings"
	"testing"
	"time"

	"cosmossdk.io/log/v2"
	abci "github.com/cometbft/cometbft/abci/types"
	dbm "github.com/cosmos/cosmos-db"
	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/baseapp"
	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	simtestutil "github.com/cosmos/cosmos-sdk/testutil/sims"
	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/cosmos/cosmos-sdk/types/tx/signing"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"

	wasmtypes "github.com/CosmWasm/wasmd/x/wasm/types"
	clienttx "github.com/cosmos/cosmos-sdk/client/tx"
	xauthsigning "github.com/cosmos/cosmos-sdk/x/auth/signing"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/ballot"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// quickDAO is a practice chain where a Charter day is a minute, with fourteen members. The first runs the validator.
func quickDAO(t *testing.T) (*dao, []*secp256k1.PrivKey) {
	members := make([]*secp256k1.PrivKey, 14)
	for i := range members {
		members[i] = secp256k1.GenPrivKey()
	}
	d := &dao{founder: members[0], ana: members[1], ben: members[2], outsider: secp256k1.GenPrivKey()}
	d.chain = newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		var names []string
		for _, key := range append(slices.Clone(members), d.outsider) {
			give(account(key), 5000)(state, a)
			if key != d.outsider {
				names = append(names, account(key).String())
			}
		}
		f, err := NewFounding(names, true, nil)
		require.NoError(t, err)
		f.Beacon = testBeacon()
		require.NoError(t, a.addAssembly(state, f))
	})
	return d, members
}

type election struct {
	Opens     int64           `json:"opens"`
	Closes    int64           `json:"closes"`
	VotesEnd  int64           `json:"votes_end"`
	OpenedBy  int64           `json:"opened_by"`
	TakesSeat int64           `json:"takes_seat"`
	Stage     json.RawMessage `json:"stage"`
}

func (d *dao) election(id int) (e election) {
	d.t.Helper()
	require.NoError(d.t, d.read(d.ctx(), senateCode, object{"election": object{"id": id}}, &e))
	return e
}

func (d *dao) until(at int64) {
	d.t.Helper()
	d.block(time.Unix(at, 0).Sub(d.now), nil)
}

var testSalt = strings.Repeat("5a", 32)

func testSeal(vote string, id, stage int, who, ballot string) string {
	return fmt.Sprintf("%x", sha256.Sum256(fmt.Appendf(nil, "%s\n%d\n%d\n%s\n%s\n%s", vote, id, stage, who, ballot, testSalt)))
}

// elect holds the first election. These members stand for seats 1, 2 and so on, and nobody stands against them.
func (d *dao) elect(members []*secp256k1.PrivKey, standing ...*secp256k1.PrivKey) election {
	d.t.Helper()
	d.until(d.election(1).Opens)
	var paper []string
	for i, key := range standing {
		d.ok(d.call(key, senateCode, object{"stand": object{"election": 1, "seat": i + 1, "name": fmt.Sprint("Candidate ", i+1), "statement": "I will listen."}}))
		paper = append(paper, fmt.Sprintf("%d=%d", i+1, i+1))
		given := 0
		for _, by := range members {
			if by != key && given < 10 {
				d.ok(d.call(by, senateCode, object{"endorse": object{"election": 1, "candidate": account(key).String()}}))
				given++
			}
		}
	}
	d.until(d.election(1).Closes)
	filled := strings.Join(paper, ";")
	for _, key := range members[:3] {
		d.ok(d.call(key, senateCode, object{"seal": object{"election": 1, "hash": testSecret(key).Seal(filled)}}))
	}
	d.until(d.election(1).VotesEnd)
	for _, key := range members[:3] {
		d.ok(d.openBallot(ballot.Election, 1, testSecret(key), filled))
	}
	d.until(d.election(1).OpenedBy)
	d.ok(d.call(d.outsider, senateCode, object{"count": object{"election": 1}}))
	return d.election(1)
}

func (d *dao) seat(key *secp256k1.PrivKey) *int {
	d.t.Helper()
	var office struct{ Seat *int }
	require.NoError(d.t, d.read(d.ctx(), senateCode, object{"office": object{"addr": account(key).String()}}, &office))
	return office.Seat
}

func TestTheFirstSenateSitsDown(t *testing.T) {
	d, members := quickDAO(t)
	e := d.election(1)
	require.Equal(t, []int64{10, 70, 91, 98, 130}, []int64{(e.Opens - start.Unix()) / 60, (e.Closes - start.Unix()) / 60,
		(e.VotesEnd - start.Unix()) / 60, (e.OpenedBy - start.Unix()) / 60, (e.TakesSeat - start.Unix()) / 60}, "about two hours")

	// Ana holds a licence and wants a seat. Ben runs a validator and wants one too.
	licence := func(key *secp256k1.PrivKey) object {
		return object{"grant_licence": object{"operator": operator(key), "until": start.AddDate(3, 0, 0).Unix()}}
	}
	d.ok(d.propose("ordinary", licence(d.ana), licence(d.ben)))
	d.block(21*time.Minute, nil)
	for _, key := range members[:3] {
		d.ok(d.call(key, assemblyCode, object{"vote": object{"id": 1, "choice": "yes"}}))
	}
	d.block(14*time.Minute, nil)
	d.ok(d.call(d.founder, assemblyCode, object{"queue": object{"id": 1}}))
	d.queued++
	d.block(3*time.Minute, nil)
	d.ok(d.carryOut())
	d.ok(d.send(d.ben, create(d.ben, 1000, 1000, "0.1")))

	e = d.elect(members, d.ana, d.ben)
	require.Contains(t, d.send(d.ana, create(d.ana, 1000, 1000, "0.1")).Log, "a senator does not run a validator", "already before she sits down")
	require.JSONEq(t, `"ready"`, string(e.Stage), "the seat Ben won waits until he keeps the chain no longer")
	d.until(e.TakesSeat)
	require.Equal(t, 1, *d.seat(d.ana))
	require.Nil(t, d.seat(d.ben))

	// A senator's proposal needs no supporters. The Founder is a member like any other now.
	status := func() string {
		var p struct{ Status string }
		require.NoError(t, d.read(d.ctx(), assemblyCode, object{"proposal": object{"id": d.proposals}}, &p))
		return p.Status
	}
	d.ok(d.propose("ordinary", object{"set_maturity": object{"days": 40}}))
	require.Equal(t, "initiative", status())
	d.founder = d.ana
	d.ok(d.propose("ordinary", licence(d.ana)))
	require.Equal(t, "deliberation", status())

	// The whole of it moves to the next chain: terms, seats and honours.
	carried, err := d.Carry("dukat-workshop-test")
	require.NoError(t, err)
	require.Contains(t, string(carried.Assembly.Senate), account(d.ana).String())
	require.Len(t, carried.Assembly.Honours, 1, "the Founder's")
	f, err := NewFounding([]string{account(members[0]).String()}, true, carried.Assembly)
	require.NoError(t, err)
	next := New(log.NewNopLogger(), dbm.NewMemDB(), true, simtestutil.NewAppOptionsWithFlagHome(t.TempDir()), baseapp.SetChainID("dukat-workshop-next"))
	card := Identity{Name: "a", Operator: account(members[0]).String(), Signer: base64.StdEncoding.EncodeToString(d.signers[0].PubKey().Bytes())}
	genesis, err := next.WorkshopGenesis("dukat-workshop-next", d.now.Add(time.Minute), []Identity{card}, Start{Assembly: f, Carried: carried})
	require.NoError(t, err)
	params := genesis.Consensus.Params.ToProto()
	_, err = next.InitChain(&abci.RequestInitChain{ChainId: "dukat-workshop-next", Time: genesis.GenesisTime, InitialHeight: 1, ConsensusParams: &params, AppStateBytes: genesis.AppState})
	require.NoError(t, err)
	_, err = next.FinalizeBlock(&abci.RequestFinalizeBlock{Height: 1, Time: genesis.GenesisTime.Add(5 * time.Second)})
	require.NoError(t, err)
	_, err = next.Commit()
	require.NoError(t, err)
	again, err := next.Carry("dukat-workshop-next")
	require.NoError(t, err)
	require.Equal(t, carried.Assembly, again.Assembly, "one to one")
}

func TestAPauseStopsTheGameAndNothingElse(t *testing.T) {
	d, _ := quickDAO(t)
	world, text := settledWorld(t)
	record := &dukat.MsgRecordWorld{Sender: account(d.ana).String(), World: text}
	pip := &mining.MsgPlayPip{Player: account(d.ana).String(), Small: strings.Repeat("01", 32), Big: strings.Repeat("0001", 64), Color: 1, Guess: "few"}
	require.Contains(t, d.call(d.ana, senateCode, object{"pause": object{"reason": "An attack."}}).Log, "the Founder does this")
	d.ok(d.call(d.founder, senateCode, object{"pause": object{"reason": "An attack."}}))
	require.Contains(t, d.send(d.ana, record).Log, "paused for now")
	require.Contains(t, d.send(d.ana, pip).Log, "paused for now")
	for _, msg := range []sdk.Msg{&realm.MsgTrip{Player: account(d.ana).String()}, &realm.MsgCollect{Owner: account(d.ana).String()}, &realm.MsgBuild{Owner: account(d.ana).String()},
		&realm.MsgDrill{Owner: account(d.ana).String()}, &realm.MsgAskPlanet{Owner: account(d.ana).String()}, &realm.MsgFindPlanet{Solver: account(d.ana).String()}} {
		require.Contains(t, d.send(d.ana, msg).Log, "paused for now")
	}
	// What only gives something back goes on.
	require.Contains(t, d.send(d.ana, &realm.MsgDropPlanet{Owner: account(d.ana).String()}).Log, "nobody looks")
	d.ok(d.send(d.ana, &banktypes.MsgSend{FromAddress: account(d.ana).String(), ToAddress: account(d.ben).String(), Amount: sdk.NewCoins(coin(1))}))
	d.ok(d.propose("ordinary"))

	// It ends by itself after seven days.
	d.block(7*time.Minute, nil)
	d.ok(d.send(d.ana, record))
	var g dukat.Game
	require.NoError(t, d.readRecord(object{"game": world}, &g))
	require.Equal(t, account(d.ana).String(), g.By)
	require.Equal(t, world, g.Root)
	require.True(t, g.Settled)
	var played int64
	require.NoError(t, d.readRecord(object{"played": account(d.ana).String()}, &played))
	require.Equal(t, g.At, played)
	var none *dukat.Game
	require.NoError(t, d.readRecord(object{"game": strings.Repeat("0", 64)}, &none))
	require.Nil(t, none)
	var growers dukat.Growers
	require.NoError(t, d.readRecord(object{"growers": object{"world": world, "from": start.Unix(), "to": d.now.Unix() + 1}}, &growers))
	require.Equal(t, dukat.Growers{Members: []string{account(d.ana).String()}, Generations: g.Generations, Last: g.At}, growers)
	require.NoError(t, d.readRecord(object{"growers": object{"world": world, "from": 0, "to": g.At}}, &growers))
	require.Empty(t, growers.Members)
}

func TestTheTreasuryPaysForGrantsAndTheGames(t *testing.T) {
	d, members := quickDAO(t)
	treasury := d.balance(assemblyAddress())
	before := d.balance(account(d.ben))
	d.ok(d.propose("ordinary", object{"programme": object{"seat": 14, "grants": []object{{"to": account(d.ben).String(), "amount": "1000001", "purpose": "A lesson about gliders"}}}}))
	d.block(21*time.Minute, nil)
	for _, key := range members[:3] {
		d.ok(d.call(key, assemblyCode, object{"vote": object{"id": 1, "choice": "yes"}}))
	}
	d.block(14*time.Minute, nil)
	d.ok(d.call(d.founder, assemblyCode, object{"queue": object{"id": 1}}))
	d.queued++
	d.block(7*time.Minute, nil)
	d.ok(d.carryOut())
	require.Equal(t, treasury-1000001, d.balance(assemblyAddress()))
	require.Equal(t, int64(500001), d.balance(contractAddress(civicCode)))
	require.Equal(t, before+500_000-25_000, d.balance(account(d.ben)), "half at once, and one fee for the vote")

	d.until(start.Add(65 * time.Minute).Unix()) // the Games open in the middle of the founding term
	world, text := settledWorld(t)
	d.ok(d.send(d.ana, &dukat.MsgRecordWorld{Sender: account(d.ana).String(), World: text}))
	d.ok(d.call(d.ana, civicCode, object{"enter": object{"event": "long_life", "world": world}}))
	require.NotZero(t, d.call(d.ben, civicCode, object{"enter": object{"event": "long_life", "world": world}}).Code, "somebody else's game")
	d.ok(d.call(d.ana, civicCode, object{"enter": object{"event": "shared_world", "world": world}}))
	d.ok(d.call(d.ben, civicCode, object{"mosaic": object{"title": "A glider", "squares": strings.Repeat("0", 255) + "3"}}))
	d.until(start.Add(96 * time.Minute).Unix())
	d.ok(d.call(d.ana, civicCode, object{"claim": object{"honour": "wreath", "fact": "games:0:long-life"}}))
	d.ok(d.call(d.ben, civicCode, object{"claim": object{"honour": "player", "fact": "games:0"}}))
}

// settledWorld is a game that comes to rest, as the Games of Life ask for: a few cells, and the program finds out the rest.
func settledWorld(t *testing.T) (id, text string) {
	data, err := exec.Command("node", "--input-type=module", "-e", `
		const { solveWorld } = await import(process.cwd() + '/../../../public/world-block.js');
		const small = '0'.repeat(27) + '111' + '0'.repeat(34), big = '0'.repeat(256);
		console.log(JSON.stringify(await solveWorld(null, small, big, 1)));`).Output()
	require.NoError(t, err, "Node.js plays the game")
	var world struct{ ID, Ending string }
	require.NoError(t, json.Unmarshal(data, &world))
	require.NotEqual(t, "restless", world.Ending)
	return world.ID, strings.TrimSpace(string(data))
}

// free sends a transaction whose fee the treasury should pay.
func (d *dao) free(key *secp256k1.PrivKey, gas uint64, fee int64, msgs ...sdk.Msg) *abci.ExecTxResult {
	d.t.Helper()
	who := d.Accounts.GetAccount(d.ctx(), account(key))
	b := d.TxConfig().NewTxBuilder()
	require.NoError(d.t, b.SetMsgs(msgs...))
	b.SetGasLimit(gas)
	b.SetFeeAmount(sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, fee)))
	b.SetFeeGranter(assemblyAddress())
	mode := signing.SignMode_SIGN_MODE_DIRECT
	require.NoError(d.t, b.SetSignatures(signing.SignatureV2{PubKey: key.PubKey(), Data: &signing.SingleSignatureData{SignMode: mode}, Sequence: who.GetSequence()}))
	by := xauthsigning.SignerData{Address: account(key).String(), ChainID: "dukat-workshop-test", AccountNumber: who.GetAccountNumber(), Sequence: who.GetSequence(), PubKey: key.PubKey()}
	sig, err := clienttx.SignWithPrivKey(d.t.Context(), mode, by, b, key, d.TxConfig(), who.GetSequence())
	require.NoError(d.t, err)
	require.NoError(d.t, b.SetSignatures(sig))
	data, err := d.TxConfig().TxEncoder()(b.GetTx())
	require.NoError(d.t, err)
	return d.block(5*time.Second, nil, data).TxResults[0]
}

func TestDemocracyIsFree(t *testing.T) {
	d, _ := quickDAO(t)
	petition := func(key *secp256k1.PrivKey) *wasmtypes.MsgExecuteContract {
		return &wasmtypes.MsgExecuteContract{Sender: account(key).String(), Contract: contractAddress(senateCode).String(),
			Msg: must1(json.Marshal(object{"petition": object{"text": "More trees."}}))}
	}
	mine, treasury := d.balance(account(d.ana)), d.balance(assemblyAddress())
	d.ok(d.free(d.ana, 1_000_000, 1_100, petition(d.ana)))
	require.Equal(t, mine, d.balance(account(d.ana)))
	require.Equal(t, treasury-1_100, d.balance(assemblyAddress()))

	pay := &banktypes.MsgSend{FromAddress: account(d.ben).String(), ToAddress: account(d.ana).String(), Amount: sdk.NewCoins(coin(1))}
	with := petition(d.ben)
	with.Funds = sdk.NewCoins(coin(1))
	for why, res := range map[string]*abci.ExecTxResult{
		"only for a member's votes":  d.free(d.ben, 1_000_000, 1_100, petition(d.ben), pay),
		"votes, proposals":           d.free(d.ben, 1_000_000, 1_100, with),
		"pays the fees of members":   d.free(d.outsider, 1_000_000, 1_100, petition(d.outsider)),
		"at most twice the base fee": d.free(d.ben, 1_000_000, 2_500, petition(d.ben)),
	} {
		require.NotZero(t, res.Code)
		require.Contains(t, res.Log, why)
	}
	require.Equal(t, treasury-1_100, d.balance(assemblyAddress()))
	// A hundred a day. A failed message still counts, as its fee is spent.
	for range 99 {
		d.free(d.ana, 200_000, 400, petition(d.ana))
	}
	require.Contains(t, d.free(d.ana, 1_000_000, 1_100, petition(d.ana)).Log, "transactions a day")
}

// readRecord asks the chain what a contract would ask it.
func (d *dao) readRecord(question object, into any) error {
	answer, known, err := d.Dukat.Answer(d.ctx(), must1(json.Marshal(question)))
	if err != nil || !known {
		return fmt.Errorf("known %v: %w", known, err)
	}
	return json.Unmarshal(answer, into)
}
