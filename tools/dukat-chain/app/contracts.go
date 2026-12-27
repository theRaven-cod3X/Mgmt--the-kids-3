package app

import (
	"cmp"
	"context"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"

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

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/ballot"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// The program runs contracts with x/wasm. Six from ../../../contracts stand in the first block: the member
// list, the Assembly, its timelock, the juries, the Senate and the common life. The timelock is the chain's authority. It holds the treasury, and
// it alone may send what the members decided. No person's key can.
//
// Code reaches the chain only after a vote on its checksum (MsgStoreContract in ../dukat), and only the timelock
// makes or changes a contract.
type contracts struct{ wasm wasmkeeper.Keeper }

type object = map[string]any

// The six contracts, in the order they are made. The order gives them their addresses.
const (
	membersCode = iota + 1
	assemblyCode
	timelockCode
	juryCode
	senateCode
	civicCode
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
		wasmkeeper.WithQueryHandlerDecorator(func(next wasmkeeper.WasmVMQueryHandler) wasmkeeper.WasmVMQueryHandler {
			return askHere{next, a.Dukat}
		}))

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
	a.assembly.InSenate = func(ctx context.Context, who sdk.AccAddress) (bool, error) {
		if !a.has(ctx, senateCode) {
			return false, nil
		}
		var office struct{ Seat, Next *uint8 }
		err := a.read(ctx, senateCode, object{"office": object{"addr": who.String()}}, &office)
		return office.Seat != nil || office.Next != nil, err
	}
	a.assembly.Paused = func(ctx context.Context) (bool, error) {
		if !a.has(ctx, senateCode) {
			return false, nil
		}
		// Asked before every game, and the player does not pay for it.
		free := sdk.UnwrapSDKContext(ctx).WithGasMeter(storetypes.NewInfiniteGasMeter())
		var pause struct{ Paused bool }
		return pause.Paused, a.read(free, senateCode, object{"pause": object{}}, &pause)
	}
	return []module.AppModule{wasm.NewAppModule(a.codec, &a.wasm, a.Staking, a.Accounts, a.Bank, a.MsgServiceRouter())}
}

// has tells whether this chain began with one of the contracts. On an older chain a vote may have started another
// contract at the same address.
func (a *App) has(ctx context.Context, code uint64) bool {
	info := a.wasm.GetContractInfo(ctx, contractAddress(code))
	return info != nil && info.Label == contractNames[code-1]
}

// ask puts a yes or no question to one of the six contracts.
func (a *App) ask(ctx context.Context, code uint64, question any) (yes bool, err error) {
	return yes, a.read(ctx, code, question, &yes)
}

// read puts any question to one of the six contracts.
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

// askHere lets contracts ask about coins, about each other, and about the chain's own record: its games, who played
// them, and who keeps the chain. The questions are chain::Question in ../../../contracts/dao-common.
type askHere struct {
	next   wasmkeeper.WasmVMQueryHandler
	record dukat.Keeper
}

func (h askHere) HandleQuery(ctx sdk.Context, caller sdk.AccAddress, q wasmvmtypes.QueryRequest) ([]byte, error) {
	if q.Custom != nil {
		if answer, known, err := h.record.Answer(ctx, q.Custom); known || err != nil {
			return answer, err
		}
	}
	if q.Bank == nil && q.Wasm == nil {
		return nil, wasmvmtypes.UnsupportedRequest{Kind: "contracts here only ask about coins and other contracts"}
	}
	return h.next.HandleQuery(ctx, caller, q)
}

// ---------- The first block ----------

const assemblyState = "assembly"

// The compiled contracts. ../contracts.sh makes them again from the source, byte for byte.
//
//go:embed wasm
var compiledContracts embed.FS

// contractNames are in the order of the codes above.
var contractNames = [6]string{"members", "assembly", "timelock", "jury", "senate", "civic"}

// QuickFoundingDays is how long the founding term of a quick chain lasts unless told otherwise: the first Senate sits
// down after two hours and ten minutes, and nominations for it open after ten.
const QuickFoundingDays = 130

