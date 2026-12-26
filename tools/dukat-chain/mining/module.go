package mining

import (
	"context"
	"encoding/json"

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
	_ module.AppModuleBasic = AppModule{}
	_ module.HasGenesis     = AppModule{}
	_ module.HasServices    = AppModule{}

	_ appmodule.HasBeginBlocker = AppModule{}
)

func NewAppModule(k Keeper) AppModule { return AppModule{k} }

func (AppModule) IsAppModule()             {}
func (AppModule) IsOnePerModuleType()      {}
func (AppModule) Name() string             { return ModuleName }
func (AppModule) ConsensusVersion() uint64 { return 1 }

func (AppModule) RegisterLegacyAminoCodec(*codec.LegacyAmino)                   {}
func (AppModule) RegisterGRPCGatewayRoutes(client.Context, *gwruntime.ServeMux) {}

func (AppModule) RegisterInterfaces(r codectypes.InterfaceRegistry) {
	r.RegisterImplementations((*sdk.Msg)(nil), &MsgPlayPip{}, &MsgOpenLanterns{}, &MsgDrawLanterns{}, &MsgDecideLanterns{}, &MsgGrowLanterns{}, &MsgLeaveLanterns{}, &MsgMintWorld{}, &MsgTransferWorld{}, &MsgOpenWorld{}, &MsgCloseWorld{},
		&MsgJoinWorld{}, &MsgLeaveWorld{}, &MsgSolveWorld{}, &MsgSetRules{}, &MsgBanSolver{})
	msgservice.RegisterMsgServiceDesc(r, &_Msg_serviceDesc)
}

func (am AppModule) RegisterServices(cfg module.Configurator) {
	RegisterMsgServer(cfg.MsgServer(), server{am.keeper})
	RegisterQueryServer(cfg.QueryServer(), server{am.keeper})
}

func (am AppModule) BeginBlock(ctx context.Context) error {
	if err := am.keeper.BeginBlock(ctx); err != nil {
		return err
	}
	if err := am.keeper.growPlanet(ctx); err != nil {
		return err
	}
	if err := am.keeper.playOn(ctx); err != nil {
		return err
	}
	if _, err := am.keeper.seek(ctx); err != nil { // this computer's own search is no part of the block
		sdk.UnwrapSDKContext(ctx).Logger().Error("no search for new ground", "why", err)
	}
	return nil
}

func (AppModule) DefaultGenesis(cdc codec.JSONCodec) json.RawMessage {
	return cdc.MustMarshalJSON(&GenesisState{Rules: DefaultRules()})
}

func (AppModule) ValidateGenesis(cdc codec.JSONCodec, _ client.TxEncodingConfig, data json.RawMessage) error {
	var g GenesisState
	if err := cdc.UnmarshalJSON(data, &g); err != nil {
		return err
	}
	return g.Rules.Validate()
}

func (am AppModule) InitGenesis(ctx sdk.Context, cdc codec.JSONCodec, data json.RawMessage) {
	var g GenesisState
	cdc.MustUnmarshalJSON(data, &g)
	if err := g.Rules.Validate(); err != nil {
		panic(err)
	}
	if err := am.keeper.save(ctx, rulesKey, &g.Rules); err != nil {
		panic(err)
	}
}

// ExportGenesis is refused, as in ../dukat: a new chain starts from its own genesis.
func (AppModule) ExportGenesis(sdk.Context, codec.JSONCodec) json.RawMessage {
	panic("mined worlds and stakes do not move to a new chain yet")
}

func (AppModule) AutoCLIOptions() *autocliv1.ModuleOptions {
	arg := func(names ...string) (out []*autocliv1.PositionalArgDescriptor) {
		for _, name := range names {
			out = append(out, &autocliv1.PositionalArgDescriptor{ProtoField: name})
		}
		return out
	}
	optional := func(name string) []*autocliv1.PositionalArgDescriptor {
		return []*autocliv1.PositionalArgDescriptor{{ProtoField: name, Optional: true}}
	}
	return &autocliv1.ModuleOptions{Query: &autocliv1.ServiceCommandDescriptor{
		Service: _Query_serviceDesc.ServiceName,
		RpcCommandOptions: []*autocliv1.RpcCommandOptions{
			{RpcMethod: "World", Use: "world [id]", Short: "Show one world's NFT, its history and its board", PositionalArgs: arg("id")},
			{RpcMethod: "Worlds", Use: "worlds", Short: "List the worlds, and what their owners ask for"},
			{RpcMethod: "Stake", Use: "stake [id] [player]", Short: "Show what a player has behind a world", PositionalArgs: arg("id", "player")},
			{RpcMethod: "Solver", Use: "solver [address]", Short: "Show a solver's false answers, a pause or a ban, and stakes on their way back", PositionalArgs: arg("address")},
			{RpcMethod: "Piece", Use: "piece [id] [x] [y]", Short: "Show 256 by 256 squares of a world wider than 512", PositionalArgs: arg("id", "x", "y")},
			{RpcMethod: "Picture", Use: "picture [id]", Short: "Show a world wider than 512 in 512 by 512 points, also while the chain plays it", PositionalArgs: arg("id")},
			{RpcMethod: "LanternGame", Use: "lantern-game [player]", Short: "Show the lantern game a player has begun", PositionalArgs: arg("player")},
			{RpcMethod: "WaitingLanterns", Use: "waiting-lanterns", Short: "List the answers of Pip and Beep that nobody has sent yet"},
			{RpcMethod: "Planet", Use: "planet [number]", PositionalArgs: optional("number"), Short: "Show the planet that all validators grow, and how long it takes until it is ready"},
			{RpcMethod: "PlanetPicture", Use: "planet-picture [number]", PositionalArgs: optional("number"), Short: "Show the planet in 512 by 512 points"},
			{RpcMethod: "PlanetPiece", Use: "planet-piece [x] [y]", Short: "Show one land of the planet", PositionalArgs: arg("x", "y")},
			{RpcMethod: "Planted", Use: "planted [number]", PositionalArgs: optional("number"), Short: "List whose worlds lie where on the planet"},
			{RpcMethod: "Rules", Use: "rules", Short: "Show what growing a world takes"},
		},
	}}
}
