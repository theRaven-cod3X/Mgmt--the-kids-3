package main

import (
	"errors"
	"testing"

	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

func TestThePlanetIsShown(t *testing.T) {
	me := sdk.AccAddress("the validator Ana    ")
	op := sdk.ValAddress(me).String()
	now := viewPlanet(&mining.QueryPlanetResponse{
		Planet: mining.Planet{Number: 2, Generation: 6500, Side: 4096, Grounds: []mining.Ground{
			{Side: 2048, Operator: op, Paid: "1500000"}, {Side: 4096}, {Side: 8192, Operator: "other", Paid: "0"}}},
		Left: 9500, ReadyAt: 32000, NextAt: 48000,
		Race:   &mining.Race{Side: 8192, Target: 22000, Until: 9600},
		Faults: []mining.Fault{{Operator: op, Count: 2, Burned: "50000000", TopUpBy: 1800000000, Planet: 1}, {Operator: "other", Count: 1}},
	}, validatorNames{op: "Ana"}, me)
	require.Equal(t, &planetNow{Number: 2, Generation: 6500, Side: 4096, Left: 9500, ReadyAt: 16000,
		Race:    &race{Side: 8192, Target: 22000, Until: 9600},
		Grounds: []ground{{Side: 2048, Name: "Ana", Paid: "1.5 DUKT"}, {Side: 4096}, {Side: 8192, Name: "other"}},
		Planted: []planted{},
		Faults:  []falseFound{{Name: "Ana", Mine: true, Count: 2, Planet: 1, Burned: "50 DUKT", TopUpBy: 1800000000}, {Name: "other", Count: 1}}}, now)
}

func TestAChainWithoutAPlanetHasNone(t *testing.T) {
	require.Zero(t, viewPlanet(&mining.QueryPlanetResponse{}, nil, nil).Number)
	require.True(t, olderChain(errors.New("unknown query path: /pip.mining.v1.Query/Planet")))
	require.False(t, olderChain(nil))
	require.False(t, olderChain(errors.New("connection refused")))
}
