package main

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"cosmossdk.io/math"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// The big world (../../realm, docs/REALM.md). This program runs next to the validator's node and is the live game: it
// moves the enemies and writes the log. The chain believes none of it and plays the log again before it makes an NFT.

// walk is one wallet's trip, from its beginning until the chain has it or another one begins.
type walk struct {
	*realm.Trip
	planet  uint32
	log     realm.Log
	chain   string
	start   uint32
	knows   uint32          // MsgTrip.bridges
	nature  uint32          // MsgTrip.nature
	day     int64           // MsgTrip.day
	friend  uint32          // the animal's ID + 1, or 0
	secret  []byte          // of the sealed place it began at (setout.go), or nothing
	place   *realm.SetDown  // that place, if a hidden way ended there
	lost    map[int]bool    // the player's own lands whose camp is under water
	mine    map[int]bool    // the player's own lands when the trip began
	owned   map[int]bool    // lands that have an owner: nobody can free them again
	animals map[uint32]bool // animals that somebody won over before
	saved   time.Time       // when it was last written down (kept.go)
}

type walks struct {
	mutex   sync.Mutex
	all     map[string]*walk // by address
	sails   map[string]*crossing
	planets map[uint32]planet  // those the page has asked about, by number
	heard   map[string]*echo   // trips of others (echoes.go), by transaction; nil for one that cannot be shown
	seals   map[string]sealed  // the secrets of sealed places, by address (setout.go)
	unseen  map[string]*unseen // the proofs of hidden walks, by address (unseen.go)
	signs   map[string]*signs  // finds near a hidden place, by address (finds.go)
	guests  map[string]bool    // addresses without a key: their trips are not written down
	dir     string             // where trips are written down, or nothing
}

// planet is what the map needs of one.
type planet struct {
	world realm.World
	won   map[uint32]bool // the animals that somebody has
}

func realmMessage(from sdk.AccAddress, in intent) (sdk.Msg, bool, error) {
	switch in.Do {
	case "trip":
		if in.trip == nil {
			return nil, true, errors.New("a trip is walked on the page")
		}
		return in.trip, true, nil
	case "set_out":
		if in.setOut == nil {
			return nil, true, errors.New("chance sets you down from the page")
		}
		return in.setOut, true, nil
	case "walk_hidden", "take_find", "open_store", "show_orders":
		if in.unseen == nil {
			return nil, true, errors.New("this begins on the page of the world")
		}
		return in.unseen, true, nil
	case "drop_proof":
		return &realm.MsgDropProof{Player: from.String(), Planet: in.Planet}, true, nil
	case "harvest":
		return &realm.MsgCollect{Planet: in.Planet, Owner: from.String(), Numbers: in.Lands}, true, nil
	case "build":
		return &realm.MsgBuild{Planet: in.Planet, Owner: from.String(), Number: in.Land, Building: in.Building, Swap: in.Swap}, true, nil
	case "save_city":
		return &realm.MsgSaveCity{Planet: in.Planet, Owner: from.String(), Land: in.Land, Number: in.Number, Log: in.Log}, true, nil
	case "spirit":
		if in.Spirit == nil {
			return nil, true, errors.New("which animal?")
		}
		return &realm.MsgKeepSpirit{Owner: from.String(), Spirit: *in.Spirit}, true, in.Spirit.Check()
	case "banner":
		return &realm.MsgBanner{Planet: in.Planet, Owner: from.String(), Number: in.Land}, true, nil
	case "challenge":
		return &realm.MsgChallenge{Planet: in.Planet, Player: from.String(), Number: in.Land, From: in.Base}, true, nil
	case "drill":
		return &realm.MsgDrill{Planet: in.Planet, Owner: from.String(), Number: in.Land, Hoplites: in.Hoplites, Formation: in.Formation, Orders: in.orders}, true, nil
	case "patron":
		return &realm.MsgPatron{Planet: in.Planet, Player: from.String(), God: in.God}, true, nil
	case "ask_planet":
		name, err := realm.PlanetName(in.Name)
		if err != nil {
			return nil, true, err
		}
		return &realm.MsgAskPlanet{Owner: from.String(), World: in.World, Name: name, Adult: in.Adult}, true, nil
	case "drop_planet":
		return &realm.MsgDropPlanet{Owner: from.String(), World: in.World}, true, nil
	case "find_planet":
		return &realm.MsgFindPlanet{Solver: from.String(), World: in.World, Nonce: in.Nonce}, true, nil
	case "give_land", "give_animal":
		to, err := account(in.To)
		if err != nil {
			return nil, true, err
		}
		if to.Equals(from) {
			return nil, true, errors.New("this is the same wallet")
		}
		if in.Do == "give_land" {
			return &realm.MsgGiveLand{Planet: in.Planet, Owner: from.String(), Number: in.Land, To: to.String()}, true, nil
		}
		return &realm.MsgGiveAnimal{Planet: in.Planet, Owner: from.String(), Id: in.Animal, To: to.String()}, true, nil
	}
	if msg, ok, err := bridgeMessage(from, in); ok {
		return msg, true, err
	}
	if msg, ok, err := atlasMessage(from, in); ok {
		return msg, true, err
	}
	return shipMessage(from, in)
}

// landName is the name the page shows: the land's column and its row.
func landName(number uint32) string {
	return fmt.Sprintf("land %d · %d", number%realm.Lands, number/realm.Lands)
}

// onPlanet says where, unless it is the first planet.
func onPlanet(number uint32) string {
	if number == 0 {
		return ""
	}
	return fmt.Sprintf(" on planet %d", number)
}

