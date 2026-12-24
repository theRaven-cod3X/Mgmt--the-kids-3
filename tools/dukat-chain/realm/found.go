package realm

import (
	"context"
	"encoding/binary"
	"fmt"
	"slices"

	"cosmossdk.io/math"
	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// How a finished game opens its planet (planet.go says what that is).

func named(prefix []byte, id string) []byte { return append(slices.Clone(prefix), id...) }

func (s server) ask(ctx context.Context, world string) (a PlanetAsk, err error) {
	found, err := s.load(ctx, named(askPrefix, world), &a)
	if err == nil && !found {
		err = sdkerrors.ErrNotFound.Wrap("nobody looks for a planet for this game")
	}
	return a, err
}

func (s server) AskPlanet(ctx context.Context, msg *MsgAskPlanet) (*MsgAskPlanetResponse, error) {
	who, err := address("owner", msg.Owner)
	if err != nil {
		return nil, err
	}
	if err := s.games.MayPlay(ctx); err != nil {
		return nil, err
	}
	name, err := PlanetName(msg.Name)
	if err != nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap(err.Error())
	}
	owner, board, err := s.games.Finished(ctx, msg.World, PlanetBoard)
	if err != nil {
		return nil, err
	}
	if owner != msg.Owner {
		return nil, sdkerrors.ErrUnauthorized.Wrap("only the owner of a game opens its planet")
	}
	kv := s.store.OpenKVStore(ctx)
	if asked, err := kv.Has(named(askPrefix, msg.World)); err != nil {
		return nil, err
	} else if asked {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this game waits for its planet already")
	}
	if opened, err := kv.Has(named(openedPrefix, msg.World)); err != nil {
		return nil, err
	} else if opened {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this game has its planet already")
	}
	g, err := s.genesis(ctx)
	if err != nil {
		return nil, err
	}
	a := PlanetAsk{World: msg.World, Owner: msg.Owner, Name: name, Fee: g.PlanetFee, Board: BoardHash(board), Height: sdk.UnwrapSDKContext(ctx).BlockHeight()}
	fee, ok := math.NewIntFromString(a.Fee)
	if !ok {
		return nil, sdkerrors.ErrLogic.Wrap("planet_fee")
	}
	if fee.IsPositive() {
		if err := s.bank.SendCoinsFromAccountToModule(ctx, who, ModuleName, coins(fee)); err != nil {
			return nil, err
		}
	}
	// The first land is an NFT as any other. Its small fee is not given back.
	pip, err := s.on(ctx, 0)
	if err != nil {
		return nil, err
	}
	if err := pip.payFee(ctx, who, 1); err != nil {
		return nil, err
	}
	// The board is kept as it is now, because the game may live on.
	if err := kv.Set(named(keptPrefix, msg.World), board); err != nil {
		return nil, err
	}
	return &MsgAskPlanetResponse{}, s.save(ctx, named(askPrefix, msg.World), &a)
}

// pay sends an ask's fee out, and forgets the ask.
func (s server) pay(ctx context.Context, a PlanetAsk, to sdk.AccAddress) error {
	fee, ok := math.NewIntFromString(a.Fee)
	if !ok {
		return sdkerrors.ErrLogic.Wrap("fee")
	}
	if fee.IsPositive() {
		if err := s.bank.SendCoinsFromModuleToAccount(ctx, ModuleName, to, coins(fee)); err != nil {
			return err
		}
	}
	kv := s.store.OpenKVStore(ctx)
	if err := kv.Delete(named(keptPrefix, a.World)); err != nil {
		return err
	}
	return kv.Delete(named(askPrefix, a.World))
}

// DropPlanet works in a pause too, because it only gives a fee back.
func (s server) DropPlanet(ctx context.Context, msg *MsgDropPlanet) (*MsgDropPlanetResponse, error) {
	who, err := address("owner", msg.Owner)
	if err != nil {
		return nil, err
	}
	a, err := s.ask(ctx, msg.World)
	if err != nil {
		return nil, err
	}
	if a.Owner != msg.Owner {
		return nil, sdkerrors.ErrUnauthorized.Wrap("only whoever asked can take the fee back")
	}
	return &MsgDropPlanetResponse{}, s.pay(ctx, a, who)
}

