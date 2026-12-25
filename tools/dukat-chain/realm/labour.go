package realm

import (
	"context"
	"math/bits"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// A player chooses one god of a planet as patron, once in each age of its sea, and gets one small gift. And twelve labours, as those of Heracles,
// each give a title. Neither is a coin or an NFT, and nobody can sell them.

// Patron is a god to choose from.
type Patron struct {
	God  string `json:"god"`
	Gift string `json:"gift"`
}

const (
	athena = 1 + iota
	artemis
	hermes
	demeter
	asclepius
	poseidon
	hephaestus
	pan
)

// Patrons are kept on the chain by their place and one. A new one goes to the end.
var Patrons = [...]Patron{
	athena - 1:     {"Athena", "Your arm rests one tick less after a strike"},
	artemis - 1:    {"Artemis", "Enemies notice you one square later"},
	hermes - 1:     {"Hermes", "You carry six pieces more before you get slower"},
	demeter - 1:    {"Demeter", "A camp takes a quarter less wood and stone"},
	asclepius - 1:  {"Asclepius", "One more heart on every trip"},
	poseidon - 1:   {"Poseidon", "Your ships have one plank more when they leave from here"},
	hephaestus - 1: {"Hephaestus", "Buildings take a tenth less"},
	pan - 1:        {"Pan", "You can lead four animals home at once"},
}

// Labour is a deed that the chain itself has seen.
type Labour struct {
	Name  string `json:"name"`
	Deed  string `json:"deed"`
	Title string `json:"title"`
	// Beast is the place of its monster in Beasts and one, or 0.
	Beast int `json:"beast"`
}

const (
	hindLabour    = 2
	stablesLabour = 4
	maresLabour   = 7
	beltLabour    = 8
	cattleLabour  = 9
	applesLabour  = 10

	// kindsWanted is for the hind, and applesWanted for the garden.
	kindsWanted  = 5
	applesWanted = 500
)

// Labours are kept on the chain by their place, in Player.labours.
var Labours = [...]Labour{
	{"The lion of Nemea", "Beat the lion in its lair and come home", "Wearer of the lion’s skin", 1},
	{"The hydra of Lerna", "Beat the hydra in its lair and come home", "Faster than nine heads", 2},
	{"The hind of Ceryneia", "Lead animals of five kinds home", "Friend of Artemis", 0},
	{"The boar of Erymanthos", "Beat the boar in its lair and come home", "Boar catcher", 3},
	{"The stables of Augeas", "Make a building as big as it gets", "Mover of rivers", 0},
	{"The birds of Stymphalos", "Beat the birds in their lair and come home", "Rattler of bronze", 4},
	{"The bull of Crete", "Beat the bull in its lair and come home", "Bull tamer", 5},
	{"The mares of Diomedes", "Give an animal you won over to somebody else, or conquer a rival’s camp", "Horse tamer", 0},
	{"The belt of Hippolyta", "Free a land where cyclopes live", "Guest of the Amazons", 0},
	{"The cattle of Geryon", "Reach this planet on your own ship", "Crosser of the ocean", 0},
	{"The apples of the Hesperides", "Bring in 500 goods with one harvest", "Gardener of the west", 0},
	{"Cerberus", "Beat Cerberus in his lair and come home", "Back from Hades", 6},
}

// Did says whether a labour is done.
func (p Player) Did(labour int) bool { return p.Labours>>labour&1 == 1 }

func (p *Player) does(ctx context.Context, labour int) {
	if p.Did(labour) {
		return
	}
	p.Labours |= 1 << labour
	sdk.UnwrapSDKContext(ctx).EventManager().EmitEvent(sdk.NewEvent("labour", sdk.NewAttribute("name", Labours[labour].Name)))
}

// slew marks the labours of the monsters that a trip has beaten.
func (p *Player) slew(ctx context.Context, slain uint32) {
	for i, l := range Labours {
		if l.Beast > 0 && slain>>(l.Beast-1)&1 == 1 {
			p.does(ctx, i)
		}
	}
}

// met remembers a kind of animal that the player has led home.
func (p *Player) met(ctx context.Context, species int) {
	if p.Kinds |= 1 << species; bits.OnesCount32(p.Kinds) >= kindsWanted {
		p.does(ctx, hindLabour)
	}
}

// Pays is what a building takes from this player.
func (p Player) Pays(cost Goods) Goods {
	if p.Patron == hephaestus {
		return cost.each(func(n uint64) uint64 { return n - n/10 })
	}
	return cost
}

// Planks is how many a ship has that leaves this planet with the player.
func (p Player) Planks() int {
	if p.Patron == poseidon {
		return Planks + 1
	}
	return Planks
}

func (srv server) Patron(ctx context.Context, msg *MsgPatron) (*MsgPatronResponse, error) {
	who, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	s, err := srv.open(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	p, err := s.player(ctx, who)
	if err != nil {
		return nil, err
	}
	age := s.rules.AgesSince(s.Born, sdk.UnwrapSDKContext(ctx).BlockTime().Unix())
	switch {
	case msg.God < 1 || int(msg.God) > len(Patrons):
		return nil, sdkerrors.ErrInvalidRequest.Wrap("there is no such god to choose")
	case p.Patron == msg.God:
		return nil, sdkerrors.ErrInvalidRequest.Wrapf("%s is your patron already", Patrons[p.Patron-1].God)
	case p.Patron > 0 && p.PatronAge == age:
		return nil, sdkerrors.ErrInvalidRequest.Wrapf("%s is your patron until the next age begins", Patrons[p.Patron-1].God)
	case p.Trips == 0:
		return nil, sdkerrors.ErrInvalidRequest.Wrap("the gods look at you after your first trip on this planet")
	}
	p.Patron, p.PatronAge = msg.God, age
	return &MsgPatronResponse{}, s.savePlayer(ctx, who, &p)
}
