package mining

import (
	"context"
	"encoding/json"
	"slices"

	"cosmossdk.io/math"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/worldchain"
)

const pageOfWorlds = 100

type server struct{ Keeper }

var (
	_ MsgServer   = server{}
	_ QueryServer = server{}
)

func address(name, text string) (sdk.AccAddress, error) {
	who, err := sdk.AccAddressFromBech32(text)
	if err != nil {
		return nil, sdkerrors.ErrInvalidAddress.Wrap(name)
	}
	return who, nil
}

// payMintFee burns the Charter's fee for a world's NFT.
func (s server) payMintFee(ctx context.Context, owner sdk.AccAddress) error {
	rules, err := s.rules(ctx)
	if err != nil {
		return err
	}
	fee, ok := math.NewIntFromString(rules.MintFee)
	if !ok || !fee.IsPositive() {
		return nil
	}
	if err := s.bank.SendCoinsFromAccountToModule(ctx, owner, ModuleName, coins(fee)); err != nil {
		return err
	}
	return s.bank.BurnCoins(ctx, ModuleName, coins(fee))
}

// MintWorld turns a 32 by 32 game into an NFT. A game is minted once: the record refuses a second.
func (s server) MintWorld(ctx context.Context, msg *MsgMintWorld) (*MsgMintWorldResponse, error) {
	owner, err := address("owner", msg.Owner)
	if err != nil {
		return nil, err
	}
	if err := s.games.Record(ctx, msg.Owner, msg.World); err != nil {
		return nil, err
	}
	var game worldchain.Block // Record has checked every field
	if err := json.Unmarshal([]byte(msg.World), &game); err != nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this is not a version 1 world")
	}
	if game.Level != 0 {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("an NFT begins with a 32 by 32 game and grows from there")
	}
	if game.Generations < 1 {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this world never lived")
	}
	if err := s.payMintFee(ctx, owner); err != nil {
		return nil, err
	}
	cells := []byte(game.End)
	for i := range cells {
		cells[i] -= '0'
	}
	if err := s.store.OpenKVStore(ctx).Set(key(boardPrefix, game.ID), pack(cells)); err != nil {
		return nil, err
	}
	w := World{Id: game.ID, Owner: owner.String(), Generations: uint64(game.Generations), Head: game.ID}
	if err := s.save(ctx, key(worldPrefix, w.Id), &w); err != nil {
		return nil, err
	}
	return &MsgMintWorldResponse{Id: w.Id}, s.carrier.Checked(ctx, w, w.Generations)
}

func (s server) TransferWorld(ctx context.Context, msg *MsgTransferWorld) (*MsgTransferWorldResponse, error) {
	w, err := s.owned(ctx, msg.Id, msg.Owner)
	if err != nil {
		return nil, err
	}
	to, err := address("to", msg.To)
	if err != nil {
		return nil, err
	}
	if s.bank.BlockedAddr(to) {
		return nil, sdkerrors.ErrUnauthorized.Wrap("nobody could ever move the world from there")
	}
	// The fee of an open round still belongs to whoever set it aside.
	if w.Round != nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("close the round first")
	}
	// What the world earned until now belongs to whoever gives it away.
	if err := s.carrier.Given(ctx, w); err != nil {
		return nil, err
	}
	w.Owner = to.String()
	return &MsgTransferWorldResponse{}, s.save(ctx, key(worldPrefix, w.Id), &w)
}

func (s server) OpenWorld(ctx context.Context, msg *MsgOpenWorld) (*MsgOpenWorldResponse, error) {
	if err := s.games.MayPlay(ctx); err != nil {
		return nil, err
	}
	w, err := s.owned(ctx, msg.Id, msg.Owner)
	if err != nil {
		return nil, err
	}
	if w.Round != nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this world is open already")
	}
	if w.Generations == 0 {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("the next block settles this match first")
	}
	rules, err := s.rules(ctx)
	if err != nil {
		return nil, err
	}
	round, err := NextRound(w, rules)
	if err != nil {
		return nil, err
	}
	if err := validDrawing(msg.Drawing); err != nil {
		return nil, err
	}
	if w.tinted() && len(msg.Drawing) > 0 {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("on this world you draw in the round, once the board is there")
	}
	round.Drawing = msg.Drawing
	if err := s.chanceFor(ctx, w.Id, &round); err != nil {
		return nil, err
	}
	fee, _ := math.NewIntFromString(round.Fee)
	if most, ok := math.NewIntFromString(msg.MaxFee); !ok || fee.GT(most) {
		return nil, sdkerrors.ErrInsufficientFee.Wrapf("growing this world costs %s micro-dukáty now", round.Fee)
	}
	helped, err := s.carrier.Help(ctx, w, fee)
	if err != nil {
		return nil, err
	}
	round.Helped = helped.String()
	if own := fee.Sub(helped); own.IsPositive() {
		if err := s.bank.SendCoinsFromAccountToModule(ctx, sdk.MustAccAddressFromBech32(w.Owner), ModuleName, coins(own)); err != nil {
			return nil, err
		}
	}
	w.Round = &round
	if err := s.save(ctx, key(worldPrefix, w.Id), &w); err != nil {
		return nil, err
	}
	return &MsgOpenWorldResponse{Round: round}, s.carrier.Opened(ctx, w)
}

