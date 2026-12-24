package app

import (
	"math/rand"
	"testing"
	"time"

	abci "github.com/cometbft/cometbft/abci/types"
	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	simtestutil "github.com/cosmos/cosmos-sdk/testutil/sims"
	sdk "github.com/cosmos/cosmos-sdk/types"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// payment signs a transfer of one micro-dukát that asks for this much gas and offers this fee. later counts
// the sender's other transactions in the same block.
func (c *chain) payment(key *secp256k1.PrivKey, later, gas uint64, fee int64) []byte {
	c.t.Helper()
	who := c.Accounts.GetAccount(c.ctx(), account(key))
	msg := banktypes.NewMsgSend(account(key), account(c.operators[len(c.operators)-1]), sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, 1)))
	tx, err := simtestutil.GenSignedMockTx(rand.New(rand.NewSource(1)), c.TxConfig(), []sdk.Msg{msg},
		sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, fee)), gas, "dukat-workshop-test", []uint64{who.GetAccountNumber()}, []uint64{who.GetSequence() + later}, key)
	require.NoError(c.t, err)
	data, err := c.TxConfig().TxEncoder()(tx)
	require.NoError(c.t, err)
	return data
}

func (c *chain) price() int64 {
	price, err := c.Dukat.GasPrice(c.ctx())
	require.NoError(c.t, err)
	return price.Int64()
}

func TestTheBaseFeeIsBurnedAndTheTipIsNot(t *testing.T) {
	c := newChain(t, 1, nil)
	supply := func() int64 { return c.Bank.GetSupply(c.ctx(), dukat.Denom).Amount.Int64() }
	purse := func() int64 { return c.Bank.GetBalance(c.ctx(), account(c.operators[0]), dukat.Denom).Amount.Int64() }
	collected := func() int64 {
		return c.Bank.GetBalance(c.ctx(), authtypes.NewModuleAddress(authtypes.FeeCollectorName), dukat.Denom).Amount.Int64()
	}

	before, had := supply(), purse()
	res := c.block(0, nil, c.payment(c.operators[0], 0, 200_000, 199)) // no time passes, so no pay comes in between
	require.NotZero(t, res.TxResults[0].Code, "one micro-dukát too little")
	require.Contains(t, res.TxResults[0].Log, "200000 gas costs 200udukat now")
	require.Equal(t, had, purse(), "a refused transaction costs nothing")
	require.Equal(t, before, supply())

	pot := collected()
	res = c.block(0, nil, c.payment(c.operators[0], 0, 200_000, 350))
	require.Zero(t, res.TxResults[0].Code, res.TxResults[0].Log)
	require.Equal(t, had-350, purse())
	require.Equal(t, before-250, supply(), "the base fee is gone, and half of the carrying fee: no world was there to earn it")
	require.Equal(t, int64(80), collected()-pot, "the tip waits for the validators, with their part of the carrying fee")

	// Asked for too little gas: the work fails, the fee is paid and burned all the same.
	res = c.block(0, nil, c.payment(c.operators[0], 0, 60_000, 160))
	require.NotZero(t, res.TxResults[0].Code)
	require.Equal(t, before-310, supply())
}

func TestThePriceFollowsTheBlocks(t *testing.T) {
	c := newChain(t, 1, nil)
	require.EqualValues(t, 1000, c.price())
	full := func() {
		res := c.block(time.Second, nil, c.payment(c.operators[0], 0, maxBlockGas, 5*udukat))
		require.Zero(t, res.TxResults[0].Code, res.TxResults[0].Log)
	}
	full()
	require.EqualValues(t, 1125, c.price(), "a full block adds an eighth")
	full()
	require.EqualValues(t, 1265, c.price())
	c.block(time.Second, nil, c.payment(c.operators[0], 0, maxBlockGas/2, 5*udukat))
	require.EqualValues(t, 1265, c.price(), "a half full block changes nothing")
	c.block(time.Second, nil)
	require.EqualValues(t, 1107, c.price(), "an empty block takes an eighth away")
	c.block(time.Second, nil)
	c.block(time.Second, nil)
	require.EqualValues(t, 1000, c.price(), "never below the floor")
}

func TestABlockHoldsNoMoreThanItsLimit(t *testing.T) {
	c := newChain(t, 1, nil)
	// CometBFT never proposes this. A dishonest validator could.
	res := c.block(time.Second, nil, c.payment(c.operators[0], 0, 30_000_000, udukat), c.payment(c.operators[0], 1, 30_000_000, udukat),
		c.payment(c.operators[0], 1, 10_000_000, udukat))
	var codes []bool
	for _, r := range res.TxResults {
		codes = append(codes, r.Code == abci.CodeTypeOK)
	}
	require.Equal(t, []bool{true, false, true}, codes)
}
