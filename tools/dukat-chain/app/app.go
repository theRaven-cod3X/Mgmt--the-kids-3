// Package app wires the dukát chain: the standard Cosmos SDK modules, unchanged, and the project's own
// rules in ../dukat. Left out on purpose:
//   - x/gov: coins never vote here. One member has one vote (docs/CHARTER.md).
//   - x/mint: nothing can make new dukáty during the founding term.
//
// Contracts (CosmWasm) run here, but nobody can upload one without a vote (contracts.go).
package app

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	autocliv1 "cosmossdk.io/api/cosmos/autocli/v1"
	reflectionv1 "cosmossdk.io/api/cosmos/reflection/v1"
	"cosmossdk.io/client/v2/autocli"
	"cosmossdk.io/core/appmodule"
	"cosmossdk.io/log/v2"
	"cosmossdk.io/math"

	abci "github.com/cometbft/cometbft/abci/types"
	dbm "github.com/cosmos/cosmos-db"
	"github.com/cosmos/gogoproto/proto"

	"github.com/cosmos/cosmos-sdk/baseapp"
	"github.com/cosmos/cosmos-sdk/client"
	"github.com/cosmos/cosmos-sdk/client/grpc/cmtservice"
	nodeservice "github.com/cosmos/cosmos-sdk/client/grpc/node"
	"github.com/cosmos/cosmos-sdk/codec"
	"github.com/cosmos/cosmos-sdk/codec/address"
	"github.com/cosmos/cosmos-sdk/codec/types"
	"github.com/cosmos/cosmos-sdk/runtime"
	runtimeservices "github.com/cosmos/cosmos-sdk/runtime/services"
	"github.com/cosmos/cosmos-sdk/server"
	"github.com/cosmos/cosmos-sdk/server/api"
	"github.com/cosmos/cosmos-sdk/server/config"
	servertypes "github.com/cosmos/cosmos-sdk/server/types"
	"github.com/cosmos/cosmos-sdk/std"
	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/cosmos/cosmos-sdk/types/mempool"
	"github.com/cosmos/cosmos-sdk/types/module"
	"github.com/cosmos/cosmos-sdk/version"
	"github.com/cosmos/cosmos-sdk/x/auth"
	"github.com/cosmos/cosmos-sdk/x/auth/ante"
	authcodec "github.com/cosmos/cosmos-sdk/x/auth/codec"
	authkeeper "github.com/cosmos/cosmos-sdk/x/auth/keeper"
	authtx "github.com/cosmos/cosmos-sdk/x/auth/tx"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	"github.com/cosmos/cosmos-sdk/x/auth/vesting"
	vestingtypes "github.com/cosmos/cosmos-sdk/x/auth/vesting/types"
	"github.com/cosmos/cosmos-sdk/x/authz"
	authzkeeper "github.com/cosmos/cosmos-sdk/x/authz/keeper"
	authzmodule "github.com/cosmos/cosmos-sdk/x/authz/module"
	"github.com/cosmos/cosmos-sdk/x/bank"
	bankkeeper "github.com/cosmos/cosmos-sdk/x/bank/keeper"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"
	"github.com/cosmos/cosmos-sdk/x/consensus"
	consensuskeeper "github.com/cosmos/cosmos-sdk/x/consensus/keeper"
	consensustypes "github.com/cosmos/cosmos-sdk/x/consensus/types"
	distr "github.com/cosmos/cosmos-sdk/x/distribution"
	distrkeeper "github.com/cosmos/cosmos-sdk/x/distribution/keeper"
	distrtypes "github.com/cosmos/cosmos-sdk/x/distribution/types"
	"github.com/cosmos/cosmos-sdk/x/evidence"
	evidencekeeper "github.com/cosmos/cosmos-sdk/x/evidence/keeper"
	evidencetypes "github.com/cosmos/cosmos-sdk/x/evidence/types"
	"github.com/cosmos/cosmos-sdk/x/feegrant"
	feegrantkeeper "github.com/cosmos/cosmos-sdk/x/feegrant/keeper"
	feegrantmodule "github.com/cosmos/cosmos-sdk/x/feegrant/module"
	"github.com/cosmos/cosmos-sdk/x/genutil"
	genutiltypes "github.com/cosmos/cosmos-sdk/x/genutil/types"
	"github.com/cosmos/cosmos-sdk/x/slashing"
	slashingkeeper "github.com/cosmos/cosmos-sdk/x/slashing/keeper"
	slashingtypes "github.com/cosmos/cosmos-sdk/x/slashing/types"
	"github.com/cosmos/cosmos-sdk/x/staking"
	stakingkeeper "github.com/cosmos/cosmos-sdk/x/staking/keeper"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"
	"github.com/cosmos/cosmos-sdk/x/tx/signing"
	upgradekeeper "github.com/cosmos/cosmos-sdk/x/upgrade/keeper"
	upgradetypes "github.com/cosmos/cosmos-sdk/x/upgrade/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/ballot"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/daily"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/envelope"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/puzzle"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// Name is the application's name and the start of every address on this chain.