func (s server) FindPlanet(ctx context.Context, msg *MsgFindPlanet) (*MsgFindPlanetResponse, error) {
	solver, err := address("solver", msg.Solver)
	if err != nil {
		return nil, err
	}
	if err := s.games.MayPlay(ctx); err != nil {
		return nil, err
	}
	a, err := s.ask(ctx, msg.World)
	if err != nil {
		return nil, err
	}
	now := sdk.UnwrapSDKContext(ctx)
	// Taken before the check, so nobody can make the validators work for nothing.
	now.GasMeter().ConsumeGas(planetWork/workPerGas, "look at a planet")
	question := PlanetQuestion{Chain: now.ChainID(), World: a.World, Board: a.Board, Solver: solver.String()}
	seed := question.Seed(msg.Nonce)
	if !Good(seed) {
		return nil, sdkerrors.ErrInvalidRequest.Wrapf("this number gives no planet with %d big continents", Continents)
	}
	kv := s.store.OpenKVStore(ctx)
	board, err := kv.Get(named(keptPrefix, a.World))
	if err != nil {
		return nil, err
	}
	if err := s.pay(ctx, a, solver); err != nil {
		return nil, err
	}

	id := uint32(1)
	if data, err := kv.Get(planetPrefix); err != nil { // how many there are, beside the planets themselves
		return nil, err
	} else if data != nil {
		id = binary.BigEndian.Uint32(data) + 1
	}
	if err := kv.Set(planetPrefix, binary.BigEndian.AppendUint32(nil, id)); err != nil {
		return nil, err
	}
	first, _ := FirstLand(seed)
	at := now.BlockTime().Unix()
	planet := Planet{Id: id, Name: a.Name, Seed: seed, Founder: a.Owner, World: a.World, Solver: solver.String(), Nonce: msg.Nonce,
		Height: now.BlockHeight(), Born: at, First: uint32(first.Land())}
	if err := s.save(ctx, numbered(planetPrefix, id), &planet); err != nil {
		return nil, err
	}
	if err := kv.Set(numbered(boardPrefix, id), board); err != nil {
		return nil, err
	}
	if err := kv.Set(named(openedPrefix, a.World), binary.BigEndian.AppendUint32(nil, id)); err != nil {
		return nil, err
	}
	p, err := s.on(ctx, id)
	if err != nil {
		return nil, err
	}
	founder, err := address("founder", a.Owner)
	if err != nil {
		return nil, err
	}
	if err := p.saveLand(ctx, &LandNFT{Number: planet.First, Owner: a.Owner, FreedBy: a.Owner, Height: planet.Height, X: uint32(first.X), Y: uint32(first.Y),
		Collected: at, PeaceUntil: at + NewPeaceDays*Day}); err != nil {
		return nil, err
	}
	now.EventManager().EmitEvent(sdk.NewEvent("planet_opened", sdk.NewAttribute("planet", fmt.Sprint(id)), sdk.NewAttribute("name", a.Name),
		sdk.NewAttribute("world", a.World), sdk.NewAttribute("founder", a.Owner), sdk.NewAttribute("paid", a.Fee)))
	return &MsgFindPlanetResponse{Planet: id, Paid: a.Fee}, p.savePlayer(ctx, founder, &Player{Freed: 1, Lands: 1})
}

func (s server) Planets(ctx context.Context, req *QueryPlanetsRequest) (*QueryPlanetsResponse, error) {
	res := &QueryPlanetsResponse{}
	if req.From == 0 {
		p, err := s.on(ctx, 0)
		if err != nil {
			return nil, err
		}
		res.Planets = append(res.Planets, p.Planet)
		it, err := s.store.OpenKVStore(ctx).Iterator(askPrefix, storetypes.PrefixEndBytes(askPrefix))
		if err != nil {
			return nil, err
		}
		defer it.Close()
		for ; it.Valid() && len(res.Asks) < pageOf; it.Next() {
			var a PlanetAsk
			if err := a.Unmarshal(it.Value()); err != nil {
				return nil, err
			}
			res.Asks = append(res.Asks, a)
		}
	}
	return res, s.list(ctx, planetPrefix, max(1, req.From), func(data []byte) error {
		var p Planet
		err := p.Unmarshal(data)
		res.Planets = append(res.Planets, p)
		return err
	})
}
