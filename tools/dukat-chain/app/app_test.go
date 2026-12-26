package app

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"math/rand"
	"os"
	"os/exec"
	"strings"
	"testing"
	"time"

	"cosmossdk.io/log/v2"
	"cosmossdk.io/math"

	abci "github.com/cometbft/cometbft/abci/types"
	cmtproto "github.com/cometbft/cometbft/proto/tendermint/types"
	dbm "github.com/cosmos/cosmos-db"
	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/baseapp"
	"github.com/cosmos/cosmos-sdk/crypto/keys/ed25519"
	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	simtestutil "github.com/cosmos/cosmos-sdk/testutil/sims"
	sdk "github.com/cosmos/cosmos-sdk/types"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	"github.com/cosmos/cosmos-sdk/x/authz"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

func TestMain(m *testing.M) {
	SetPrefixes()
	os.Exit(m.Run())
}

var start = time.Date(2027, 1, 10, 12, 0, 0, 0, time.UTC)

// chain drives the application directly, block by block, with throwaway keys and a clock of its own.
type chain struct {
	*App
	t         *testing.T
	operators []*secp256k1.PrivKey
	signers   []*ed25519.PrivKey
	now       time.Time
	away      []byte // the signer that misses every block for now
}

func newChain(t *testing.T, n int, change func(map[string]json.RawMessage, *App)) *chain {
	return newChainOn(t, New(log.NewNopLogger(), dbm.NewMemDB(), true, simtestutil.NewAppOptionsWithFlagHome(t.TempDir()), baseapp.SetChainID("dukat-workshop-test")), n, change)
}

func newChainOn(t *testing.T, a *App, n int, change func(map[string]json.RawMessage, *App)) *chain {
	c := &chain{App: a, t: t, now: start}
	var cards []Identity
	for i := range n {
		operator, signer := secp256k1.GenPrivKey(), ed25519.GenPrivKey()
		c.operators, c.signers = append(c.operators, operator), append(c.signers, signer)
		cards = append(cards, Identity{Name: string(rune('a' + i)), Operator: account(operator).String(),
			Signer: base64.StdEncoding.EncodeToString(signer.PubKey().Bytes())})
	}
	genesis, err := c.WorkshopGenesis("dukat-workshop-test", start, cards, Start{})
	require.NoError(t, err)
	state := genesis.AppState
	assembly := false
	if change != nil {
		var parts map[string]json.RawMessage
		require.NoError(t, json.Unmarshal(state, &parts))
		change(parts, c.App)
		_, assembly = parts["assembly"]
		state, err = json.Marshal(parts)
		require.NoError(t, err)
	}
	if !assembly { // a chain without the four contracts, whichever program runs it
		c.assembly = dukat.Assembly{Authority: c.assembly.Authority}
	}
	params := genesis.Consensus.Params.ToProto()
	_, err = c.InitChain(&abci.RequestInitChain{ChainId: "dukat-workshop-test", Time: start, InitialHeight: 1, ConsensusParams: &params, AppStateBytes: state})
	require.NoError(t, err)
	c.block(5*time.Second, nil)
	return c
}

func account(k *secp256k1.PrivKey) sdk.AccAddress { return sdk.AccAddress(k.PubKey().Address()) }
func operator(k *secp256k1.PrivKey) string        { return sdk.ValAddress(k.PubKey().Address()).String() }
func coin(dukaty int64) sdk.Coin                  { return sdk.NewInt64Coin(dukat.Denom, dukaty*udukat) }

func (c *chain) ctx() sdk.Context {
	return c.NewUncachedContext(false, cmtproto.Header{Height: c.LastBlockHeight(), Time: c.now})
}