func (s server) CloseWorld(ctx context.Context, msg *MsgCloseWorld) (*MsgCloseWorldResponse, error) {
	w, err := s.owned(ctx, msg.Id, msg.Owner)
	if err != nil {
		return nil, err
	}
	if w.Round == nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this world is not open")
	}
	if w.Round.Playing() {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("the chain is playing this board, and nothing is set aside any more")
	}
	round := *w.Round
	own, helped, err := round.parts()
	if err != nil {
		return nil, err
	}
	// A round that the chain opened by itself was not paid from anyone's account. The carrier takes that back.
	if payer := sdk.MustAccAddressFromBech32(round.Payer); own.IsPositive() && !s.bank.BlockedAddr(payer) {
		if err := s.bank.SendCoinsFromModuleToAccount(ctx, ModuleName, payer, coins(own)); err != nil {
			return nil, err
		}
		own = math.ZeroInt()
	}
	w.Round = nil
	if err := s.save(ctx, key(worldPrefix, w.Id), &w); err != nil {
		return nil, err
	}
	return &MsgCloseWorldResponse{}, s.carrier.Closed(ctx, w, own, helped)
}

func (s server) JoinWorld(ctx context.Context, msg *MsgJoinWorld) (*MsgJoinWorldResponse, error) {
	player, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	if err := s.games.MayPlay(ctx); err != nil {
		return nil, err
	}
	w, err := s.world(ctx, msg.Id)
	if err != nil {
		return nil, err
	}
	rules, err := s.rules(ctx)
	if err != nil {
		return nil, err
	}
	if err := s.maySolve(ctx, player); err != nil {
		return nil, err
	}
	before, err := s.stake(ctx, w.Id, player)
	if err != nil {
		return nil, err
	}
	more, ok := math.NewIntFromString(msg.Stake)
	least, _ := math.NewIntFromString(rules.MinStake)
	if !ok || !more.IsPositive() || before.Add(more).LT(least) {
		return nil, sdkerrors.ErrInvalidRequest.Wrapf("a player puts at least %s%s behind a world", rules.MinStake, dukat.Denom)
	}
	// What waits to come back from another world is staked first, and only the rest comes from the account.
	waiting, err := s.restake(ctx, player, more)
	if err != nil {
		return nil, err
	}
	if fresh := more.Sub(waiting); fresh.IsPositive() {
		if err := s.bank.SendCoinsFromAccountToModule(ctx, player, ModuleName, coins(fresh)); err != nil {
			return nil, err
		}
	}
	if before.IsZero() {
		w.Players++
		if err := s.save(ctx, key(worldPrefix, w.Id), &w); err != nil {
			return nil, err
		}
	}
	after := before.Add(more)
	return &MsgJoinWorldResponse{}, s.save(ctx, key(stakePrefix, w.Id, player...), &after)
}

// LeaveWorld takes the whole stake from behind the world. It comes back to the player after LeaveWait.
func (s server) LeaveWorld(ctx context.Context, msg *MsgLeaveWorld) (*MsgLeaveWorldResponse, error) {
	player, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	w, err := s.world(ctx, msg.Id)
	if err != nil {
		return nil, err
	}
	behind := key(stakePrefix, w.Id, player...)
	if joined, err := s.store.OpenKVStore(ctx).Has(behind); err != nil {
		return nil, err
	} else if !joined {
		return nil, sdkerrors.ErrNotFound.Wrap("this player has not joined")
	}
	stake, err := s.stake(ctx, w.Id, player)
	if err != nil {
		return nil, err
	}
	freeAt, err := s.leave(ctx, w.Id, player, stake)
	if err != nil {
		return nil, err
	}
	if err := s.store.OpenKVStore(ctx).Delete(behind); err != nil {
		return nil, err
	}
	w.Players--
	return &MsgLeaveWorldResponse{FreeAt: freeAt}, s.save(ctx, key(worldPrefix, w.Id), &w)
}

func (s server) SolveWorld(ctx context.Context, msg *MsgSolveWorld) (*MsgSolveWorldResponse, error) {
	solver, err := address("solver", msg.Solver)
	if err != nil {
		return nil, err
	}
	if err := s.games.MayPlay(ctx); err != nil {
		return nil, err
	}
	return s.solve(ctx, msg, solver)
}