type realmLand struct {
	Number uint32 `json:"number"`
	X      uint32 `json:"x"`
	Y      uint32 `json:"y"`
	Mine   bool   `json:"mine"`
	Height int64  `json:"height"`
	Trips  uint64 `json:"trips"`
	Asleep bool   `json:"asleep"` // the sea stands over its camp

	// The defence. Everyone can see it from the hills.
	Hoplites  uint32 `json:"hoplites"` // those the owner drilled
	Helpers   int    `json:"helpers"`  // from neighbours
	Defenders int    `json:"defenders"`
	Formation uint32 `json:"formation"`
	Held      int64  `json:"held,omitempty"`   // for how many seconds a rival still has its harvest
	Prize     bool   `json:"prize,omitempty"`  // that rival is this wallet
	Peace     int64  `json:"peace,omitempty"`  // for how many seconds nobody can attack it
	Banner    int64  `json:"banner,omitempty"` // for how many seconds its red banner flies
	Open      bool   `json:"open,omitempty"`   // it can be challenged now, and its owner can challenge from it
	Stake     uint64 `json:"stake,omitempty"`  // of others, while it is open: how many goods a rival sets aside
	Rival     int64  `json:"rival,omitempty"`  // own: for how many seconds a rival's challenge is still open
	Dare      int64  `json:"dare,omitempty"`   // of others: for how many seconds this wallet's challenge is still open
	Sealed    bool   `json:"sealed,omitempty"` // its owner has sealed another formation
	Orders    uint32 `json:"orders,omitempty"` // own: which one, from 1, if this computer knows
	// Settles is for how many seconds the owner can open that seal, after a challenge of or against this wallet. Opens is
	// that formation, from 1, if this computer can do it.
	Settles int64  `json:"settles,omitempty"`
	Opens   uint32 `json:"opens,omitempty"`

	// Only for an own land.
	Wet       bool           `json:"wet,omitempty"`       // no trip can begin there, although a wall may keep the camp awake
	Buildings []int          `json:"buildings,omitempty"` // the size of each
	Costs     []*realm.Goods `json:"costs,omitempty"`     // of the next size, or nothing when it is as big as it gets
	Swaps     []*realm.Goods `json:"swaps,omitempty"`     // what the wallet pays if whatever it lacks is paid with what the land gives most of
	Daily     *realm.Goods   `json:"daily,omitempty"`
	Waiting   *realm.Goods   `json:"waiting,omitempty"`
	Full      bool           `json:"full,omitempty"`   // no more comes in
	Sleeps    int64          `json:"sleeps,omitempty"` // in how many seconds the sea reaches it, or 0 for never
}

type realmAnimal struct {
	ID       uint32 `json:"id"`
	Species  uint32 `json:"species"`
	Land     uint32 `json:"land"`
	Height   int64  `json:"height"`
	Trips    uint64 `json:"trips"`
	Beaten   uint64 `json:"beaten"`
	Farthest uint32 `json:"farthest"`
}

// realmDoors goes up when a question or an answer in docs/WORLD-DOORS.md changes its meaning. New fields do not count.
const realmDoors = 1

type realmView struct {
	Doors     int             `json:"doors"`
	ChainID   string          `json:"chainId"`
	Height    int64           `json:"height"`
	Planet    uint32          `json:"planet"`
	Name      string          `json:"name"`
	Founded   bool            `json:"founded,omitempty"` // this wallet opened the planet
	First     *uint32         `json:"first,omitempty"`   // the land that came from the Game of Life. The first planet has none
	Away      *uint32         `json:"away,omitempty"`    // the planet on which this wallet's trip waits, when it is another one
	Seed      string          `json:"seed"`
	Tide      int             `json:"tide"`
	Nature    uint32          `json:"nature"` // how often its lands have changed hands
	Age       int             `json:"age"`
	Ages      []string        `json:"ages"`
	NextAge   int64           `json:"nextAge"`        // in seconds, or 0 in the last one
	Beep      *uint32         `json:"beep,omitempty"` // what he did today (../../realm/event.go), on the first planet of a chain where he does
	MintFee   string          `json:"mintFee"`
	LandsEach int             `json:"landsEach"`
	Side      int             `json:"side"`
	Gates     []realm.Gate    `json:"gates"`
	Temples   []string        `json:"temples"`
	Species   []realm.Species `json:"species"`
	Lands     []realmLand     `json:"lands"`
	Animals   []realmAnimal   `json:"animals"` // the wallet's own
	Won       int             `json:"won"`     // by everyone
	Room      int             `json:"room"`
	CampFees  []string        `json:"campFees"`         // what each camp costs that the wallet can still build here, the next one first
	SetOut    *setOutView     `json:"setOut,omitempty"` // the place where chance sets this wallet down. Without a wallet there is none
	Buildings any             `json:"buildings"`
	Goods     realm.Goods     `json:"goods"`
	Holds     int64           `json:"holds,omitempty"` // for how many seconds the player has a challenge open or holds a rival's harvest, and challenges nobody

	Formations   any         `json:"formations"`
	HopliteCost  realm.Goods `json:"hopliteCost"`
	MostHoplites int         `json:"mostHoplites"`
	Watch        int         `json:"watch"` // the hoplites every camp has
	Trips        uint64      `json:"trips"`
	Reached      bool        `json:"reached"` // the player may walk here. Otherwise a ship has to come first
	ShipCost     realm.Goods `json:"shipCost"`

	// The gods to choose from, and the player's, from 1, or 0 (../../realm/labour.go).
	Patrons any    `json:"patrons"`
	Patron  uint32 `json:"patron"`
	Swears  bool   `json:"swears"` // the player may choose a god now
	// The great monsters, and where each has its lair on this planet, in the same order.
	Beasts any        `json:"beasts"`
	Lairs  []lairView `json:"lairs"`
	// The twelve labours, and whether each is done here.
	Labours any    `json:"labours"`
	Did     []bool `json:"did"`

	// The bridges (bridge.go), on a chain that has them. Bridge is the age of the one that can be built now.
	Bridges []bridgeView `json:"bridges,omitempty"`
	Bridge  *uint32      `json:"bridge,omitempty"`
	Roles   []roleView   `json:"roles,omitempty"` // for this wallet, unless it has one
	Votes   bool         `json:"votes"`           // only a member with a vote can help

	Trip *tripView `json:"trip"`
}