// block finishes one block in which every validator signed the one before it.
func (c *chain) block(later time.Duration, lies []abci.Misbehavior, txs ...[]byte) *abci.ResponseFinalizeBlock {
	c.t.Helper()
	c.now = c.now.Add(later)
	var votes []abci.VoteInfo
	if c.LastBlockHeight() > 0 {
		all, err := c.Staking.GetLastValidators(c.ctx())
		require.NoError(c.t, err)
		for _, v := range all {
			signer, err := v.GetConsAddr()
			require.NoError(c.t, err)
			flag := cmtproto.BlockIDFlagCommit
			if bytes.Equal(signer, c.away) {
				flag = cmtproto.BlockIDFlagAbsent
			}
			votes = append(votes, abci.VoteInfo{Validator: abci.Validator{Address: signer, Power: v.ConsensusPower(sdk.DefaultPowerReduction)}, BlockIdFlag: flag})
		}
	}
	res, err := c.FinalizeBlock(&abci.RequestFinalizeBlock{Height: c.LastBlockHeight() + 1, Time: c.now, Txs: txs,
		DecidedLastCommit: abci.CommitInfo{Votes: votes}, Misbehavior: lies, ProposerAddress: c.signers[0].PubKey().Address()})
	require.NoError(c.t, err)
	_, err = c.Commit()
	require.NoError(c.t, err)
	return res
}

func (c *chain) send(key *secp256k1.PrivKey, msgs ...sdk.Msg) *abci.ExecTxResult {
	c.t.Helper()
	who := c.Accounts.GetAccount(c.ctx(), account(key))
	require.NotNil(c.t, who)
	gas, fee := uint64(20_000_000), int64(25_000)
	if solve, ok := msgs[0].(*mining.MsgSolveWorld); ok && solve.Revision > 3 { // the widest board
		gas, fee = 38_000_000, 100_000
	}
	tx, err := simtestutil.GenSignedMockTx(rand.New(rand.NewSource(1)), c.TxConfig(), msgs, sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, fee)),
		gas, "dukat-workshop-test", []uint64{who.GetAccountNumber()}, []uint64{who.GetSequence()}, key)
	require.NoError(c.t, err)
	data, err := c.TxConfig().TxEncoder()(tx)
	require.NoError(c.t, err)
	return c.block(5*time.Second, nil, data).TxResults[0]
}

// decide carries out what the Assembly decided, as its timelock would, and finishes the block.
func (c *chain) decide(msg sdk.Msg) error {
	c.t.Helper()
	ctx, write := c.ctx().CacheContext()
	_, err := c.MsgServiceRouter().Handler(msg)(ctx, msg)
	if err == nil {
		write()
	}
	c.block(5*time.Second, nil)
	return err
}

func (c *chain) query(path string, req, res interface {
	Marshal() ([]byte, error)
	Unmarshal([]byte) error
}) {
	c.t.Helper()
	data, err := req.Marshal()
	require.NoError(c.t, err)
	got, err := c.Query(context.Background(), &abci.RequestQuery{Path: "/pip.dukat.v1.Query/" + path, Data: data})
	require.NoError(c.t, err)
	require.Zero(c.t, got.Code, got.Log)
	require.NoError(c.t, res.Unmarshal(got.Value))
}

func (c *chain) balance(who sdk.AccAddress) int64 {
	return c.Bank.GetBalance(c.ctx(), who, dukat.Denom).Amount.Int64()
}

// give changes a genesis so that an account holds some of the treasury's test coins.
func give(to sdk.AccAddress, dukaty int64) func(map[string]json.RawMessage, *App) {
	return func(state map[string]json.RawMessage, a *App) {
		var g banktypes.GenesisState
		a.Codec().MustUnmarshalJSON(state[banktypes.ModuleName], &g)
		for i, b := range g.Balances {
			if b.Address == authtypes.NewModuleAddress(dukat.TreasuryName).String() {
				g.Balances[i].Coins = b.Coins.Sub(coin(dukaty))
			}
		}
		g.Balances = append(g.Balances, banktypes.Balance{Address: to.String(), Coins: sdk.NewCoins(coin(dukaty))})
		state[banktypes.ModuleName] = a.Codec().MustMarshalJSON(&g)
		var accounts authtypes.GenesisState
		a.Codec().MustUnmarshalJSON(state[authtypes.ModuleName], &accounts)
		packed, err := authtypes.PackAccounts(authtypes.GenesisAccounts{authtypes.NewBaseAccountWithAddress(to)})
		must(err)
		accounts.Accounts = append(accounts.Accounts, packed...)
		state[authtypes.ModuleName] = a.Codec().MustMarshalJSON(&accounts)
	}
}

