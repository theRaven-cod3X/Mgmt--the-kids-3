package dukat

import (
	"context"
	"encoding/json"
	"fmt"

	autocliv1 "cosmossdk.io/api/cosmos/autocli/v1"
	"cosmossdk.io/core/appmodule"

	gwruntime "github.com/grpc-ecosystem/grpc-gateway/runtime"

	"github.com/cosmos/cosmos-sdk/client"
	"github.com/cosmos/cosmos-sdk/codec"
	codectypes "github.com/cosmos/cosmos-sdk/codec/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/cosmos/cosmos-sdk/types/module"
	"github.com/cosmos/cosmos-sdk/types/msgservice"
)

type AppModule struct{ keeper Keeper }

var (
	_ module.AppModuleBasic     = AppModule{}
	_ module.HasGenesis         = AppModule{}
	_ module.HasServices        = AppModule{}
	_ appmodule.HasBeginBlocker = AppModule{}
	_ appmodule.HasEndBlocker   = AppModule{}
)

func NewAppModule(k Keeper) AppModule { return AppModule{k} }

func (AppModule) IsAppModule()             {}
func (AppModule) IsOnePerModuleType()      {}
func (AppModule) Name() string             { return ModuleName }
func (AppModule) ConsensusVersion() uint64 { return 1 }

func (AppModule) RegisterLegacyAminoCodec(*codec.LegacyAmino)                   {}
func (AppModule) RegisterGRPCGatewayRoutes(client.Context, *gwruntime.ServeMux) {}

func (AppModule) RegisterInterfaces(r codectypes.InterfaceRegistry) {
	r.RegisterImplementations((*sdk.Msg)(nil), &MsgRecordWorld{}, &MsgGrantLicence{}, &MsgRevokeLicence{},
		&MsgPostTask{}, &MsgCancelTask{}, &MsgFundPool{}, &MsgSubmitWork{}, &MsgAcceptWork{}, &MsgStoreContract{},
		&MsgOfferJobs{}, &MsgReportWaiting{}, &MsgSealAnswers{}, &MsgOpenAnswers{},
		&MsgStakeTreasury{}, &MsgShareTreasuryStake{})
	msgservice.RegisterMsgServiceDesc(r, &_Msg_serviceDesc)
}

func (am AppModule) RegisterServices(cfg module.Configurator) {
	RegisterMsgServer(cfg.MsgServer(), server{am.keeper})
	RegisterQueryServer(cfg.QueryServer(), server{am.keeper})
}

func (am AppModule) BeginBlock(ctx context.Context) error { return am.keeper.BeginBlock(ctx) }
func (am AppModule) EndBlock(ctx context.Context) error   { return am.keeper.EndBlock(ctx) }

func (AppModule) DefaultGenesis(cdc codec.JSONCodec) json.RawMessage {
	return cdc.MustMarshalJSON(&GenesisState{})
}

func (AppModule) ValidateGenesis(cdc codec.JSONCodec, _ client.TxEncodingConfig, data json.RawMessage) error {
	var g GenesisState
	if err := cdc.UnmarshalJSON(data, &g); err != nil {
		return err
	}
	return g.Validate()
}

func (g GenesisState) Validate() error {
	if len(g.Licences) > MaxValidators {
		return fmt.Errorf("there are %d seats for validators", MaxValidators)
	}
	seen := map[string]bool{}
	for _, l := range g.Licences {
		if _, err := sdk.ValAddressFromBech32(l.Operator); err != nil {
			return err
		}
		if seen[l.Operator] {
			return fmt.Errorf("one operator, one licence: %s", l.Operator)
		}
		seen[l.Operator] = true
	}
	for _, a := range g.NeverStake {
		if _, err := sdk.AccAddressFromBech32(a); err != nil {
			return err
		}
	}
	return nil
}

func (am AppModule) InitGenesis(ctx sdk.Context, cdc codec.JSONCodec, data json.RawMessage) {
	var g GenesisState
	cdc.MustUnmarshalJSON(data, &g)
	if err := g.Validate(); err != nil {
		panic(err)
	}
	for _, l := range g.Licences {
		if err := am.keeper.setLicence(ctx, l); err != nil {
			panic(err)
		}
	}
	for _, a := range g.NeverStake {
		if err := am.keeper.store.OpenKVStore(ctx).Set(neverKey(sdk.MustAccAddressFromBech32(a)), []byte{1}); err != nil {
			panic(err)
		}
	}
	for _, t := range g.Took {
		if err := am.keeper.setTook(ctx, t); err != nil {
			panic(err)
		}
	}
	if g.WorldFirst {
		if err := am.keeper.store.OpenKVStore(ctx).Set(worldFirstKey, []byte{1}); err != nil {
			panic(err)
		}
	}
	if err := am.keeper.recordAll(ctx, g.Worlds); err != nil {
		panic(err)
	}
	// Opens the module accounts, so they exist before the first block.
	for _, name := range []string{ReserveName, ContributorsName, TreasuryName} {
		if am.keeper.accounts.GetModuleAccount(ctx, name) == nil {
			panic("missing module account " + name)
		}
	}
}

// ExportGenesis is refused: the SDK's export would copy balances and stake too. What moves to a new chain is
// what Carry returns.
func (AppModule) ExportGenesis(sdk.Context, codec.JSONCodec) json.RawMessage {
	panic("a new chain starts from its own genesis, with the worlds and licences that \"workshop carry\" writes")
}

func (AppModule) AutoCLIOptions() *autocliv1.ModuleOptions {
	return &autocliv1.ModuleOptions{Query: &autocliv1.ServiceCommandDescriptor{
		Service: _Query_serviceDesc.ServiceName,
		RpcCommandOptions: []*autocliv1.RpcCommandOptions{
			{RpcMethod: "World", Use: "world [id]", Short: "Show one recorded world", PositionalArgs: []*autocliv1.PositionalArgDescriptor{{ProtoField: "id"}}},
			{RpcMethod: "Licences", Use: "licences", Short: "Show who may run a validator"},
			{RpcMethod: "Reserve", Use: "reserve", Short: "Show what is left to pay the validators"},
			{RpcMethod: "TreasuryStake", Use: "treasury-stake", Short: "Show what the treasury delegates to the validators"},
			{RpcMethod: "Took", Use: "took [address]", Short: "Show whether a validator has made a world and mined a board, which it needs to earn", PositionalArgs: []*autocliv1.PositionalArgDescriptor{{ProtoField: "address"}}},
			{RpcMethod: "Fee", Use: "fee", Short: "Show what a million gas costs now"},
			{RpcMethod: "Training", Use: "training", Short: "Show what is left to pay for training work"},
			{RpcMethod: "Jobs", Use: "jobs", Short: "Show which validator does which job today, and what they agreed on last"},
			{RpcMethod: "Task", Use: "task [id]", Short: "Show one training task", PositionalArgs: []*autocliv1.PositionalArgDescriptor{{ProtoField: "id"}}},
		},
	}}
}
