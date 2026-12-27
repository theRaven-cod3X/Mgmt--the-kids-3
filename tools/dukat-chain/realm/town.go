package realm

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"fmt"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"

	"cosmossdk.io/math"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/city"
)

// The city on a land (docs/CITY-ON-CHAIN.md). Its owner plays it in the browser and hands the moves in, up to CityDays at a
// time. The chain plays them again by the rules in ./city, and keeps what comes out. Nothing a player claims is believed.

const (
	// CityFee is what one save costs, in micro-dukáty: a groš. Whatever is built, made bigger or taken away ends a save, so
	// each of these costs a groš too. It is shared like the fee of an NFT.
	CityFee = 10_000
	// CityDays is how many days of the city one save can hold at most.
	CityDays = 10
	// cityWorkPerGas keeps a block with full cities as short as one with full trips: a city's unit of work takes a tenth as
	// long as the others here.
	cityWorkPerGas = 2
	// plot is how many squares of the world one plot of a city is wide. A city takes up about a whole land.
	plot = 3
)

var cityPrefix = []byte{0x15} // by the planet and the land

// Town is the ground of the city around a land's camp (city/land.go). It follows from the world alone.
func (w World) Town(x, y int) *city.Ground {
	x0, y0 := x-city.Side/2*plot, y-city.Side/2*plot
	g, sea := w.Look(x0, y0, city.Side, plot), w.Sea()
	ores := chanceOf(w.Seed, "ores")
	var p city.Plots
	for at, tile := range g.Tiles {
		p.Height[at] = int(g.Heights[at]) - sea
		p.Kind[at] = [...]byte{Deep: city.Water, Sea: city.Water, Sand: city.Beach, Grass: city.Grass, Forest: city.Woods, Swamp: city.Soil, Rock: city.Rock, Snow: city.Rock}[tile]
	}
	p.Pick = ores.at(x, y)
	for at := range p.Ores {
		p.Ores[at] = ores.at(x0+at%(city.Side/4)*4*plot, y0+at/(city.Side/4)*4*plot)%3 == 0
	}
	return city.Settle(&p)
}

// Open is the city as it stands, on its ground. Lands around a camp never change hands (nature.go), so whoever holds them now
// held them when the city began.
func (c City) Open(p Planet) (*city.City, error) {
	ground := World{Seed: p.Seed, Tide: int(c.Tide), Holders: p.Nature.GetHolders()}.Town(int(c.X), int(c.Y))
	if len(c.Data) == 0 {
		return city.Fresh(ground, c.Seed), nil
	}
	return city.Read(c.Data, ground)
}

// city is the one on a land, or how one would begin there now.
func (s *site) city(ctx context.Context, l LandNFT) (c City, err error) {
	found, err := s.load(ctx, s.key(cityPrefix, l.Number), &c)
	if err != nil || found {
		return c, err
	}
	begin := chanceOf(s.Seed, "city").at(int(l.Number), int(s.Id))
	return City{Planet: s.Id, Land: l.Number, X: l.X, Y: l.Y, Tide: uint32(s.world(ctx).Tide), Seed: uint32(begin)}, nil
}

func (srv server) SaveCity(ctx context.Context, msg *MsgSaveCity) (*MsgSaveCityResponse, error) {
	who, err := address("owner", msg.Owner)
	if err != nil {
		return nil, err
	}
	s, err := srv.open(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	l, found, err := s.land(ctx, msg.Land)
	if err != nil {
		return nil, err
	}
	if !found || l.Owner != msg.Owner {
		return nil, sdkerrors.ErrUnauthorized.Wrap("only a land's owner builds a city on it")
	}
	one, err := s.city(ctx, l)
	if err != nil {
		return nil, err
	}
	if msg.Number != one.Saves {
		return nil, sdkerrors.ErrInvalidRequest.Wrapf("this city was saved %d times already, so these moves come from an older one", one.Saves)
	}
	if one.Saves == 0 && s.world(ctx).Asleep(l) {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this camp sleeps under water. Build a new one higher up first")
	}
	now := sdk.UnwrapSDKContext(ctx)
	now.GasMeter().ConsumeGas(3*harvestWork/workPerGas, "look at a city's ground")
	c, err := one.Open(s.Planet)
	if err != nil {
		return nil, err
	}
	// Charged before the work, so nobody can make the validators work for nothing.
	before := c.Minutes
	built, err := city.Builds(msg.Log)
	if err != nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap(err.Error())
	}
	if err := c.Play(msg.Log, CityDays*city.Day, func(work uint64) { now.GasMeter().ConsumeGas(work/cityWorkPerGas, "replay a city") }); err != nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap(err.Error())
	}
	if c.Minutes == before && !built {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("nothing has happened in this city since it was saved")
	}
	if err := s.bank.SendCoinsFromAccountToModule(ctx, who, ModuleName, coins(math.NewInt(CityFee))); err != nil {
		return nil, err
	}
	if err := s.share(ctx, math.NewInt(CityFee)); err != nil {
		return nil, err
	}
	// Trouble, visitors and luck come from a new number after some days, which nobody knew while they played, and the owner's
	// animal comes along with it. The moves have no part in it, so nobody can look for the ones that would bring a better
	// number. It waits for its turn, so that the page need not wait for the block.
	line := fmt.Sprintf("pip-city/1\n%s\n%d\n%d\n%d\n%x\n%x", now.ChainID(), one.Planet, one.Land, one.Saves, now.HeaderHash(), now.BlockHeader().AppHash)
	sum := sha256.Sum256([]byte(line))
	mine, err := srv.spirit(ctx, who)
	if err != nil {
		return nil, err
	}
	c.Draw(binary.BigEndian.Uint32(sum[:]), city.Animal(mine.Animal), mine.Own)
	if one.Saves == 0 {
		one.Founded = now.BlockTime().Unix()
	}
	one.Saves++
	one.Saved, one.Data = now.BlockTime().Unix(), c.Bytes()
	now.EventManager().EmitEvent(sdk.NewEvent("city_saved", sdk.NewAttribute("owner", msg.Owner), sdk.NewAttribute("planet", fmt.Sprint(one.Planet)),
		sdk.NewAttribute("land", fmt.Sprint(one.Land)), sdk.NewAttribute("day", fmt.Sprint(c.Minutes/city.Day+1))))
	return &MsgSaveCityResponse{Minutes: uint64(c.Minutes)}, s.save(ctx, s.key(cityPrefix, one.Land), &one)
}

func (srv server) City(ctx context.Context, req *QueryCityRequest) (*QueryCityResponse, error) {
	s, err := srv.on(ctx, req.Planet)
	if err != nil {
		return nil, err
	}
	l, found, err := s.land(ctx, req.Land)
	if err != nil {
		return nil, err
	}
	if !found {
		return nil, sdkerrors.ErrNotFound.Wrap("nobody owns this land yet")
	}
	c, err := s.city(ctx, l)
	return &QueryCityResponse{City: c}, err
}