func license(state map[string]json.RawMessage, a *App, change func(*dukat.GenesisState)) {
	var g dukat.GenesisState
	a.Codec().MustUnmarshalJSON(state[dukat.ModuleName], &g)
	change(&g)
	state[dukat.ModuleName] = a.Codec().MustMarshalJSON(&g)
}

func create(key *secp256k1.PrivKey, bond, own int64, maxRate string) *stakingtypes.MsgCreateValidator {
	msg, err := stakingtypes.NewMsgCreateValidator(operator(key), ed25519.GenPrivKey().PubKey(), coin(bond),
		stakingtypes.Description{Moniker: "new"},
		stakingtypes.NewCommissionRates(math.LegacyZeroDec(), math.LegacyMustNewDecFromStr(maxRate), math.LegacyZeroDec()),
		math.NewInt(own*udukat))
	must(err)
	return msg
}

func TestWorkshopGenesisIsTheSameForEveryone(t *testing.T) {
	a := New(log.NewNopLogger(), dbm.NewMemDB(), true, simtestutil.EmptyAppOptions{})
	key := base64.StdEncoding.EncodeToString(make([]byte, 32))
	who := sdk.AccAddress(make([]byte, 20))
	cosmos, err := sdk.Bech32ifyAddressBytes("cosmos", who)
	require.NoError(t, err)
	one, err := a.WorkshopGenesis("dukat-workshop-1", start, []Identity{{Name: "one", Operator: cosmos, Signer: key}}, Start{})
	require.NoError(t, err)
	two, err := a.WorkshopGenesis("dukat-workshop-1", start, []Identity{{Name: "one", Operator: who.String(), Signer: key}}, Start{})
	require.NoError(t, err)
	require.Equal(t, one, two, "a cosmos1 and a dukat1 address name the same operator")

	for name, cards := range map[string][]Identity{
		"nobody":        {},
		"twice":         {{Name: "one", Operator: cosmos, Signer: key}, {Name: "two", Operator: cosmos, Signer: key}},
		"other chain":   {{Name: "one", Operator: "osmo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq", Signer: key}},
		"broken signer": {{Name: "one", Operator: cosmos, Signer: "AAAA"}},
	} {
		_, err := a.WorkshopGenesis("dukat-workshop-1", start, cards, Start{})
		require.Error(t, err, name)
	}
	_, err = a.WorkshopGenesis("dukat-1", start, []Identity{{Name: "one", Operator: cosmos, Signer: key}}, Start{})
	require.ErrorContains(t, err, "dukat-workshop-")
}

func TestAWorkshopBeginsWithMoreMembers(t *testing.T) {
	a := New(log.NewNopLogger(), dbm.NewMemDB(), true, simtestutil.EmptyAppOptions{})
	card := Identity{Name: "one", Operator: sdk.AccAddress(make([]byte, 20)).String(), Signer: base64.StdEncoding.EncodeToString(make([]byte, 32))}
	who := account(secp256k1.GenPrivKey())
	cosmos, err := sdk.Bech32ifyAddressBytes("cosmos", who)
	require.NoError(t, err)
	begin := func(members ...string) (*banktypes.GenesisState, error) {
		g, err := a.WorkshopGenesis("dukat-workshop-1", start, []Identity{card}, Start{Members: members})
		if err != nil {
			return nil, err
		}
		var state map[string]json.RawMessage
		require.NoError(t, json.Unmarshal(g.AppState, &state))
		var bank banktypes.GenesisState
		a.codec.MustUnmarshalJSON(state[banktypes.ModuleName], &bank)
		return &bank, nil
	}
	of := func(g *banktypes.GenesisState, address string) int64 {
		for _, b := range g.Balances {
			if b.Address == address {
				return b.Coins.AmountOf(dukat.Denom).Int64()
			}
		}
		return 0
	}
	treasury := authtypes.NewModuleAddress(dukat.TreasuryName).String()
	alone, err := begin()
	require.NoError(t, err)
	more, err := begin(cosmos, account(secp256k1.GenPrivKey()).String())
	require.NoError(t, err)
	require.Equal(t, int64(pocket), of(more, who.String()))
	require.Equal(t, of(alone, treasury)-2*pocket, of(more, treasury), "their coins come out of the treasury")
	require.Equal(t, alone.Supply, more.Supply)

	for name, members := range map[string][]string{
		"twice":       {cosmos, who.String()},
		"operator":    {card.Operator},
		"other chain": {"osmo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq"},
		"too many":    make([]string, maxMembers+1),
	} {
		_, err := begin(members...)
		require.Error(t, err, name)
	}
}

