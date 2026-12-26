package app

import (
	"context"
	"encoding/binary"
	"testing"
	"time"

	"cosmossdk.io/math"
	abci "github.com/cometbft/cometbft/abci/types"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"

	sdk "github.com/cosmos/cosmos-sdk/types"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"
)

func groundAnswer(side uint32, nonce uint64) []byte {
	return binary.BigEndian.AppendUint64(binary.BigEndian.AppendUint32([]byte("pip-ground/1\n"), side), nonce)
}

func (c *chain) planet() (res mining.QueryPlanetResponse) {
	c.ask("/pip.mining.v1.Query/Planet", &mining.QueryPlanetRequest{}, &res)
	return res
}

func (c *chain) ask(path string, req, res interface {
	Marshal() ([]byte, error)
	Unmarshal([]byte) error
}) {
	c.t.Helper()
	data, err := req.Marshal()
	require.NoError(c.t, err)
	got, err := c.Query(context.Background(), &abci.RequestQuery{Path: path, Data: data})
	require.NoError(c.t, err)
	require.Zero(c.t, got.Code, got.Log)
	require.NoError(c.t, res.Unmarshal(got.Value))
}

func TestThePlanetGrowsInEveryBlock(t *testing.T) {
	c := newChain(t, 4, nil)
	before := c.planet()
	for range 10 {
		c.block(5*time.Second, nil)
	}
	after := c.planet()
	require.Equal(t, before.Planet.Generation+10, after.Planet.Generation)
	require.NotEqual(t, before.Planet.BoardHash, after.Planet.BoardHash)
	require.EqualValues(t, 32_000, after.NextAt)
	require.EqualValues(t, 2048, after.Race.Side)
}

// The first false drawing is a warning. The block with it goes on, and the transactions behind it too.
func TestAFalseDrawingIsAWarningAtFirst(t *testing.T) {
	c := newChain(t, 4, nil)
	res := c.block(5*time.Second, nil, groundAnswer(2048, 1), []byte("no transaction either"))
	require.Len(t, res.TxResults, 2)
	faults := c.planet().Faults
	require.Len(t, faults, 1)
	require.Equal(t, operator(c.operators[0]), faults[0].Operator)
	require.EqualValues(t, 1, faults[0].Count)
	v, err := c.Staking.GetValidator(c.ctx(), sdk.ValAddress(account(c.operators[0])))
	require.NoError(t, err)
	require.Equal(t, coin(1000).Amount, v.Tokens)
	require.Empty(t, c.planet().Planet.Grounds)
}

// Every validator has just the 1,000 dukáty that it needs. A punishment leaves it with less, and it still goes on.
func TestAPunishedValidatorKeepsItsPlace(t *testing.T) {
	c := newChain(t, 4, nil)
	signer, who := sdk.ConsAddress(c.signers[3].PubKey().Address()), sdk.ValAddress(account(c.operators[3]))
	punish := func() math.Int {
		ctx, write := c.ctx().CacheContext()
		lost, err := c.Dukat.PunishGround(ctx, signer)
		require.NoError(t, err)
		write()
		c.block(5*time.Second, nil)
		c.block(5*time.Second, nil)
		return lost
	}
	stands := func(tokens math.Int) {
		v, err := c.Staking.GetValidator(c.ctx(), who)
		require.NoError(t, err)
		require.Equal(t, tokens, v.Tokens)
		require.False(t, v.Jailed)
		require.Equal(t, stakingtypes.Bonded, v.Status)
		var got dukat.QueryLicencesResponse
		c.query("Licences", &dukat.QueryLicencesRequest{}, &got)
		for _, l := range got.Licences {
			require.False(t, l.Revoked)
			require.Empty(t, l.Jails, "a punishment is no jail")
		}
	}
	require.Equal(t, coin(50).Amount, punish())
	stands(coin(950).Amount)
	punish()
	stands(math.NewInt(902_500_000))
	punish() // of 902 whole dukáty
	stands(math.NewInt(857_400_000))
}

