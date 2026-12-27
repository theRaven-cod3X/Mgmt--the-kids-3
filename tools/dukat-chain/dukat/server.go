package dukat

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"math/big"

	"cosmossdk.io/math"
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
	if err := s.MayPlay(ctx); err != nil {
		return nil, err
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
	return &MsgRecordWorldResponse{Work: work}, s.noteGame(ctx, msg.Sender, world)
}

// fromAssembly lets only what the members decided through. The message router has checked the signature.
func (s server) fromAssembly(sender string) error {
	if sender != s.assembly.Authority {
		return sdkerrors.ErrUnauthorized.Wrap("only the Assembly decides this, by vote")
	}
	return nil
}

func (s server) GrantLicence(ctx context.Context, msg *MsgGrantLicence) (*MsgGrantLicenceResponse, error) {
	if err := s.fromAssembly(msg.Authority); err != nil {
		return nil, err
	}
	operator, err := sdk.ValAddressFromBech32(msg.Operator)
	if err != nil {
		return nil, sdkerrors.ErrInvalidAddress.Wrap("operator")
	}
	return &MsgGrantLicenceResponse{}, s.grant(ctx, operator, msg.Until)
}

func (s server) RevokeLicence(ctx context.Context, msg *MsgRevokeLicence) (*MsgRevokeLicenceResponse, error) {
	if err := s.fromAssembly(msg.Authority); err != nil {
		return nil, err
	}
	operator, err := sdk.ValAddressFromBech32(msg.Operator)
	if err != nil {
		return nil, sdkerrors.ErrInvalidAddress.Wrap("operator")
	}
	return &MsgRevokeLicenceResponse{}, s.revoke(ctx, operator)
}

func (s server) PostTask(ctx context.Context, msg *MsgPostTask) (*MsgPostTaskResponse, error) {
	if err := s.fromAssembly(msg.Authority); err != nil {
		return nil, err
	}
	return &MsgPostTaskResponse{}, s.postTask(ctx, Task{Id: msg.Id, Reward: msg.Reward, SpecHash: msg.SpecHash,
		Auditor: msg.Auditor, TrainersNeeded: msg.TrainersNeeded})
}

func (s server) CancelTask(ctx context.Context, msg *MsgCancelTask) (*MsgCancelTaskResponse, error) {
	if err := s.fromAssembly(msg.Authority); err != nil {
		return nil, err
	}
	t, err := s.openTask(ctx, msg.Id)
	if err != nil {
		return nil, err
	}
	return &MsgCancelTaskResponse{}, s.closeTask(ctx, t, "")
}

func (s server) StakeTreasury(ctx context.Context, msg *MsgStakeTreasury) (*MsgStakeTreasuryResponse, error) {
	if err := s.fromAssembly(msg.Authority); err != nil {
		return nil, err
	}
	total, ok := math.NewIntFromString(msg.Amount)
	if !ok || total.IsNegative() {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("an amount is a whole number of micro-dukáty")
	}
	return &MsgStakeTreasuryResponse{}, s.stakeTreasury(ctx, total)
}

func (s server) ShareTreasuryStake(ctx context.Context, msg *MsgShareTreasuryStake) (*MsgShareTreasuryStakeResponse, error) {
	if _, err := sdk.AccAddressFromBech32(msg.Sender); err != nil {
		return nil, sdkerrors.ErrInvalidAddress.Wrap("sender")
	}
	total, err := s.treasuryStake(ctx)
	if err != nil {
		return nil, err
	}
	return &MsgShareTreasuryStakeResponse{}, s.shareStake(ctx, total)
}

func (s server) FundPool(ctx context.Context, msg *MsgFundPool) (*MsgFundPoolResponse, error) {
	sender, err := sdk.AccAddressFromBech32(msg.Sender)
	if err != nil {
		return nil, sdkerrors.ErrInvalidAddress.Wrap("sender")
	}
	pool, ok := map[string]string{"validators": ReserveName, "training": ContributorsName}[msg.Pool]
	if !ok {
		return nil, sdkerrors.ErrInvalidRequest.Wrap(`the pools are "validators" and "training"`)
	}
	amount, err := parseAmount(msg.Amount)
	if err != nil {
		return nil, err
	}
	return &MsgFundPoolResponse{}, s.bank.SendCoinsFromAccountToModule(ctx, sender, pool, sdk.NewCoins(sdk.NewCoin(Denom, amount)))
}

func (s server) SubmitWork(ctx context.Context, msg *MsgSubmitWork) (*MsgSubmitWorkResponse, error) {
	trainer, err := sdk.AccAddressFromBech32(msg.Trainer)
	if err != nil {
		return nil, sdkerrors.ErrInvalidAddress.Wrap("trainer")
	}
	return &MsgSubmitWorkResponse{}, s.submitWork(ctx, trainer, msg.Id, msg.Seal)
}