func TestSupplyMatchesTheTokenomics(t *testing.T) {
	c := newChain(t, 1, nil)
	require.Equal(t, "11666667000000", c.Bank.GetSupply(c.ctx(), dukat.Denom).Amount.String())
	c.block(30*24*time.Hour, nil)
	require.Equal(t, "11666667000000", c.Bank.GetSupply(c.ctx(), dukat.Denom).Amount.String(), "nothing makes new coins")
}

func TestPayIsFivePercentAYear(t *testing.T) {
	c := newChain(t, 1, nil)
	before := c.Bank.GetBalance(c.ctx(), authtypes.NewModuleAddress(dukat.ReserveName), dukat.Denom).Amount
	// 365 days in uneven steps. Rounding in one block must not be lost in the next.
	for range 1000 {
		c.block(7*time.Second+123*time.Millisecond, nil)
	}
	c.block(365*24*time.Hour-1000*(7*time.Second+123*time.Millisecond), nil)
	paid := before.Sub(c.Bank.GetBalance(c.ctx(), authtypes.NewModuleAddress(dukat.ReserveName), dukat.Denom).Amount)
	require.Equal(t, int64(50*udukat), paid.Int64(), "1,000 dukáty earn 50 in a year")
	c.block(time.Second, nil)
	rewards, err := c.Distr.GetValidatorOutstandingRewards(c.ctx(), sdk.ValAddress(account(c.operators[0])))
	require.NoError(t, err)
	require.InDelta(t, 50*udukat, rewards.Rewards.AmountOf(dukat.Denom).TruncateInt64(), 2, "and it reaches the validator")
}

// A validator that did not sign a block earns nothing for it, and its part stays in the reserve.
func TestOnlyWhoSignedIsPaid(t *testing.T) {
	c := newChain(t, 4, nil)
	reserve := func() math.Int {
		return c.Bank.GetBalance(c.ctx(), authtypes.NewModuleAddress(dukat.ReserveName), dukat.Denom).Amount
	}
	rewards := func(i int) int64 {
		all, err := c.Distr.GetValidatorOutstandingRewards(c.ctx(), sdk.ValAddress(account(c.operators[i])))
		require.NoError(t, err)
		return all.Rewards.AmountOf(dukat.Denom).TruncateInt64()
	}
	c.block(time.Second, nil)
	before := reserve()
	c.block(24*time.Hour, nil)
	day := before.Sub(reserve()).Int64()
	require.InDelta(t, 4*1000*udukat*5/100/365, day, 1, "four times 1,000 dukáty for a day")
	had := []int64{rewards(0), rewards(1), rewards(2), rewards(3)}

	c.away = c.signers[3].PubKey().Address()
	c.block(time.Second, nil) // its last signature is still in this one
	before = reserve()
	had = []int64{rewards(0), rewards(1), rewards(2), rewards(3)}
	c.block(24*time.Hour, nil)
	require.InDelta(t, day*3/4, before.Sub(reserve()).Int64(), 1, "the reserve keeps the part of the one that was away")
	absent := 0
	for i := range had {
		if earned := rewards(i) - had[i]; earned == 0 {
			absent++
		} else {
			require.InDelta(t, day/4, earned, 1)
		}
	}
	require.Equal(t, 1, absent, "only the one that was away earned nothing")
}