type lairView struct {
	realm.Lair
	Land   int  `json:"land"`
	Asleep bool `json:"asleep"` // the sea is there, and the monster is gone
}

// noLand says why nobody can walk on the first planet yet, and who can change that.
func noLand(founder string) error {
	return fmt.Errorf("%s has no land yet. The first six boards that this chain's first validator plays make it: %s", realm.FirstPlanet, founder)
}

// everything the chain keeps about the big world
func (c *chain) realm(ctx context.Context, planet uint32) (now *realm.QueryRealmResponse, lands []realm.LandNFT, animals []realm.AnimalNFT, err error) {
	q := realm.NewQueryClient(c)
	if now, err = q.Realm(ctx, &realm.QueryRealmRequest{Planet: planet}); err != nil {
		if planet > 0 {
			return nil, nil, nil, plain(err)
		}
		return nil, nil, nil, errors.New("this chain has no big world yet. It comes with a newer chain")
	}
	if now.Realm.Seed == "" {
		return nil, nil, nil, noLand(now.Realm.Founder)
	}
	for from := uint32(0); ; {
		res, err := q.Lands(ctx, &realm.QueryLandsRequest{Planet: planet, From: from})
		if err != nil {
			return nil, nil, nil, plain(err)
		}
		if len(res.Lands) == 0 {
			break
		}
		lands = append(lands, res.Lands...)
		from = res.Lands[len(res.Lands)-1].Number + 1
	}
	for from := uint32(0); ; {
		res, err := q.Animals(ctx, &realm.QueryAnimalsRequest{Planet: planet, From: from})
		if err != nil {
			return nil, nil, nil, plain(err)
		}
		if len(res.Animals) == 0 {
			break
		}
		animals = append(animals, res.Animals...)
		from = res.Animals[len(res.Animals)-1].Id + 1
	}
	return now, lands, animals, nil
}

// worldOf is a planet as a trip needs it, with the finished board on its first land or on all of it.
func (c *chain) worldOf(now *realm.QueryRealmResponse) realm.World {
	w := realm.World{Seed: now.Realm.Seed, Tide: int(now.Tide), Holders: now.Planet.Nature.GetHolders()}
	if p := now.Planet; p.Opened() || p.Continent() {
		w.Grown = &realm.Grown{Land: int(p.First), Board: now.Board}
	} else if p.Shared > 0 || p.Whole() {
		w.Herds = &board{c.NodeURI, c.ChainID, p.Shared, p.World}
	}
	return w
}

// beepsDay is what Beep did today, or nil where he does nothing.
func beepsDay(now *realm.QueryRealmResponse) *uint32 {
	if now.Day == 0 {
		return nil
	}
	return &now.Event
}

type planetView struct {
	ID     uint32 `json:"id"`
	Name   string `json:"name"`
	Tide   int    `json:"tide"`
	Nature uint32 `json:"nature"`
	Mine   bool   `json:"mine"`            // this wallet opened it
	World  string `json:"world,omitempty"` // the game it came from
	// A planet has no end. Its parts lie side by side, and each is named by how many parts it lies from the first one.
	Of    uint32 `json:"of"` // the planet it is a part of, or its own number
	East  int32  `json:"east"`
	South int32  `json:"south"`
	Found bool   `json:"found,omitempty"` // this wallet's ship found it
	// Joined planets lie on the one map of all planets (atlas.go). They are shown like parts of Slovjacko, the middle of it.
	Joined bool `json:"joined,omitempty"`
}

func viewOfPlanet(p realm.Planet, who sdk.AccAddress) planetView {
	if p.Joined {
		return planetView{ID: p.Id, Name: planetName(p), Mine: who != nil && p.Founder == who.String(), World: p.World,
			East: p.MapEast, South: p.MapSouth, Found: who != nil && p.Finder == who.String(), Joined: true}
	}
	return planetView{ID: p.Id, Name: planetName(p), Mine: who != nil && p.Founder == who.String() && !p.IsPart(), World: p.World,
		Of: p.Root(), East: p.East, South: p.South, Found: who != nil && p.Finder == who.String()}
}

// planets lists all planets, and those that somebody still looks for.
func (c *chain) planets(ctx context.Context) (all []realm.Planet, asks []realm.PlanetAsk, err error) {
	for from := uint32(0); ; {
		res, err := realm.NewQueryClient(c).Planets(ctx, &realm.QueryPlanetsRequest{From: from})
		if err != nil {
			return nil, nil, plain(err)
		}
		asks = append(asks, res.Asks...)
		if len(res.Planets) == 0 {
			return all, asks, nil
		}
		all = append(all, res.Planets...)
		from = res.Planets[len(res.Planets)-1].Id + 1
	}
}

func planetName(p realm.Planet) string {
	name := p.Name
	if p.AdultName != "" && adultNames.Load() {
		name = p.AdultName
	}
	if p.Root() == 0 {
		name = realm.FirstPlanet
	}
	return name + partName(p.East, p.South)
}

// partName says where a part lies, as in ", 2 east and 1 north", or nothing for the first part.
func partName(east, south int32) string {
	var ways []string
	for _, w := range []struct {
		n          int64
		more, less string
	}{{int64(east), "east", "west"}, {int64(south), "south", "north"}} {
		if w.n > 0 {
			ways = append(ways, fmt.Sprintf("%d %s", w.n, w.more))
		} else if w.n < 0 {
			ways = append(ways, fmt.Sprintf("%d %s", -w.n, w.less))
		}
	}
	if ways == nil {
		return ""
	}
	return ", " + strings.Join(ways, " and ")
}

