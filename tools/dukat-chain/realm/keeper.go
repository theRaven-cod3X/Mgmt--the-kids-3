package realm

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"fmt"
	"slices"
	"unicode/utf8"

	"cosmossdk.io/core/store"
	"cosmossdk.io/math"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	bankkeeper "github.com/cosmos/cosmos-sdk/x/bank/keeper"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/envelope"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

const (
	// ModuleName is also the account through which the fees pass. Nobody has a key to it.
	ModuleName = "realm"
	StoreKey   = ModuleName
	// workPerGas is the price of a replay, as in ../mining.
	workPerGas = 100
	pageOf     = 200
	// mostCollected is how many harvests one message brings in: own ones and conquered ones.
	mostCollected = 16
	// AnimalsPerLand leaves room for the place of an animal in its ID.
	AnimalsPerLand = 256
)

var (
	genesisKey   = []byte{0x01}
	landPrefix   = []byte{0x02}
	animalPrefix = []byte{0x03}
	playerPrefix = []byte{0x04}
	planetPrefix = []byte{0x05} // by number, from 1
	boardPrefix  = []byte{0x06} // the finished board on a planet, by its number
	askPrefix    = []byte{0x07} // by the game's ID
	openedPrefix = []byte{0x08} // the planet a game has opened, by the game's ID
	keptPrefix   = []byte{0x09} // the finished board of an ask, by the game's ID
	partPrefix   = []byte{0x0b} // the number of a planet's part, by the planet and the place
	shipPrefix   = []byte{0x0a} // by number, from 1
	bridgePrefix = []byte{0x0c} // by the planet and the age
)

func numbered(prefix []byte, n uint32) []byte {
	return binary.BigEndian.AppendUint32(slices.Clone(prefix), n)
}

// Games are the finished games of Life that can open a planet (../mining).
type Games interface {
	// Finished is a world's owner and the middle of its board, so many squares wide. A smaller one is an error.
	Finished(ctx context.Context, id string, side int) (owner string, board []byte, err error)
	// Shape is the land that a world's lantern game made (shape.go), or nothing.
	Shape(ctx context.Context, id string) (string, error)
	// Arrival is a world from a lantern game by its number from 1, in the order they came to the chain.
	Arrival(ctx context.Context, number uint32) (mining.Arrival, bool, error)
	// Held is a world of whose planet a part changed hands in a round on its wide board, and that part, or no world.
	Held(ctx context.Context) (world string, part mining.Held, err error)
	// MayPlay is an error while the game's writes are paused.
	MayPlay(ctx context.Context) error
	// SharedBoard is the hash of a board that all validators have grown, by its number from 1, once it is ready. SharedPiece is one
	// land of it.
	SharedBoard(ctx context.Context, number uint32) (hash string, ready bool, err error)
	SharedPiece(ctx context.Context, number uint32, x, y int) ([]byte, error)
	// WholeBoard is a world's owner and the hash of its board, once that is as wide as a planet. WholePiece is one land of it.
	WholeBoard(ctx context.Context, id string) (owner, hash string, err error)
	WholePiece(ctx context.Context, id string, x, y int) ([]byte, error)
}

type Keeper struct {
	store store.KVStoreService
	bank  bankkeeper.Keeper
	games Games
	// votes says whether somebody is a member of the Assembly with a vote. It lets each person in once.
	votes func(ctx context.Context, who sdk.AccAddress) (bool, error)
	maps  Agreements // unseen.go
	beeps Beeps      // event.go
	help  Provers    // helper.go
}

func NewKeeper(kv store.KVStoreService, bank bankkeeper.Keeper, games Games, votes func(context.Context, sdk.AccAddress) (bool, error)) Keeper {
	return Keeper{store: kv, bank: bank, games: games, votes: votes}
}

func DefaultGenesis() GenesisState {
	return GenesisState{
		Seed:        "Pip",
		MintFee:     "10000",   // 0.01 dukát, the Charter's fee for an NFT
		TideSeconds: 561_600,   // six and a half days, so an age lasts 91 days
		PlanetFee:   "1000000", // one dukát
	}
}

