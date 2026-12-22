//go:build contracts

package app

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	wasmvmtypes "github.com/CosmWasm/wasmvm/v3/types"

	"github.com/CosmWasm/wasmd/x/wasm"
	wasmkeeper "github.com/CosmWasm/wasmd/x/wasm/keeper"
	wasmtypes "github.com/CosmWasm/wasmd/x/wasm/types"

	"github.com/cosmos/cosmos-sdk/client/flags"
	codectypes "github.com/cosmos/cosmos-sdk/codec/types"
	"github.com/cosmos/cosmos-sdk/runtime"
	servertypes "github.com/cosmos/cosmos-sdk/server/types"
	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	"github.com/cosmos/cosmos-sdk/types/module"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// This is the program with contracts. It adds x/wasm, and three contracts from ../../../contracts that stand in
// the first block: the member list, the Assembly and its timelock. The timelock is the chain's authority. It
// holds the treasury, and it alone may send what the members decided. No person's key can.
//
// Code reaches the chain only after a vote on its checksum (MsgStoreContract in ../dukat), and only the timelock
// makes or changes a contract.
type contracts struct{ wasm wasmkeeper.Keeper }

// The three contracts, in the order they are made. The order gives them their addresses.
const (
	membersCode = iota + 1
	assemblyCode
	timelockCode
)

func contractAddress(code uint64) sdk.AccAddress {
	return wasmkeeper.BuildContractAddressClassic(code, code)
}

func assemblyAddress() sdk.AccAddress { return contractAddress(timelockCode) }

func contractStores() []string { return []string{wasmtypes.StoreKey} }

func (a *App) addContracts(options servertypes.AppOptions, keys map[string]*storetypes.KVStoreKey) []module.AppModule {
	node, err := wasm.ReadNodeConfig(options)
	must(err)
	home, _ := options.Get(flags.FlagHome).(string)
	if home == "" {
		home, err = os.MkdirTemp("", "dukat-wasm")
		must(err)
	}
	a.wasm = wasmkeeper.NewKeeper(a.codec, runtime.NewKVStoreService(keys[wasmtypes.StoreKey]), a.Accounts, a.Bank, a.Staking, nil,
		nil, nil, nil, nil, a.MsgServiceRouter(), a.GRPCQueryRouter(), filepath.Join(home, "wasm"), node, wasmtypes.VMConfig{},
		wasmkeeper.BuiltInCapabilities(), assemblyAddress().String(),
		wasmkeeper.WithMessageHandlerDecorator(func(next wasmkeeper.Messenger) wasmkeeper.Messenger { return onlyHere{next} }),
		wasmkeeper.WithQueryHandlerDecorator(func(next wasmkeeper.WasmVMQueryHandler) wasmkeeper.WasmVMQueryHandler { return askHere{next} }))

	a.assembly.IsMember = func(ctx context.Context, who sdk.AccAddress) (bool, error) {
		return a.ask(ctx, membersCode, map[string]any{"may_vote": map[string]any{
			"addr": who.String(), "at": sdk.UnwrapSDKContext(ctx).BlockTime().Unix()}})
	}
	a.assembly.IsApproved = func(ctx context.Context, checksum string) (bool, error) {
		return a.ask(ctx, timelockCode, map[string]any{"code_approved": map[string]any{"checksum": checksum}})
	}
	a.assembly.StoreCode = func(ctx context.Context, code []byte) (uint64, error) {
		return a.storeCode(sdk.UnwrapSDKContext(ctx), code)
	}
	return []module.AppModule{wasm.NewAppModule(a.codec, &a.wasm, a.Staking, a.Accounts, a.Bank, a.MsgServiceRouter())}
}

// ask puts a yes or no question to one of the three contracts.
func (a *App) ask(ctx context.Context, code uint64, question any) (yes bool, err error) {
	data, err := json.Marshal(question)
	if err != nil {
		return false, err
	}
	answer, err := a.wasm.QuerySmart(ctx, contractAddress(code), data)
	if err != nil {
		return false, err
	}
	return yes, json.Unmarshal(answer, &yes)
}

func (a *App) storeCode(ctx sdk.Context, code []byte) (uint64, error) {
	only := wasmtypes.AccessTypeAnyOfAddresses.With(assemblyAddress())
	id, _, err := wasmkeeper.NewGovPermissionKeeper(a.wasm).Create(ctx, assemblyAddress(), code, &only)
	return id, err
}

func (a *App) withContracts(next sdk.AnteHandler, keys map[string]*storetypes.KVStoreKey) sdk.AnteHandler {
	if manager := a.SnapshotManager(); manager != nil {
		must(manager.RegisterExtensions(wasmkeeper.NewWasmSnapshotter(a.CommitMultiStore(), &a.wasm)))
	}
	count := wasmkeeper.NewCountTXDecorator(runtime.NewKVStoreService(keys[wasmtypes.StoreKey]))
	return func(ctx sdk.Context, tx sdk.Tx, simulate bool) (sdk.Context, error) {
		ctx, err := next(ctx, tx, simulate)
		if err != nil {
			return ctx, err
		}
		return count.AnteHandle(ctx, tx, simulate, func(ctx sdk.Context, _ sdk.Tx, _ bool) (sdk.Context, error) { return ctx, nil })
	}
}