// Founding is what the six contracts are made from.
type Founding struct {
	Founder string   `json:"founder"`
	Members []string `json:"members"`
	// QuickDays makes one of the Charter's days last a minute, so a workshop can try a whole vote in an hour.
	// The contracts refuse this on every chain that is not a workshop.
	QuickDays bool `json:"quick_days,omitempty"`
	// Carried is the Assembly of the chain before. Its members are then the members here, and Members is empty.
	Carried *CarriedAssembly `json:"carried,omitempty"`
	// Beacon takes the place of the public one, for tests without a network.
	Beacon json.RawMessage `json:"beacon,omitempty"`
	// Code is what each contract runs, in the order above.
	Code [6][]byte `json:"code"`
	// FoundingDays is the length of the founding term in Charter days, on a quick chain only. Elsewhere it ends on
	// 25 April 2030. 0 goes on with the terms of the chain before, if there was one.
	FoundingDays uint64 `json:"founding_days,omitempty"`
}

// CarriedAssembly is what an Assembly takes to a new chain: its members with the moment each joined, the rules they
// voted, what juries found, the terms with who sat in the Senate, and the honours. Open votes, elections, cases, grants
// and approved code stay behind.
type CarriedAssembly struct {
	Founder       string            `json:"founder"`
	Members       []CarriedMember   `json:"members"`
	Registrar     *string           `json:"registrar"`
	DailyCap      uint32            `json:"daily_cap"`
	MaturityDays  uint64            `json:"maturity_days"`
	VoteRules     json.RawMessage   `json:"vote_rules"`
	TimelockRules json.RawMessage   `json:"timelock_rules"`
	JuryRules     json.RawMessage   `json:"jury_rules"`
	FactKinds     []string          `json:"fact_kinds"`
	Facts         []json.RawMessage `json:"facts"`
	// The last four are empty for a chain that had no Senate.
	Senate      json.RawMessage   `json:"senate,omitempty"`
	SenateRules json.RawMessage   `json:"senate_rules,omitempty"`
	CivicRules  json.RawMessage   `json:"civic_rules,omitempty"`
	Honours     []json.RawMessage `json:"honours,omitempty"`
}

type CarriedMember struct {
	Addr string `json:"addr"`
	// JoinedAt is 0 for founding members.
	JoinedAt    int64 `json:"joined_at"`
	ByRegistrar bool  `json:"by_registrar"`
}

const carryPage = 500

// carryAssembly reads it from the contracts. It is nil for a chain without them. A chain that began before there were
// juries has the first three, and hands over its members and their rules.
func (a *App) carryAssembly(ctx sdk.Context) (*CarriedAssembly, error) {
	if a.wasm.GetContractInfo(ctx, contractAddress(membersCode)) == nil {
		return nil, nil
	}
	config := object{"config": object{}}
	var list struct {
		Founder      string  `json:"founder"`
		Registrar    *string `json:"registrar"`
		DailyCap     uint32  `json:"daily_cap"`
		MaturityDays uint64  `json:"maturity_days"`
	}
	if err := a.read(ctx, membersCode, config, &list); err != nil {
		return nil, err
	}
	c := &CarriedAssembly{Founder: list.Founder, Registrar: list.Registrar, DailyCap: list.DailyCap, MaturityDays: list.MaturityDays,
		Facts: []json.RawMessage{}}
	var rules struct {
		Rules json.RawMessage `json:"rules"`
		Kinds []string        `json:"kinds"`
	}
	juries := a.has(ctx, juryCode)
	from := map[uint64]*json.RawMessage{assemblyCode: &c.VoteRules, timelockCode: &c.TimelockRules}
	if juries {
		from[juryCode] = &c.JuryRules
	}
	for code, to := range from {
		if err := a.read(ctx, code, config, &rules); err != nil {
			return nil, err
		}
		*to = append(json.RawMessage{}, rules.Rules...)
	}
	if !juries {
		return c, a.carryFirstMembers(ctx, c)
	}
	c.FactKinds = rules.Kinds
	for after := uint64(0); ; {
		var page struct {
			Members []CarriedMember `json:"members"`
			Next    *uint64         `json:"next"`
		}
		if err := a.read(ctx, membersCode, object{"carry": object{"after": after, "limit": carryPage}}, &page); err != nil {
			return nil, err
		}
		c.Members = append(c.Members, page.Members...)
		if page.Next == nil {
			break
		}
		after = *page.Next
	}
	for {
		var page []json.RawMessage
		if err := a.read(ctx, juryCode, object{"facts": object{"after": len(c.Facts), "limit": carryPage}}, &page); err != nil {
			return nil, err
		}
		c.Facts = append(c.Facts, page...)
		if len(page) < carryPage {
			return c, a.carrySenate(ctx, c)
		}
	}
}

