package main

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"math/rand/v2"
	"os"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"cosmossdk.io/math"
	"github.com/spf13/cobra"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/envelope"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/worldchain"
)

// The game page: matches against Pip, the worlds they leave, and the search that makes a world grow
// (docs/LIFE-MINING.md). The rules are the chain's own, in ../../mining.

// gameMessage writes the chain's message for what a player does in the game.
func (c *chain) gameMessage(ctx context.Context, from sdk.AccAddress, in intent) (sdk.Msg, error) {
	me := from.String()
	switch in.Do {
	case "play":
		return &mining.MsgPlayPip{Player: me, Small: in.Small, Big: in.Big, Color: in.Color, Guess: in.Guess}, nil
	case "begin_lanterns":
		return &mining.MsgOpenLanterns{Player: me, Key: in.gameKey, Color: in.Color, World: in.World, Board: in.Board}, nil
	case "leave_lanterns":
		return &mining.MsgLeaveLanterns{Sender: me, Player: me}, nil
	case "open_world":
		return &mining.MsgOpenWorld{Owner: me, Id: in.World, MaxFee: in.MaxFee, Drawing: in.Drawing}, nil
	case "close_world":
		return &mining.MsgCloseWorld{Owner: me, Id: in.World}, nil
	case "automate_world":
		n := sdk.NewInt64Coin(dukat.Denom, 0)
		if in.Amount != "" && strings.Trim(in.Amount, "0.,") != "" {
			var err error
			if n, err = amount(in.Amount); err != nil {
				return nil, err
			}
		}
		return &envelope.MsgAutomate{Owner: me, Id: in.World, Deposit: n.Amount.String()}, nil
	case "pause_world":
		return &envelope.MsgPause{Owner: me, Id: in.World}, nil
	case "collect_world":
		return &envelope.MsgCollect{Owner: me, Id: in.World}, nil
	case "give_world":
		to, err := account(in.To)
		if err != nil {
			return nil, err
		}
		if to.Equals(from) {
			return nil, errors.New("this is the same wallet")
		}
		return &mining.MsgTransferWorld{Owner: me, Id: in.World, To: to.String()}, nil
	case "join_world":
		n, err := amount(in.Amount)
		if err != nil {
			return nil, err
		}
		return &mining.MsgJoinWorld{Player: me, Id: in.World, Stake: n.Amount.String()}, nil
	case "leave_world":
		return &mining.MsgLeaveWorld{Player: me, Id: in.World}, nil
	case "solve_world":
		p, err := c.puzzle(ctx, from, in.World)
		if err != nil {
			return nil, err
		}
		// A false answer burns a part of the stake, so none leaves this computer.
		if !p.Try(in.Nonce) {
			return nil, errors.New("this is no answer to what the owner asks for now. Look for a new one")
		}
		return &mining.MsgSolveWorld{Solver: me, Id: in.World, Revision: p.Revision, Target: p.Target, Nonce: in.Nonce, Drawn: mining.Drawn(p.Drawing)}, nil
	}
	return nil, fmt.Errorf("%q is not something this program does", in.Do)
}

// maxHistory is a game and the two boards it can grow to on the website.
const maxHistory = 3

// history reads the file the website's game saves: a finished game and the boards that grew from it, the first one
// first. The chain replays each of them, so this looks only at what the chain could not explain well.
func history(file string) ([]worldchain.Block, error) {
	var all []worldchain.Block
	if json.Unmarshal([]byte(file), &all) != nil {
		return nil, errors.New("this is not a world the game saved. Open a finished game, choose \"Export world replay\", and use that file")
	}
	if len(all) == 0 || len(all) > maxHistory {
		return nil, fmt.Errorf("a saved world has 1 to %d boards", maxHistory)
	}
	for i, b := range all {
		if b.Level != i || i > 0 && b.Parent != all[i-1].ID {
			return nil, errors.New("this file has to hold one world, from its first board to its last")
		}
	}
	return all, nil
}

// bring writes a finished world from the website's game on the chain. Its first board becomes an NFT, which can grow
// there. The later ones are kept as its history on the website. What the chain already has is left out.
func (c *chain) bring(ctx context.Context, from sdk.AccAddress, file string) ([]sdk.Msg, error) {
	all, err := history(file)
	if err != nil {
		return nil, err
	}
	ask := dukat.NewQueryClient(c)
	var msgs []sdk.Msg
	for _, b := range all {
		if _, err := ask.World(ctx, &dukat.QueryWorldRequest{Id: b.ID}); err == nil {
			continue
		} else if status.Code(err) != codes.NotFound {
			return nil, plain(err)
		}
		data, err := json.Marshal(b)
		if err != nil {
			return nil, err
		}
		if b.Level == 0 && b.Generations > 0 { // a board where nothing ever lived cannot grow, so it is no NFT
			msgs = append(msgs, &mining.MsgMintWorld{Owner: from.String(), World: string(data)})
		} else {
			msgs = append(msgs, &dukat.MsgRecordWorld{Sender: from.String(), World: string(data)})
		}
	}
	if len(msgs) == 0 {
		return nil, errors.New("this world is on the chain already")
	}
	return msgs, nil
}