func TestReserveNeverPaysMoreThanItHolds(t *testing.T) {
	// Four validators earn 200 a year, so the 10,000 in the reserve last 50 years.
	c := newChain(t, 4, nil)
	c.block(60*365*24*time.Hour, nil)
	left := c.Bank.GetBalance(c.ctx(), authtypes.NewModuleAddress(dukat.ReserveName), dukat.Denom).Amount
	require.True(t, left.IsZero())
	c.block(time.Second, nil)
}

func TestOnlyALicensedValidatorJoins(t *testing.T) {
	key := secp256k1.GenPrivKey()
	c := newChain(t, 1, give(account(key), 5000))
	require.Contains(t, c.send(key, create(key, 1000, 1000, "0.1")).Log, "needs a licence")

	// Through authz too: the check sits inside staking, not at the door.
	exec := authz.NewMsgExec(account(key), []sdk.Msg{create(key, 1000, 1000, "0.1")})
	require.Contains(t, c.send(key, &exec).Log, "needs a licence")

	licensed := func(until int64) *chain {
		return newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
			give(account(key), 5000)(state, a)
			license(state, a, func(g *dukat.GenesisState) {
				g.Licences = append(g.Licences, dukat.Licence{Operator: operator(key), Until: until})
			})
		})
	}
	require.Contains(t, licensed(start.Unix()).send(key, create(key, 1000, 1000, "0.1")).Log, "no longer valid")
	c = licensed(start.AddDate(1, 0, 0).Unix())
	require.Contains(t, c.send(key, create(key, 1000, 999, "0.1")).Log, "min-self-delegation")
	require.Contains(t, c.send(key, create(key, 1000, 1000, "0.11")).Log, "at most 10%")
	res := c.send(key, create(key, 1000, 1000, "0.1"))
	require.Zero(t, res.Code, res.Log)
}

func TestNoValidatorGrowsTooBig(t *testing.T) {
	key := secp256k1.GenPrivKey()
	delegate := func(c *chain, dukaty int64) *abci.ExecTxResult {
		return c.send(key, stakingtypes.NewMsgDelegate(account(key).String(), operator(c.operators[0]), coin(dukaty)))
	}
	c := newChain(t, 4, give(account(key), 5000))
	// 1,000 each: with 500 more it would hold 1,500 of 4,500, exactly a third.
	require.Contains(t, delegate(c, 500).Log, "a third of all stake")
	require.Zero(t, delegate(c, 499).Code)
	require.Contains(t, delegate(c, 1).Log, "a third of all stake")
	// Leaving is never held back.
	res := c.send(key, stakingtypes.NewMsgUndelegate(account(key).String(), operator(c.operators[0]), coin(100)))
	require.Zero(t, res.Code, res.Log)

	require.Zero(t, delegate(newChain(t, 1, give(account(key), 5000)), 4000).Code, "a workshop of one has nothing to balance")

	c = newChain(t, 4, func(state map[string]json.RawMessage, a *App) {
		give(account(key), 5000)(state, a)
		license(state, a, func(g *dukat.GenesisState) { g.NeverStake = []string{account(key).String()} })
	})
	require.Contains(t, delegate(c, 1).Log, "never stake")
}

func TestLyingCostsFivePercentAndTheLicence(t *testing.T) {
	c := newChain(t, 4, nil)
	c.block(5*time.Second, nil)
	c.block(5*time.Second, []abci.Misbehavior{{Type: abci.MisbehaviorType_DUPLICATE_VOTE, Height: 2, Time: c.now, TotalVotingPower: 4000,
		Validator: abci.Validator{Address: c.signers[3].PubKey().Address(), Power: 1000}}})
	c.block(5*time.Second, nil)
	c.block(5*time.Second, nil)
	v, err := c.Staking.GetValidator(c.ctx(), sdk.ValAddress(account(c.operators[3])))
	require.NoError(t, err)
	require.True(t, v.Jailed)
	require.Equal(t, coin(950).Amount, v.Tokens)
	var got dukat.QueryLicencesResponse
	c.query("Licences", &dukat.QueryLicencesRequest{}, &got)
	revoked := map[string]bool{}
	for _, l := range got.Licences {
		revoked[l.Operator] = l.Revoked
	}
	require.Len(t, revoked, 4)
	for i, key := range c.operators {
		require.Equal(t, i == 3, revoked[operator(key)])
	}
	require.ErrorContains(t, c.decide(&dukat.MsgGrantLicence{Authority: c.assembly.Authority, Operator: operator(c.operators[3]),
		Until: c.now.AddDate(3, 0, 0).Unix()}), "never gets a licence again")
}