func (s server) SetRules(ctx context.Context, msg *MsgSetRules) (*MsgSetRulesResponse, error) {
	if msg.Authority != s.authority {
		return nil, sdkerrors.ErrUnauthorized.Wrap("only the Assembly decides this, by vote")
	}
	if err := msg.Rules.Validate(); err != nil {
		return nil, err
	}
	return &MsgSetRulesResponse{}, s.save(ctx, rulesKey, &msg.Rules)
}

func (s server) World(ctx context.Context, req *QueryWorldRequest) (*QueryWorldResponse, error) {
	w, err := s.world(ctx, req.Id)
	if err != nil {
		return nil, err
	}
	res := &QueryWorldResponse{World: w}
	if res.Revisions, err = s.revisions(ctx, w.Id); err != nil {
		return nil, err
	}
	res.Board, err = s.test(ctx, w)
	return res, err
}

func (s server) Worlds(ctx context.Context, req *QueryWorldsRequest) (*QueryWorldsResponse, error) {
	from := worldPrefix
	if req.After != "" {
		from = key(worldPrefix, req.After, 0)
	}
	it, err := s.store.OpenKVStore(ctx).Iterator(from, storetypes.PrefixEndBytes(worldPrefix))
	if err != nil {
		return nil, err
	}
	defer it.Close()
	res := &QueryWorldsResponse{}
	for ; it.Valid() && len(res.Worlds) < pageOfWorlds; it.Next() {
		var w World
		if err := w.Unmarshal(it.Value()); err != nil {
			return nil, err
		}
		res.Worlds = append(res.Worlds, w)
	}
	return res, nil
}

func (s server) Stake(ctx context.Context, req *QueryStakeRequest) (*QueryStakeResponse, error) {
	player, err := address("player", req.Player)
	if err != nil {
		return nil, err
	}
	w, err := s.world(ctx, req.Id)
	if err != nil {
		return nil, err
	}
	n, err := s.stake(ctx, w.Id, player)
	if err != nil {
		return nil, err
	}
	return &QueryStakeResponse{Stake: n.String()}, nil
}

func (s server) Rules(ctx context.Context, _ *QueryRulesRequest) (*QueryRulesResponse, error) {
	r, err := s.rules(ctx)
	return &QueryRulesResponse{Rules: r, Hand: handMost}, err
}

func (s server) Planet(ctx context.Context, req *QueryPlanetRequest) (*QueryPlanetResponse, error) {
	p, found, err := s.planetBy(ctx, req.Number)
	if err != nil || !found {
		return &QueryPlanetResponse{}, err
	}
	// All planets together, one after the other: the first is ready at 16,000 and the second at 32,000.
	ready := s.ground.times.ready
	res := &QueryPlanetResponse{Planet: p, ReadyAt: uint64(p.Number) * ready, NextAt: uint64(p.Number+1) * ready, Race: s.ground.race(p)}
	if p.Generation < ready {
		res.Left = ready - p.Generation
	}
	if res.Faults, err = s.faults(ctx); err != nil {
		return nil, err
	}
	for i, f := range res.Faults {
		if res.Faults[i].TopUpBy, err = s.validators.TopUpBy(ctx, f.Operator); err != nil {
			return nil, err
		}
	}
	return res, nil
}

func (s server) PlanetPicture(ctx context.Context, req *QueryPlanetPictureRequest) (*QueryPlanetPictureResponse, error) {
	return s.planetPicture(ctx, req.Number)
}

func (s server) PlanetPiece(ctx context.Context, req *QueryPlanetPieceRequest) (*QueryPlanetPieceResponse, error) {
	at, data, err := s.Keeper.PlanetPiece(ctx, req.Number, req.X, req.Y)
	return &QueryPlanetPieceResponse{Generation: at, Board: data}, err
}

func (s server) Planted(ctx context.Context, req *QueryPlantedRequest) (*QueryPlantedResponse, error) {
	p, _, err := s.planetBy(ctx, req.Number)
	if err != nil {
		return nil, err
	}
	all := numbered(plantedPrefix, p.Number)
	from := all
	if req.After != "" {
		from = append(append(slices.Clone(all), req.After...), 0)
	}
	it, err := s.store.OpenKVStore(ctx).Iterator(from, storetypes.PrefixEndBytes(all))
	if err != nil {
		return nil, err
	}
	defer it.Close()
	res := &QueryPlantedResponse{}
	for ; it.Valid() && len(res.Planted) < pageOfPlanted; it.Next() {
		var w Planted
		if err := w.Unmarshal(it.Value()); err != nil {
			return nil, err
		}
		res.Planted = append(res.Planted, w)
	}
	return res, nil
}