// gameWords says what the game's messages do, for the memo that a wallet shows beside them. It reads the messages
// themselves, so the words cannot differ from what is signed. For any other message it gives nothing.
func gameWords(msgs []sdk.Msg) string {
	short := func(id string) string { return id[:min(6, len(id))] }
	if len(msgs) == 2 {
		if _, ok := msgs[1].(*mining.MsgJoinWorld); ok { // the owner asks, and looks for the board too
			return gameWords(msgs[:1]) + ". " + gameWords(msgs[1:])
		}
	}
	if appoints(msgs) {
		if len(msgs) == 2 {
			return appointWords()
		}
		return appointWords() + ". " + gameWords(msgs[2:])
	}
	for _, msg := range msgs { // of a brought world the first message speaks for all
		switch m := msg.(type) {
		case *mining.MsgPlayPip:
			return "Play Pip. My prophecy: " + prophecies[m.Guess]
		case *mining.MsgOpenLanterns:
			if m.World != "" {
				boards, fees := mining.LanternAside(m.Board)
				number := func(n int64) string { return strings.TrimSuffix(inDukaty(math.NewInt(n)), " DUKT") }
				return fmt.Sprintf("Play the lanterns of world %s. Its board of %d by %d costs %s DUKT, and %s DUKT are set aside for it and for the fees. What is not used comes back",
					short(m.World), 8<<m.Board, 8<<m.Board, number(boards), number(boards+fees))
			}
			return "Begin a lantern game. Its six boards cost 0.21 DUKT, and 0.27 DUKT are set aside for them and for the fees. What is not used comes back"
		case *mining.MsgLeaveLanterns:
			return "End my open lantern game, and take back what it has not used"
		case *mining.MsgMintWorld, *dukat.MsgRecordWorld:
			return "Bring a finished world to the chain, for everyone to see"
		case *mining.MsgOpenWorld:
			drawn := ""
			if n := mining.Living(m.Drawing); n > 0 {
				drawn = fmt.Sprintf(", with my drawing of %d squares on it", n)
			}
			return "Ask for a bigger board for world " + short(m.Id) + drawn + ", for at most " + inWhole(m.MaxFee)
		case *mining.MsgCloseWorld:
			return "Close the request of world " + short(m.Id) + " and take the fee back"
		case *envelope.MsgAutomate:
			return "Let world " + short(m.Id) + " grow by itself, and add " + inWhole(m.Deposit) + " to its deposit"
		case *envelope.MsgPause:
			return "World " + short(m.Id) + " no longer grows by itself. Give the unused deposit back"
		case *envelope.MsgCollect:
			return "Collect what world " + short(m.Id) + " has earned by carrying payments"
		case *mining.MsgTransferWorld:
			return "Give world " + short(m.Id) + " to " + m.To
		case *mining.MsgJoinWorld:
			return "Stake " + inWhole(m.Stake) + " behind world " + short(m.Id)
		case *mining.MsgLeaveWorld:
			return "Take my whole stake back from world " + short(m.Id) + ". It arrives 7 days later"
		case *mining.MsgSolveWorld:
			return "Hand in a board for world " + short(m.Id)
		case *realm.MsgTrip:
			if m.Raid != nil {
				return fmt.Sprintf("Hand in my trip %d with its attack on %s, and make what I brought home mine", m.Number, landName(m.Raid.Land)+onPlanet(m.Planet))
			}
			return fmt.Sprintf("Hand in my trip %d through the big world%s, and make what I brought home mine", m.Number, onPlanet(m.Planet))
		case *realm.MsgCollect:
			return "Collect the harvest of my lands" + onPlanet(m.Planet)
		case *realm.MsgBuild:
			if int(m.Building) < len(realm.Buildings) { // the chain refuses any other
				return "Build or enlarge the " + strings.ToLower(realm.Buildings[m.Building].Name) + " on " + landName(m.Number) + onPlanet(m.Planet)
			}
		case *realm.MsgSaveCity:
			return "Save my city on " + landName(m.Land) + onPlanet(m.Planet) + " for " + inWhole(math.NewInt(realm.CityFee).String())
		case *realm.MsgKeepSpirit:
			if m.Spirit.Own {
				return "Record that I play as the " + m.Spirit.Element + " " + m.Spirit.Animal + ", the animal of the year I was born in. Everybody can see it"
			}
			return "Record that I play as the " + m.Spirit.Animal + strings.TrimSuffix(", my element is "+m.Spirit.Element, ", my element is ") + ". Everybody can see it"
		case *realm.MsgSetOut:
			if m.Hidden {
				return "Let chance set me down for a hidden way" + onPlanet(m.Planet) + " for " + inWhole(math.NewInt(realm.SetOutFee).String()) + ". Only I will know where, and where I go on to"
			}
			return "Let chance set me down somewhere" + onPlanet(m.Planet) + " for " + inWhole(math.NewInt(realm.SetOutFee).String()) + ". Only I will know where, until I hand in my trip"
		case *realm.MsgWalkHidden:
			return shownWalk(m.Planet)
		case *realm.MsgTakeFind:
			return shownFind(m)
		case *realm.MsgOpenStore:
			return shownOpen(m)
		case *realm.MsgAskProof:
			return shownAsk(m)
		case *realm.MsgDropProof:
			return "Take my wish for the proof of a hidden walk" + onPlanet(m.Planet) + " back, and the " + inWhole(strconv.Itoa(realm.WalkFee+realm.HelpFee)) + " that wait for it"
		case *realm.MsgBanner:
			return "Raise the red banner over " + landName(m.Number) + onPlanet(m.Planet) + " for a week, so that rivals may attack it"
		case *realm.MsgChallenge:
			return "Challenge the owner of " + landName(m.Number) + onPlanet(m.Planet) + ", with goods of mine at stake"
		case *realm.MsgDrill:
			if int(m.Formation) < len(realm.Formations) {
				words := fmt.Sprintf("Defend %s. More sworn guards: %d. Formation: %s", landName(m.Number)+onPlanet(m.Planet), m.Hoplites, strings.ToLower(formationName(realm.Formations[m.Formation].Name)))
				if len(m.Orders) > 0 {
					words += ". Another formation is sealed, and only I know which"
				}
				return words
			}
		case *realm.MsgShowOrders:
			if int(m.Formation) < len(realm.Formations) {
				return "Open my sealed formation on " + landName(m.Number) + onPlanet(m.Planet) + ": " + strings.ToLower(formationName(realm.Formations[m.Formation].Name)) + ". Everybody sees it then"
			}
		case *realm.MsgPatron:
			if m.God > 0 && int(m.God) <= len(patronNames) {
				return "Choose " + patronNames[m.God-1] + " as my patron" + onPlanet(m.Planet) + " for this age"
			}
		case *realm.MsgGiveLand:
			return "Give " + landName(m.Number) + onPlanet(m.Planet) + " to " + m.To
		case *realm.MsgGiveAnimal:
			return fmt.Sprintf("Give animal %d%s to %s", m.Id, onPlanet(m.Planet), m.To)
		case *realm.MsgLaunch:
			return "Build the ship " + m.Name + onPlanet(m.Planet)
		case *realm.MsgSail:
			if m.Beyond > 0 && int(m.Beyond) < len(edges) {
				return fmt.Sprintf("Hand in voyage %d of ship %d, past the %s edge", m.Number, m.Ship, edges[m.Beyond])
			}
			return fmt.Sprintf("Hand in voyage %d of ship %d, to %s", m.Number, m.Ship, toPlanet(m.To))
		case *realm.MsgGiveShip:
			return fmt.Sprintf("Give ship %d to %s", m.Id, m.To)
		case *realm.MsgJoinMap:
			return "Give world " + short(m.World) + " the name " + m.Name + " on the map of all planets, and a place there if it has none. " + whoSees(m.Adult)
		case *realm.MsgTakePlace:
			return "Lay the planet of world " + short(m.World) + " " + whereOnMap(m.East, m.South) + ", for good"
		case *realm.MsgMoveOn:
			return "Move my base to " + whereOnMap(m.East, m.South)
		case *realm.MsgAskPlanet:
			return "Set a fee aside for whoever finds the planet " + m.Name + " for world " + short(m.World) + ". " + whoSees(m.Adult)
		case *realm.MsgDropPlanet:
			return "Stop looking for the planet of world " + short(m.World) + " and take the fee back"
		case *realm.MsgFindPlanet:
			return "Hand in a planet for world " + short(m.World)
		case *realm.MsgHelpBridge, *realm.MsgLeaveBridge:
			return bridgeWords(msg)
		}
		if words := puzzleWords(msg); words != "" {
			return words
		}
	}
	return ""
}

// puzzle is what this wallet has to solve to make a world grow now.
func (c *chain) puzzle(ctx context.Context, who sdk.AccAddress, id string) (p mining.Puzzle, err error) {
	ctx, stop := context.WithTimeout(ctx, moveTakes)
	defer stop()
	for {
		got, err := mining.NewQueryClient(c).World(ctx, &mining.QueryWorldRequest{Id: id})
		if err != nil {
			return p, plain(err)
		}
		w := got.World
		if w.Round == nil {
			return p, notAsked("nobody asks for this world to grow now")
		}
		if w.Round.Playing() {
			return p, errors.New("the chain is playing this board now. Nobody has to look for anything")
		}
		if len(w.Round.Chance) > 0 {
			return w.Puzzle(c.ChainID, who.String(), got.Board), nil
		}
		if pause(ctx, blockLook) != nil { // the next block gives the board its chance (../../mining/chance.go)
			return p, errors.New("no new block came in time. Try again in a moment")
		}
	}
}

// ---------- what the page shows ----------

type growth struct {
	Side   uint32 `json:"side"`
	Target uint64 `json:"target"`
	Round  uint64 `json:"round"` // of those on 512 by 512, where the generations came on top of the world's; 0 for other boards
	Play   uint64 `json:"play"`  // how long the chain plays the whole board once it is found; 0 up to 512 by 512
	Fee    string `json:"fee"`
	MaxFee string `json:"maxFee"` // the same in millionths, for "open_world"
	// What the owner drew on it (mining/hand.go).
	Drawing []byte `json:"drawing,omitempty"`
}