func (g GenesisState) Validate() error {
	if g.Founder != "" {
		if _, err := address("founder", g.Founder); err != nil {
			return err
		}
	}
	proper, _, _ := shapeIn(g.Seed)
	if n := utf8.RuneCountInString(proper); (n < 1 && g.Founder == "") || n > 100 || !utf8.ValidString(g.Seed) {
		return sdkerrors.ErrInvalidRequest.Wrap("a seed has 1 to 100 letters")
	}
	if n, ok := math.NewIntFromString(g.MintFee); !ok || n.IsNegative() || n.GT(math.NewInt(10_000_000)) { // the Charter's most
		return sdkerrors.ErrInvalidRequest.Wrap("mint_fee is a whole number of micro-dukáty, at most 10 dukáty")
	}
	if n, ok := math.NewIntFromString(g.PlanetFee); !ok || n.IsNegative() || n.GT(math.NewInt(1_000_000_000)) {
		return sdkerrors.ErrInvalidRequest.Wrap("planet_fee is a whole number of micro-dukáty, at most 1,000 dukáty")
	}
	if g.TideSeconds < 60 || g.TideSeconds > 10*365*86_400 {
		return sdkerrors.ErrInvalidRequest.Wrap("tide_seconds is between a minute and ten years")
	}
	if g.Born < 0 {
		return sdkerrors.ErrInvalidRequest.Wrap("born is a time after 1970")
	}
	return nil
}

// tide is how far the sea has risen by now.
func (g GenesisState) tide(ctx context.Context) int {
	return g.TideOf(g.Born, sdk.UnwrapSDKContext(ctx).BlockTime().Unix())
}

// TideOf is how high the sea stands now on a planet that began at "born".
func (g GenesisState) TideOf(born, now int64) int {
	return int(min(uint64(max(0, now-born))/g.TideSeconds, uint64(LastTide)))
}

// AgesSince is how many ages have passed on a planet that began at "born". They go on when the sea stands still.
func (g GenesisState) AgesSince(born, now int64) uint32 {
	return uint32(uint64(max(0, now-born)) / g.TideSeconds / TidesEach)
}

type record interface {
	Marshal() ([]byte, error)
	Unmarshal([]byte) error
}

func (k Keeper) load(ctx context.Context, at []byte, into record) (bool, error) {
	data, err := k.store.OpenKVStore(ctx).Get(at)
	if err != nil || data == nil {
		return false, err
	}
	return true, into.Unmarshal(data)
}

func (k Keeper) save(ctx context.Context, at []byte, from record) error {
	data, err := from.Marshal()
	if err != nil {
		return err
	}
	return k.store.OpenKVStore(ctx).Set(at, data)
}

func (k Keeper) genesis(ctx context.Context) (g GenesisState, err error) {
	_, err = k.load(ctx, genesisKey, &g)
	return g, err
}

// site is one planet: what the chain keeps about it, under its number.
type site struct {
	Keeper
	Planet
	// rules are those of all planets, with the seed and the beginning of this one.
	rules GenesisState
}

func (k Keeper) on(ctx context.Context, planet uint32) (*site, error) {
	g, err := k.genesis(ctx)
	if err != nil {
		return nil, err
	}
	p := &site{k, g.planet(), g}
	nature, err := k.nature(ctx, planet)
	if err != nil {
		return nil, err
	}
	if p.Nature = nature; planet == 0 {
		return p, nil
	}
	p.Planet = Planet{} // reading adds to what is there
	found, err := k.load(ctx, numbered(planetPrefix, planet), &p.Planet)
	if err != nil {
		return nil, err
	}
	if !found {
		return nil, sdkerrors.ErrNotFound.Wrap("there is no such planet")
	}
	p.rules.Seed, p.rules.Born, p.Nature = p.Seed, p.Born, nature
	return p, nil
}

func (p *site) key(prefix []byte, n uint32) []byte { return numbered(numbered(prefix, p.Id), n) }

func (p *site) land(ctx context.Context, number uint32) (l LandNFT, found bool, err error) {
	found, err = p.load(ctx, p.key(landPrefix, number), &l)
	return l, found, err
}

func (p *site) saveLand(ctx context.Context, l *LandNFT) error {
	return p.save(ctx, p.key(landPrefix, l.Number), l)
}

func (p *site) animal(ctx context.Context, id uint32) (a AnimalNFT, found bool, err error) {
	found, err = p.load(ctx, p.key(animalPrefix, id), &a)
	return a, found, err
}

func (p *site) saveAnimal(ctx context.Context, a *AnimalNFT) error {
	return p.save(ctx, p.key(animalPrefix, a.Id), a)
}

func (p *site) player(ctx context.Context, who sdk.AccAddress) (one Player, err error) {
	_, err = p.load(ctx, append(numbered(playerPrefix, p.Id), who...), &one)
	return one, err
}

func (p *site) savePlayer(ctx context.Context, who sdk.AccAddress, one *Player) error {
	return p.save(ctx, append(numbered(playerPrefix, p.Id), who...), one)
}

// world is the planet as it is now, without the finished board on its first land.
func (p *site) world(ctx context.Context) World {
	return World{Seed: p.Seed, Tide: p.rules.tide(ctx), Holders: p.Nature.GetHolders()}
}

