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
	if joined, err := kv.Has(named(joinedPrefix, msg.World)); err != nil {
		return nil, err
	} else if joined {
		return nil, errOnMap
	}
	g, err := s.genesis(ctx)
	if err != nil {
		return nil, err
	}
	a := PlanetAsk{World: msg.World, Owner: msg.Owner, Name: name, Adult: msg.Adult, Fee: g.PlanetFee, Board: BoardHash(board), Height: sdk.UnwrapSDKContext(ctx).BlockHeight()}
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

// settle lets an ask's fee go somewhere, and forgets the ask.
func (s server) settle(ctx context.Context, a PlanetAsk, pay func(fee math.Int) error) error {
	fee, ok := math.NewIntFromString(a.Fee)
	if !ok {
		return sdkerrors.ErrLogic.Wrap("fee")
	}
	if fee.IsPositive() {
		if err := pay(fee); err != nil {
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
	return &MsgDropPlanetResponse{}, s.settle(ctx, a, func(fee math.Int) error {
		return s.bank.SendCoinsFromModuleToAccount(ctx, ModuleName, who, coins(fee))
	})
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
	if a.Owner != msg.Solver {
		return nil, sdkerrors.ErrUnauthorized.Wrap("only the owner of a game opens its planet")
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
	if err := s.settle(ctx, a, func(fee math.Int) error { return s.share(ctx, fee) }); err != nil {
		return nil, err
	}

	id, err := s.upNext(ctx, planetPrefix)
	if err != nil {
		return nil, err
	}
	first, _ := FirstLand(seed)
	at := now.BlockTime().Unix()
	planet := Planet{Id: id, Seed: seed, Founder: a.Owner, World: a.World, Solver: solver.String(), Nonce: msg.Nonce,
		Height: now.BlockHeight(), Born: at, First: uint32(first.Land())}
	planet.call(a.Name, a.Adult)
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
	now.EventManager().EmitEvent(sdk.NewEvent("planet_opened", sdk.NewAttribute("planet", fmt.Sprint(id)), sdk.NewAttribute("name", planet.Name),
		sdk.NewAttribute("world", a.World), sdk.NewAttribute("founder", a.Owner)))
	return &MsgFindPlanetResponse{Planet: id}, p.savePlayer(ctx, founder, &Player{Freed: 1, Lands: 1, Landed: true})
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
		if err == nil {
			p.Nature, err = s.nature(ctx, p.Id)
		}
		res.Planets = append(res.Planets, p)
		return err
	})
}