type worldView struct {
	ID          string        `json:"id"`
	Owner       string        `json:"owner"`
	Side        int           `json:"side"`
	Revision    uint32        `json:"revision"` // how often it has grown
	Generations uint64        `json:"generations"`
	Walked      uint64        `json:"walked"` // how far its board went on after those, to carry payments
	Players     uint32        `json:"players"`
	Stake       string        `json:"stake,omitempty"` // what this wallet has behind it
	Match       *mining.Match `json:"match,omitempty"`
	Lanterns    *lanterns     `json:"lanterns,omitempty"` // the game it began with
	Waits       *waitingRound `json:"waits,omitempty"`    // the lanterns of its board, which are played before it can grow
	Settled     bool          `json:"settled"`
	Rounds      uint32        `json:"rounds,omitempty"`  // how often it grew without getting wider, on 512 by 512
	Playing     *playing      `json:"playing,omitempty"` // the board that the chain plays now
	Next        *growth       `json:"next,omitempty"`    // what a bigger board would take
	Asked       *growth       `json:"asked,omitempty"`   // what the owner asks for now
	Carries     *carries      `json:"carries,omitempty"`
	Opens       bool          `json:"opens,omitempty"`  // it is big enough to open a planet, and has not yet (realm.go)
	Joins       bool          `json:"joins,omitempty"`  // it is as wide as a planet, and has no place on the map yet (atlas.go)
	Sought      *sought       `json:"sought,omitempty"` // its owner asks for one now
	Planet      *planetView   `json:"planet,omitempty"` // the one it has opened
	Map         *nearView     `json:"map,omitempty"`    // where an own world lies among the others
}

// lanterns is what a lantern game came to, without its drawings.
type lanterns struct {
	Player string          `json:"player"`
	Number uint32          `json:"number"` // what the code of its world stands for (public/world-seed.js)
	Color  uint32          `json:"color"`
	Rounds []lanternRound  `json:"rounds"`
	Won    int             `json:"won"`
	Lit    uint32          `json:"lit"`
	Stars  uint32          `json:"stars"`
	Land   uint32          `json:"land"` // percent
	Beep   mining.BeepsWay `json:"beep"`
}

// waitingRound is a round on a wide board that its owner has not played yet.
type waitingRound struct {
	Board uint32 `json:"board"` // from 6
	Cost  string `json:"cost"`
	Aside string `json:"aside"` // with the fees of its moves
}

type lanternRound struct {
	Yours uint32 `json:"yours"`
	Pips  uint32 `json:"pips"`
	Beeps uint32 `json:"beeps"`
	Won   bool   `json:"won"`
	Lit   uint32 `json:"lit"`
}

// lanternsOf counts the rounds on the wide boards too.
func lanternsOf(w mining.World) *lanterns {
	g := w.Lanterns
	if g == nil {
		return nil
	}
	out := &lanterns{Player: g.Player, Number: g.World, Color: g.Color, Stars: g.Stars, Land: g.Land, Beep: g.Beep, Rounds: []lanternRound{}}
	rounds := slices.Clone(g.Rounds)
	for _, r := range w.WideRounds {
		rounds, out.Stars = append(rounds, r.Round), out.Stars+r.Stars
	}
	for _, r := range rounds {
		out.Rounds = append(out.Rounds, lanternRound{r.Yours, r.Pips, r.Beeps, r.Won, r.Lit})
		out.Lit += r.Lit
		if r.Won {
			out.Won++
		}
	}
	return out
}

// playing is how far the chain is with a board that is too wide for one block.
type playing struct {
	Side uint32 `json:"side"`
	Done uint64 `json:"done"`
	Of   uint64 `json:"of"`
}

// sought is a planet that somebody asks for.
type sought struct {
	Name string `json:"name"`
	Fee  string `json:"fee"`
	Mine bool   `json:"mine"`
}

// carries is what a world does for payments (docs/PAYMENTS-IN-WORLDS.md).
type carries struct {
	Carried     uint64 `json:"carried"`
	Room        uint64 `json:"room"`  // checked generations that have carried nothing yet
	Rests       bool   `json:"rests"` // its life has settled, and it carries nothing until it grows
	Waiting     uint64 `json:"waiting"`
	MostWaiting uint64 `json:"mostWaiting"`
	Worth       string `json:"worth"` // what the owner gets for those that wait
	Share       uint32 `json:"share"` // percent
	Earned      string `json:"earned"`
	Automatic   bool   `json:"automatic"`
	Deposit     string `json:"deposit"`
	Cost        string `json:"cost,omitempty"`  // of growing now
	Helps       string `json:"helps,omitempty"` // what Pip's purse gives towards it
	Holds       string `json:"holds,omitempty"` // why it does not grow by itself now
}

// oldTop is how often a world could grow at most, to 256 by 256, on a chain that began before payments travelled in worlds.
// Endless growth came with the same program.
const oldTop = 3

// carrying reads what a world carries.
func (c *chain) carrying(ctx context.Context, id string) *carries {
	got, err := envelope.NewQueryClient(c).World(ctx, &envelope.QueryWorldRequest{Id: id})
	if err != nil {
		return nil
	}
	k := got.Carrier
	text := func(n string) string {
		if n == "" {
			n = "0"
		}
		return inWhole(n)
	}
	out := &carries{Carried: k.Carried, Room: k.Room, Rests: k.Settled, Waiting: got.Waiting, MostWaiting: got.MostWaiting, Worth: text(got.WaitingWorth),
		Share: got.Share, Earned: text(k.Earned), Automatic: k.Automatic, Deposit: text(k.Deposit), Holds: got.Holds}
	if got.NextCost != "" {
		out.Cost, out.Helps = inWhole(got.NextCost), inWhole(got.PursePays)
	}
	return out
}

// mailView is what the worlds of this chain carry, and by which numbers.
type mailView struct {
	Carried    uint64      `json:"carried"` // payments that a world with an owner carried
	Common     uint64      `json:"common"`  // those of the common world
	Waiting    uint64      `json:"waiting"`
	Purse      string      `json:"purse"` // Pip's. Nobody has a key to it
	Groups     []mailGroup `json:"groups"`
	Validators uint32      `json:"validators"` // percent of a carrying fee
	Pip        uint32      `json:"pip"`
	Steps      []mailStep  `json:"steps"`
	WaitDays   uint32      `json:"waitDays"`
}

// mailStep is the owner's part of a fee, in percent, once a world has carried so many payments.
type mailStep struct {
	From  uint64 `json:"from"`
	Share uint32 `json:"share"`
}

type mailGroup struct {
	UpTo string `json:"upTo,omitempty"` // none in the last group
	Side int    `json:"side"`
	Fee  string `json:"fee"`
}

// mail says nothing about a chain that began before payments travelled in worlds.
func (c *chain) mail(ctx context.Context) (*mailView, error) {
	ask := envelope.NewQueryClient(c)
	got, err := ask.Rules(ctx, &envelope.QueryRulesRequest{})
	if err != nil {
		// An older chain does not know the question. A node that is gone answers nothing at all.
		if _, alive := c.Client.Status(ctx); alive != nil {
			return nil, plain(err)
		}
		return nil, nil
	}
	sum, err := ask.Totals(ctx, &envelope.QueryTotalsRequest{})
	if err != nil {
		return nil, plain(err)
	}
	r := got.Rules
	v := &mailView{Carried: sum.Totals.Carried, Common: sum.Totals.Common, Waiting: sum.Totals.Waiting, Purse: inWhole(sum.Purse), Groups: []mailGroup{},
		Validators: r.Validators, Pip: r.Pip, WaitDays: r.WaitDays}
	for _, x := range r.Steps {
		v.Steps = append(v.Steps, mailStep{x.From, x.Share})
	}
	for i, g := range r.Groups {
		x := mailGroup{Side: mining.Side(uint32(i)), Fee: inWhole(g.Fee)}
		if g.UpTo != "" {
			x.UpTo = inWhole(g.UpTo)
		}
		v.Groups = append(v.Groups, x)
	}
	return v, nil
}