// grown is that board, or nothing where no game of 256 by 256 squares opened the planet.
func (p *site) grown(ctx context.Context) (*Grown, error) {
	if !p.Opened() && !p.Continent() {
		return nil, nil
	}
	board, err := p.store.OpenKVStore(ctx).Get(numbered(boardPrefix, p.Id))
	return &Grown{int(p.First), board}, err
}

// Room is how many more lands a player may free.
func (p Player) Room() int { return max(0, LandsEach-int(max(p.Freed, p.Lands))) }

func coins(n math.Int) sdk.Coins { return sdk.NewCoins(sdk.NewCoin(dukat.Denom, n)) }

// CampFee is how many of the Charter's fees for an NFT a wallet's next camp on a planet costs: 20, 40, 80 and 160.
func (p Player) CampFee() int { return firstCamp << min(p.Freed, LandsEach) }

const firstCamp = 20

// payFee takes the Charter's fee so many times, for new NFTs. Half is burned, and half goes to Pip's purse, which nobody can empty
// (../envelope). Nobody else gets a part, so no place on a planet earns its owner coins.
func (p *site) payFee(ctx context.Context, who sdk.AccAddress, times int) error {
	each, ok := math.NewIntFromString(p.rules.MintFee)
	if !ok {
		return sdkerrors.ErrLogic.Wrap("mint_fee")
	}
	fee := each.MulRaw(int64(times))
	if !fee.IsPositive() {
		return nil
	}
	if err := p.bank.SendCoinsFromAccountToModule(ctx, who, ModuleName, coins(fee)); err != nil {
		return err
	}
	return p.share(ctx, fee)
}

// share burns half of a fee that has come in, and puts half into the purse.
func (k Keeper) share(ctx context.Context, fee math.Int) error {
	purse := fee.QuoRaw(2)
	if err := k.bank.BurnCoins(ctx, ModuleName, coins(fee.Sub(purse))); err != nil {
		return err
	}
	if !purse.IsPositive() {
		return nil
	}
	return k.bank.SendCoinsFromModuleToModule(ctx, ModuleName, envelope.PurseName, coins(purse))
}