// onlyHere refuses what this chain does not have: messages to other chains, and staking from a contract, which
// would let the treasury weigh on the validators before that has its own rules.
type onlyHere struct{ next wasmkeeper.Messenger }

func (h onlyHere) DispatchMsg(ctx sdk.Context, contract sdk.AccAddress, port string, msg wasmvmtypes.CosmosMsg) ([]sdk.Event, [][]byte, [][]*codectypes.Any, error) {
	if msg.Bank == nil && msg.Wasm == nil && msg.Any == nil {
		return nil, nil, nil, sdkerrors.ErrNotSupported.Wrap("contracts here only send coins, call contracts and carry out decisions")
	}
	if msg.Any != nil && !assemblyAddress().Equals(contract) {
		return nil, nil, nil, sdkerrors.ErrUnauthorized.Wrap("only the Assembly's timelock speaks to the chain itself")
	}
	return h.next.DispatchMsg(ctx, contract, port, msg)
}

type askHere struct{ next wasmkeeper.WasmVMQueryHandler }

func (h askHere) HandleQuery(ctx sdk.Context, caller sdk.AccAddress, q wasmvmtypes.QueryRequest) ([]byte, error) {
	if q.Bank == nil && q.Wasm == nil {
		return nil, wasmvmtypes.UnsupportedRequest{Kind: "contracts here only ask about coins and other contracts"}
	}
	return h.next.HandleQuery(ctx, caller, q)
}

// ---------- The first block ----------

const assemblyState = "assembly"

// Founding is what the three contracts are made from.
type Founding struct {
	Founder string   `json:"founder"`
	Members []string `json:"members"`
	// The compiled contracts, in the order of the codes above.
	Code [3][]byte `json:"code"`
}

// AddAssembly puts the Assembly's contracts into a workshop's genesis and hands them the treasury.
func (a *App) AddAssembly(state map[string]json.RawMessage, f Founding) error {
	if len(f.Members) == 0 || f.Founder == "" {
		return errors.New("an Assembly has a Founder and members")
	}
	for i, code := range f.Code {
		if len(code) == 0 {
			return fmt.Errorf("contract %d is missing", i+1)
		}
	}
	wasmState := wasmtypes.GenesisState{Params: wasmtypes.Params{
		CodeUploadAccess: wasmtypes.AllowNobody, InstantiateDefaultPermission: wasmtypes.AccessTypeNobody}}
	var err error
	if state[wasmtypes.ModuleName], err = a.codec.MarshalJSON(&wasmState); err != nil {
		return err
	}
	if err := a.moveTreasury(state); err != nil {
		return err
	}
	state[assemblyState], err = json.Marshal(f)
	return err
}

func (a *App) moveTreasury(state map[string]json.RawMessage) error {
	var g banktypes.GenesisState
	if err := a.codec.UnmarshalJSON(state[banktypes.ModuleName], &g); err != nil {
		return err
	}
	from := authtypes.NewModuleAddress(dukat.TreasuryName).String()
	for i, b := range g.Balances {
		if b.Address == from {
			g.Balances[i].Address = assemblyAddress().String()
		}
	}
	var err error
	state[banktypes.ModuleName], err = a.codec.MarshalJSON(&g)
	return err
}

// startAssembly makes the three contracts, as the timelock itself, so no person is ever their admin.
func (a *App) startAssembly(ctx sdk.Context, state map[string]json.RawMessage) error {
	raw, ok := state[assemblyState]
	if !ok {
		return nil
	}
	var f Founding
	if err := json.Unmarshal(raw, &f); err != nil {
		return err
	}
	members, assembly, timelock := contractAddress(membersCode).String(), contractAddress(assemblyCode).String(), assemblyAddress().String()
	three := []struct {
		label string
		init  map[string]any
	}{
		{"members", map[string]any{"timelock": timelock, "founder": f.Founder, "initial": f.Members, "daily_cap": 0}},
		{"assembly", map[string]any{"members": members, "timelock": timelock, "founder": f.Founder}},
		{"timelock", map[string]any{"assembly": assembly, "members": members}},
	}
	keeper := wasmkeeper.NewGovPermissionKeeper(a.wasm)
	for i, c := range three {
		id, err := a.storeCode(ctx, f.Code[i])
		if err != nil {
			return fmt.Errorf("%s: %w", c.label, err)
		}
		init, err := json.Marshal(c.init)
		if err != nil {
			return err
		}
		at, _, err := keeper.Instantiate(ctx, id, assemblyAddress(), assemblyAddress(), init, c.label, nil)
		if err != nil {
			return fmt.Errorf("%s: %w", c.label, err)
		}
		if !at.Equals(contractAddress(uint64(i + 1))) {
			return fmt.Errorf("%s has an unexpected address", c.label)
		}
	}
	return nil
}