// planets is the sea of worlds, for the page.
func (all *walks) list(ctx context.Context, c *chain, who sdk.AccAddress) (any, error) {
	found, _, err := c.planets(ctx)
	if err != nil {
		return nil, err
	}
	now, err := realm.NewQueryClient(c).Realm(ctx, &realm.QueryRealmRequest{})
	if err != nil {
		return nil, plain(err)
	}
	if now.Realm.Seed == "" {
		return nil, noLand(now.Realm.Founder)
	}
	status, err := c.Client.Status(ctx)
	if err != nil {
		return nil, err
	}
	s, err := c.sight(ctx, who)
	if err != nil && now.Planet.Joined { // a chain from before the map has no travellers
		return nil, err
	}
	out := []planetView{}
	all.mutex.Lock()
	defer all.mutex.Unlock()
	for _, p := range found {
		if !s.sees(p) {
			continue
		}
		tide := now.Realm.TideOf(p.Born, status.SyncInfo.LatestBlockTime.Unix())
		one := viewOfPlanet(p, who)
		one.Tide, one.Nature = tide, p.Nature.GetNumber()
		out = append(out, one)
		if kept := all.planets[p.Id].world; kept.Seed != p.Seed || kept.Holders != p.Nature.GetHolders() {
			all.planets[p.Id] = planet{world: realm.World{Seed: p.Seed, Tide: tide, Holders: p.Nature.GetHolders()}} // enough for its picture
		}
	}
	return object{"planets": out, "endless": now.Endless}, nil
}

// realmNow is all that the desktop app shows of the big world. The game itself is on the page.
type realmNow struct {
	Age     string  `json:"age"`
	NextAge int64   `json:"nextAge"`        // in seconds, or 0 in the last one
	Beep    *uint32 `json:"beep,omitempty"` // realmView.Beep
	// Waits is the wallet whose first six boards make the land. Until then there is no age, and nobody can walk there.
	Waits string `json:"waits,omitempty"`
}

// realmNow is nothing on a chain without the big world.
func (c *chain) realmNow(ctx context.Context) *realmNow {
	now, err := realm.NewQueryClient(c).Realm(ctx, &realm.QueryRealmRequest{})
	if err != nil {
		return nil
	}
	if now.Realm.Seed == "" {
		if now.Realm.Founder == "" {
			return nil
		}
		return &realmNow{Waits: now.Realm.Founder}
	}
	status, err := c.Client.Status(ctx)
	if err != nil {
		return nil
	}
	return &realmNow{Age: realm.AgeNames[realm.World{Tide: int(now.Tide)}.Age()], NextAge: nextAge(now, status.SyncInfo.LatestBlockTime), Beep: beepsDay(now)}
}

// nextAge is how many seconds the sea still takes, or 0 in the last age.
func nextAge(now *realm.QueryRealmResponse, block time.Time) int64 {
	w := realm.World{Tide: int(now.Tide)}
	if w.Tide >= realm.LastTide {
		return 0
	}
	return max(1, now.Realm.Born+int64((w.Age()+1)*realm.TidesEach)*int64(now.Realm.TideSeconds)-block.Unix())
}