const Name = "dukat"

var modulePermissions = map[string][]string{
	authtypes.FeeCollectorName:          {authtypes.Burner}, // for the base fee
	distrtypes.ModuleName:               nil,
	stakingtypes.BondedPoolName:         {authtypes.Burner, authtypes.Staking},
	stakingtypes.NotBondedPoolName:      {authtypes.Burner, authtypes.Staking},
	stakingtypes.KeyRotationFeePoolName: {authtypes.Burner},
	dukat.ReserveName:                   nil,
	dukat.ContributorsName:              nil,
	dukat.TreasuryName:                  nil,
	mining.ModuleName:                   {authtypes.Burner}, // for the mint fee and false answers
	realm.ModuleName:                    {authtypes.Burner}, // for half of the mint fee
	envelope.ModuleName:                 {authtypes.Burner}, // for the part of a carrying fee that nobody earns
	envelope.PurseName:                  nil,
	ballot.ModuleName:                   nil, // speaks to two contracts, and never has a coin
}

// DefaultHome is where a node keeps its files when --home is not given.
func DefaultHome() string {
	home, err := os.UserHomeDir()
	if err != nil {
		return ".dukatd"
	}
	return filepath.Join(home, ".dukatd")
}

// SetPrefixes makes addresses start with dukat, dukatvaloper and dukatvalcons.
func SetPrefixes() {
	c := sdk.GetConfig()
	c.SetBech32PrefixForAccount(Name, Name+"pub")
	c.SetBech32PrefixForValidator(Name+"valoper", Name+"valoperpub")
	c.SetBech32PrefixForConsensusNode(Name+"valcons", Name+"valconspub")
}

type App struct {
	*baseapp.BaseApp
	amino      *codec.LegacyAmino
	codec      codec.Codec
	txConfig   client.TxConfig
	interfaces types.InterfaceRegistry

	Accounts  authkeeper.AccountKeeper
	Bank      bankkeeper.BaseKeeper
	Staking   *stakingkeeper.Keeper
	Slashing  slashingkeeper.Keeper
	Consensus consensuskeeper.Keeper
	Distr     distrkeeper.Keeper
	Dukat     dukat.Keeper
	Mining    mining.Keeper
	Realm     realm.Keeper
	Envelope  envelope.Keeper
	Upgrade   *upgradekeeper.Keeper

	assembly dukat.Assembly
	teller   ballot.Teller
	contracts
	modules *module.Manager
	basics  module.BasicManager
}

var (
	_ runtime.AppI            = (*App)(nil)
	_ servertypes.Application = (*App)(nil)
)