// Whoever falls below 1,000 dukáty of its own has 30 days to add what is missing. Then it rests, with its licence.
func TestThirtyDaysToTopUp(t *testing.T) {
	c := newChain(t, 5, nil)
	key := c.operators[4]
	operatorOf := operator(key)
	punish := func() {
		ctx, write := c.ctx().CacheContext()
		_, err := c.Dukat.PunishGround(ctx, sdk.ConsAddress(c.signers[4].PubKey().Address()))
		require.NoError(t, err)
		write()
		c.block(5*time.Second, nil)
	}
	until := func() int64 {
		at, err := c.Dukat.TopUpBy(c.ctx(), operatorOf)
		require.NoError(t, err)
		return at
	}
	topUp := func(amount sdk.Coin) {
		require.Empty(t, c.send(key, stakingtypes.NewMsgDelegate(account(key).String(), operatorOf, amount)).Log)
		c.block(5*time.Second, nil)
	}

	// In time.
	punish()
	first := until()
	require.NotZero(t, first)
	c.block(20*24*time.Hour, nil)
	require.False(t, c.jailed(key))
	topUp(coin(50))
	require.Zero(t, until())
	c.block(20*24*time.Hour, nil)
	require.False(t, c.jailed(key))

	// Too late, and a second punishment does not make the time longer.
	punish()
	first = until()
	c.block(24*time.Hour, nil)
	punish()
	require.Equal(t, first, until())
	c.block(28*24*time.Hour, nil)
	require.False(t, c.jailed(key))
	c.block(24*time.Hour, nil)
	require.True(t, c.jailed(key))
	require.Zero(t, until())
	var got dukat.QueryLicencesResponse
	c.query("Licences", &dukat.QueryLicencesRequest{}, &got)
	for _, l := range got.Licences {
		require.False(t, l.Revoked)
		require.Empty(t, l.Jails, "this rest is no absence")
	}
	code, _ := c.unjail(key)
	require.NotZero(t, code)
	require.Empty(t, c.send(c.operators[0], banktypes.NewMsgSend(account(c.operators[0]), account(key), sdk.NewCoins(coin(50)))).Log)
	topUp(sdk.NewInt64Coin(dukat.Denom, 97_500_001)) // a part of a micro-dukát is lost when shares are counted
	code, log := c.unjail(key)
	require.Zero(t, code, log)
	c.block(5*time.Second, nil)
	require.False(t, c.jailed(key))
}

// Four validators are the fewest that survive a failure, so none of four has to rest for its stake.
func TestNobodyRestsWhileTheChainNeedsThem(t *testing.T) {
	c := newChain(t, 4, nil)
	ctx, write := c.ctx().CacheContext()
	_, err := c.Dukat.PunishGround(ctx, sdk.ConsAddress(c.signers[3].PubKey().Address()))
	require.NoError(t, err)
	write()
	c.block(40*24*time.Hour, nil)
	c.block(5*time.Second, nil)
	require.False(t, c.jailed(c.operators[3]))
}

// New ground earns a quarter of the grounds' third of a day's budget, once a day has set it aside, and an empty pool
// pays nothing.
func TestNewGroundIsPaidFromThePool(t *testing.T) {
	c := newChain(t, 4, nil)
	who := account(c.operators[1])
	pay := func() (paid math.Int) {
		ctx, write := c.ctx().CacheContext()
		paid, err := c.Dukat.PayGround(ctx, operator(c.operators[1]))
		require.NoError(t, err)
		write()
		c.block(5*time.Second, nil)
		return paid
	}
	require.True(t, pay().IsZero())
	require.Empty(t, c.send(c.operators[0], &dukat.MsgFundPool{Sender: account(c.operators[0]).String(), Pool: "training", Amount: "3000000"}).Log)
	supply, before := c.Bank.GetSupply(c.ctx(), dukat.Denom), c.balance(who)
	require.True(t, pay().IsZero(), "nothing waits for a finder before the day begins")
	c.block(24*time.Hour, nil)
	// A day is 3 dukáty by 365, or 8,219 millionths. A third of it is for new ground, and a find takes a quarter of that.
	require.Equal(t, math.NewInt(684), pay())
	require.Equal(t, before+684, c.balance(who))
	for range 3 {
		require.Equal(t, math.NewInt(684), pay())
	}
	require.Equal(t, math.NewInt(2_739-4*684), pay(), "a fifth find on one day takes what is left of the third")
	require.True(t, pay().IsZero(), "and a sixth nothing")
	require.False(t, c.Bank.GetSupply(c.ctx(), dukat.Denom).Amount.GT(supply.Amount.AddRaw(1_000_000)), "no new dukáty")
}
