package main

import (
	"testing"

	"github.com/stretchr/testify/require"

	wasmkeeper "github.com/CosmWasm/wasmd/x/wasm/keeper"
)

func TestTheFirstContractsKeepTheirAddresses(t *testing.T) {
	setPrefixes()
	for code := uint64(membersCode); code <= civicCode; code++ {
		require.Equal(t, wasmkeeper.BuildContractAddressClassic(code, code).String(), firstContract(code))
	}
}
