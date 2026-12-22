package dukat

import (
	"context"
	"encoding/json"
	"math/big"

	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/worldchain"
)

// maxWorldBytes leaves room for the biggest world: a 128 by 128 board and its two drawings.
const maxWorldBytes = 32 << 10

// stepsPerGas sets the price of a replay. The biggest world costs 157,286 gas on top of its storage.
const stepsPerGas = 10

type server struct{ Keeper }

var (
	_ MsgServer   = server{}
	_ QueryServer = server{}
)

// RecordWorld is "proof of game": every validator replays the world by Conway's rules. It pays nobody and
// adds no weight to any validator.
func (s server) RecordWorld(ctx context.Context, msg *MsgRecordWorld) (*MsgRecordWorldResponse, error) {
	if _, err := sdk.AccAddressFromBech32(msg.Sender); err != nil {
		return nil, sdkerrors.ErrInvalidAddress.Wrap("sender")
	}
	if len(msg.World) > maxWorldBytes {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this world is too big")
	}
	var world worldchain.Block
	if err := json.Unmarshal([]byte(msg.World), &world); err != nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this is not a version 1 world")
	}
	steps, err := worldchain.ReplayWork(world.Level)
	if err != nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap(err.Error())
	}
	// Charged before the replay, so a false world costs its sender as much as a true one.
	sdk.UnwrapSDKContext(ctx).GasMeter().ConsumeGas(steps/stepsPerGas, "replay a world")
	work, err := s.worlds.Apply(ctx, []worldchain.Block{world})
	if err != nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap(err.Error())
	}
	return &MsgRecordWorldResponse{Work: work}, nil
}

func (s server) World(ctx context.Context, req *QueryWorldRequest) (*QueryWorldResponse, error) {
	world, found, err := s.worlds.Get(ctx, req.Id)
	if err != nil {
		return nil, status.Error(codes.InvalidArgument, err.Error())
	}
	if !found {
		return nil, status.Error(codes.NotFound, "no such world")
	}
	data, err := json.Marshal(world)
	return &QueryWorldResponse{World: string(data)}, err
}

func (s server) Licences(ctx context.Context, _ *QueryLicencesRequest) (*QueryLicencesResponse, error) {
	all, err := s.licences(ctx)
	return &QueryLicencesResponse{Licences: all}, err
}

func (s server) Reserve(ctx context.Context, _ *QueryReserveRequest) (*QueryReserveResponse, error) {
	owed, err := s.due(ctx)
	if err != nil {
		return nil, err
	}
	left := s.bank.GetBalance(ctx, authtypes.NewModuleAddress(ReserveName), Denom)
	return &QueryReserveResponse{
		Balance: left.Amount.String(),
		Owed:    new(big.Int).Quo(owed, payDivisor).String(),
	}, nil
}