// New builds the application. SetPrefixes must have run first.
func New(logger log.Logger, db dbm.DB, loadLatest bool, options servertypes.AppOptions, base ...func(*baseapp.BaseApp)) *App {
	cfg := sdk.GetConfig()
	interfaces, err := types.NewInterfaceRegistryWithOptions(types.InterfaceRegistryOptions{
		ProtoFiles: proto.HybridResolver,
		SigningOptions: signing.Options{
			AddressCodec:          address.Bech32Codec{Bech32Prefix: cfg.GetBech32AccountAddrPrefix()},
			ValidatorAddressCodec: address.Bech32Codec{Bech32Prefix: cfg.GetBech32ValidatorAddrPrefix()},
		},
	})
	must(err)
	must(interfaces.SigningContext().Validate())
	cdc := codec.NewProtoCodec(interfaces)
	amino := codec.NewLegacyAmino()
	txConfig := authtx.NewTxConfig(cdc, authtx.DefaultSignModes)
	std.RegisterLegacyAminoCodec(amino)
	std.RegisterInterfaces(interfaces)

	b := baseapp.NewBaseApp(Name, logger, db, txConfig.TxDecoder(), base...)
	b.SetVersion(version.Version)
	b.SetInterfaceRegistry(interfaces)
	b.SetTxEncoder(txConfig.TxEncoder())

	keys := storetypes.NewKVStoreKeys(append(contractStores(),
		authtypes.StoreKey, banktypes.StoreKey, stakingtypes.StoreKey, distrtypes.StoreKey, slashingtypes.StoreKey,
		consensustypes.StoreKey, feegrant.StoreKey, evidencetypes.StoreKey, authzkeeper.StoreKey,
		dukat.StoreKey, dukat.WorldsKey, mining.StoreKey, envelope.StoreKey, puzzle.StoreKey, realm.StoreKey, daily.StoreKey, upgradetypes.StoreKey,
	)...)
	transient := storetypes.NewTransientStoreKeys(dukat.TransientKey)
	must(b.RegisterStreamingServices(options, keys))

	a := &App{BaseApp: b, amino: amino, codec: cdc, txConfig: txConfig, interfaces: interfaces}
	accountCodec := authcodec.NewBech32Codec(cfg.GetBech32AccountAddrPrefix())
	operatorCodec := authcodec.NewBech32Codec(cfg.GetBech32ValidatorAddrPrefix())
	signerCodec := authcodec.NewBech32Codec(cfg.GetBech32ConsensusAddrPrefix())
	service := runtime.NewKVStoreService
	// The authority may change the chain's settings.
	authority := assemblyAddress().String()
	a.assembly.Authority = authority

	consensusParams := consensuskeeper.NewKeeper(cdc, service(keys[consensustypes.StoreKey]), authority, runtime.EventService{})
	b.SetParamStore(consensusParams.ParamsStore)
	a.Consensus = consensusParams

	a.Accounts = authkeeper.NewAccountKeeper(cdc, service(keys[authtypes.StoreKey]), authtypes.ProtoBaseAccount,
		modulePermissions, accountCodec, cfg.GetBech32AccountAddrPrefix(), authority)
	a.Bank = bankkeeper.NewBaseKeeper(cdc, service(keys[banktypes.StoreKey]), a.Accounts, moduleAddresses(), authority, logger)
	a.Staking = stakingkeeper.NewKeeper(cdc, service(keys[stakingtypes.StoreKey]), a.Accounts, a.Bank, authority, operatorCodec, signerCodec)
	a.Distr = distrkeeper.NewKeeper(cdc, service(keys[distrtypes.StoreKey]), a.Accounts, a.Bank, a.Staking, authtypes.FeeCollectorName, authority)
	absences := &dukat.Absences{Keeper: a.Staking}
	a.Slashing = slashingkeeper.NewKeeper(cdc, amino, service(keys[slashingtypes.StoreKey]), absences, authority)
	a.Dukat = dukat.NewKeeper(service(keys[dukat.StoreKey]), service(keys[dukat.WorldsKey]),
		runtime.NewTransientStoreService(transient[dukat.TransientKey]), a.Staking, a.Slashing, a.Distr, a.Bank, a.Accounts, &a.assembly)
	absences.Watch(a.Dukat)
	a.Mining = mining.NewKeeper(service(keys[mining.StoreKey]), a.Bank, a.Dukat, a.Dukat, newAccounts{a.Accounts}, authority)
	a.Envelope = envelope.NewKeeper(service(keys[envelope.StoreKey]), a.Bank, a.Mining, neverPayments(), authority)
	a.Mining = a.Mining.WithCarrier(a.Envelope)
	a.Bank.AppendSendRestriction(a.Envelope.OnSend)
	a.Realm = realm.NewKeeper(service(keys[realm.StoreKey]), a.Bank, a.Mining,
		func(ctx context.Context, who sdk.AccAddress) (bool, error) { return a.assembly.IsMember(ctx, who) }).WithMaps(a.Dukat.Maps).WithBeep(a.Dukat.BeepsEvent).WithProvers(a.Dukat)
	a.Staking.SetHooks(stakingtypes.NewMultiStakingHooks(a.Dukat.Hooks(), a.Distr.Hooks(), a.Slashing.Hooks()))

	fees := feegrantkeeper.NewKeeper(cdc, service(keys[feegrant.StoreKey]), a.Accounts)
	grants := authzkeeper.NewKeeper(service(keys[authzkeeper.StoreKey]), cdc, b.MsgServiceRouter(), a.Accounts)
	faults := evidencekeeper.NewKeeper(cdc, service(keys[evidencetypes.StoreKey]), a.Staking, a.Slashing,
		a.Accounts.AddressCodec(), runtime.ProvideCometInfoService())

	a.hireTeller()
	modules := append(a.addContracts(options, keys),
		a.addUpgrades(options, keys[upgradetypes.StoreKey]),
		genutil.NewAppModule(a.Accounts, a.Staking, a, txConfig),
		auth.NewAppModule(cdc, a.Accounts, nil),
		vesting.NewAppModule(a.Accounts, a.Bank),
		bank.NewAppModule(cdc, a.Bank, a.Accounts),
		feegrantmodule.NewAppModule(cdc, a.Accounts, a.Bank, fees, interfaces),
		slashing.NewAppModule(cdc, a.Slashing, a.Accounts, a.Bank, a.Staking, interfaces),
		distr.NewAppModule(cdc, a.Distr, a.Accounts, a.Bank, a.Staking),
		staking.NewAppModule(cdc, a.Staking, a.Accounts, a.Bank),
		evidence.NewAppModule(*faults),
		authzmodule.NewAppModule(cdc, grants, a.Accounts, a.Bank, interfaces),
		consensus.NewAppModule(cdc, consensusParams),
		dukat.NewAppModule(a.Dukat),
		mining.NewAppModule(a.Mining),
		realm.NewAppModule(a.Realm),
		envelope.NewAppModule(a.Envelope),
		daily.NewAppModule(daily.NewKeeper(service(keys[daily.StoreKey]))),
		puzzle.NewAppModule(puzzle.NewKeeper(service(keys[puzzle.StoreKey]), a.Bank)),
		ballot.NewAppModule(&a.teller),
	)
	a.modules = module.NewManager(modules...)
	a.basics = module.NewBasicManagerFromManager(a.modules, map[string]module.AppModuleBasic{
		genutiltypes.ModuleName: genutil.NewAppModuleBasic(genutiltypes.DefaultMessageValidator),
	})
	a.basics.RegisterLegacyAminoCodec(amino)
	a.basics.RegisterInterfaces(interfaces)

	a.modules.SetOrderPreBlockers(upgradetypes.ModuleName, authtypes.ModuleName)
	// The validators' pay reaches the fee collector first, then x/distribution shares it out.
	a.modules.SetOrderBeginBlockers(dukat.ModuleName, distrtypes.ModuleName, slashingtypes.ModuleName,
		evidencetypes.ModuleName, stakingtypes.ModuleName, genutiltypes.ModuleName, authz.ModuleName, mining.ModuleName, envelope.ModuleName, puzzle.ModuleName, daily.ModuleName, realm.ModuleName)
	a.modules.SetOrderEndBlockers(dukat.ModuleName, banktypes.ModuleName, stakingtypes.ModuleName, genutiltypes.ModuleName, feegrant.ModuleName)
	// Licences come before staking: a validator in the genesis needs one too.
	order := []string{upgradetypes.ModuleName, authtypes.ModuleName, banktypes.ModuleName, dukat.ModuleName, mining.ModuleName, envelope.ModuleName, puzzle.ModuleName, realm.ModuleName, daily.ModuleName, distrtypes.ModuleName,
		stakingtypes.ModuleName, slashingtypes.ModuleName, genutiltypes.ModuleName, evidencetypes.ModuleName,
		authz.ModuleName, feegrant.ModuleName, vestingtypes.ModuleName, consensustypes.ModuleName}
	order = append(order, contractStores()...)
	a.modules.SetOrderInitGenesis(order...)
	a.modules.SetOrderExportGenesis(order...)
	configurator := module.NewConfigurator(cdc, b.MsgServiceRouter(), b.GRPCQueryRouter())
	must(a.modules.RegisterServices(configurator))
	must(a.readyForUpgrades(configurator))

	autocliv1.RegisterQueryServer(b.GRPCQueryRouter(), runtimeservices.NewAutoCLIQueryService(a.modules.Modules))
	reflection, err := runtimeservices.NewReflectionService()
	must(err)
	reflectionv1.RegisterReflectionServiceServer(b.GRPCQueryRouter(), reflection)

	b.MountKVStores(keys)
	b.MountTransientStores(transient)
	b.SetInitChainer(a.InitChainer)
	b.SetPreBlocker(a.preBlock)
	b.SetPrepareProposal(a.propose(baseapp.NewDefaultProposalHandler(mempool.NoOpMempool{}, b).PrepareProposalHandler()))
	b.SetBeginBlocker(a.BeginBlocker)
	b.SetEndBlocker(a.EndBlocker)
	handler, err := ante.NewAnteHandler(ante.HandlerOptions{
		AccountKeeper:   a.Accounts,
		BankKeeper:      a.Bank,
		SignModeHandler: txConfig.SignModeHandler(),
		FeegrantKeeper:  treasuryPays{fees, a},
		SigGasConsumer:  ante.DefaultSigVerificationGasConsumer,
		TxFeeChecker:    a.checkFee,
	})
	must(err)
	b.SetAnteHandler(a.withContracts(a.letBallotsIn(a.burnBaseFee(handler), transient[dukat.TransientKey]), keys))

	if loadLatest {
		if err := a.LoadLatestVersion(); err != nil {
			panic(fmt.Errorf("the chain's data could not be opened: %w", err))
		}
	}
	return a
}