func (all *walks) look(ctx context.Context, c *chain, number uint32, who sdk.AccAddress) (*realmView, error) {
	now, lands, animals, err := c.realm(ctx, number)
	if err != nil {
		return nil, err
	}
	status, err := c.Client.Status(ctx)
	if err != nil {
		return nil, err
	}
	g, w := now.Realm, c.worldOf(now)
	v := &realmView{Doors: realmDoors, ChainID: c.ChainID, Height: status.SyncInfo.LatestBlockHeight, Seed: g.Seed, Tide: w.Tide, Nature: now.Planet.Nature.GetNumber(), Age: w.Age(), Ages: realm.AgeNames[:],
		MintFee: inWhole(g.MintFee), LandsEach: realm.LandsEach, Side: realm.Side, Gates: realm.Gates(g.Seed), Temples: realm.Temples[:], Species: realm.AllSpecies,
		NextAge: nextAge(now, status.SyncInfo.LatestBlockTime), Beep: beepsDay(now), Lands: []realmLand{}, Animals: []realmAnimal{}, Won: len(animals), Room: realm.LandsEach, Buildings: realm.Buildings,
		Formations: realm.Formations, HopliteCost: realm.HopliteCost, MostHoplites: realm.MostHoplites, Watch: realm.Watch,
		Planet: number, Name: planetName(now.Planet), Founded: viewOfPlanet(now.Planet, who).Mine, Reached: number == 0, ShipCost: realm.ShipCost,
		Patrons: realm.Patrons, Beasts: realm.Beasts, Lairs: []lairView{}, Labours: realm.Labours, Did: make([]bool, len(realm.Labours))}
	for _, l := range realm.Lairs(g.Seed) {
		v.Lairs = append(v.Lairs, lairView{l, l.Land(), !realm.Dry(w.Look(l.X, l.Y, 1, 1).Tiles[0])})
	}
	if now.Planet.World != "" {
		v.First = &now.Planet.First
	}
	me := who.String()
	var player realm.Player
	out := &realm.QueryPlayerResponse{}
	if who != nil {
		p, err := realm.NewQueryClient(c).Player(ctx, &realm.QueryPlayerRequest{Planet: number, Address: me})
		if err != nil {
			return nil, plain(err)
		}
		player, out = p.Player, p
	}
	if v.CampFees, err = campFees(g.MintFee, player); err != nil {
		return nil, err
	}
	for _, l := range lands {
		at := status.SyncInfo.LatestBlockTime.Unix()
		one := realmLand{Number: l.Number, X: l.X, Y: l.Y, Mine: who != nil && l.Owner == me, Height: l.Height, Trips: l.Trips, Asleep: w.Asleep(l)}
		// An own land is shown as a rival would find it, and any other as this wallet would.
		attacker := me
		if one.Mine {
			attacker = ""
		}
		d := l.Defence(helpers(w, lands, l.Number, attacker))
		one.Hoplites, one.Helpers, one.Defenders, one.Formation = d.Hoplites, int(d.Helpers), d.Count(), d.Formation
		one.Peace = max(0, l.PeaceUntil-at)
		if l.Held(at) {
			one.Held, one.Prize = l.HeldUntil-at, who != nil && l.Conqueror == me
		}
		one.Banner, one.Open = max(0, l.BannerUntil-at), l.Open(at) && !one.Asleep
		if c := l.Challenge; c != nil && at < c.Until {
			if one.Mine {
				one.Rival = c.Until - at
			} else if c.Player == me {
				one.Dare = c.Until - at
				one.Hoplites, one.Helpers, one.Defenders, one.Formation = c.Raid.Hoplites, int(c.Raid.Helpers), c.Raid.Count(), c.Raid.Formation
			}
		}
		one.Sealed = len(l.Orders) > 0
		if c := l.Challenge; c != nil && c.Waits(at) && (one.Mine || c.Player == me) {
			one.Settles = c.OrdersUntil - at
		}
		if one.Open && !one.Mine {
			daily, _ := w.Harvest(l, at)
			one.Stake = daily.Week()
		}
		if one.Mine {
			one.own(w, g, l, player, at)
		} else if one.Prize {
			daily, waiting := w.Harvest(l, at)
			one.Daily, one.Waiting = &daily, &waiting
		}
		v.Lands = append(v.Lands, one)
	}
	for _, a := range animals {
		if who != nil && a.Owner == me {
			v.Animals = append(v.Animals, realmAnimal{a.Id, a.Species, a.Id / realm.AnimalsPerLand, a.Height, a.Trips, a.Beaten, a.Farthest})
		}
	}
	if err := v.bridgesOf(ctx, c, now, lands, player, who, status.SyncInfo.LatestBlockTime.Unix()); err != nil {
		return nil, err
	}
	var helpers []helperView
	if out != nil && out.SettingOut != nil && out.SettingOut.Hidden && !out.SettingOut.Used {
		if helpers, err = c.helpers(ctx); err != nil {
			return nil, err
		}
	}
	all.mutex.Lock()
	defer all.mutex.Unlock()
	won := map[uint32]bool{}
	for _, a := range animals {
		won[a.Id] = true
	}
	all.planets[number] = planet{w, won}
	if who == nil {
		return v, nil
	}
	v.Room, v.Trips, v.Goods, v.Patron = player.Room(), player.Trips, player.Goods, player.Patron
	all.showOrders(v.Lands, lands, me, c.ChainID)
	v.SetOut = all.settingOut(w, c.ChainID, me, number, out, status.SyncInfo.LatestBlockTime)
	if u := v.SetOut.Unseen; u != nil {
		u.Helpers = helpers
	}
	v.Swears = player.Trips > 0 && (player.Patron == 0 || player.PatronAge != g.AgesSince(g.Born, status.SyncInfo.LatestBlockTime.Unix()))
	for i := range v.Did {
		v.Did[i] = player.Did(i)
	}
	v.Reached = player.Reached(number) || now.Planet.Shared == 1
	v.Holds = max(0, player.HoldsUntil-status.SyncInfo.LatestBlockTime.Unix())
	if t := all.trip(me); t != nil {
		if t.chain == c.ChainID && t.planet != number {
			v.Away = &t.planet
		} else if t.chain != c.ChainID || t.Number != player.Trips+1 { // the chain has it, or it was another chain's
			delete(all.all, me)
			all.forget("trips", me)
		} else {
			v.Trip = t.view()
		}
	}
	return v, nil
}

// own fills in what only the owner of a land needs.
func (v *realmLand) own(w realm.World, g realm.GenesisState, l realm.LandNFT, p realm.Player, now int64) {
	v.Wet = !realm.Dry(w.Look(int(l.X), int(l.Y), 1, 1).Tiles[0])
	for i := range realm.Buildings {
		v.Buildings = append(v.Buildings, l.Built(i))
		var next *realm.Goods
		if cost, err := w.Cost(l, i); err == nil {
			cost = p.Pays(cost)
			next = &cost
		}
		v.Costs = append(v.Costs, next)
	}
	daily, waiting := w.Harvest(l, now)
	waiting = waiting.Plus(l.Won(now))
	for _, cost := range v.Costs {
		if cost != nil {
			pays := p.Goods.Plus(waiting).Swap(*cost, daily)
			cost = &pays
		}
		v.Swaps = append(v.Swaps, cost)
	}
	v.Daily, v.Waiting, v.Full = &daily, &waiting, now-l.Collected >= realm.StoreDays*realm.Day
	for tide := w.Tide + 1; tide <= realm.LastTide && !v.Asleep; tide++ {
		if (realm.World{Seed: w.Seed, Tide: tide}).Asleep(l) {
			v.Sleeps = max(1, g.Born+int64(tide)*int64(g.TideSeconds)-now)
			break
		}
	}
}

// helpers is how many neighbours would send a hoplite against an attacker, as the chain counts them.
func helpers(w realm.World, lands []realm.LandNFT, number uint32, attacker string) (n int) {
	beside := realm.Around(number)
	for _, l := range lands {
		if slices.Contains(beside, l.Number) && w.Helps(l, attacker) {
			n++
		}
	}
	return n
}

// ---------- The map ----------

func (all *walks) shown(r *http.Request) (planet, error) {
	number, err := planetIn(r)
	if err != nil {
		return planet{}, err
	}
	all.mutex.Lock()
	defer all.mutex.Unlock()
	p, ok := all.planets[number]
	if !ok {
		return p, errors.New("look at the world first")
	}
	return p, nil
}

