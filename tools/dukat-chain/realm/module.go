package realm

import (
	"context"
	"encoding/json"
	"errors"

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
	r.RegisterImplementations((*sdk.Msg)(nil), &MsgTrip{}, &MsgGiveLand{}, &MsgGiveAnimal{}, &MsgCollect{}, &MsgBuild{}, &MsgDrill{}, &MsgBanner{}, &MsgChallenge{}, &MsgAskPlanet{}, &MsgDropPlanet{}, &MsgFindPlanet{}, &MsgLaunch{}, &MsgSail{}, &MsgGiveShip{}, &MsgPatron{}, &MsgHelpBridge{}, &MsgLeaveBridge{}, &MsgJoinMap{}, &MsgTakePlace{}, &MsgMoveOn{}, &MsgSaveCity{}, &MsgKeepSpirit{}, &MsgSetOut{}, &MsgWalkHidden{}, &MsgOfferProofs{}, &MsgAskProof{}, &MsgHandProof{}, &MsgDropProof{}, &MsgTakeFind{}, &MsgOpenStore{}, &MsgShowOrders{})
	msgservice.RegisterMsgServiceDesc(r, &_Msg_serviceDesc)
}

func (am AppModule) BeginBlock(ctx context.Context) error {
	return errors.Join(am.keeper.drawShared(ctx), am.keeper.drawJoining(ctx), am.keeper.settleNext(ctx), am.keeper.changeHands(ctx), am.keeper.drawStarts(ctx), am.keeper.takeMap(ctx))
}

func (am AppModule) RegisterServices(cfg module.Configurator) {
	RegisterMsgServer(cfg.MsgServer(), server{am.keeper})
	RegisterQueryServer(cfg.QueryServer(), server{am.keeper})
}

func (AppModule) DefaultGenesis(cdc codec.JSONCodec) json.RawMessage {
	g := DefaultGenesis()
	return cdc.MustMarshalJSON(&g)
}

func (AppModule) ValidateGenesis(cdc codec.JSONCodec, _ client.TxEncodingConfig, data json.RawMessage) error {
	var g GenesisState
	if err := cdc.UnmarshalJSON(data, &g); err != nil {
		return err
	}
	return g.Validate()
}

func (am AppModule) InitGenesis(ctx sdk.Context, cdc codec.JSONCodec, data json.RawMessage) {
	var g GenesisState
	cdc.MustUnmarshalJSON(data, &g)
	if err := g.Validate(); err != nil {
		panic(err)
	}
	if g.Born == 0 {
		g.Born = max(1, ctx.BlockTime().Unix())
	}
	if err := am.keeper.save(ctx, genesisKey, &g); err != nil {
		panic(err)
	}
}

// ExportGenesis is refused, as in ../dukat: a new chain starts from its own genesis.
func (AppModule) ExportGenesis(sdk.Context, codec.JSONCodec) json.RawMessage {
	panic("lands and animals do not move to a new chain yet")
}

func (AppModule) AutoCLIOptions() *autocliv1.ModuleOptions {
	arg := func(names ...string) (out []*autocliv1.PositionalArgDescriptor) {
		for _, name := range names {
			out = append(out, &autocliv1.PositionalArgDescriptor{ProtoField: name})
		}
		return out
	}
	return &autocliv1.ModuleOptions{Query: &autocliv1.ServiceCommandDescriptor{
		Service: _Query_serviceDesc.ServiceName,
		RpcCommandOptions: []*autocliv1.RpcCommandOptions{
			{RpcMethod: "Realm", Use: "seed", Short: "Show what the world is made from, and what an NFT costs"},
			{RpcMethod: "Lands", Use: "lands", Short: "List the lands that somebody owns"},
			{RpcMethod: "Animals", Use: "animals", Short: "List the animals that somebody won over"},
			{RpcMethod: "Ships", Use: "ships", Short: "List the ships that somebody built"},
			{RpcMethod: "Traveller", Use: "traveller [address]", Short: "Show a player's base on the map of all planets, and the eight places around it", PositionalArgs: arg("address")},
			{RpcMethod: "Bridges", Use: "bridges", Short: "List the bridges that three members build together, and the names on their stones"},
			{RpcMethod: "Player", Use: "player [address]", Short: "Show how many trips a player has made", PositionalArgs: arg("address")},
		},
	}}
}