// trip plays a trip again and keeps what it brought home.
func (k *site) trip(ctx context.Context, msg *MsgTrip, who sdk.AccAddress) (*MsgTripResponse, error) {
	player, err := k.player(ctx, who)
	if err != nil {
		return nil, err
	}
	if !player.Reached(k.Id) && k.Shared != 1 {
		return nil, sdkerrors.ErrUnauthorized.Wrap("this planet lies across the ocean. Sail there first")
	}
	grown, err := k.grown(ctx)
	if err != nil {
		return nil, err
	}
	if msg.Number != player.Trips+1 {
		return nil, sdkerrors.ErrInvalidRequest.Wrapf("this player's next trip is number %d", player.Trips+1)
	}
	// A trip may begin just before the sea rises and be handed in after.
	if tide := k.rules.tide(ctx); int(msg.Tide) != tide && int(msg.Tide)+1 != tide {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("the sea has risen since this trip began")
	}
	holders, ok := k.Nature.at(msg.Nature)
	if !ok {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("the lands have changed hands since this trip began")
	}
	s := Start{World: World{Seed: k.Seed, Tide: int(msg.Tide), Holders: holders, Grown: grown}, Player: who.String(), Number: msg.Number, Friend: -1, Room: player.Room(), Patron: int(player.Patron)}
	if k.Shared > 0 || k.Whole() {
		s.Herds = herds{ctx, k.games, k.Planet}
	}
	if s.Bridges, err = k.bridgesBefore(ctx, msg.Bridges); err != nil {
		return nil, err
	}
	if s.Event, err = k.event(ctx, msg.Day); err != nil {
		return nil, err
	}
	s.Owns = func(number int) bool {
		l, found, err := k.land(ctx, uint32(number))
		if err != nil {
			panic(err) // the store is broken, and the transaction ends here
		}
		return found && l.Owner == s.Player
	}
	s.Lost = func(number int) bool {
		l, _, err := k.land(ctx, uint32(number))
		if err != nil {
			panic(err)
		}
		return s.Drowned(l)
	}

	// The place it began.
	from := slices.IndexFunc(Gates(k.Seed), func(gate Gate) bool { return landAt(gate.X, gate.Y) == int(msg.Start) })
	var home LandNFT
	var out SettingOut
	var began *SetDown
	if len(msg.Secret) > 0 {
		from = -1
		if out, began, err = k.unseal(ctx, who, msg, s.World); err != nil {
			return nil, err
		}
		s.X, s.Y, s.Raft = int(began.X), int(began.Y), began.Raft
	} else if from >= 0 {
		s.X, s.Y = Gates(k.Seed)[from].X, Gates(k.Seed)[from].Y
	} else {
		l, found, err := k.land(ctx, msg.Start)
		if err != nil {
			return nil, err
		}
		if !found || l.Owner != s.Player {
			return nil, sdkerrors.ErrUnauthorized.Wrap("a trip begins at a gate or at an own camp")
		}
		home = l
		s.From(l)
	}
	var attacked LandNFT
	if msg.Raid != nil {
		if attacked, err = k.attack(ctx, msg.Raid.Land, s.Player); err != nil {
			return nil, err
		}
		raid := *msg.Raid
		s.Raid = &raid
	}
	// The animal that came along.
	var friend AnimalNFT
	if msg.Friend > 0 {
		a, found, err := k.animal(ctx, msg.Friend-1)
		if err != nil {
			return nil, err
		}
		if !found || a.Owner != s.Player {
			return nil, sdkerrors.ErrUnauthorized.Wrap("only an own animal comes along")
		}
		friend, s.Friend = a, int(a.Species)
	}

	now := sdk.UnwrapSDKContext(ctx)
	// Charged before the work, so nobody can make the validators work for nothing.
	t, err := Replay(s, msg.Log, func(work uint64) { now.GasMeter().ConsumeGas(work/workPerGas, "replay a trip") })
	if err != nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap(err.Error())
	}

	res, fees := &MsgTripResponse{Began: began, Event: s.Event}, 0
	for _, f := range t.Finds {
		id := uint32(f.Land*AnimalsPerLand + f.Habitat)
		if _, taken, err := k.animal(ctx, id); err != nil {
			return nil, err
		} else if taken {
			res.Late++
			continue
		}
		a := AnimalNFT{Id: id, Species: uint32(f.Species), Owner: s.Player, FoundBy: s.Player, Height: now.BlockHeight()}
		if err := k.saveAnimal(ctx, &a); err != nil {
			return nil, err
		}
		res.Animals = append(res.Animals, id)
		fees++
		player.met(ctx, f.Species)
	}
	for _, c := range t.Camps {
		l, taken, err := k.land(ctx, uint32(c.Land))
		if err != nil {
			return nil, err
		}
		if c.Own { // the sea took the camp, and it is built again. The NFT stays as it is
			if s.Asleep(l) { // it wakes, and nothing grew while it slept
				l.Collected = now.BlockTime().Unix()
			}
			l.X, l.Y = uint32(c.X), uint32(c.Y)
			if err := k.saveLand(ctx, &l); err != nil {
				return nil, err
			}
			res.Moved = append(res.Moved, l.Number)
			continue
		}
		if taken {
			res.Late++
			continue
		}
		l = LandNFT{Number: uint32(c.Land), Owner: s.Player, FreedBy: s.Player, Height: now.BlockHeight(), X: uint32(c.X), Y: uint32(c.Y), Collected: now.BlockTime().Unix(),
			PeaceUntil: now.BlockTime().Unix() + NewPeaceDays*Day}
		if err := k.saveLand(ctx, &l); err != nil {
			return nil, err
		}
		res.Lands = append(res.Lands, l.Number)
		if Level(k.Seed, c.Land%Lands, c.Land/Lands) == 3 {
			player.does(ctx, beltLabour)
		}
		fees += player.CampFee()
		player.Freed++
		player.Lands++
	}
	if t.Conquered {
		at := now.BlockTime().Unix()
		c := attacked.Challenged(s.Player, at)
		if c != nil && c.Waits(at) {
			return nil, sdkerrors.ErrInvalidRequest.Wrap("the owner can still open a sealed formation. Attack when that is settled")
		}
		if c == nil || c.Raid != *s.Raid {
			res.Late++ // the hour is over, or it was another defence
		} else {
			// Won or not, the stake comes back. What waited there stays the owner's.
			player.Goods = player.Goods.Plus(c.Stake)
			if w := k.world(ctx); w.Asleep(attacked) { // the sea has come over the camp since
				attacked.Challenge = nil
				res.Late++
			} else {
				now.GasMeter().ConsumeGas(harvestWork/workPerGas, "work out a harvest")
				_, waiting := w.Harvest(attacked, at)
				if err := k.stock(ctx, attacked.Owner, waiting); err != nil {
					return nil, err
				}
				player.does(ctx, maresLabour)
				attacked.fall(s.Player, at)
				res.Conquered, player.HoldsUntil = true, attacked.HeldUntil
			}
			if err := k.saveLand(ctx, &attacked); err != nil {
				return nil, err
			}
		}
	}
	if err := k.payFee(ctx, who, fees); err != nil {
		return nil, err
	}
	if began != nil {
		out.Used = true
		if err := k.save(ctx, k.settingOut(who), &out); err != nil {
			return nil, err
		}
	} else if from < 0 {
		if home, _, err = k.land(ctx, home.Number); err != nil { // its camp may have moved
			return nil, err
		}
		home.Trips++
		if err := k.saveLand(ctx, &home); err != nil {
			return nil, err
		}
	}
	if msg.Friend > 0 {
		friend.Trips++
		friend.Beaten += uint64(t.Beaten)
		friend.Farthest = max(friend.Farthest, uint32(t.Farthest))
		if err := k.saveAnimal(ctx, &friend); err != nil {
			return nil, err
		}
	}
	player.slew(ctx, t.Slain)
	player.Trips++
	now.EventManager().EmitEvent(sdk.NewEvent("trip", sdk.NewAttribute("player", s.Player), sdk.NewAttribute("number", fmt.Sprint(msg.Number)),
		sdk.NewAttribute("lands", fmt.Sprint(len(res.Lands))), sdk.NewAttribute("animals", fmt.Sprint(len(res.Animals)))))
	return res, k.savePlayer(ctx, who, &player)
}

