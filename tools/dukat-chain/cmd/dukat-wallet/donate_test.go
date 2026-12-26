package main

import (
	"testing"

	"cosmossdk.io/math"
	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

func TestAGiftIsSharedWithTheTreasury(t *testing.T) {
	who := func() sdk.AccAddress { return sdk.AccAddress(secp256k1.GenPrivKey().PubKey().Address()) }
	me, g := who(), giving{Founder: who().String(), Timelock: who().String()}
	for _, n := range []int64{5, 6, 999, 1_000_000, 10_000_001} {
		msg, err := g.gift(me, sdk.NewInt64Coin(dukat.Denom, n))
		require.NoError(t, err)
		out := msg.(*banktypes.MsgMultiSend).Outputs
		treasury, founder := out[0].Coins.AmountOf(dukat.Denom), out[1].Coins.AmountOf(dukat.Denom)
		require.Equal(t, g.Timelock, out[0].Address)
		require.Equal(t, math.NewInt(n), treasury.Add(founder), "nothing is lost")
		require.Equal(t, n*20/100, founder.Int64())
	}
	_, err := g.gift(me, sdk.NewInt64Coin(dukat.Denom, 4))
	require.Error(t, err)

	msg, _ := g.gift(me, sdk.NewInt64Coin(dukat.Denom, 10_000_000))
	names := validatorNames{g.Timelock: treasuryName, g.Founder: founderName}
	require.Equal(t, "Give 8 DUKT to the treasury and 2 DUKT to the Founder", names.tell(msg, me.String()))
	require.Equal(t, "Give 8 DUKT to "+g.Timelock+" and 2 DUKT to "+g.Founder, validatorNames{}.tell(msg, me.String()), "an address without a name is shown whole")
	require.Equal(t, "Receive 2 DUKT from "+me.String(), names.tell(msg, g.Founder))
}
