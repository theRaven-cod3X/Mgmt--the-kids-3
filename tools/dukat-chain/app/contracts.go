package app

import (
	"context"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"time"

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

// The program runs contracts with x/wasm. Four from ../../../contracts stand in the first block: the member list, the
// Assembly, its timelock and the juries. The timelock is the chain's authority. It
// holds the treasury, and it alone may send what the members decided. No person's key can.
//
// Code reaches the chain only after a vote on its checksum (MsgStoreContract in ../dukat), and only the timelock
// makes or changes a contract.
type contracts struct{ wasm wasmkeeper.Keeper }

// The four contracts, in the order they are made. The order gives them their addresses.
const (
	membersCode = iota + 1
	assemblyCode
	timelockCode
	juryCode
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
		wasmkeeper.WithQueryHandlerDecorator(func(next wasmkeeper.WasmVMQueryHandler) wasmkeeper.WasmVMQueryHandler { return askHere{next, a} }))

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

// ask puts a yes or no question to one of the four contracts.
func (a *App) ask(ctx context.Context, code uint64, question any) (yes bool, err error) {
	return yes, a.read(ctx, code, question, &yes)
}

func (a *App) read(ctx context.Context, code uint64, question, answer any) error {
	data, err := json.Marshal(question)
	if err != nil {
		return err
	}
	if data, err = a.wasm.QuerySmart(ctx, contractAddress(code), data); err != nil {
		return err
	}
	return json.Unmarshal(data, answer)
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
// would let a contract choose between the validators. The treasury's stake goes through MsgStakeTreasury.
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

// askHere answers what the juries need from the chain itself (HomeQuery in ../../../contracts/dao-common).
type askHere struct {
	next wasmkeeper.WasmVMQueryHandler
	app  *App
}

func (h askHere) HandleQuery(ctx sdk.Context, caller sdk.AccAddress, q wasmvmtypes.QueryRequest) ([]byte, error) {
	if q.Custom != nil {
		return h.home(ctx, q.Custom)
	}
	if q.Bank == nil && q.Wasm == nil {
		return nil, wasmvmtypes.UnsupportedRequest{Kind: "contracts here only ask about coins and other contracts"}
	}
	return h.next.HandleQuery(ctx, caller, q)
}

// These cost gas like any other reading of the store.
func (h askHere) home(ctx sdk.Context, question []byte) ([]byte, error) {
	var q struct {
		Lot   *struct{ After uint64 }
		World *struct{ ID string }
	}
	if err := json.Unmarshal(question, &q); err != nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("not a question to this chain")
	}
	var answer any
	var err error
	switch {
	case q.Lot != nil && q.Lot.After < 1<<62:
		answer, err = h.app.Dukat.LotAfter(ctx, q.Lot.After)
	case q.World != nil:
		answer, err = h.app.Dukat.HasWorld(ctx, q.World.ID)
	default:
		return nil, wasmvmtypes.UnsupportedRequest{Kind: "this chain answers about the lot and its worlds"}
	}
	if err != nil {
		return nil, err
	}
	return json.Marshal(answer)
}

// ---------- The first block ----------

const assemblyState = "assembly"

// The compiled contracts. ../contracts.sh makes them again from the source, byte for byte.
//
//go:embed wasm
var compiledContracts embed.FS

// contractNames are in the order of the codes above.
var contractNames = [4]string{"members", "assembly", "timelock", "jury"}

// Founding is what the four contracts are made from.
type Founding struct {
	Founder string `json:"founder"`
	// Members are the founding members: their votes count from the first day.
	Members []string `json:"members"`
	// Moved are the members of the chain before this one, and Facts what was decided there about its worlds.
	Moved []Member `json:"moved,omitempty"`
	Facts []Fact   `json:"facts,omitempty"`
	// QuickDays makes one of the Charter's days last a minute, so a workshop can try a whole vote in an hour.
	// The contracts refuse this on every chain that is not a workshop.
	QuickDays bool `json:"quick_days,omitempty"`
	// Code is what each contract runs, in the order above.
	Code [4][]byte `json:"code"`
}

// orNone is an empty list instead of none, which the contracts would not read.
func orNone[T any](list []T) []T {
	if list == nil {
		return []T{}
	}
	return list
}

// NewFounding is an Assembly of these members. The first of them is the Founder.
func NewFounding(members []string, quickDays bool) (*Founding, error) {
	if len(members) == 0 {
		return nil, errors.New("an Assembly has members")
	}
	f := &Founding{Founder: members[0], Members: members, QuickDays: quickDays}
	for i, name := range contractNames {
		code, err := compiledContracts.ReadFile("wasm/dao_" + name + ".wasm")
		if err != nil {
			return nil, err
		}
		f.Code[i] = code
	}
	return f, nil
}

// Continue makes this the Assembly of the chain before. Its members keep the day they joined, and its Founder stays the
// Founder, because the founding term is not begun again (the Charter, Part XIV). A validator's operator who was no
// member there becomes one now, and waits like everybody before a vote counts. A file from a program that did not
// carry members yet changes nothing.
func (f *Founding) Continue(from *Carried, at time.Time) {
	if from == nil || from.Founder == "" {
		return
	}
	operators := f.Members
	f.Founder, f.Members, f.Moved, f.Facts = from.Founder, nil, slices.Clone(from.Members), from.Facts
	for _, who := range operators {
		if !slices.ContainsFunc(f.Moved, func(m Member) bool { return m.Address == who }) {
			f.Moved = append(f.Moved, Member{Address: who, JoinedAt: at.Unix()})
		}
	}
}

// addAssembly puts the Assembly's contracts into a workshop's genesis and hands them the treasury.
func (a *App) addAssembly(state map[string]json.RawMessage, f *Founding) error {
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

// startAssembly makes the four contracts, as the timelock itself, so no person is ever their admin.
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
	four := [4]map[string]any{
		{"timelock": timelock, "founder": f.Founder, "initial": orNone(f.Members), "carried": orNone(f.Moved), "daily_cap": 0},
		{"members": members, "timelock": timelock, "founder": f.Founder, "jury": contractAddress(juryCode).String()},
		{"assembly": assembly, "members": members},
		{"members": members, "assembly": assembly, "timelock": timelock, "carried": orNone(f.Facts)},
	}
	keeper := wasmkeeper.NewGovPermissionKeeper(a.wasm)
	for i, init := range four {
		label := contractNames[i]
		init["rehearsal"] = f.QuickDays
		id, err := a.storeCode(ctx, f.Code[i])
		if err != nil {
			return fmt.Errorf("%s: %w", label, err)
		}
		data, err := json.Marshal(init)
		if err != nil {
			return err
		}
		at, _, err := keeper.Instantiate(ctx, id, assemblyAddress(), assemblyAddress(), data, label, nil)
		if err != nil {
			return fmt.Errorf("%s: %w", label, err)
		}
		if !at.Equals(contractAddress(uint64(i + 1))) {
			return fmt.Errorf("%s has an unexpected address", label)
		}
	}
	return nil
}