type gameView struct {
	ChainID string `json:"chainId"`
	Height  int64  `json:"height"`
	Balance string `json:"balance,omitempty"`
	MintFee string `json:"mintFee"`
	// A lantern game: what its boards cost with the NFT, and what is set aside for them and the fees.
	LanternCost  string      `json:"lanternCost"`
	LanternAside string      `json:"lanternAside"`
	MinStake     string      `json:"minStake"`
	Times        uint32      `json:"times"`
	Hand         uint32      `json:"hand,omitempty"` // how many squares an owner may draw on the next board; none on an older chain
	Burned       string      `json:"burned"`         // the percentage of a stake that a false answer costs
	Worlds       []worldView `json:"worlds"`
	Mail         *mailView   `json:"mail,omitempty"`  // none on a chain from before payments travelled in worlds
	Realm        *realmNow   `json:"realm,omitempty"` // none on a chain without the big world
	Search       *searchView `json:"search,omitempty"`
	// Leaving are the stakes of this wallet that left a world and have not arrived yet.
	Leaving []leavingView `json:"leaving,omitempty"`
	// The world that the chain chose for this wallet's next lantern game, until that game is handed in.
	Begun *begunGame `json:"begun,omitempty"`

	// What opening a planet costs: the fee for whoever finds it, and that for the NFT of its first land.
	PlanetFee string `json:"planetFee,omitempty"`
	LandFee   string `json:"landFee,omitempty"`
}

// task says what a board has to do.
func (g growth) task() string {
	if g.Play > 0 {
		return fmt.Sprintf("squares that go on developing for %d generations, for a board of %d by %d", g.Target, g.Side, g.Side)
	}
	if g.Round > 1 {
		return fmt.Sprintf("new squares on its %d by %d board, round %d, that keep it developing for %d more generations", g.Side, g.Side, g.Round, g.Target)
	}
	return fmt.Sprintf("a %d by %d board that develops for %d generations", g.Side, g.Side, g.Target)
}

func inWhole(text string) string {
	n, ok := math.NewIntFromString(text)
	if !ok {
		return "?"
	}
	return inDukaty(n)
}

// widestShown is how often a world has grown when its board is 512 by 512.
const widestShown = 4

func viewOf(w mining.World, r mining.Rules) worldView {
	v := worldView{ID: w.Id, Owner: w.Owner, Side: w.Width(), Revision: w.Revision, Generations: w.Generations, Walked: w.Walked, Players: w.Players, Match: w.Match,
		Lanterns: lanternsOf(w), Settled: w.Match == nil || w.Match.Winner != ""}
	grow := func(n mining.Round) *growth {
		g := &growth{Side: n.Side, Target: n.Target, Play: n.Play, Fee: inWhole(n.Fee), MaxFee: n.Fee, Drawing: n.Drawing}
		if n.Play == 0 {
			g.Round = mining.Rounds(n.Revision)
		}
		return g
	}
	if board, due := w.RoundDue(); due {
		price, fees := mining.LanternAside(board)
		v.Waits = &waitingRound{board, inDukaty(math.NewInt(price)), inDukaty(math.NewInt(price + fees))}
	}
	if w.Side == 0 && w.Revision > widestShown {
		v.Rounds = w.Revision - widestShown
	}
	if w.Round != nil && w.Round.Playing() {
		v.Playing = &playing{Side: w.Round.Side, Done: w.Round.Done, Of: w.Round.Play}
	} else if w.Round != nil {
		v.Asked = grow(*w.Round)
	} else if next, err := mining.NextRound(w, r); err == nil && w.Generations > 0 {
		v.Next = grow(next)
	}
	return v
}

// game reads every world and the rules. Without a wallet it reads what everyone can see.
func (c *chain) game(ctx context.Context, who sdk.AccAddress) (*gameView, error) {
	node, err := c.Client.Status(ctx)
	if err != nil {
		return nil, errors.New("the node does not answer")
	}
	ask := mining.NewQueryClient(c)
	rules, err := ask.Rules(ctx, &mining.QueryRulesRequest{})
	if err != nil {
		return nil, errors.New("this practice chain has no game yet. It came with a newer dukatd, and needs a new chain")
	}
	r := rules.Rules
	v := &gameView{ChainID: c.ChainID, Height: node.SyncInfo.LatestBlockHeight, MintFee: inWhole(r.MintFee), MinStake: inWhole(r.MinStake),
		Times: r.Times, Hand: rules.Hand, Burned: percent(r.FalseAnswer), Worlds: []worldView{}}
	if mint, ok := math.NewIntFromString(r.MintFee); ok {
		boards, fees := mining.LanternAside(0)
		v.LanternCost, v.LanternAside = inDukaty(mint.AddRaw(boards)), inDukaty(mint.AddRaw(boards+fees))
	}
	if who != nil {
		has, err := c.balance(ctx, who.String())
		if err != nil {
			return nil, plain(err)
		}
		v.Balance = inDukaty(has.Amount)
		if open, err := ask.LanternGame(ctx, &mining.QueryLanternGameRequest{Player: who.String()}); err == nil && open.Game.Height > 0 {
			v.Begun = c.tables.view(&open.Game)
		}
		if _, v.Leaving, err = c.leavingWorlds(ctx, who.String()); err != nil {
			return nil, err
		}
	}
	v.Realm = c.realmNow(ctx)
	if v.Mail, err = c.mail(ctx); err != nil {
		return nil, err
	}
	wider := c.wider(ctx)
	for after := ""; ; {
		some, err := ask.Worlds(ctx, &mining.QueryWorldsRequest{After: after})
		if err != nil {
			return nil, plain(err)
		}
		if len(some.Worlds) == 0 {
			return v, c.openings(ctx, v, who)
		}
		for _, w := range some.Worlds {
			after = w.Id
			x := viewOf(w, r)
			if v.Mail == nil && x.Revision >= oldTop || !wider && x.Revision >= widestShown {
				x.Next = nil
			}
			if who != nil && w.Players > 0 {
				mine, err := ask.Stake(ctx, &mining.QueryStakeRequest{Id: w.Id, Player: who.String()})
				if err != nil {
					return nil, plain(err)
				}
				if mine.Stake != "0" {
					x.Stake = inWhole(mine.Stake)
				}
			}
			if v.Mail != nil && who != nil && w.Owner == who.String() && x.Settled {
				x.Carries = c.carrying(ctx, w.Id)
			}
			v.Worlds = append(v.Worlds, x)
		}
	}
}

// openings fills in which worlds have a planet, ask for one or could. A chain without planets has nothing to say.
func (c *chain) openings(ctx context.Context, v *gameView, who sdk.AccAddress) error {
	now, err := realm.NewQueryClient(c).Realm(ctx, &realm.QueryRealmRequest{})
	if err != nil || now.Realm.PlanetFee == "" {
		return nil
	}
	planets, asks, err := c.planets(ctx)
	if err != nil {
		return err
	}
	v.PlanetFee, v.LandFee = inWhole(now.Realm.PlanetFee), inWhole(now.Realm.MintFee)
	for i := range v.Worlds {
		w := &v.Worlds[i]
		for _, p := range planets {
			if p.World == w.ID && (w.Planet == nil || p.Joined) {
				w.Planet = &planetView{ID: p.Id, Name: planetName(p), Mine: who != nil && p.Founder == who.String(), Joined: p.Joined}
				if w.Planet.Mine && p.Continent() {
					w.Map = nearby(p, planets, who)
				}
			}
		}
		for _, a := range asks {
			if a.World == w.ID {
				w.Sought = &sought{ownName(a.Name, a.World, a.Adult), inWhole(a.Fee), who != nil && a.Owner == who.String()}
			}
		}
		if w.Side >= realm.Side && now.Planet.Joined {
			w.Joins = w.Planet == nil || !w.Planet.Joined
			continue
		}
		w.Opens = w.Planet == nil && w.Sought == nil && w.Settled && w.Side >= realm.PlanetBoard
	}
	return nil
}