// planetIn is the planet a question is about. None means the first one.
func planetIn(r *http.Request) (uint32, error) {
	text := r.URL.Query().Get("planet")
	if text == "" {
		return 0, nil
	}
	n, err := strconv.ParseUint(text, 10, 32)
	if err != nil {
		return 0, errors.New("planet is a whole number")
	}
	return uint32(n), nil
}

// ground is a piece of the map: 256 by 256 squares, each "step" wide.
func (all *walks) ground(r *http.Request) (any, error) {
	p, err := all.shown(r)
	if err != nil {
		return nil, err
	}
	w := p.world
	n := [4]int{}
	for i, name := range []string{"x", "y", "step", "tide"} {
		if n[i], err = strconv.Atoi(r.URL.Query().Get(name)); err != nil {
			return nil, fmt.Errorf("%s is a whole number", name)
		}
	}
	x, y, step := n[0], n[1], n[2]
	wide := realm.LandSide * step
	if step < 1 || step > realm.Side/realm.LandSide || step&(step-1) != 0 || x < 0 || y < 0 || x%wide != 0 || y%wide != 0 || x >= realm.Side || y >= realm.Side {
		return nil, errors.New("there is no such piece of the map")
	}
	w.Tide = max(0, min(n[3], realm.LastTide)) // a trip keeps the sea it began with, and the page can show later ages
	g := w.Look(x, y, realm.LandSide, step)
	return object{"tiles": g.Tiles, "heights": g.Heights}, nil
}

type habitatView struct {
	Kind    realm.Kind `json:"kind"`
	X       int        `json:"x"`
	Y       int        `json:"y"`
	Species int        `json:"species"`
	Cells   [][2]int   `json:"cells"`
	Taken   bool       `json:"taken"` // an animal that somebody has
}

// land tells who lives on one land.
func (all *walks) land(r *http.Request) (any, error) {
	p, err := all.shown(r)
	if err != nil {
		return nil, err
	}
	w := p.world
	number, err := strconv.Atoi(r.URL.Query().Get("number"))
	if err != nil || number < 0 || number >= realm.Lands*realm.Lands {
		return nil, errors.New("there is no such land")
	}
	if tide, err := strconv.Atoi(r.URL.Query().Get("tide")); err == nil {
		w.Tide = max(0, min(tide, realm.LastTide))
	}
	l := w.MakeLand(number%realm.Lands, number/realm.Lands)
	living := []habitatView{}
	for i, h := range l.Habitats {
		if !h.Drowned {
			living = append(living, habitatView{h.Kind, h.X, h.Y, h.Species, h.Cells, h.Kind == realm.Animal && p.won[realm.AnimalID(l, i)]})
		}
	}
	return object{"habitats": living, "ownable": l.Ownable(), "daily": realm.Daily(l.Tiles), "level": realm.Level(w.Seed, l.X, l.Y)}, nil
}

// ---------- A trip ----------

// guest is an address without a key, for somebody who tries a walk before they have a wallet. Nobody can sign for it, so
// nothing of that walk ever reaches the chain.
func (all *walks) guest() string {
	who := make(sdk.AccAddress, 20)
	_, _ = rand.Read(who) // it never fails
	all.mutex.Lock()
	defer all.mutex.Unlock()
	all.guests[who.String()] = true
	return who.String()
}

func (all *walks) begin(r *http.Request, c *chain) (any, error) {
	var ask struct {
		Planet  uint32 `json:"planet"`
		Address string `json:"address"`
		Start   uint32 `json:"start"`
		Friend  uint32 `json:"friend"` // the animal's ID + 1, or 0
		Attack  uint32 `json:"attack"` // the number of a rival's land + 1, or 0
		Sealed  bool   `json:"sealed"` // where chance set the wallet down, and then "start" is not read
		Guest   bool   `json:"guest"`  // the address came from guest, perhaps before this program started again
	}
	if err := json.NewDecoder(r.Body).Decode(&ask); err != nil {
		return nil, errors.New("this request cannot be read")
	}
	who, err := account(ask.Address)
	if err != nil {
		return nil, err
	}
	now, lands, animals, err := c.realm(r.Context(), ask.Planet)
	if err != nil {
		return nil, err
	}
	p, err := realm.NewQueryClient(c).Player(r.Context(), &realm.QueryPlayerRequest{Planet: ask.Planet, Address: who.String()})
	if err != nil {
		return nil, plain(err)
	}
	if !p.Player.Reached(ask.Planet) && now.Planet.Shared != 1 {
		return nil, errors.New("this planet lies across the ocean. Sail there first")
	}
	t := &walk{planet: ask.Planet, chain: c.ChainID, start: ask.Start, friend: ask.Friend, nature: now.Planet.Nature.GetNumber(), day: now.Day, owned: map[int]bool{}, animals: map[uint32]bool{}}
	s := realm.Start{World: c.worldOf(now), Player: who.String(), Number: p.Player.Trips + 1, Friend: -1, Room: p.Player.Room(), Patron: int(p.Player.Patron), Event: now.Event}
	if bridges, err := c.bridges(r.Context(), ask.Planet); err == nil { // an older chain has none
		s.Bridges, t.knows = finished(bridges, everyAge)
	}
	t.mine = map[int]bool{}
	s.Owns = func(land int) bool { return t.mine[land] }
	t.lost = map[int]bool{}
	s.Lost = func(land int) bool { return t.lost[land] }
	found := false
	if ask.Sealed {
		all.mutex.Lock()
		_, secret, at, err := all.place(s.World, c.ChainID, s.Player, ask.Planet, p)
		all.mutex.Unlock()
		if err != nil {
			return nil, err
		}
		if p.SettingOut.Hidden {
			if p.SettingOut.Walks == 0 {
				return nil, errors.New("take a first hidden walk before you begin your trip")
			}
			t.place = &at
		}
		t.secret, t.start = secret, uint32(at.Land())
		s.X, s.Y, s.Raft, found = int(at.X), int(at.Y), at.Raft, true
	}
	for _, g := range realm.Gates(s.Seed) {
		if !ask.Sealed && g.Land() == int(ask.Start) {
			s.X, s.Y, found = g.X, g.Y, true
		}
	}
	for _, l := range lands {
		if l.Owner != s.Player {
			t.owned[int(l.Number)] = true
			continue
		}
		t.mine[int(l.Number)] = true
		t.lost[int(l.Number)] = s.Drowned(l)
		if !ask.Sealed && l.Number == ask.Start {
			found = true
			s.From(l)
		}
	}
	if !found {
		return nil, errors.New("a trip begins at a temple or at your own camp")
	}
	for _, a := range animals {
		t.animals[a.Id] = true
		if a.Id+1 == ask.Friend && a.Owner == s.Player {
			s.Friend = int(a.Species)
		}
	}
	if ask.Friend > 0 && s.Friend < 0 {
		return nil, errors.New("only your own animal comes along")
	}
	if ask.Attack > 0 {
		status, err := c.Client.Status(r.Context())
		if err != nil {
			return nil, err
		}
		at := status.SyncInfo.LatestBlockTime.Unix()
		i := slices.IndexFunc(lands, func(l realm.LandNFT) bool { return l.Number+1 == ask.Attack && l.Owner != s.Player })
		switch {
		case i < 0:
			return nil, errors.New("only a land of somebody else can be attacked")
		case s.Asleep(lands[i]):
			return nil, errors.New("this camp sleeps under water")
		}
		c := lands[i].Challenged(s.Player, at)
		if c == nil {
			return nil, errors.New("challenge the owner of this land first")
		}
		if c.Waits(at) {
			return nil, fmt.Errorf("the owner can still open a sealed formation. Set out in %d minutes", (c.OrdersUntil-at+59)/60)
		}
		s.Raid = &c.Raid
	}
	if t.Trip, err = realm.Begin(s, nil, nil); err != nil {
		return nil, err
	}
	all.mutex.Lock()
	defer all.mutex.Unlock()
	if ask.Guest {
		all.guests[s.Player] = true
	}
	all.all[s.Player] = t
	all.save(t)
	return t.view(), nil
}

