package app

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"cosmossdk.io/math"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
	slashingtypes "github.com/cosmos/cosmos-sdk/x/slashing/types"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

func (c *chain) grant(key *secp256k1.PrivKey, until time.Time) error {
	return c.decide(&dukat.MsgGrantLicence{Authority: c.assembly.Authority, Operator: operator(key), Until: until.Unix()})
}

func (c *chain) revoke(key *secp256k1.PrivKey) error {
	return c.decide(&dukat.MsgRevokeLicence{Authority: c.assembly.Authority, Operator: operator(key)})
}

func (c *chain) jailed(key *secp256k1.PrivKey) bool {
	v, err := c.Staking.GetValidator(c.ctx(), sdk.ValAddress(account(key)))
	require.NoError(c.t, err)
	return v.Jailed
}

func (c *chain) unjail(key *secp256k1.PrivKey) (uint32, string) {
	res := c.send(key, slashingtypes.NewMsgUnjail(operator(key)))
	return res.Code, res.Log
}

func TestTheAssemblyGrantsALicenceWhileTheChainRuns(t *testing.T) {
	key := secp256k1.GenPrivKey()
	c := newChain(t, 4, give(account(key), 5000))
	term := start.AddDate(3, 0, 0)

	// Nobody can grant one alone, not even to themselves.
	res := c.send(key, &dukat.MsgGrantLicence{Authority: account(key).String(), Operator: operator(key), Until: term.Unix()})
	require.Contains(t, res.Log, "only the Assembly decides this")

	require.ErrorContains(t, c.grant(key, start), "Senate's term")
	require.ErrorContains(t, c.grant(key, start.AddDate(9, 0, 0)), "Senate's term")
	require.Contains(t, c.send(key, create(key, 1000, 1000, "0.1")).Log, "needs a licence")

	c.assembly.IsMember = func(_ context.Context, who sdk.AccAddress) (bool, error) { return false, nil }
	require.ErrorContains(t, c.grant(key, term), "only a member")
	c.assembly.IsMember = func(_ context.Context, who sdk.AccAddress) (bool, error) { return who.Equals(account(key)), nil }
	require.NoError(t, c.grant(key, term))
	res = c.send(key, create(key, 1000, 1000, "0.1"))
	require.Zero(t, res.Code, res.Log)
	last, err := c.Staking.GetLastValidators(c.ctx())
	require.NoError(t, err)
	require.Len(t, last, 5, "it joins the validators")
}

func TestThereAreNinetyNineSeats(t *testing.T) {
	c := newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		license(state, a, func(g *dukat.GenesisState) {
			for range 97 {
				g.Licences = append(g.Licences, dukat.Licence{Operator: operator(secp256k1.GenPrivKey()), Until: start.AddDate(1, 0, 0).Unix()})
			}
		})
	})
	term := start.AddDate(3, 0, 0)
	last := secp256k1.GenPrivKey()
	require.NoError(t, c.grant(last, term))
	require.ErrorContains(t, c.grant(secp256k1.GenPrivKey(), term), "99 seats")
	require.NoError(t, c.grant(last, term.AddDate(0, 6, 0)), "confirming a licence takes no new seat")
	c.block(366*24*time.Hour, nil)
	require.NoError(t, c.grant(secp256k1.GenPrivKey(), term), "a licence that ran out frees its seat")
}

func TestAValidatorWithoutALicenceLeaves(t *testing.T) {
	c := newChain(t, 5, nil)
	key := c.operators[4]
	stake := func() math.Int {
		v, err := c.Staking.GetValidator(c.ctx(), sdk.ValAddress(account(key)))
		require.NoError(t, err)
		return v.Tokens
	}
	require.NoError(t, c.revoke(key))
	require.True(t, c.jailed(key))
	require.Equal(t, coin(1000).Amount, stake(), "a recall takes no stake")
	require.ErrorContains(t, c.revoke(key), "holds no licence")

	c.block(30*24*time.Hour, nil)
	code, log := c.unjail(key)
	require.NotZero(t, code)
	require.Contains(t, log, "jailed", "waiting does not bring it back")

	// The Assembly may change its mind. Then the operator comes back with the ordinary message.
	require.NoError(t, c.grant(key, c.now.AddDate(3, 0, 0)))
	require.True(t, c.jailed(key))
	code, log = c.unjail(key)
	require.Zero(t, code, log)
	c.block(5*time.Second, nil)
	c.block(5*time.Second, nil)
	require.False(t, c.jailed(key))
}

func TestLicencesThatRunOutNeverStopTheChain(t *testing.T) {
	// Six licences end on the same day.
	c := newChain(t, 6, nil)
	c.block(3*366*24*time.Hour, nil)
	c.block(5*time.Second, nil)
	for _, key := range c.operators {
		require.False(t, c.jailed(key), "nobody leaves while fewer than four would stay")
	}
	// The Assembly confirms four of them. Only then do the other two leave.
	for i, key := range c.operators[:4] {
		require.False(t, c.jailed(c.operators[5]), "after %d", i)
		require.NoError(t, c.grant(key, c.now.AddDate(3, 0, 0)))
	}
	c.block(5*time.Second, nil)
	for i, key := range c.operators {
		require.Equal(t, i >= 4, c.jailed(key))
	}
}

func TestThreeJailsInAYearCallForARecall(t *testing.T) {
	c := newChain(t, 5, func(state map[string]json.RawMessage, a *App) {
		var g slashingtypes.GenesisState
		a.Codec().MustUnmarshalJSON(state[slashingtypes.ModuleName], &g)
		g.Params.SignedBlocksWindow, g.Params.MinSignedPerWindow = 10, math.LegacyNewDecWithPrec(5, 1)
		state[slashingtypes.ModuleName] = a.Codec().MustMarshalJSON(&g)
	})
	key, signer := c.operators[4], c.signers[4].PubKey().Address()
	due := func() []string {
		var got dukat.QueryLicencesResponse
		c.query("Licences", &dukat.QueryLicencesRequest{}, &got)
		return got.RecallDue
	}
	jail := func() {
		c.away = signer
		for i := 0; !c.jailed(key); i++ {
			require.Less(t, i, 40, "it is never jailed")
			c.block(5*time.Second, nil)
		}
		c.away = nil
		c.block(11*time.Minute, nil)
		code, log := c.unjail(key)
		require.Zero(t, code, log)
		c.block(5*time.Second, nil)
	}
	// Each jail costs 0.01%, and an operator comes back only with its full 1,000 bonded. One dukát more is enough.
	require.Empty(t, c.send(key, stakingtypes.NewMsgDelegate(account(key).String(), operator(key), coin(1))).Log)
	jail()
	c.block(200*24*time.Hour, nil)
	jail()
	require.Empty(t, due())
	c.block(200*24*time.Hour, nil)
	jail()
	require.Empty(t, due(), "the first one is more than a year ago")
	jail()
	require.Equal(t, []string{operator(key)}, due())
	require.False(t, c.jailed(key), "the chain only tells: the members decide")
}