// planetQuestion is what this wallet has to solve to find a planet.
func (c *chain) planetQuestion(ctx context.Context, who sdk.AccAddress, id string) (q realm.PlanetQuestion, err error) {
	_, asks, err := c.planets(ctx)
	if err != nil {
		return q, err
	}
	for _, a := range asks {
		if a.World == id {
			return realm.PlanetQuestion{Chain: c.ChainID, World: id, Board: a.Board, Solver: who.String()}, nil
		}
	}
	return q, notAsked("nobody asks for this planet now")
}

// percent writes hundredths of a percent.
func percent(hundredths uint32) string {
	return strconv.FormatFloat(float64(hundredths)/100, 'f', -1, 64)
}

// wider says whether boards grow past 512 by 512 here. A running chain learns that from a vote on a newer program.
func (c *chain) wider(ctx context.Context) bool {
	_, err := mining.NewQueryClient(c).Picture(ctx, &mining.QueryPictureRequest{})
	return err != nil && !strings.Contains(err.Error(), "unknown query path")
}

// oneWorld is a world with its board, and every generation of the match it began with.
type oneWorld struct {
	worldView
	Board  []byte   `json:"board"`            // one bit a cell, row by row, the lowest bit of each byte first. 512 by 512 cells of a wider one
	Boards []string `json:"boards,omitempty"` // 0 empty, 1 to 3 the player's colour, 4 Pip's
	Now    string   `json:"now,omitempty"`    // the board in the same colours, with 5 for other solvers' squares
	Points []byte   `json:"points,omitempty"` // a wider board as 512 by 512 points: how much lives there, 0 to 255
	Pips   []byte   `json:"pips,omitempty"`   // the same for Pip's squares and for Beep's, in a world from a lantern game
	Beeps  []byte   `json:"beeps,omitempty"`
	Held   []uint64 `json:"held,omitempty"`   // how many squares of a wider board the player, Pip and Beep hold
	Corner string   `json:"corner,omitempty"` // the last 32 by 32 squares of a wider board, where the next drawing begins, as Now
	Land   []byte   `json:"land,omitempty"`   // where life has been in its lantern game, a number for each square of the first 256 by 256: the website's marks
	Lamps  []byte   `json:"lamps,omitempty"`  // whose life lit each lantern of the game's last board: 0 for nobody, or a colour as in Now
	Done   uint64   `json:"done,omitempty"`   // the generation of a board that is played now
}

func (c *chain) oneWorld(ctx context.Context, id string) (*oneWorld, error) {
	ask := mining.NewQueryClient(c)
	rules, err := ask.Rules(ctx, &mining.QueryRulesRequest{})
	if err != nil {
		return nil, plain(err)
	}
	got, err := ask.World(ctx, &mining.QueryWorldRequest{Id: id})
	if err != nil {
		return nil, plain(err)
	}
	out := &oneWorld{worldView: viewOf(got.World, rules.Rules), Board: got.Board}
	if m := got.World.Match; m != nil && out.Settled {
		out.Boards = inDigits(m.Boards())
	}
	return out, nil
}

// shownInColour is the widest board of which this program works out whose squares they are.
const shownInColour = 512

// corner is where the owner draws on the next board (mining/hand.go).
func (c *chain) corner(ctx context.Context, w *oneWorld) (string, error) {
	const side, land = 32, 256
	last := uint32(w.Side/land - 1)
	got, err := mining.NewQueryClient(c).Piece(ctx, &mining.QueryPieceRequest{Id: w.ID, X: last, Y: last})
	if err != nil {
		return "", err
	}
	out := make([]byte, side*side)
	for i := range out {
		at := (land-side+i/side)*land + land - side + i%side
		on := func(cells []byte) bool { return cells[at/8]>>(at%8)&1 == 1 }
		switch {
		case !on(got.Board):
			out[i] = '0'
		case on(got.Pip):
			out[i] = '4'
		case on(got.Beep):
			out[i] = '5'
		default:
			out[i] = '0' + byte(w.Lanterns.Color)
		}
	}
	return string(out), nil
}

// picture is a world as it looks now, in colours. Of a wide board the chain says whose they are. Up to 512 by 512 the
// last board's life is played again, which works for every world.
func (c *chain) picture(ctx context.Context, id string) (*oneWorld, error) {
	w, err := c.oneWorld(ctx, id)
	if err != nil || !w.Settled {
		return w, err
	}
	var end []byte // the last board of its lantern game
	if w.Lanterns != nil {
		got, err := mining.NewQueryClient(c).World(ctx, &mining.QueryWorldRequest{Id: id})
		if err != nil {
			return nil, plain(err)
		}
		var parts []mining.LanternPart
		if parts, end, w.Land, err = lanternBoards(&got.World); err != nil {
			return nil, err
		}
		w.Lamps = parts[len(parts)-1].Lit
	}
	if w.Side > shownInColour || w.Playing != nil {
		got, err := mining.NewQueryClient(c).Picture(ctx, &mining.QueryPictureRequest{Id: id})
		if err == nil {
			w.Side, w.Points, w.Done = int(got.Side), got.Points, got.Done
			if w.Lanterns != nil {
				w.Pips, w.Beeps, w.Held = got.Pip, got.Beep, []uint64{got.Living - got.Pips - got.Beeps, got.Pips, got.Beeps}
				if w.Playing == nil {
					if w.Corner, err = c.corner(ctx, w); err != nil {
						return nil, plain(err)
					}
				}
			}
			return w, nil
		} else if w.Side > shownInColour {
			return nil, plain(err)
		} // a node that has just started has nothing of the new board yet, so the old one is shown
	}
	if w.Lanterns != nil && w.Revision == firstOfLanterns {
		w.Now = inDigits([][]byte{mining.WalkFirst(end, w.Walked)})[0]
		return w, nil
	}
	if w.Side == 32 && w.Boards != nil {
		w.Now = walked(w.Boards[len(w.Boards)-1], w.Walked)
		return w, nil
	}
	f, err := c.life(ctx, w, 1, int(w.Revision), int(w.Revision))
	if err != nil {
		return nil, err
	}
	w.Now = f.now()
	return w, nil
}

// walked is a first board, one digit a cell, so many generations later.
func walked(first string, generations uint64) string {
	if generations == 0 {
		return first
	}
	cells := []byte(first)
	for i := range cells {
		cells[i] -= '0'
	}
	return inDigits([][]byte{mining.WalkFirst(cells, generations)})[0]
}

// now is the last board of a film in colours, one digit a cell.
func (f *film) now() string {
	if len(f.Grown) == 0 {
		return walked(f.Boards[len(f.Boards)-1], f.Walked)
	}
	color := byte('3')
	if f.Lanterns != nil {
		color = '0' + byte(f.Lanterns.Color)
	} else if i := strings.IndexAny(f.Boards[0], "123"); i >= 0 {
		color = f.Boards[0][i]
	}
	g := f.Grown[len(f.Grown)-1]
	end := len(g.Boards) - 1
	out := make([]byte, g.Side*g.Side)
	for i := range out {
		on := func(cells []byte) bool { return cells[i/8]>>(i%8)&1 == 1 }
		switch {
		case !on(g.Boards[end]):
			out[i] = '0'
		case on(g.Pip[end]):
			out[i] = '4'
		case on(g.Solvers[end]):
			out[i] = '5'
		default:
			out[i] = color
		}
	}
	return string(out)
}

// mostSteps is how many steps the page shows of a bigger board: each generation of 64 by 64, fewer of a later one.
const mostSteps = 240

// firstPart is how often a world grows until it is as wide as it gets. Every later round is watched on its own.
const firstPart = 4