// burnBaseFee burns the base fee once a transaction has passed every other check. The sender has paid for its
// gas by then, so this adds none.
func (a *App) burnBaseFee(next sdk.AnteHandler) sdk.AnteHandler {
	return func(ctx sdk.Context, tx sdk.Tx, simulate bool) (sdk.Context, error) {
		ctx, err := next(ctx, tx, simulate)
		if err != nil || simulate {
			return envelope.WithOffer(ctx, math.ZeroInt(), true), err
		}
		free := ctx.WithGasMeter(storetypes.NewInfiniteGasMeter())
		tip, err := a.Dukat.Tip(free, tx)
		if err != nil {
			return ctx, err
		}
		return envelope.WithOffer(ctx, tip, false), a.Dukat.BurnBaseFee(free, tx)
	}
}

// checkFee refuses a transaction whose fee covers its gas but not the worlds that carry its payments.
func (a *App) checkFee(ctx sdk.Context, tx sdk.Tx) (sdk.Coins, int64, error) {
	if err := a.checkFree(ctx, tx); err != nil {
		return nil, 0, err
	}
	fee, _, err := a.Dukat.CheckFee(ctx, tx, math.ZeroInt())
	if err != nil {
		return nil, 0, err
	}
	free := ctx.WithGasMeter(storetypes.NewInfiniteGasMeter())
	tip, err := a.Dukat.Tip(free, tx)
	if err != nil {
		return nil, 0, err
	}
	carrying, err := a.Envelope.CheckOffer(free, tx.GetMsgs(), tip)
	if err != nil {
		return nil, 0, err
	}
	_, priority, err := a.Dukat.CheckFee(ctx, tx, carrying)
	return fee, priority, err
}