// of finds the trip a request is about. The caller holds the lock.
func (all *walks) of(address string) (*walk, error) {
	if t := all.trip(address); t != nil {
		return t, nil
	}
	return nil, errors.New("no trip is under way")
}

// do plays a few ticks. An act that is not possible is told in the answer, and time stands still for it.
func (all *walks) do(r *http.Request) (any, error) {
	var ask struct {
		Address string   `json:"address"`
		Act     byte     `json:"act"`
		Times   int      `json:"times"`
		Added   [][2]int `json:"added"` // befriend: the squares put back
	}
	if err := json.NewDecoder(r.Body).Decode(&ask); err != nil {
		return nil, errors.New("this request cannot be read")
	}
	all.mutex.Lock()
	defer all.mutex.Unlock()
	t, err := all.of(ask.Address)
	if err != nil {
		return nil, err
	}
	whole := false
	defer func() {
		if !whole { // a land's board could not be read (atlas.go). The trip goes on from where it was written down
			delete(all.all, ask.Address)
		}
	}()
	var said []string
	why := ""
	for range max(1, min(ask.Times, 10)) {
		if t.Over {
			break
		}
		if err := t.act(ask.Act, ask.Added); err != nil {
			why = err.Error()
			break
		}
		said = append(said, t.Said...)
	}
	whole = true
	all.save(t)
	v := t.view()
	v.Said, v.Why = said, why
	return v, nil
}

func (t *walk) act(act byte, added [][2]int) error {
	switch act {
	case realm.Camp:
		if err := t.taken(); err != nil {
			return err
		}
	case realm.Befriend:
		if l, i, ok := t.Nearest(); ok && t.animals[realm.AnimalID(l, i)] {
			return errors.New("this animal was won over before")
		}
	}
	if err := t.Do(act, added); err != nil {
		return err
	}
	t.log.Add(act, added)
	return nil
}

func (t *walk) taken() error {
	if land, _, _, _ := t.Under(); t.owned[land] {
		return errors.New("this land has an owner already")
	}
	return t.Claim()
}

type enemyView struct {
	Kind   realm.Kind `json:"kind"`
	X      int        `json:"x"`
	Y      int        `json:"y"`
	Hearts int        `json:"hearts"`
	Awake  bool       `json:"awake"`
	Raised int        `json:"raised"`
	Level  int        `json:"level"` // of the land it comes from
	Beast  int        `json:"beast"` // a monster's place among the beasts
	Reach  int        `json:"reach"` // how many squares away its blow still hits
}

type findView struct {
	Land    int `json:"land"`
	Species int `json:"species"`
	X       int `json:"x"`
	Y       int `json:"y"`
}

type tripView struct {
	Number    uint64         `json:"number"`
	Start     uint32         `json:"start"` // the land it began on
	Tide      int            `json:"tide"`
	Bridges   uint32         `json:"bridges"` // it knows the finished ones of the ages before this number
	Tick      int            `json:"tick"`
	MaxTicks  int            `json:"maxTicks"`
	X         int            `json:"x"`
	Y         int            `json:"y"`
	Hearts    int            `json:"hearts"`
	Most      int            `json:"most"`
	Wood      int            `json:"wood"`
	Stone     int            `json:"stone"`
	Beaten    int            `json:"beaten"`
	Friend    int            `json:"friend"` // the species that came along, or -1
	Enemies   []enemyView    `json:"enemies"`
	Finds     []findView     `json:"finds"`
	Camps     []realm.CampAt `json:"camps"`
	Afloat    bool           `json:"afloat"` // on the raft
	Sealed    bool           `json:"sealed"` // it began where chance set the player down
	New       int            `json:"new"`    // NFTs the chain would make, unless somebody was quicker
	Raid      *realm.Raid    `json:"raid"`   // the rival's camp it attacks
	Seize     string         `json:"seize"`  // why that camp cannot be conquered now, or nothing
	Conquered bool           `json:"conquered"`
	Slain     []int          `json:"slain"` // the places of the monsters beaten on this trip
	Land      int            `json:"land"`
	Level     int            `json:"level"`
	Guards    int            `json:"guards"`
	Safe      bool           `json:"safe"`
	Camp      string         `json:"camp"`  // why no camp can be built here, or nothing
	Near      *findView      `json:"near"`  // the animal that is close enough
	Taken     bool           `json:"taken"` // it is somebody's already
	Over      bool           `json:"over"`
	Fell      bool           `json:"fell"`
	Said      []string       `json:"said"`
	Why       string         `json:"why"`
}