// played keeps what the page has replayed, so that a long history is worked out once.
var played mining.Known

// film is a part of a world's life, to watch. The first part is every generation of its first game and each wider board.
type film struct {
	oneWorld
	Grown []mining.Growth `json:"grown"`
}

func (c *chain) film(ctx context.Context, id string, round int) (*film, error) {
	w, err := c.oneWorld(ctx, id)
	if err != nil {
		return nil, err
	}
	if !w.Settled {
		return nil, errors.New("Pip answers in the next block. There is nothing to watch before that")
	}
	if round > firstPart {
		return c.life(ctx, w, mostSteps, round, round)
	}
	return c.life(ctx, w, mostSteps, 1, firstPart)
}

// life plays the growths "from" to "to" of a settled world again, with at most "most" steps of each board.
func (c *chain) life(ctx context.Context, w *oneWorld, most uint64, from, to int) (*film, error) {
	id := w.ID
	got, err := mining.NewQueryClient(c).World(ctx, &mining.QueryWorldRequest{Id: id})
	if err != nil {
		return nil, plain(err)
	}
	if got.World.Lanterns != nil {
		return c.lanternLife(ctx, w, got, most, from, to)
	}
	if w.Match == nil { // it came from the website, and the chain keeps the record of that game
		record, err := dukat.NewQueryClient(c).World(ctx, &dukat.QueryWorldRequest{Id: id})
		if err != nil {
			return nil, plain(err)
		}
		var b worldchain.Block
		if err := json.Unmarshal([]byte(record.World), &b); err != nil {
			return nil, err
		}
		w.Boards = inDigits((&mining.Match{Small: b.Small, Big: b.Big, Color: uint32(b.Color)}).Boards())
	}
	first := []byte(w.Boards[len(w.Boards)-1])
	for i := range first {
		first[i] -= '0'
	}
	grown, err := got.World.Growths(ctx, c.ChainID, first, got.Revisions, most, from, to, &played)
	if err != nil {
		return nil, err
	}
	w.Rounds = roundsOf(got.Revisions)
	return &film{*w, grown}, nil
}

// roundsOf counts how often a world grew without getting wider.
func roundsOf(all []mining.Revision) (n uint32) {
	for _, r := range all {
		if r.Side == 0 && r.Number > widestShown {
			n++
		}
	}
	return n
}

// firstOfLanterns is the revision of a world that has just come out of a lantern game.
const firstOfLanterns = 3

// lanternGames keeps the games this program has played again, by the world's ID. A page asks for the same one often.
var lanternGames sync.Map

type lanternGame struct {
	parts []mining.LanternPart
	end   []byte
	land  []byte
}

func lanternBoards(w *mining.World) (parts []mining.LanternPart, end, land []byte, err error) {
	if had, ok := lanternGames.Load(w.Id); ok {
		g := had.(lanternGame)
		return g.parts, slices.Clone(g.end), g.land, nil
	}
	end, parts, land, err = w.Lanterns.Watch()
	if err != nil {
		return nil, nil, nil, err
	}
	lanternGames.Store(w.Id, lanternGame{parts, end, land})
	return parts, slices.Clone(end), land, nil
}

// lanternLife is the life of a world that began with a lantern game: the six boards of the game, when the first part is
// asked for, and then every board it grew to.
func (c *chain) lanternLife(ctx context.Context, w *oneWorld, got *mining.QueryWorldResponse, most uint64, from, to int) (*film, error) {
	parts, end, land, err := lanternBoards(&got.World)
	if err != nil {
		return nil, err
	}
	w.Land = land
	grown, err := got.World.Growths(ctx, c.ChainID, end, got.Revisions, most, from, to, &played)
	if err != nil {
		return nil, err
	}
	if from == 1 {
		grown = append(mining.LanternFilm(parts, most), grown...)
	}
	w.Rounds = roundsOf(got.Revisions)
	return &film{*w, grown}, nil
}

// inDigits writes boards as text, one digit a cell.
func inDigits(boards [][]byte) (all []string) {
	for _, board := range boards {
		for i := range board {
			board[i] += '0'
		}
		all = append(all, string(board))
	}
	return all
}

// answered adds what the chain said to a player's transaction.
func (c *chain) answered(res *sdk.TxResponse, out object) error {
	data, err := hex.DecodeString(res.Data)
	if err != nil {
		return err
	}
	var all sdk.TxMsgData
	if err := all.Unmarshal(data); err != nil {
		return err
	}
	for _, any := range all.MsgResponses {
		switch any.TypeUrl {
		case sdk.MsgTypeURL(&mining.MsgPlayPipResponse{}):
			var x mining.MsgPlayPipResponse
			if err := x.Unmarshal(any.Value); err != nil {
				return err
			}
			out["world"] = x.Id
		case sdk.MsgTypeURL(&mining.MsgOpenLanternsResponse{}):
			var x mining.MsgOpenLanternsResponse
			if err := x.Unmarshal(any.Value); err != nil {
				return err
			}
			out["aside"] = inWhole(x.Aside)
		case sdk.MsgTypeURL(&mining.MsgLeaveLanternsResponse{}):
			var x mining.MsgLeaveLanternsResponse
			if err := x.Unmarshal(any.Value); err != nil {
				return err
			}
			out["back"] = inWhole(x.Back)
		case sdk.MsgTypeURL(&mining.MsgGrowLanternsResponse{}):
			var x mining.MsgGrowLanternsResponse
			if err := x.Unmarshal(any.Value); err != nil {
				return err
			}
			out["world"] = x.Id
		case sdk.MsgTypeURL(&mining.MsgMintWorldResponse{}):
			var x mining.MsgMintWorldResponse
			if err := x.Unmarshal(any.Value); err != nil {
				return err
			}
			out["world"] = x.Id
		case sdk.MsgTypeURL(&mining.MsgSolveWorldResponse{}):
			var x mining.MsgSolveWorldResponse
			if err := x.Unmarshal(any.Value); err != nil {
				return err
			}
			out["accepted"], out["paid"] = x.Accepted, inWhole(x.Paid)
		case sdk.MsgTypeURL(&realm.MsgCollectResponse{}):
			var x realm.MsgCollectResponse
			if err := x.Unmarshal(any.Value); err != nil {
				return err
			}
			out["goods"] = x.Goods
		case sdk.MsgTypeURL(&realm.MsgHelpBridgeResponse{}):
			var x realm.MsgHelpBridgeResponse
			if err := x.Unmarshal(any.Value); err != nil {
				return err
			}
			out["finished"] = x.Finished
		case sdk.MsgTypeURL(&realm.MsgLeaveBridgeResponse{}):
			var x realm.MsgLeaveBridgeResponse
			if err := x.Unmarshal(any.Value); err != nil {
				return err
			}
			out["goods"] = x.Goods
		case sdk.MsgTypeURL(&realm.MsgBuildResponse{}):
			var x realm.MsgBuildResponse
			if err := x.Unmarshal(any.Value); err != nil {
				return err
			}
			out["size"] = x.Size_
		case sdk.MsgTypeURL(&realm.MsgDrillResponse{}):
			var x realm.MsgDrillResponse
			if err := x.Unmarshal(any.Value); err != nil {
				return err
			}
			out["hoplites"] = x.Hoplites
		case sdk.MsgTypeURL(&realm.MsgFindPlanetResponse{}):
			var x realm.MsgFindPlanetResponse
			if err := x.Unmarshal(any.Value); err != nil {
				return err
			}
			out["planet"] = x.Planet
		case sdk.MsgTypeURL(&realm.MsgSailResponse{}):
			var x realm.MsgSailResponse
			if err := x.Unmarshal(any.Value); err != nil {
				return err
			}
			out["first"], out["planet"], out["found"] = x.First, x.Planet, x.Found
		case sdk.MsgTypeURL(&realm.MsgTripResponse{}):
			var x realm.MsgTripResponse
			if err := x.Unmarshal(any.Value); err != nil {
				return err
			}
			out["lands"], out["animals"], out["moved"], out["late"] = len(x.Lands), len(x.Animals), len(x.Moved), x.Late
			out["conquered"] = x.Conquered
		}
	}
	return nil
}

