package realm

import (
	"context"
	"fmt"
	"slices"
	"sync"

	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// In each age of a planet's sea three members can build one bridge together, so a planet gets six at most. Each has
// another role and gives something else, and nobody can have two, so nobody builds one alone. It costs goods and time and never coins, and it earns none.
// A stone beside it keeps the three names, and from then on everybody can walk over it on their trips.

// Role is one of the three. Two have a store to give from, and the third a clear head.
type Role struct {
	Name string `json:"name"`
	Does string `json:"does"`
	Cost Goods  `json:"cost"`
}

const (
	mayor = 1 + iota
	ferryman
	puzzler
)

// Builders are kept on the chain by their place and one. Their order must stay.
var Builders = [...]Role{
	mayor - 1:    {"Mayor", "Gives the beams and the stones, and needs an own land that is awake", Goods{Wood: 200, Ore: 100}},
	ferryman - 1: {"Ferryman", "Brings everything across and feeds the workers, and needs an own ship at this planet", Goods{Fish: 120}},
	puzzler - 1:  {"Puzzle master", "Finds the squares that hold the middle, and needs an animal led home on this planet", Goods{}},
}

const (
	// A bridge is deckWide squares wide. It crosses shortest to longest squares of water as the age begins, and goes on
	// over up to mostRamp squares of each bank, so that its ends stay dry for long. Where the ground is dry nobody sees it.
	deckWide = 3
	shortest = 8
	longest  = 40
	mostRamp = 72
	// The way round is at least detour squares on that land, or there is none. Each bank has room for bankSize squares.
	detour   = 80
	bankSize = 400
	// siteRows says that every so many rows and columns are tried, and siteTries how many lands.
	siteRows  = 4
	siteTries = 60
	// Lands take turns: a bridge of the next so many ages comes to the same one only if there is no other.
	siteTurns = 8
	siteNear  = 8 // lands from the nearest temple
	siteWay   = 20
	// siteWork is what the search costs, in cells. It is done once for each planet and age, and paid by every helper.
	siteWork = 120_000_000
)

// Covers says whether a square lies under the bridge.
func (s Span) Covers(x, y int) bool {
	along, across := x-int(s.X), y-int(s.Y)
	if !s.East {
		along, across = across, along
	}
	return along >= 0 && along < int(s.Long) && abs(across) <= deckWide/2
}

// Land is the number of the land it lies on. It lies on one alone.
func (s Span) Land() int { return landAt(int(s.X), int(s.Y)) }

type siteOf struct {
	seed string
	age  uint32
}

type found struct {
	span Span
	ok   bool
}

var sites sync.Map // by planet and age: they follow from both

// Site is where the bridge of an age belongs: over water, where the way round is long or there is none, and on foot not
// far from a temple. A planet has six bridges at most: once the sea stands still, one more is built and then none.
func Site(seed string, age uint32) (Span, bool) {
	if int(age) >= len(AgeNames) {
		return Span{}, false
	}
	if known, ok := sites.Load(siteOf{seed, age}); ok {
		return known.(found).span, known.(found).ok
	}
	first := int(age) * TidesEach
	begins, ends := World{Seed: seed, Tide: first}, World{Seed: seed, Tide: first + TidesEach - 1}
	way, dice := begins.walks(), chance(chanceOf(seed, "bridges").at(0, 0))
	order := make([]int, Lands*Lands)
	for i := range order {
		order[i] = i
	}
	for i := len(order) - 1; i > 0; i-- {
		k := dice.next(i + 1)
		order[i], order[k] = order[k], order[i]
	}
	board, _ := FirstLand(seed)
	var f found
	// First the lands whose turn it is, and then any.
	for _, turn := range [2]int{siteTurns, 1} {
		for i, tries := int(age)%turn, 0; i < len(order) && !f.ok && tries < siteTries; i += turn {
			n := order[i]
			x, y := n%Lands, n/Lands
			if far := templeFar(seed, x, y); far == 0 || far > siteNear || n == board.Land() || !reached(way, x, y) ||
				slices.ContainsFunc(Lairs(seed), func(l Lair) bool { return l.Land() == n }) || !begins.coast(x, y) {
				continue
			}
			tries++
			f.span, f.ok = begins.gap(x, y, ends.Sea())
		}
	}
	sites.Store(siteOf{seed, age}, f)
	return f.span, f.ok
}

// reached says whether the way from a temple comes to some part of a land.
func reached(way []int, x, y int) bool {
	const each = LandSide / chartStep
	for dy := range each {
		for dx := range each {
			if way[(y*each+dy)*chartSide+x*each+dx] <= siteWay {
				return true
			}
		}
	}
	return false
}

// coast says whether a land has enough of both, dry ground and water, that a bridge may belong there.
func (w World) coast(x, y int) bool {
	dry, tiles := 0, w.Look(x*LandSide, y*LandSide, LandSide/clearStep, clearStep).Tiles
	for _, tile := range tiles {
		if Dry(tile) {
			dry++
		}
	}
	return dry*4 >= len(tiles) && dry*8 <= len(tiles)*7
}

// gap finds the best place for a bridge on a land: where the way round is longest. later is how high the sea will stand
// when the age ends: the ends of the bridge are still dry then.
func (w World) gap(x, y, later int) (best Span, ok bool) {
	g := w.Look(x*LandSide, y*LandSide, LandSide, 1)
	most := detour - 1
	for _, east := range [2]bool{true, false} {
		at := func(along, across int) int {
			if east {
				return across*LandSide + along
			}
			return along*LandSide + across
		}
		// end goes up a bank from the water, until the whole width lies high enough or to the highest place it can reach.
		end := func(along, across, way int) int {
			best, top := along, -1
			for k := 0; k < mostRamp && along >= 0 && along < LandSide; k++ {
				low := 255
				for d := -(deckWide / 2); d <= deckWide/2; d++ {
					low = min(low, int(g.Heights[at(along, across+d)]))
				}
				if low > top {
					best, top = along, low
				}
				if low >= later {
					break
				}
				along += way
			}
			return best
		}
		for across := siteRows; across < LandSide-deckWide; across += siteRows {
			for a := 1; a < LandSide-shortest; a++ {
				if Dry(g.Tiles[at(a, across)]) || !Dry(g.Tiles[at(a-1, across)]) {
					continue
				}
				b := a
				for b < LandSide && !Dry(g.Tiles[at(b, across)]) {
					b++
				}
				if b == LandSide || b-a < shortest || b-a > longest {
					continue
				}
				from, to := end(a-1, across, -1), end(b, across, 1)
				if far := g.round(at(from, across), at(to, across)); far-(to-from) > most {
					most, ok = far-(to-from), true
					best = Span{X: uint32(x*LandSide + from), Y: uint32(y*LandSide + across), Long: uint32(to - from + 1), East: true}
					if !east {
						best = Span{X: uint32(x*LandSide + across), Y: uint32(y*LandSide + from), Long: uint32(to - from + 1)}
					}
				}
			}
		}
	}
	return best, ok
}

// round is how many steps the way over dry ground has between two squares of a land. It is very long where there is none, and 0
// where one of the banks is too small to go there.
func (g Ground) round(from, to int) int {
	walk := func(from, to int) (steps, seen int) {
		far := make([]int32, len(g.Tiles)) // steps and one
		far[from] = 1
		next := []int{from}
		for k := 0; k < len(next); k++ {
			at := next[k]
			if at == to {
				return int(far[at]) - 1, len(next)
			}
			x, y := at%LandSide, at/LandSide
			for ny := max(0, y-1); ny <= min(LandSide-1, y+1); ny++ {
				for nx := max(0, x-1); nx <= min(LandSide-1, x+1); nx++ {
					if n := ny*LandSide + nx; far[n] == 0 && Dry(g.Tiles[n]) {
						far[n] = far[at] + 1
						next = append(next, n)
					}
				}
			}
		}
		return never, len(next)
	}
	steps, here := walk(from, to)
	if steps < never {
		return steps
	}
	if _, there := walk(to, from); min(here, there) < bankSize {
		return 0
	}
	return never
}

// BridgePuzzle is what a puzzle master has to solve. Everybody has their own, so nobody can hand in what somebody else found.
func BridgePuzzle(seed string, age uint32, player string) Puzzle {
	dice := chance(chanceOf(seed, "bridge "+player).at(int(age), 0))
	var fair []Puzzle // two squares are missing, as for most animals
	for _, some := range allPuzzles() {
		for _, p := range some {
			if p.Missing == 2 {
				fair = append(fair, p)
			}
		}
	}
	return fair[dice.next(len(fair))].turned(dice.next(8))
}

func (p *site) bridge(ctx context.Context, age uint32) (b Bridge, found bool, err error) {
	found, err = p.load(ctx, p.key(bridgePrefix, age), &b)
	return b, found, err
}

// bridgesBefore are those that stand from ages before a number. A bridge can only be finished in its own age, so what a
// trip knew when it began is the same for whoever plays it again later.
func (p *site) bridgesBefore(ctx context.Context, before uint32) (all []Span, err error) {
	if before == 0 {
		return nil, nil
	}
	if last, _, err := p.bridge(ctx, before-1); err != nil {
		return nil, err
	} else if last.Finished == 0 {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("no such bridge stands")
	}
	it, err := p.store.OpenKVStore(ctx).Iterator(p.key(bridgePrefix, 0), p.key(bridgePrefix, before))
	if err != nil {
		return nil, err
	}
	defer it.Close()
	for ; it.Valid(); it.Next() {
		var b Bridge
		if err := b.Unmarshal(it.Value()); err != nil {
			return nil, err
		}
		if b.Finished > 0 {
			all = append(all, b.Span)
		}
	}
	return all, nil
}

func (srv server) HelpBridge(ctx context.Context, msg *MsgHelpBridge) (*MsgHelpBridgeResponse, error) {
	who, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	s, err := srv.open(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	name, err := PlanetName(msg.Name)
	if err != nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrap(err.Error())
	}
	now := sdk.UnwrapSDKContext(ctx)
	switch {
	case msg.Role < 1 || int(msg.Role) > len(Builders):
		return nil, sdkerrors.ErrInvalidRequest.Wrap("there is no such role")
	case msg.Age != s.rules.AgesSince(s.Born, now.BlockTime().Unix()):
		return nil, sdkerrors.ErrInvalidRequest.Wrap("another age has begun, and with it another bridge")
	}
	if votes, err := srv.votes(ctx, who); err != nil {
		return nil, err
	} else if !votes {
		return nil, sdkerrors.ErrUnauthorized.Wrap("only members of the Assembly with a vote build a bridge")
	}
	b, begun, err := s.bridge(ctx, msg.Age)
	if err != nil {
		return nil, err
	}
	for _, one := range b.Builders {
		if one.Player == who.String() {
			return nil, sdkerrors.ErrInvalidRequest.Wrap("you have a role in this bridge already. It needs three different members")
		}
		if one.Role == msg.Role {
			return nil, sdkerrors.ErrInvalidRequest.Wrapf("this bridge has its %s already", Builders[msg.Role-1].Name)
		}
	}
	player, err := s.player(ctx, who)
	if err != nil {
		return nil, err
	}
	if err := srv.fit(ctx, s, msg, player); err != nil {
		return nil, err
	}
	cost := Builders[msg.Role-1].Cost
	if msg.Swap {
		cost = player.Goods.Swap(cost, player.Goods)
	}
	left, enough := player.Goods.minus(cost)
	if !enough {
		return nil, sdkerrors.ErrInvalidRequest.Wrapf("it takes %d wood, %d ore, %d fish and %d grain", cost.Wood, cost.Ore, cost.Fish, cost.Grain)
	}
	if !begun {
		now.GasMeter().ConsumeGas(siteWork/workPerGas, "find the place for a bridge")
		span, ok := Site(s.Seed, msg.Age)
		if !ok {
			return nil, sdkerrors.ErrInvalidRequest.Wrap("the sea has left no place for a bridge in this age")
		}
		b = Bridge{Age: msg.Age, Span: span}
	}
	player.Goods = left
	b.Builders = append(b.Builders, Builder{Role: msg.Role, Player: who.String(), Name: name, Goods: cost})
	if len(b.Builders) == len(Builders) {
		b.Finished = now.BlockTime().Unix()
	}
	now.EventManager().EmitEvent(sdk.NewEvent("bridge", sdk.NewAttribute("planet", fmt.Sprint(msg.Planet)), sdk.NewAttribute("age", fmt.Sprint(msg.Age)),
		sdk.NewAttribute("player", who.String()), sdk.NewAttribute("finished", fmt.Sprint(b.Finished > 0))))
	if err := s.save(ctx, s.key(bridgePrefix, msg.Age), &b); err != nil {
		return nil, err
	}
	return &MsgHelpBridgeResponse{Finished: b.Finished > 0}, s.savePlayer(ctx, who, &player)
}

// fit says why somebody cannot have a role, or nothing. The chain goes by what it has seen itself.
func (srv server) fit(ctx context.Context, s *site, msg *MsgHelpBridge, player Player) error {
	switch msg.Role {
	case mayor:
		l, found, err := s.land(ctx, msg.Land)
		if err != nil {
			return err
		}
		if !found || l.Owner != msg.Player || s.world(ctx).Asleep(l) {
			return sdkerrors.ErrUnauthorized.Wrap("a mayor has an own land on this planet, and its camp is awake")
		}
	case ferryman:
		one, err := srv.ship(ctx, msg.Ship, msg.Player)
		if err != nil {
			return err
		}
		if one.Planet != s.Id {
			return sdkerrors.ErrInvalidRequest.Wrap("this ship lies at another planet")
		}
	case puzzler:
		if player.Kinds == 0 {
			return sdkerrors.ErrInvalidRequest.Wrap("a puzzle master has led an animal home on this planet")
		}
		var added [][2]int
		for _, c := range msg.Answer[:min(len(msg.Answer), 8)] {
			added = append(added, [2]int{int(c & 15), int(c >> 4)})
		}
		sdk.UnwrapSDKContext(ctx).GasMeter().ConsumeGas(puzzleWork/workPerGas, "check a puzzle")
		if len(added) != len(msg.Answer) || !BridgePuzzle(s.Seed, msg.Age, msg.Player).Solved(added) {
			return sdkerrors.ErrInvalidRequest.Wrap("the shape does not come about that way")
		}
	}
	return nil
}

// LeaveBridge works while the game is paused too, and after the age: nothing is lost with a bridge that never stood.
func (srv server) LeaveBridge(ctx context.Context, msg *MsgLeaveBridge) (*MsgLeaveBridgeResponse, error) {
	s, err := srv.on(ctx, msg.Planet)
	if err != nil {
		return nil, err
	}
	b, _, err := s.bridge(ctx, msg.Age)
	if err != nil {
		return nil, err
	}
	i := slices.IndexFunc(b.Builders, func(one Builder) bool { return one.Player == msg.Player })
	switch {
	case i < 0:
		return nil, sdkerrors.ErrInvalidRequest.Wrap("you have no role in this bridge")
	case b.Finished > 0:
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this bridge stands, with your name on its stone")
	}
	goods := b.Builders[i].Goods
	b.Builders = slices.Delete(b.Builders, i, i+1)
	if err := s.stock(ctx, msg.Player, goods); err != nil {
		return nil, err
	}
	return &MsgLeaveBridgeResponse{Goods: goods}, s.save(ctx, s.key(bridgePrefix, msg.Age), &b)
}

func (s server) Bridges(ctx context.Context, req *QueryBridgesRequest) (*QueryBridgesResponse, error) {
	res := &QueryBridgesResponse{}
	return res, s.list(ctx, numbered(bridgePrefix, req.Planet), req.From, func(data []byte) error {
		var b Bridge
		err := b.Unmarshal(data)
		res.Bridges = append(res.Bridges, b)
		return err
	})
}
