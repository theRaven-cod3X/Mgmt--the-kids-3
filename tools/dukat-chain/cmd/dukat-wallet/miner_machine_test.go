package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

func TestAMiningMachineHasAFolderAndAWalletOfItsOwn(t *testing.T) {
	setPrefixes()
	dir, owner := filepath.Join(t.TempDir(), "miner-1"), someone()
	at, err := minerWallet(dir, owner)
	require.NoError(t, err)
	require.NotEqual(t, owner.String(), at)
	again, err := minerWallet(dir, owner)
	require.NoError(t, err)
	require.Equal(t, at, again, "it keeps its wallet")
	info, err := os.Stat(dir)
	require.NoError(t, err)
	require.Zero(t, info.Mode().Perm()&0o077, "for nobody else on this computer")

	// The folder of somebody's wallets stays as it is.
	mine := t.TempDir()
	require.NoError(t, writeAddresses(mine, map[string]string{"first": owner.String()}))
	_, err = minerWallet(mine, owner)
	require.Error(t, err)
	list, err := readAddresses(mine)
	require.NoError(t, err)
	require.Equal(t, map[string]string{"first": owner.String()}, list)
}

func TestOneSignatureSuppliesSeveralMachines(t *testing.T) {
	setPrefixes()
	me, a, b := someone(), someone().String(), someone().String()
	two := sdk.NewInt64Coin(dukat.Denom, 2_000_000)
	msg, err := supply(me, []string{a, b}, two)
	require.NoError(t, err)
	m := msg.(*banktypes.MsgMultiSend)
	require.Equal(t, "4000000"+dukat.Denom, m.Inputs[0].Coins.String())
	require.NoError(t, banktypes.ValidateInputOutputs(m.Inputs[0], m.Outputs))
	require.Equal(t, "Give 2 DUKT to "+a+" and 2 DUKT to "+b, validatorNames{}.tell(msg, me.String()))
	for why, each := range map[string][]string{
		"nobody": nil, "the same wallet": {me.String()}, "twice": {a, a}, "no address": {"x"}, "too many": strings.Split(strings.Repeat(a+" ", 10), " ")[:10],
	} {
		_, err := supply(me, each, two)
		require.Error(t, err, why)
	}
}