// ---------- in the terminal ----------

var colours = []string{"red", "green", "blue"}

// addWorlds gives the terminal what the game page does.
func (p *program) addWorlds(root *cobra.Command) {
	game := &cobra.Command{Use: "world", Short: "Play Pip, and own, grow and mine worlds",
		Long: "Play Pip, and own, grow and mine worlds of the Game of Life.\n" +
			"WORLD is the ID that \"dukat-wallet world list\" shows. Its first letters are enough."}
	root.AddCommand(game)
	add := func(use, short string, args cobra.PositionalArgs, run func(context.Context, []string) error) {
		game.AddCommand(&cobra.Command{Use: use, Short: short, Args: args, RunE: func(c *cobra.Command, a []string) error { return run(c.Context(), a) }})
	}
	add("list [WALLET]", "Show the worlds on the chain, or a wallet's own", cobra.MaximumNArgs(1), p.worlds)
	add("bring WALLET FILE", "Bring a finished world you saved from the game to the chain", cobra.ExactArgs(2), p.bringWorld)
	add("play WALLET red|green|blue few|same|more [SMALL BIG]", "Play one match against Pip. On a chain from before \"fairer-pip\" say lives or dies", func(c *cobra.Command, a []string) error {
		if len(a) != 3 && len(a) != 5 {
			return errors.New("say a wallet, a colour, and few, same or more. Two drawings of 0 and 1 may follow, with 64 and 256 squares")
		}
		return nil
	}, p.play)
	// Everything below is about one world.
	about := func(use, short string, args cobra.PositionalArgs, run func(ctx context.Context, g *gameView, w worldView, a []string) error) {
		add(use, short, args, func(ctx context.Context, a []string) error {
			who, err := find(p.dir, a[0])
			if err != nil {
				return err
			}
			c, err := dial(ctx, p.node)
			if err != nil {
				return err
			}
			g, err := c.game(ctx, who)
			if err != nil {
				return err
			}
			w, err := pickWorld(g.Worlds, a[1])
			if err != nil {
				return err
			}
			return run(ctx, g, w, a)
		})
	}
	two := cobra.ExactArgs(2)
	about("open WALLET WORLD", "Ask others to grow your world, and set the fee aside", two, func(ctx context.Context, g *gameView, w worldView, a []string) error {
		if w.Asked != nil {
			return errors.New("this world is asking already")
		}
		if w.Playing != nil {
			return errors.New("the chain is still playing this world's board. Ask again when it is done")
		}
		if w.Next == nil && w.Generations > 0 {
			return errors.New("this world has the biggest board there is on this chain")
		}
		if w.Next == nil {
			return errors.New("nothing lived in this world, so it cannot grow")
		}
		return p.do(ctx, a[0], intent{Do: "open_world", World: w.ID, MaxFee: w.Next.MaxFee},
			fmt.Sprintf("Ask for %s, and set %s aside, two thirds of it for whoever finds it", w.Next.task(), w.Next.Fee))
	})
	about("close WALLET WORLD", "Stop asking, and take the fee back", two, func(ctx context.Context, _ *gameView, w worldView, a []string) error {
		return p.do(ctx, a[0], intent{Do: "close_world", World: w.ID}, "Close the request of world "+w.ID+" and take the fee back")
	})
	about("auto WALLET WORLD [DEPOSIT]", "Let your world grow by itself when the waiting fees cover the cost", cobra.RangeArgs(2, 3), func(ctx context.Context, _ *gameView, w worldView, a []string) error {
		in := intent{Do: "automate_world", World: w.ID}
		words := "Let world " + w.ID + " grow by itself"
		if len(a) == 3 {
			n, err := amount(a[2])
			if err != nil {
				return err
			}
			in.Amount = a[2]
			words += ", and put " + inDukaty(n.Amount) + " into its deposit"
		}
		return p.do(ctx, a[0], in, words+". It asks for a bigger board each time your part of the waiting fees covers the cost. A part of what it earns refills the deposit. You can pause at any time and take the rest back")
	})
	about("pause WALLET WORLD", "Stop that, and take the unused deposit back", two, func(ctx context.Context, _ *gameView, w worldView, a []string) error {
		return p.do(ctx, a[0], intent{Do: "pause_world", World: w.ID}, "World "+w.ID+" no longer grows by itself, and its unused deposit comes back. A request that is open already goes on")
	})
	about("collect WALLET WORLD", "Take what your world has earned by carrying payments", two, func(ctx context.Context, _ *gameView, w worldView, a []string) error {
		return p.do(ctx, a[0], intent{Do: "collect_world", World: w.ID}, "Collect what world "+w.ID+" has earned")
	})
	about("give WALLET WORLD TO", "Give your world away", cobra.ExactArgs(3), func(ctx context.Context, _ *gameView, w worldView, a []string) error {
		to, err := find(p.dir, a[2])
		if err != nil {
			return err
		}
		return p.do(ctx, a[0], intent{Do: "give_world", World: w.ID, To: to.String()}, fmt.Sprintf("Give world %s to %s. Only they can give it back", w.ID, to))
	})
	about("join WALLET WORLD AMOUNT", "Put a stake behind a world, so you may solve it", cobra.ExactArgs(3), func(ctx context.Context, g *gameView, w worldView, a []string) error {
		n, err := amount(a[2])
		if err != nil {
			return err
		}
		return p.do(ctx, a[0], intent{Do: "join_world", World: w.ID, Amount: a[2]},
			fmt.Sprintf("Stake %s behind world %s. You can take it back at any time, and it arrives 7 days later. A false answer burns %s%% of it", inDukaty(n.Amount), w.ID, g.Burned))
	})
	about("leave WALLET WORLD", "Take your stake back", two, func(ctx context.Context, _ *gameView, w worldView, a []string) error {
		return p.do(ctx, a[0], intent{Do: "leave_world", World: w.ID}, "Take your stake back from world "+w.ID+". It arrives 7 days later")
	})
	about("mine WALLET WORLD", "Look for the board an owner asks for, and hand it in", two, p.mine)
}

// pickWorld finds a world by the first letters of its ID.
func pickWorld(all []worldView, start string) (worldView, error) {
	var found []worldView
	for _, w := range all {
		if start != "" && strings.HasPrefix(w.ID, strings.ToLower(start)) {
			found = append(found, w)
		}
	}
	if len(found) != 1 {
		return worldView{}, fmt.Errorf("there is not exactly one world whose ID begins with %q. \"dukat-wallet world list\" shows them", start)
	}
	return found[0], nil
}

func (p *program) worlds(ctx context.Context, a []string) error {
	var who sdk.AccAddress
	if len(a) > 0 {
		var err error
		if who, err = find(p.dir, a[0]); err != nil {
			return err
		}
	}
	c, err := dial(ctx, p.node)
	if err != nil {
		return err
	}
	g, err := c.game(ctx, who)
	if err != nil {
		return err
	}
	shown := 0
	for _, w := range g.Worlds {
		if who != nil && w.Owner != who.String() && w.Stake == "" {
			continue
		}
		shown++
		fmt.Printf("%s\n   %d by %d, %d generations, owner %s\n", w.ID, w.Side, w.Side, w.Generations, w.Owner)
		switch m := w.Match; {
		case !w.Settled:
			fmt.Println("   Pip answers in the next block")
		case m != nil:
			fmt.Printf("   The match: player %d, Pip %d\n", m.Points, m.PipPoints)
		case w.Lanterns != nil:
			fmt.Printf("   The lantern game: %d of %d rounds won, %d stars, %d%% land\n", w.Lanterns.Won, len(w.Lanterns.Rounds), w.Lanterns.Stars, w.Lanterns.Land)
		}
		if p := w.Playing; p != nil {
			fmt.Printf("   The chain is playing its board of %d by %d: generation %d of %d\n", p.Side, p.Side, p.Done, p.Of)
		}
		if w.Asked != nil {
			fmt.Printf("   Wants %s. Pays %s. Players with a stake: %d\n", w.Asked.task(), w.Asked.Fee, w.Players)
		}
		if w.Stake != "" {
			fmt.Println("   Your stake:", w.Stake)
		}
		if w.Carries != nil {
			fmt.Print(w.Carries.words())
		}
	}
	if shown == 0 {
		fmt.Println("There is no world here yet. \"world play\" makes one, and \"world bring\" takes one from the game.")
	}
	return nil
}