// neverPayments are the accounts whose coins no world has to carry: the chain's own, and the Assembly's six contracts,
// because deciding together costs nothing here.
func neverPayments() map[string]bool {
	free := moduleAddresses()
	for code := uint64(membersCode); code <= civicCode; code++ {
		free[contractAddress(code).String()] = true
	}
	return free
}

func must(err error) {
	if err != nil {
		panic(err)
	}
}

// moduleAddresses may never receive a plain transfer.
func moduleAddresses() map[string]bool {
	blocked := map[string]bool{}
	for name := range modulePermissions {
		blocked[authtypes.NewModuleAddress(name).String()] = true
	}
	return blocked
}

// preBlock comes before everything else in a block. A drawing for the planet's new ground stands where the first
// transaction would.
func (a *App) preBlock(ctx sdk.Context, req *abci.RequestFinalizeBlock) (*sdk.ResponsePreBlock, error) {
	res, err := a.modules.PreBlock(ctx)
	if err != nil || len(req.Txs) == 0 {
		return res, err
	}
	// Nothing that stands there may stop the chain. What went wrong has changed nothing, on every computer alike.
	try, write := ctx.CacheContext()
	if err := a.Mining.TakeGround(try, req.Txs[0], req.ProposerAddress); err != nil {
		a.Logger().Error("the drawing for new ground was not judged", "why", err)
	} else {
		write()
	}
	return res, nil
}

