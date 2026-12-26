package realm

import (
	"context"
	"encoding/binary"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// The first planet of every chain is Slovjacko. It lies in the middle of the map, and a new player begins there.
//
// The chain's first validator makes it: the land of the first six boards they play here becomes the planet, like that of
// any other world becomes a continent (arrive.go). Until then nobody can walk there, and the worlds of others wait for their
// places around it. The next practice chain begins with the same land (Carry), so it is made once. A chain can also begin
// with ready land. Then its genesis has a seed.

// FirstPlanet is the name of planet 0.
const FirstPlanet = "Slovjacko"

var (
	lookedKey = []byte{0x19} // how many arrivals were looked at for the founder's

	errNoLand = sdkerrors.ErrInvalidRequest.Wrap(FirstPlanet + " has no land yet. It is made from the first six boards that this chain's first validator plays")
)

func (g GenesisState) planet() Planet {
	return Planet{Name: FirstPlanet, Seed: g.Seed, Born: g.Born, Joined: true, Founder: g.Founder, World: g.World, Height: g.Height, First: g.First}
}

// makeFirst gives the first planet its land, once its founder has played. Others wait until then.
func (k Keeper) makeFirst(ctx context.Context) (waits bool, err error) {
	g, err := k.genesis(ctx)
	if err != nil || g.Seed != "" {
		return false, err
	}
	kv, number := k.store.OpenKVStore(ctx), uint32(1)
	if data, err := kv.Get(lookedKey); err != nil {
		return true, err
	} else if data != nil {
		number = binary.BigEndian.Uint32(data) + 1
	}
	a, found, err := k.games.Arrival(ctx, number)
	if err != nil || !found {
		return true, err
	}
	if err := kv.Set(lookedKey, binary.BigEndian.AppendUint32(nil, number)); err != nil {
		return true, err
	}
	founder, err := address("founder", g.Founder)
	if err != nil {
		return true, err
	}
	if owner, err := address("owner", a.Owner); err != nil || !owner.Equals(founder) {
		return true, err
	}
	p, board, first, dry, err := k.landOf(ctx, a)
	if err != nil {
		return true, err
	}
	g.Seed, g.Born, g.World, g.Height, g.First = p.Seed, p.Born, p.World, p.Height, p.First
	if err := k.save(ctx, genesisKey, &g); err != nil {
		return true, err
	}
	return true, k.moveIn(ctx, g.planet(), a, board, first, dry)
}

// Made is what the next chain needs to begin with the same first planet.
type Made struct {
	Seed    string `json:"seed"`
	Founder string `json:"founder"`
}

// Carry is the first planet if its founder made it, or nil.
func (k Keeper) Carry(ctx context.Context) (*Made, error) {
	if known, err := k.store.OpenKVStore(ctx).Has(genesisKey); err != nil || !known {
		return nil, err // a chain from before the planets
	}
	g, err := k.genesis(ctx)
	if err != nil || g.Founder == "" || g.Seed == "" {
		return nil, err
	}
	return &Made{Seed: g.Seed, Founder: g.Founder}, nil
}

// Begin is how a chain starts whose founder makes the first planet, or made it on the chain before.
func (g *GenesisState) Begin(founder sdk.AccAddress, made *Made) {
	g.Seed, g.Founder = "", founder.String()
	if made != nil {
		g.Seed, g.Founder = made.Seed, made.Founder
	}
}

// call gives a planet its owner's name. One for adults stands beside a ready name, which everybody else sees.
func (p *Planet) call(name string, adult bool) {
	if p.Name = name; adult {
		p.Name, p.AdultName = ReadyName(p.World), name
	}
}