// words says the same as the page.
func (k *carries) words() string {
	state := fmt.Sprintf("room for %d more", k.Room)
	if k.Rests {
		state = "it rests until it grows"
	}
	s := fmt.Sprintf("   Carried %d payments, %s. Your part of the next fee: %d%%. Earned: %s\n", k.Carried, state, k.Share, k.Earned)
	if k.Cost == "" {
		return s
	}
	s += fmt.Sprintf("   Waiting: %d of at most %d payments, worth %s to you. Growing costs %s, and Pip's purse gives %s of it\n", k.Waiting, k.MostWaiting, k.Worth, k.Cost, k.Helps)
	if why := map[string]string{"alive": "it still has room", "growing": "it is growing now", "waiting": "the waiting fees do not cover the cost yet",
		"deposit": "the deposit is too small. Add to it with \"world auto\""}[k.Holds]; k.Automatic {
		s += "   Grows by itself. Deposit: " + k.Deposit
		if why != "" {
			s += ". Now: " + why
		}
		s += "\n"
	}
	return s
}

func (p *program) bringWorld(ctx context.Context, a []string) error {
	info, err := os.Stat(a[1])
	if err != nil {
		return err
	}
	if info.Size() > maxAsk {
		return errors.New("this file is too big for a saved world")
	}
	data, err := os.ReadFile(a[1])
	if err != nil {
		return err
	}
	all, err := history(string(data))
	if err != nil {
		return err
	}
	c, err := dial(ctx, p.node)
	if err != nil {
		return err
	}
	g, err := c.game(ctx, nil)
	if err != nil {
		return err
	}
	last := all[len(all)-1]
	out, err := p.carry(ctx, a[0], intent{Do: "bring_world", File: string(data)}, fmt.Sprintf(
		"Bring a finished world to the chain. Its last board is %d by %d.\n"+
			"Its drawings and your address then stay on the chain for good, and everyone can see them. The NFT costs %s, which is burned",
		32<<last.Level, 32<<last.Level, g.MintFee))
	if err == nil && out["world"] != nil {
		fmt.Println("Your world:", out["world"])
	}
	return err
}

// prophecies are the words for how many squares live at the end, beside the start. The last two are for a chain from
// before the version "fairer-pip", which asks only whether anything lives.
var prophecies = map[string]string{"few": "far fewer squares", "same": "about as many squares", "more": "clearly more squares",
	"lives": "life goes on", "dies": "life dies out"}

// foretells says whether a chain takes this prophecy. One that lets owners draw at a growth ("hand") has "fairer-pip".
func foretells(guess string, hand uint32) error {
	if old := guess == "lives" || guess == "dies"; hand > 0 && (old || prophecies[guess] == "") {
		return errors.New("a prophecy is few, same or more")
	} else if hand == 0 && !old {
		return errors.New("this chain has an older version, where a prophecy is lives or dies")
	}
	return nil
}

func (p *program) play(ctx context.Context, a []string) error {
	in := intent{Do: "play", Guess: a[2]}
	for i, name := range colours {
		if name == a[1] {
			in.Color = uint32(i + 1)
		}
	}
	if in.Color == 0 {
		return errors.New("a colour is red, green or blue")
	}
	if len(a) == 5 {
		in.Small, in.Big = a[3], a[4]
	} else {
		in.Small, in.Big = draw(8), draw(16)
	}
	w, _, err := p.own(a[0])
	if err != nil {
		return err
	}
	c, err := dial(ctx, p.node)
	if err != nil {
		return err
	}
	g, err := c.game(ctx, nil)
	if err != nil {
		return err
	}
	if err := foretells(in.Guess, g.Hand); err != nil {
		return err
	}
	w.say("%s\n%s", picture(in.Small, 8), picture(in.Big, 16))
	out, err := p.carry(ctx, a[0], in, fmt.Sprintf("Play Pip with these two drawings, in %s. Your prophecy for after 24 generations, beside the start: %s.\n"+
		"The world becomes your NFT for %s, which is burned. You win points, never coins", a[1], prophecies[in.Guess], g.MintFee))
	if err != nil {
		return err
	}
	id, _ := out["world"].(string)
	fmt.Println("Your world:", id)
	fmt.Println("Pip draws in the next block.")
	ctx, stop := context.WithTimeout(ctx, time.Minute)
	defer stop()
	for {
		got, err := c.oneWorld(ctx, id)
		if err != nil {
			return err
		}
		if m := got.Match; got.Settled && m != nil {
			winner := map[string]string{"player": "You win", "pip": "Pip wins", "draw": "A draw"}[m.Winner]
			fmt.Printf("%s. You have %d points, Pip has %d. The world ran for %d generations.\n", winner, m.Points, m.PipPoints, got.Generations)
			return nil
		}
		select {
		case <-ctx.Done():
			return errors.New("the next block takes long. \"dukat-wallet world list\" shows the match later")
		case <-time.After(time.Second):
		}
	}
}

// draw makes a drawing by chance, with about a third of its squares alive.
func draw(n int) string {
	cells := make([]byte, n*n)
	for i := range cells {
		cells[i] = '0'
		if rand.IntN(4) == 0 {
			cells[i] = '1'
		}
	}
	return string(cells)
}

func picture(cells string, n int) string {
	if len(cells) != n*n {
		return "" // the chain says what is wrong with it
	}
	var b strings.Builder
	for y := range n {
		b.WriteString("\n  " + strings.NewReplacer("0", "· ", "1", "■ ").Replace(cells[y*n:(y+1)*n]))
	}
	return b.String()
}

func (p *program) mine(ctx context.Context, g *gameView, w worldView, a []string) error {
	_, who, err := p.own(a[0])
	if err != nil {
		return err
	}
	if w.Stake == "" {
		return fmt.Errorf("put a stake behind this world first: dukat-wallet world join %s %s %s", a[0], a[1], strings.TrimSuffix(g.MinStake, " DUKT"))
	}
	c, err := dial(ctx, p.node)
	if err != nil {
		return err
	}
	question, err := c.puzzle(ctx, who, w.ID)
	if err != nil {
		return err
	}
	fmt.Printf("Looking for %s. Ctrl+C stops it.\n", w.Asked.task())
	var tries atomic.Uint64
	began := time.Now()
	nonce, err := seekCalmly(ctx, question, processors(), &tries)
	if err != nil {
		return err
	}
	fmt.Printf("Found after %d tries in %s.\n", tries.Load(), time.Since(began).Round(time.Second/10))
	out, err := p.carry(ctx, a[0], intent{Do: "solve_world", World: w.ID, Nonce: nonce}, fmt.Sprintf("Hand in the board for world %s. It pays %s", w.ID, w.Asked.Fee))
	if err != nil {
		return err
	}
	if out["accepted"] != true {
		return errors.New("the chain did not accept this board, and a part of your stake was burned")
	}
	fmt.Println("That is the answer. You were paid", out["paid"])
	return nil
}