// attack looks up a land that is to be attacked.
func (k *site) attack(ctx context.Context, number uint32, attacker string) (l LandNFT, err error) {
	l, found, err := k.land(ctx, number)
	if err == nil && (!found || l.Owner == attacker) {
		err = sdkerrors.ErrInvalidRequest.Wrap("only a land of somebody else can be attacked")
	}
	return l, err
}

// ---------- The doors ----------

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

// open is a planet, for whatever stops while the game is paused.
func (s server) open(ctx context.Context, planet uint32) (*site, error) {
	if err := s.games.MayPlay(ctx); err != nil {
		return nil, err
	}
	p, err := s.on(ctx, planet)
	if err == nil && p.Seed == "" {
		return nil, errNoLand
	}
	return p, err
}

func (s server) Trip(ctx context.Context, msg *MsgTrip) (*MsgTripResponse, error) {
	who, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	p, err := s.open(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	return p.trip(ctx, msg, who)
}

// newOwner checks an address that is to get an NFT.
func (s server) newOwner(text string) (string, error) {
	to, err := address("to", text)
	if err != nil {
		return "", err
	}
	if s.bank.BlockedAddr(to) {
		return "", sdkerrors.ErrUnauthorized.Wrap("nobody could ever move it from there")
	}
	return to.String(), nil
}

// count changes how many lands a wallet owns. More than LandsEach it never gets, however they come.
func (s *site) count(ctx context.Context, owner string, change int) error {
	who, err := address("owner", owner)
	if err != nil {
		return err
	}
	p, err := s.player(ctx, who)
	if err != nil {
		return err
	}
	if change > 0 && p.Lands >= LandsEach {
		return sdkerrors.ErrInvalidRequest.Wrapf("they have %d lands already, the most for one wallet", LandsEach)
	}
	p.Lands = uint32(int(p.Lands) + change)
	return s.savePlayer(ctx, who, &p)
}

func (srv server) GiveLand(ctx context.Context, msg *MsgGiveLand) (*MsgGiveLandResponse, error) {
	s, err := srv.on(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	l, found, err := s.land(ctx, msg.Number)
	if err != nil {
		return nil, err
	}
	if !found || l.Owner != msg.Owner {
		return nil, sdkerrors.ErrUnauthorized.Wrap("only a land's owner gives it away")
	}
	if l.Owner, err = srv.newOwner(msg.To); err != nil {
		return nil, err
	}
	if l.Owner == msg.Owner {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this land is theirs already")
	}
	if c := l.Challenge; c != nil && sdk.UnwrapSDKContext(ctx).BlockTime().Unix() < c.Until {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("a rival has challenged this land. Wait until the hour is over")
	}
	l.BannerUntil, l.Orders = 0, nil // the new owner decides anew
	if err := s.count(ctx, msg.Owner, -1); err != nil {
		return nil, err
	}
	if err := s.count(ctx, l.Owner, 1); err != nil {
		return nil, err
	}
	return &MsgGiveLandResponse{}, s.saveLand(ctx, &l)
}

func (srv server) GiveAnimal(ctx context.Context, msg *MsgGiveAnimal) (*MsgGiveAnimalResponse, error) {
	s, err := srv.on(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	a, found, err := s.animal(ctx, msg.Id)
	if err != nil {
		return nil, err
	}
	if !found || a.Owner != msg.Owner {
		return nil, sdkerrors.ErrUnauthorized.Wrap("only an animal's owner gives it away")
	}
	if a.Owner, err = srv.newOwner(msg.To); err != nil {
		return nil, err
	}
	if a.FoundBy == msg.Owner && a.Owner != msg.Owner {
		who, err := address("owner", msg.Owner)
		if err != nil {
			return nil, err
		}
		p, err := s.player(ctx, who)
		if err != nil {
			return nil, err
		}
		p.does(ctx, maresLabour)
		if err := s.savePlayer(ctx, who, &p); err != nil {
			return nil, err
		}
	}
	return &MsgGiveAnimalResponse{}, s.saveAnimal(ctx, &a)
}

func (s server) Realm(ctx context.Context, req *QueryRealmRequest) (*QueryRealmResponse, error) {
	p, err := s.on(ctx, req.Planet)
	if err != nil {
		return nil, err
	}
	res := &QueryRealmResponse{Realm: p.rules, Tide: uint32(p.rules.tide(ctx)), Planet: p.Planet, Endless: true}
	if p.Id == 0 {
		res.Day = today(ctx)
		if res.Event, err = p.event(ctx, res.Day); err != nil {
			return nil, err
		}
	}
	grown, err := p.grown(ctx)
	if grown != nil {
		res.Board = grown.Board
	}
	return res, err
}

// list reads up to pageOf records from a number on.
func (k Keeper) list(ctx context.Context, prefix []byte, from uint32, each func([]byte) error) error {
	it, err := k.store.OpenKVStore(ctx).Iterator(numbered(prefix, from), storetypes.PrefixEndBytes(prefix))
	if err != nil {
		return err
	}
	defer it.Close()
	for n := 0; it.Valid() && n < pageOf; n++ {
		if err := each(it.Value()); err != nil {
			return err
		}
		it.Next()
	}
	return nil
}

func (s server) Lands(ctx context.Context, req *QueryLandsRequest) (*QueryLandsResponse, error) {
	res := &QueryLandsResponse{}
	return res, s.list(ctx, numbered(landPrefix, req.Planet), req.From, func(data []byte) error {
		var l LandNFT
		err := l.Unmarshal(data)
		res.Lands = append(res.Lands, l)
		return err
	})
}

func (s server) Animals(ctx context.Context, req *QueryAnimalsRequest) (*QueryAnimalsResponse, error) {
	res := &QueryAnimalsResponse{}
	return res, s.list(ctx, numbered(animalPrefix, req.Planet), req.From, func(data []byte) error {
		var a AnimalNFT
		err := a.Unmarshal(data)
		res.Animals = append(res.Animals, a)
		return err
	})
}

func (s server) Player(ctx context.Context, req *QueryPlayerRequest) (*QueryPlayerResponse, error) {
	who, err := address("address", req.Address)
	if err != nil {
		return nil, err
	}
	p, err := s.on(ctx, req.Planet)
	if err != nil {
		return nil, err
	}
	res, out := &QueryPlayerResponse{}, SettingOut{}
	if res.Player, err = p.player(ctx, who); err != nil {
		return nil, err
	}
	if found, err := p.load(ctx, p.settingOut(who), &out); err != nil {
		return nil, err
	} else if found {
		res.SettingOut = &out
	}
	wish, found, err := p.wish(ctx, who)
	if err != nil {
		return nil, err
	}
	if found {
		res.Wish = &wish
	}
	if res.SecretStore, err = p.secretStore(ctx, who); err != nil {
		return nil, err
	}
	res.Maps, err = p.groundMaps(ctx)
	return res, err
}

// stock puts goods into somebody's store.
func (s *site) stock(ctx context.Context, owner string, goods Goods) error {
	who, err := address("owner", owner)
	if err != nil {
		return err
	}
	p, err := s.player(ctx, who)
	if err != nil {
		return err
	}
	p.Goods = p.Goods.Plus(goods)
	return s.savePlayer(ctx, who, &p)
}

// harvest works out what waits on an own land, with the stake of a rival who failed there, and marks it as collected. The caller keeps the land and the goods.
func (s *site) harvest(ctx context.Context, owner string, number uint32) (l LandNFT, w World, waiting Goods, err error) {
	l, found, err := s.land(ctx, number)
	if err != nil {
		return l, w, waiting, err
	}
	now := sdk.UnwrapSDKContext(ctx)
	if !found || l.Harvester(now.BlockTime().Unix()) != owner {
		if found && l.Owner == owner {
			return l, w, waiting, sdkerrors.ErrUnauthorized.Wrap("a rival holds the harvest of this land for now")
		}
		return l, w, waiting, sdkerrors.ErrUnauthorized.Wrap("this is not your land")
	}
	now.GasMeter().ConsumeGas(harvestWork/workPerGas, "work out a harvest")
	w = s.world(ctx)
	if w.Asleep(l) {
		return l, w, waiting, sdkerrors.ErrInvalidRequest.Wrap("this camp sleeps under water. Build a new one higher up first")
	}
	_, waiting = w.Harvest(l, now.BlockTime().Unix())
	l.Collected = now.BlockTime().Unix()
	return l, w, waiting.Plus(l.Won(l.Collected)), nil
}

func (srv server) Collect(ctx context.Context, msg *MsgCollect) (*MsgCollectResponse, error) {
	s, err := srv.open(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	who, err := address("owner", msg.Owner)
	if err != nil {
		return nil, err
	}
	if n := len(msg.Numbers); n < 1 || n > mostCollected {
		return nil, sdkerrors.ErrInvalidRequest.Wrapf("name 1 to %d lands", mostCollected)
	}
	res := &MsgCollectResponse{}
	for _, number := range msg.Numbers { // a land named twice gives nothing the second time
		l, _, waiting, err := s.harvest(ctx, msg.Owner, number)
		if err != nil {
			return nil, err
		}
		res.Goods = res.Goods.Plus(waiting)
		if err := s.saveLand(ctx, &l); err != nil {
			return nil, err
		}
	}
	if res.Goods.none() {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("nothing is ripe yet")
	}
	p, err := s.player(ctx, who)
	if err != nil {
		return nil, err
	}
	p.Goods = p.Goods.Plus(res.Goods)
	if g := res.Goods; g.Wood+g.Ore+g.Fish+g.Grain >= applesWanted {
		p.does(ctx, applesLabour)
	}
	return res, s.savePlayer(ctx, who, &p)
}

func (srv server) Build(ctx context.Context, msg *MsgBuild) (*MsgBuildResponse, error) {
	s, err := srv.open(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	who, err := address("owner", msg.Owner)
	if err != nil {
		return nil, err
	}
	l, w, waiting, err := s.harvest(ctx, msg.Owner, msg.Number)
	if err != nil {
		return nil, err
	}
	if l.Owner != msg.Owner { // a conqueror has the harvest and nothing else
		return nil, sdkerrors.ErrUnauthorized.Wrap("this is not your land")
	}
	cost, err := w.Cost(l, int(msg.Building))
	if err != nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap(err.Error())
	}
	p, err := s.player(ctx, who)
	if err != nil {
		return nil, err
	}
	cost = p.Pays(cost)
	has := p.Goods.Plus(waiting)
	if msg.Swap {
		now := sdk.UnwrapSDKContext(ctx)
		now.GasMeter().ConsumeGas(harvestWork/workPerGas, "work out a harvest")
		daily, _ := w.Harvest(l, now.BlockTime().Unix())
		cost = has.Swap(cost, daily)
	}
	left, enough := has.minus(cost)
	if !enough {
		return nil, sdkerrors.ErrInvalidRequest.Wrapf("it takes %d wood, %d ore, %d fish and %d grain", cost.Wood, cost.Ore, cost.Fish, cost.Grain)
	}
	p.Goods = left
	for len(l.Buildings) <= int(msg.Building) {
		l.Buildings = append(l.Buildings, 0)
	}
	if l.Buildings[msg.Building]++; l.Buildings[msg.Building] == MostSize {
		p.does(ctx, stablesLabour)
	}
	if err := s.saveLand(ctx, &l); err != nil {
		return nil, err
	}
	return &MsgBuildResponse{Size_: l.Buildings[msg.Building]}, s.savePlayer(ctx, who, &p)
}

// Banner raises the red banner for a week from now.
func (srv server) Banner(ctx context.Context, msg *MsgBanner) (*MsgBannerResponse, error) {
	s, err := srv.open(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	l, found, err := s.land(ctx, msg.Number)
	if err != nil {
		return nil, err
	}
	now := sdk.UnwrapSDKContext(ctx).BlockTime().Unix()
	switch {
	case !found || l.Owner != msg.Owner:
		return nil, sdkerrors.ErrUnauthorized.Wrap("this is not your land")
	case s.world(ctx).Asleep(l):
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this camp sleeps under water")
	case now < l.PeaceUntil:
		return nil, sdkerrors.ErrInvalidRequest.Wrap("there is peace on this land for now")
	}
	l.BannerUntil = now + BannerDays*Day
	return &MsgBannerResponse{}, s.saveLand(ctx, &l)
}

// Challenge announces an attack: the stake is set aside, and the defence stays as it is now.
func (srv server) Challenge(ctx context.Context, msg *MsgChallenge) (*MsgChallengeResponse, error) {
	s, err := srv.open(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	who, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	l, err := s.attack(ctx, msg.Number, msg.Player)
	if err != nil {
		return nil, err
	}
	from, found, err := s.land(ctx, msg.From)
	if err != nil {
		return nil, err
	}
	p, err := s.player(ctx, who)
	if err != nil {
		return nil, err
	}
	now, w := sdk.UnwrapSDKContext(ctx), s.world(ctx)
	at := now.BlockTime().Unix()
	switch {
	case p.HoldsUntil > at:
		return nil, sdkerrors.ErrInvalidRequest.Wrap("one challenge or one conquered harvest at a time")
	case !found || from.Owner != msg.Player || !from.Open(at) || w.Asleep(from):
		return nil, sdkerrors.ErrInvalidRequest.Wrap("only a land under your own red banner sends you to a rival")
	case !l.Open(at):
		return nil, sdkerrors.ErrInvalidRequest.Wrap("no red banner flies there. Nobody attacks this land")
	case w.Asleep(l):
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this camp sleeps under water")
	}
	now.GasMeter().ConsumeGas(harvestWork/workPerGas, "work out a harvest")
	daily, _ := w.Harvest(l, at)
	stake, enough := p.Goods.Stake(daily)
	if !enough {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("your store has less than this land gives in a week. A rival risks as much as the owner")
	}
	helpers := 0
	for _, beside := range Around(msg.Number) {
		n, found, err := s.land(ctx, beside)
		if err != nil {
			return nil, err
		}
		if found && w.Helps(n, msg.Player) {
			helpers++
		}
	}
	if err := s.stock(ctx, l.Owner, l.Won(at)); err != nil { // of an earlier one that nobody has collected
		return nil, err
	}
	c := Challenge{Player: msg.Player, Raid: l.Defence(helpers), Until: at + ChallengeFor, Stake: stake}
	if len(l.Orders) > 0 {
		c.Orders, c.OrdersUntil = l.Orders, at+OrdersWait
		c.Until += OrdersWait
	}
	l.Challenge, l.PeaceUntil = &c, c.Until+NewPeaceDays*Day
	if err := s.saveLand(ctx, &l); err != nil {
		return nil, err
	}
	p.Goods, _ = p.Goods.minus(stake)
	p.HoldsUntil = c.Until
	now.EventManager().EmitEvent(sdk.NewEvent("challenge", sdk.NewAttribute("player", msg.Player), sdk.NewAttribute("land", fmt.Sprint(msg.Number))))
	return &MsgChallengeResponse{Stake: stake, Raid: c.Raid, Until: c.Until}, s.savePlayer(ctx, who, &p)
}

// Drill adds hoplites and says how they stand. It works while a rival holds the harvest too. A challenge that is open
// keeps the defence it began with.
func (srv server) Drill(ctx context.Context, msg *MsgDrill) (*MsgDrillResponse, error) {
	s, err := srv.open(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	who, err := address("owner", msg.Owner)
	if err != nil {
		return nil, err
	}
	l, found, err := s.land(ctx, msg.Number)
	if err != nil {
		return nil, err
	}
	switch {
	case !found || l.Owner != msg.Owner:
		return nil, sdkerrors.ErrUnauthorized.Wrap("this is not your land")
	case int(msg.Formation) >= len(Formations):
		return nil, sdkerrors.ErrInvalidRequest.Wrap("there is no such formation")
	case len(msg.Orders) != 0 && len(msg.Orders) != sha256.Size:
		return nil, sdkerrors.ErrInvalidRequest.Wrap("a seal has 32 bytes")
	case msg.Hoplites == 0 && msg.Formation == l.Formation && bytes.Equal(msg.Orders, l.Orders):
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this changes nothing")
	case msg.Hoplites > MostHoplites || l.Hoplites+msg.Hoplites > MostHoplites:
		return nil, sdkerrors.ErrInvalidRequest.Wrapf("a camp has room for %d hoplites", MostHoplites)
	}
	p, err := s.player(ctx, who)
	if err != nil {
		return nil, err
	}
	cost := HopliteCost.each(func(n uint64) uint64 { return n * uint64(msg.Hoplites) })
	left, enough := p.Goods.minus(cost)
	if !enough {
		return nil, sdkerrors.ErrInvalidRequest.Wrapf("it takes %d ore, %d fish and %d grain", cost.Ore, cost.Fish, cost.Grain)
	}
	p.Goods = left
	l.Hoplites, l.Formation, l.Orders = l.Hoplites+msg.Hoplites, msg.Formation, msg.Orders
	if err := s.saveLand(ctx, &l); err != nil {
		return nil, err
	}
	return &MsgDrillResponse{Hoplites: l.Hoplites}, s.savePlayer(ctx, who, &p)
}
