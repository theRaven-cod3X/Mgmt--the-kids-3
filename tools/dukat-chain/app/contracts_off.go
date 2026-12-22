//go:build !contracts

package app

import (
	"encoding/json"

	servertypes "github.com/cosmos/cosmos-sdk/server/types"
	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/cosmos/cosmos-sdk/types/module"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
)

// This is the program without contracts, the one a workshop runs. See contracts.go.
type contracts struct{}

// assemblyAddress is a module address with no key and no module behind it, so nobody can decide anything.
func assemblyAddress() sdk.AccAddress { return authtypes.NewModuleAddress("assembly") }

func contractStores() []string { return nil }

func (*App) addContracts(servertypes.AppOptions, map[string]*storetypes.KVStoreKey) []module.AppModule {
	return nil
}

func (*App) withContracts(next sdk.AnteHandler, _ map[string]*storetypes.KVStoreKey) sdk.AnteHandler {
	return next
}

func (*App) startAssembly(sdk.Context, map[string]json.RawMessage) error { return nil }