func (s server) AcceptWork(ctx context.Context, msg *MsgAcceptWork) (*MsgAcceptWorkResponse, error) {
	paid, share, err := s.acceptWork(ctx, msg.Auditor, msg.Id, msg.ResultHash)
	if err != nil {
		return nil, err
	}
	return &MsgAcceptWorkResponse{Trainers: paid, Share: share.String()}, nil
}

func (s server) OfferJobs(ctx context.Context, msg *MsgOfferJobs) (*MsgOfferJobsResponse, error) {
	sender, err := sdk.AccAddressFromBech32(msg.Sender)
	if err != nil {
		return nil, sdkerrors.ErrInvalidAddress.Wrap("sender")
	}
	return &MsgOfferJobsResponse{}, s.offerJobs(ctx, sdk.ValAddress(sender), msg.Jobs, msg.Helper, msg.Door)
}

func (s server) ReportWaiting(ctx context.Context, msg *MsgReportWaiting) (*MsgReportWaitingResponse, error) {
	return &MsgReportWaitingResponse{}, s.reportWaiting(ctx, msg)
}

func (s server) SealAnswers(ctx context.Context, msg *MsgSealAnswers) (*MsgSealAnswersResponse, error) {
	return &MsgSealAnswersResponse{}, s.sealAnswers(ctx, msg)
}

func (s server) OpenAnswers(ctx context.Context, msg *MsgOpenAnswers) (*MsgOpenAnswersResponse, error) {
	return &MsgOpenAnswersResponse{}, s.openAnswers(ctx, msg)
}

func (s server) Jobs(ctx context.Context, _ *QueryJobsRequest) (*QueryJobsResponse, error) {
	all, err := s.workers(ctx)
	if err != nil {
		return nil, err
	}
	agreed, err := s.agreements(ctx)
	if err != nil {
		return nil, err
	}
	day, height, number, err := s.seed(ctx)
	return &QueryJobsResponse{Workers: all, Day: day, Seed: number, Agreed: agreed, Height: height}, err
}

// StoreContract is the only way code reaches the chain: x/wasm lets nobody upload.
func (s server) StoreContract(ctx context.Context, msg *MsgStoreContract) (*MsgStoreContractResponse, error) {
	if _, err := sdk.AccAddressFromBech32(msg.Sender); err != nil {
		return nil, sdkerrors.ErrInvalidAddress.Wrap("sender")
	}
	if s.assembly.IsApproved == nil || s.assembly.StoreCode == nil {
		return nil, sdkerrors.ErrNotSupported.Wrap("this chain runs no contracts")
	}
	approved, err := s.assembly.IsApproved(ctx, fmt.Sprintf("%x", sha256.Sum256(msg.Wasm)))
	if err != nil {
		return nil, err
	}
	if !approved {
		return nil, sdkerrors.ErrUnauthorized.Wrap("the Assembly has not approved this code")
	}
	id, err := s.assembly.StoreCode(ctx, msg.Wasm)
	return &MsgStoreContractResponse{CodeId: id}, err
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
	if err != nil {
		return nil, err
	}
	res := &QueryLicencesResponse{Licences: all}
	for _, l := range all {
		if l.valid(ctx) && len(l.recentJails(ctx)) >= jailsBeforeRecall {
			res.RecallDue = append(res.RecallDue, l.Operator)
		}
	}
	return res, nil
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

func (s server) TreasuryStake(ctx context.Context, _ *QueryTreasuryStakeRequest) (*QueryTreasuryStakeResponse, error) {
	decided, err := s.treasuryStake(ctx)
	if err != nil {
		return nil, err
	}
	treasury, err := sdk.AccAddressFromBech32(s.assembly.Authority)
	if err != nil {
		return nil, err
	}
	now, err := s.staking.GetDelegatorBonded(ctx, treasury)
	if err != nil {
		return nil, err
	}
	return &QueryTreasuryStakeResponse{Decided: decided.String(), Delegated: now.String()}, nil
}

func (s server) Training(ctx context.Context, _ *QueryTrainingRequest) (*QueryTrainingResponse, error) {
	promised, err := s.promised(ctx)
	if err != nil {
		return nil, err
	}
	return &QueryTrainingResponse{Balance: s.contributors(ctx).String(), Promised: promised.String()}, nil
}

func (s server) Task(ctx context.Context, req *QueryTaskRequest) (*QueryTaskResponse, error) {
	t, found, err := s.task(ctx, req.Id)
	if err != nil {
		return nil, err
	}
	if !found {
		return nil, status.Error(codes.NotFound, "no such task")
	}
	return &QueryTaskResponse{Task: t}, nil
}