func (a *App) carrySenate(ctx sdk.Context, c *CarriedAssembly) error {
	if !a.has(ctx, senateCode) || !a.has(ctx, civicCode) {
		return nil
	}
	if err := a.read(ctx, senateCode, object{"carry": object{}}, &c.Senate); err != nil {
		return err
	}
	for code, to := range map[uint64]*json.RawMessage{senateCode: &c.SenateRules, civicCode: &c.CivicRules} {
		var config struct {
			Rules json.RawMessage `json:"rules"`
		}
		if err := a.read(ctx, code, object{"config": object{}}, &config); err != nil {
			return err
		}
		*to = config.Rules
	}
	for {
		var page []json.RawMessage
		if err := a.read(ctx, civicCode, object{"honours": object{"after": len(c.Honours), "limit": carryPage}}, &page); err != nil {
			return err
		}
		c.Honours = append(c.Honours, page...)
		if len(page) < carryPage {
			return nil
		}
	}
}

// carryFirstMembers reads the member list the way its first version answers: by address, and each member on their own.
func (a *App) carryFirstMembers(ctx sdk.Context, c *CarriedAssembly) error {
	const most = 100
	for question := (object{"limit": most}); ; {
		var page struct{ Members []struct{ Addr string } }
		if err := a.read(ctx, membersCode, object{"list_members": question}, &page); err != nil {
			return err
		}
		for _, m := range page.Members {
			member := CarriedMember{Addr: m.Addr}
			if err := a.read(ctx, membersCode, object{"member_info": object{"addr": m.Addr}}, &member); err != nil {
				return err
			}
			c.Members = append(c.Members, member)
		}
		if len(page.Members) < most {
			break
		}
		question["start_after"] = page.Members[most-1].Addr
	}
	slices.SortStableFunc(c.Members, func(a, b CarriedMember) int { return cmp.Compare(a.JoinedAt, b.JoinedAt) })
	return nil
}