// seen is how far around the player the page learns of enemies: a little more than its widest walking view.
const seen = 260

func (t *walk) view() *tripView {
	v := &tripView{Number: t.Number, Start: t.start, Tide: t.Tide, Bridges: t.knows, Tick: t.Tick, MaxTicks: realm.MaxTicks, X: t.X, Y: t.Y, Hearts: t.Hearts, Most: t.Most(), Wood: t.Wood, Stone: t.Stone,
		Beaten: t.Beaten, Friend: t.Friend, Enemies: []enemyView{}, Finds: []findView{}, Camps: append([]realm.CampAt{}, t.Camps...), Safe: t.Safe(), Over: t.Over, Fell: t.Fell, Afloat: t.Afloat, Sealed: t.secret != nil, New: len(t.Finds)}
	for _, e := range t.Enemies() {
		if max(e.X-t.X, t.X-e.X, e.Y-t.Y, t.Y-e.Y) <= seen {
			v.Enemies = append(v.Enemies, enemyView{e.Kind, e.X, e.Y, e.Hearts, e.Awake, e.Raised, e.Kin(t.Seed), e.Which, e.Reach()})
		}
	}
	v.Slain = []int{}
	for i := range realm.Beasts {
		if t.Slain>>i&1 == 1 {
			v.Slain = append(v.Slain, i)
		}
	}
	for _, f := range t.Finds {
		x, y := t.Place(f)
		v.Finds = append(v.Finds, findView{f.Land, f.Species, x, y})
	}
	for _, c := range t.Camps {
		if !c.Own {
			v.New++
		}
	}
	v.Land, v.Level, v.Guards, _ = t.Under()
	if v.Raid, v.Conquered = t.Raid, t.Conquered; v.Raid != nil {
		if err := t.Seize(); err != nil {
			v.Seize = err.Error()
		}
	}
	if err := t.taken(); err != nil {
		v.Camp = err.Error()
	}
	if l, i, ok := t.Nearest(); ok {
		h := l.Habitats[i]
		v.Near = &findView{l.Y*realm.Lands + l.X, h.Species, l.X*realm.LandSide + h.X, l.Y*realm.LandSide + h.Y}
		v.Taken = t.animals[realm.AnimalID(l, i)]
	}
	return v
}

func (all *walks) puzzle(r *http.Request) (any, error) {
	all.mutex.Lock()
	defer all.mutex.Unlock()
	t, err := all.of(r.URL.Query().Get("address"))
	if err != nil {
		return nil, err
	}
	l, i, ok := t.Nearest()
	if !ok {
		return nil, errors.New("no animal is close enough")
	}
	p := realm.PuzzleOf(t.Seed, l, i)
	return object{"species": l.Habitats[i].Species, "side": realm.PuzzleSide, "cells": p.Cells, "missing": p.Missing, "target": p.Target, "steps": realm.PuzzleFor}, nil
}

// gained says whether a trip has something to hand in.
func (t *walk) gained() bool { return len(t.Finds)+len(t.Camps) > 0 || t.Conquered || t.Slain > 0 }

// idle is an error while a trip or a voyage of this wallet waits, because a new patron would change what the chain
// makes of it.
func (all *walks) idle(address, chain string, planet uint32) error {
	all.mutex.Lock()
	defer all.mutex.Unlock()
	if t := all.trip(address); t != nil && t.chain == chain && t.planet == planet && (!t.Over || t.gained()) {
		return errors.New("you have a trip on this planet. Go home and hand it in first")
	}
	if v := all.crossing(address); v != nil && v.chain == chain && v.from == planet && (v.Arrived || !v.Over) {
		return errors.New("your ship is under way. Finish that voyage first")
	}
	return nil
}

// message is what the chain gets of a trip that has ended well.
func (all *walks) message(address, chain string) (*realm.MsgTrip, error) {
	all.mutex.Lock()
	defer all.mutex.Unlock()
	t, err := all.of(address)
	switch {
	case err != nil:
		return nil, err
	case t.chain != chain:
		return nil, errors.New("this trip was on another chain")
	case !t.Over:
		return nil, errors.New("this trip is still under way. Go home first")
	}
	return &realm.MsgTrip{Planet: t.planet, Player: t.Player, Number: t.Number, Start: t.start, Friend: t.friend, Tide: uint32(t.Tide), Nature: t.nature, Day: t.day, Log: slices.Clone(t.log), Raid: t.Raid, Bridges: t.knows, Secret: t.secret, Place: t.place}, nil
}

// campFees is the price of each camp that a wallet can still build on a planet.
func campFees(mint string, p realm.Player) ([]string, error) {
	each, ok := math.NewIntFromString(mint)
	if !ok {
		return nil, errors.New("the chain's fee cannot be read")
	}
	all := []string{}
	for range p.Room() {
		all = append(all, inWhole(each.MulRaw(int64(p.CampFee())).String()))
		p.Freed++
	}
	return all, nil
}