// propose puts this node's drawing into the block it proposes, if it has found one that is still asked for.
func (a *App) propose(next sdk.PrepareProposalHandler) sdk.PrepareProposalHandler {
	return func(ctx sdk.Context, req *abci.RequestPrepareProposal) (*abci.ResponsePrepareProposal, error) {
		found, err := a.Mining.Answer(ctx, req.ProposerAddress)
		if err != nil {
			a.Logger().Error("no drawing in this block", "why", err)
		}
		if err != nil || found == nil || req.MaxTxBytes <= 2*mining.AnswerSize {
			return next(ctx, req)
		}
		req.MaxTxBytes -= 2 * mining.AnswerSize // with what the block writes around it
		res, err := next(ctx, req)
		if err == nil {
			res.Txs = append([][]byte{found}, res.Txs...)
		}
		return res, err
	}
}

func (a *App) BeginBlocker(ctx sdk.Context) (sdk.BeginBlock, error) { return a.modules.BeginBlock(ctx) }
func (a *App) EndBlocker(ctx sdk.Context) (sdk.EndBlock, error)     { return a.modules.EndBlock(ctx) }

func (a *App) InitChainer(ctx sdk.Context, req *abci.RequestInitChain) (*abci.ResponseInitChain, error) {
	var state map[string]json.RawMessage
	if err := json.Unmarshal(req.AppStateBytes, &state); err != nil {
		return nil, err
	}
	// What each module looks like in the first block, so a later version knows from where it migrates.
	begins := a.modules.GetVersionMap()
	begins[stepsKey] = uint64(len(versions))
	if err := a.Upgrade.SetModuleVersionMap(ctx, begins); err != nil {
		return nil, err
	}
	res, err := a.modules.InitGenesis(ctx, a.codec, state)
	if err != nil {
		return nil, err
	}
	return res, a.startAssembly(ctx, state)
}

func (a *App) LoadHeight(height int64) error                { return a.LoadVersion(height) }
func (a *App) LegacyAmino() *codec.LegacyAmino              { return a.amino }
func (a *App) Codec() codec.Codec                           { return a.codec }
func (a *App) InterfaceRegistry() types.InterfaceRegistry   { return a.interfaces }
func (a *App) TxConfig() client.TxConfig                    { return a.txConfig }
func (a *App) Basics() module.BasicManager                  { return a.basics }
func (a *App) SimulationManager() *module.SimulationManager { return nil }

// ExportAppStateAndValidators is refused: see ExportGenesis in ../dukat. Carry does what is needed.
func (a *App) ExportAppStateAndValidators(bool, []string, []string) (servertypes.ExportedApp, error) {
	return servertypes.ExportedApp{}, errors.New(`use "workshop carry": it writes the worlds and the licences`)
}

// AutoCLI describes the query commands.
func (a *App) AutoCLI() autocli.AppOptions {
	modules := map[string]appmodule.AppModule{}
	for name, m := range a.modules.Modules {
		if m, ok := m.(appmodule.AppModule); ok {
			modules[name] = m
		}
	}
	cfg := sdk.GetConfig()
	return autocli.AppOptions{
		Modules:               modules,
		ModuleOptions:         runtimeservices.ExtractAutoCLIOptions(a.modules.Modules),
		AddressCodec:          authcodec.NewBech32Codec(cfg.GetBech32AccountAddrPrefix()),
		ValidatorAddressCodec: authcodec.NewBech32Codec(cfg.GetBech32ValidatorAddrPrefix()),
		ConsensusAddressCodec: authcodec.NewBech32Codec(cfg.GetBech32ConsensusAddrPrefix()),
	}
}

func (a *App) RegisterAPIRoutes(s *api.Server, _ config.APIConfig) {
	authtx.RegisterGRPCGatewayRoutes(s.ClientCtx, s.GRPCGatewayRouter)
	cmtservice.RegisterGRPCGatewayRoutes(s.ClientCtx, s.GRPCGatewayRouter)
	nodeservice.RegisterGRPCGatewayRoutes(s.ClientCtx, s.GRPCGatewayRouter)
	a.basics.RegisterGRPCGatewayRoutes(s.ClientCtx, s.GRPCGatewayRouter)
}

func (a *App) RegisterTxService(c client.Context) {
	authtx.RegisterTxService(a.GRPCQueryRouter(), c, a.Simulate, a.interfaces)
}

func (a *App) RegisterTendermintService(c client.Context) {
	cmtservice.RegisterTendermintService(c, a.GRPCQueryRouter(), a.interfaces, server.NewCometABCIWrapper(a).Query)
}

func (a *App) RegisterNodeService(c client.Context, cfg config.Config) {
	nodeservice.RegisterNodeService(c, a.GRPCQueryRouter(), cfg, func() int64 {
		return a.CommitMultiStore().EarliestVersion()
	})
}