func TestEveryWorldIsReplayed(t *testing.T) {
	fixtures := exec.Command("node", "../../../scripts/world-chain.mjs", "--fixtures")
	data, err := fixtures.Output()
	require.NoError(t, err, "Node.js makes the synthetic worlds")
	var worlds []json.RawMessage
	require.NoError(t, json.Unmarshal(data, &worlds))
	require.Len(t, worlds, 3)

	c := newChain(t, 1, nil)
	key := c.operators[0]
	record := func(world string) *abci.ExecTxResult {
		return c.send(key, &dukat.MsgRecordWorld{Sender: account(key).String(), World: world})
	}
	require.Contains(t, record(string(worlds[1])).Log, "parent", "a world needs the one before it")
	for i, w := range worlds {
		res := record(string(w))
		require.Zero(t, res.Code, res.Log)
		t.Logf("world %d: %d gas", i, res.GasUsed)
	}
	require.Contains(t, record(string(worlds[0])).Log, "duplicate")
	require.NotZero(t, record("{}").Code)
	require.Contains(t, record(strings.Repeat("0", 40_000)).Log, "too big")
}

func TestNoWayToMakeMoneyOrVoteWithCoins(t *testing.T) {
	c := newChain(t, 1, nil)
	for _, path := range []string{"/cosmos.gov.v1.MsgSubmitProposal", "/cosmos.mint.v1beta1.MsgUpdateParams"} {
		require.Nil(t, c.MsgServiceRouter().HandlerByTypeURL(path), path)
	}
	// Nobody holds the key that may change settings, so a player who tries is refused.
	key := c.operators[0]
	params, err := c.Staking.GetParams(c.ctx())
	require.NoError(t, err)
	res := c.send(key, &stakingtypes.MsgUpdateParams{Authority: account(key).String(), Params: params})
	require.Contains(t, res.Log, "invalid authority")
}

// Where the chain asks for it, a validator signs from the start and earns once it has a world and has mined a board.
func TestAValidatorNeedsAWorldToEarn(t *testing.T) {
	c := newChain(t, 4, func(parts map[string]json.RawMessage, _ *App) {
		var g map[string]any
		require.NoError(t, json.Unmarshal(parts[dukat.ModuleName], &g))
		g["world_first"] = true
		data, err := json.Marshal(g)
		require.NoError(t, err)
		parts[dukat.ModuleName] = data
	})
	reserve := func() math.Int {
		return c.Bank.GetBalance(c.ctx(), authtypes.NewModuleAddress(dukat.ReserveName), dukat.Denom).Amount
	}
	c.block(time.Second, nil)
	before := reserve()
	c.block(24*time.Hour, nil)
	require.Equal(t, before, reserve(), "all sign, and nobody earns")
	who := account(c.operators[0])
	require.NoError(t, c.Dukat.Recorded(c.ctx(), who))
	c.block(24*time.Hour, nil)
	require.Equal(t, before, reserve(), "one of the two is not enough")
	require.NoError(t, c.Dukat.Mined(c.ctx(), who))
	c.block(24*time.Hour, nil)
	day := before.Sub(reserve()).Int64()
	require.InDelta(t, 1000*udukat*5/100/365, day, 1, "only the first is paid, and only from then on")
	var got dukat.QueryTookResponse
	c.query("Took", &dukat.QueryTookRequest{Address: who.String()}, &got)
	require.True(t, got.Asked && got.Took.World && got.Took.Board)
}
