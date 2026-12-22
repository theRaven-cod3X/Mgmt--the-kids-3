package app

import (
	"encoding/json"
	"fmt"
	"testing"
	"time"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

func (c *chain) stakeTreasury(dukaty int64) error {
	return c.decide(&dukat.MsgStakeTreasury{Authority: c.assembly.Authority, Amount: fmt.Sprint(dukaty * udukat)})
}

func (c *chain) stake(key *secp256k1.PrivKey) int64 {
	v, err := c.Staking.GetValidator(c.ctx(), sdk.ValAddress(account(key)))
	require.NoError(c.t, err)
	return v.Tokens.Int64()
}

func TestTheTreasuryStakesInEqualParts(t *testing.T) {
	fifth, helper := secp256k1.GenPrivKey(), secp256k1.GenPrivKey()
	c := newChain(t, 4, func(state map[string]json.RawMessage, a *App) {
		give(assemblyAddress(), 100_000)(state, a)
		give(account(fifth), 5000)(state, a)
		give(account(helper), 5000)(state, a)
	})
	share := func() {
		res := c.send(helper, &dukat.MsgShareTreasuryStake{Sender: account(helper).String()})
		require.Zero(t, res.Code, res.Log)
		t.Logf("sharing among %d: %d gas", len(c.operators), res.GasUsed)
	}
	res := c.send(helper, &dukat.MsgStakeTreasury{Authority: account(helper).String(), Amount: "1"})
	require.Contains(t, res.Log, "only the Assembly decides this")
	require.ErrorContains(t, c.stakeTreasury(100_001), "insufficient funds")
	share() // nothing is decided, so nothing moves
	require.Equal(t, int64(100_000*udukat), c.balance(assemblyAddress()))

	// 20,000 each is far more than the validators hold, and still nobody is over the cap.
	require.NoError(t, c.stakeTreasury(80_000))
	for _, key := range c.operators {
		require.Equal(t, int64(21_000*udukat), c.stake(key))
	}
	require.Equal(t, int64(20_000*udukat), c.balance(assemblyAddress()))
	var got dukat.QueryTreasuryStakeResponse
	c.query("TreasuryStake", &dukat.QueryTreasuryStakeRequest{}, &got)
	require.Equal(t, dukat.QueryTreasuryStakeResponse{Decided: "80000000000", Delegated: "80000000000"}, got)
	// The cap holds for everyone else as before.
	require.Zero(t, c.send(helper, stakingtypes.NewMsgDelegate(account(helper).String(), operator(c.operators[0]), coin(1000))).Code)

	// What the stake earns goes home: 5% of 80,000 in a year, whoever asks for it. These validators keep 0%.
	c.block(365*24*time.Hour, nil)
	share()
	require.InDelta(t, 24_000*udukat, c.balance(assemblyAddress()), 10*udukat)

	// A fifth validator gets its part from what is free, and the others give back the difference.
	require.NoError(t, c.grant(fifth, c.now.AddDate(3, 0, 0)))
	require.Zero(t, c.send(fifth, create(fifth, 1000, 1000, "0.1")).Code)
	require.Equal(t, int64(1000*udukat), c.stake(fifth))
	share()
	require.Equal(t, int64(17_000*udukat), c.stake(fifth))
	require.Equal(t, int64(17_000*udukat), c.stake(c.operators[1]))
	before := c.balance(assemblyAddress())
	c.block(22*24*time.Hour, nil)
	require.Equal(t, before+16_000*udukat, c.balance(assemblyAddress()), "free after 21 days")

	// Whoever loses the licence loses the treasury's part too.
	require.NoError(t, c.revoke(fifth))
	c.block(5*time.Second, nil)
	require.True(t, c.jailed(fifth))
	share()
	require.Equal(t, int64(1000*udukat), c.stake(fifth))
	require.Equal(t, int64(21_000*udukat), c.stake(c.operators[1]))

	// And all of it can come back.
	require.NoError(t, c.stakeTreasury(0))
	require.Equal(t, int64(1000*udukat), c.stake(c.operators[1]))
	c.block(22*24*time.Hour, nil)
	require.InDelta(t, 104_000*udukat, c.balance(assemblyAddress()), 300*udukat)
	c.query("TreasuryStake", &dukat.QueryTreasuryStakeRequest{}, &got)
	require.Equal(t, dukat.QueryTreasuryStakeResponse{Decided: "0", Delegated: "0"}, got)
}