// NewFounding is an Assembly of these members. The first of them is the Founder. If an Assembly moves here from
// another chain, it brings its own members and its Founder, and each of these must be one of them.
func NewFounding(members []string, quickDays bool, carried *CarriedAssembly) (*Founding, error) {
	if len(members) == 0 {
		return nil, errors.New("an Assembly has members")
	}
	f := &Founding{Founder: members[0], Members: members, QuickDays: quickDays}
	if carried != nil {
		f = &Founding{Founder: carried.Founder, Members: []string{}, QuickDays: quickDays, Carried: carried}
		for _, who := range members {
			if !slices.ContainsFunc(carried.Members, func(m CarriedMember) bool { return m.Addr == who }) {
				return nil, fmt.Errorf("%s is not a member; the Assembly adds members by a vote", who)
			}
		}
	}
	for i, name := range contractNames {
		code, err := compiledContracts.ReadFile("wasm/dao_" + name + ".wasm")
		if err != nil {
			return nil, err
		}
		f.Code[i] = code
	}
	return f, nil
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

// foundingUntil is when the founding term ends, or nothing for the Charter's own day.
func (f *Founding) foundingUntil(start int64) (*uint64, error) {
	if !f.QuickDays {
		return nil, nil
	}
	if f.FoundingDays == 0 && f.Carried != nil && f.Carried.Senate != nil {
		var terms struct {
			FoundingUntil uint64 `json:"founding_until"`
		}
		err := json.Unmarshal(f.Carried.Senate, &terms)
		return &terms.FoundingUntil, err
	}
	until := uint64(start) + cmp.Or(f.FoundingDays, QuickFoundingDays)*60
	return &until, nil
}

// startAssembly makes the six contracts, as the timelock itself, so no person is ever their admin.
func (a *App) startAssembly(ctx sdk.Context, state map[string]json.RawMessage) error {
	raw, ok := state[assemblyState]
	if !ok {
		return nil
	}
	var f Founding
	if err := json.Unmarshal(raw, &f); err != nil {
		return err
	}
	members, assembly, timelock, jury := contractAddress(membersCode).String(), contractAddress(assemblyCode).String(), assemblyAddress().String(), contractAddress(juryCode).String()
	senate, civic := contractAddress(senateCode).String(), contractAddress(civicCode).String()
	until, err := f.foundingUntil(ctx.BlockTime().Unix())
	if err != nil {
		return err
	}
	six := [6]object{
		{"timelock": timelock, "jury": jury, "founder": f.Founder, "initial": f.Members, "daily_cap": 0, "founding_until": until,
			"senate": senate, "chambers": []string{assembly, jury, senate, civic}},
		{"members": members, "timelock": timelock, "jury": jury, "senate": senate, "civic": civic, "founder": f.Founder, "founding_until": until},
		{"assembly": assembly, "members": members, "jury": jury, "senate": senate, "civic": civic},
		{"assembly": assembly, "members": members, "timelock": timelock, "civic": civic},
		{"assembly": assembly, "members": members, "timelock": timelock, "jury": jury, "founder": f.Founder, "founding_until": until},
		{"assembly": assembly, "members": members, "timelock": timelock, "jury": jury, "senate": senate, "founder": f.Founder, "denom": dukat.Denom},
	}
	six[1]["teller"], six[4]["teller"] = ballot.Address(), ballot.Address()
	if f.Beacon != nil {
		six[3]["beacon"] = f.Beacon
	}
	if c := f.Carried; c != nil {
		six[0]["carried"], six[0]["registrar"], six[0]["daily_cap"], six[0]["maturity_days"] = c.Members, c.Registrar, c.DailyCap, c.MaturityDays
		six[1]["rules"], six[2]["rules"], six[3]["rules"] = c.VoteRules, c.TimelockRules, c.JuryRules
		six[3]["kinds"], six[3]["facts"] = c.FactKinds, c.Facts
		if c.Senate != nil {
			six[4]["rules"], six[5]["rules"], six[5]["honours"] = c.SenateRules, c.CivicRules, c.Honours
			if f.FoundingDays == 0 {
				six[4]["carried"] = c.Senate
			}
		}
	}
	keeper := wasmkeeper.NewGovPermissionKeeper(a.wasm)
	for i, init := range six {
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
	return a.openAccounts(ctx, &f)
}

// openAccounts lets members with no coins sign too: the treasury pays for their votes, but the chain checks a
// signature only for an account it knows. Carried members come without their coins.
func (a *App) openAccounts(ctx sdk.Context, f *Founding) error {
	members := slices.Clone(f.Members)
	if f.Carried != nil {
		for _, m := range f.Carried.Members {
			members = append(members, m.Addr)
		}
	}
	for _, member := range members {
		who, err := sdk.AccAddressFromBech32(member)
		if err != nil {
			return err
		}
		if !a.Accounts.HasAccount(ctx, who) {
			a.Accounts.SetAccount(ctx, a.Accounts.NewAccountWithAddress(ctx, who))
		}
	}
	return nil
}
