package mining

import (
	"bytes"
	"context"
	"encoding/binary"
	"fmt"

	"cosmossdk.io/math"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// The lantern game, move by move. Every decision is a transaction of its own: the player's drawing, Pip's answer, Beep's
// answer, the same again at half-time, and then the growth to the next board. The chain holds the board, so nobody can
// move out of turn, draw where it is not allowed, take a move back or try drawings until one suits.
//
//	open -> chance -> draw -> chance -> pip -> beep -> draw -> chance -> pip -> beep -> grow -> draw -> ...
//
// Chance is the beginning of a block (chance.go). Nobody holds a key for Pip or for Beep, and none is needed: their
// answers follow from the board and from the chance, so it does not matter who sends them.

const (
	nextChance = "chance"
	nextDraw   = "draw"
	nextPip    = "pip"
	nextBeep   = "beep"
	nextGrow   = "grow"
)

// lanternPrices is what each board costs when it opens, in micro-dukáty: 1, 2, 3, 4, 5 and 6 groše. One groš of the last
// is the Charter's fee for recording the world. It waits until the world is there.
var lanternPrices = [lanternBoards]int64{10_000, 20_000, 30_000, 40_000, 50_000, 50_000}

const (
	// lanternFees is set aside for the network's fees, in micro-dukáty. What is left of it goes back.
	lanternFees = 60_000
	// roundFees is the same for a round on a wide board.
	roundFees = 50_000
	// mostMoveFee is the most that a game pays for one of its moves.
	mostMoveFee = 20_000
	mostWaiting = 50
)

// roundGas is what a move of a wide round asks for beside its work: for reading what lives there twice, once when the game
// pays and once for the move, and for writing it down. The fullest board takes about 2,460,000 (writeSides).
const roundGas = 2_750_000

// What each move costs the validators to work out, on each of the six boards. A round on a wider one costs what the sixth does.
var (
	drawGas   = [lanternBoards]uint64{5_000, 5_000, 5_000, 5_000, 5_000, 10_000}
	decideGas = [lanternBoards]uint64{20_000, 20_000, 60_000, 60_000, 150_000, 500_000}
	runGas    = [lanternBoards]uint64{5_000, 5_000, 15_000, 40_000, 400_000, 4_000_000}
)

// LanternPrice is what a board costs when it opens, from 0, in micro-dukáty: 7 to 12 groše after the sixth. There is none after
// the last.
func LanternPrice(board uint32) int64 {
	if board >= planetBoards {
		return 0
	}
	if board >= lanternBoards {
		return int64(board+1) * 10_000
	}
	return lanternPrices[board]
}

// LanternAside is what a game sets aside when it begins, in micro-dukáty: for the boards, besides the fee for the NFT, and
// for the network's fees. A round on a wide board, whose number is above 5, sets aside its own price only.
func LanternAside(board uint32) (boards, fees int64) {
	if board >= lanternBoards {
		return LanternPrice(board), roundFees
	}
	for _, price := range lanternPrices {
		boards += price
	}
	return boards, lanternFees
}

// MoveGas is what a move asks for, with a little room. A program cannot try out Beep's answer while Pip's is still on the
// way, so it reads the number here. It is 0 for any other message.
func MoveGas(msg sdk.Msg) uint64 {
	board, work, side := uint32(0), uint64(0), 1
	if m, ok := msg.(*MsgGrowLanterns); ok && m.Board >= lanternBoards {
		return roundGas + runGas[lanternBoards-1]
	}
	switch m := msg.(type) {
	case *MsgDrawLanterns:
		board = m.Board
	case *MsgDecideLanterns:
		board = m.Board
		work = decideGas[min(board, lanternBoards-1)]
		if m.Who == nextBeep && m.Half == 0 {
			work += runGas[min(board, lanternBoards-1)]
		}
	case *MsgGrowLanterns:
		if board = m.Board; board < lanternBoards-1 {
			work, side = runGas[board], 2 // it writes down the next board
		} else {
			work = lanternGas
		}
	default:
		return 0
	}
	if board >= planetBoards {
		return 0
	}
	if board >= lanternBoards {
		return roundGas + work
	}
	side *= lanternSteps[board].side
	kept := 0 // the drawings that lie beside the board
	for _, s := range lanternSteps[:board+1] {
		kept += 4 * s.ink
	}
	return 130_000 + work + uint64(18*side*side+40*kept)
}

func gameKey(player sdk.AccAddress) []byte { return key(gamePrefix, "", player...) }

var (
	gamePrefix = []byte{0x11} // the lantern game each player has begun
	duePrefix  = []byte{0x22} // the games that wait for Pip or Beep: since which block, and the player
	// leftPrefix is what each game has left for fees, once it has paid for a move. It has a place of its own, so that a payment
	// does not write the whole game down.
	leftPrefix = []byte{0x23}
)

func leftKey(player sdk.AccAddress) []byte { return key(leftPrefix, "", player...) }

// openGame is the game a player has begun.
func (k Keeper) openGame(ctx context.Context, player sdk.AccAddress) (g LanternGame, err error) {
	found, err := k.load(ctx, gameKey(player), &g)
	if err == nil && !found {
		err = sdkerrors.ErrNotFound.Wrap("this player has no open game")
	}
	if err != nil {
		return g, err
	}
	left, err := k.store.OpenKVStore(ctx).Get(leftKey(player))
	if left != nil {
		g.Fees = string(left)
	}
	return g, err
}

// micro reads an amount this file wrote.
func micro(text string) math.Int {
	if n, ok := math.NewIntFromString(text); ok {
		return n
	}
	return math.ZeroInt()
}

func (s server) OpenLanterns(ctx context.Context, msg *MsgOpenLanterns) (*MsgOpenLanternsResponse, error) {
	player, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	if msg.World == "" && (msg.Color < 1 || msg.Color > 3) {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("the colour is 1, 2 or 3")
	}
	if err := s.games.MayPlay(ctx); err != nil {
		return nil, err
	}
	if old, err := s.openGame(ctx, player); err == nil {
		if _, err := s.leaveGame(ctx, player, old); err != nil {
			return nil, err
		}
	} else if !sdkerrors.ErrNotFound.Is(err) {
		return nil, err
	}
	g := LanternGame{Height: sdk.UnwrapSDKContext(ctx).BlockHeight(), Key: msg.Key, Color: msg.Color, Next: nextChance, Fees: "0"}
	if msg.World != "" { // a round on a board of a world that is there
		w, board, err := s.roundWorld(ctx, player, msg.World)
		if err != nil {
			return nil, err
		}
		if board != msg.Board {
			return nil, sdkerrors.ErrInvalidRequest.Wrapf("the lanterns of board %d wait", board)
		}
		g.On, g.Board, g.Color = w.Id, board, w.Lanterns.Color
	}
	if msg.Key != "" {
		who, err := address("key", msg.Key)
		if err != nil {
			return nil, err
		}
		if err := s.accounts.Begin(ctx, who); err != nil {
			return nil, err
		}
		g.Fees = fmt.Sprint(lanternFees)
		if g.On != "" {
			g.Fees = fmt.Sprint(roundFees)
		}
	}
	rules, err := s.rules(ctx)
	if err != nil {
		return nil, err
	}
	aside := math.NewInt(LanternPrice(g.Board))
	if g.On == "" {
		aside = micro(rules.MintFee)
		for _, price := range lanternPrices {
			aside = aside.AddRaw(price)
		}
	}
	g.Aside = aside.String()
	all := aside.Add(micro(g.Fees))
	if err := s.bank.SendCoinsFromAccountToModule(ctx, player, ModuleName, coins(all)); err != nil {
		return nil, err
	}
	if err := s.payBoard(ctx, &g); err != nil {
		return nil, err
	}
	if err := s.wait(ctx, gameWaits, player); err != nil {
		return nil, err
	}
	tell(ctx, "lanterns_opened", player, g)
	return &MsgOpenLanternsResponse{Aside: all.String()}, s.keep(ctx, player, &g)
}

// payBoard shares out the price of the board that opens now: two thirds to the validators, who play every move, and one
// third to the contributors' pool.
func (k Keeper) payBoard(ctx context.Context, g *LanternGame) error {
	price := math.NewInt(LanternPrice(g.Board))
	pool := price.QuoRaw(3)
	g.Aside = micro(g.Aside).Sub(price).String()
	if err := k.bank.SendCoinsFromModuleToModule(ctx, ModuleName, authtypes.FeeCollectorName, coins(price.Sub(pool))); err != nil {
		return err
	}
	return k.bank.SendCoinsFromModuleToModule(ctx, ModuleName, dukat.ContributorsName, coins(pool))
}

// leaveGame ends a game and gives back what it has not cost.
func (k Keeper) leaveGame(ctx context.Context, player sdk.AccAddress, g LanternGame) (math.Int, error) {
	back := micro(g.Aside).Add(micro(g.Fees))
	if back.IsPositive() {
		if err := k.bank.SendCoinsFromModuleToAccount(ctx, ModuleName, player, coins(back)); err != nil {
			return back, err
		}
	}
	kv := k.store.OpenKVStore(ctx)
	if g.Due > 0 {
		if err := kv.Delete(dueKey(g.Due, player)); err != nil {
			return back, err
		}
	}
	if err := kv.Delete(leftKey(player)); err != nil {
		return back, err
	}
	return back, kv.Delete(gameKey(player))
}

// gameRolled gives a game the chance it waits for: its world and how Beep plays, or the seed for an answer.
func (k Keeper) gameRolled(ctx context.Context, player sdk.AccAddress, chance []byte) error {
	g, err := k.openGame(ctx, player)
	if sdkerrors.ErrNotFound.Is(err) || err == nil && g.Next != nextChance {
		return nil // its player has left it in the same block
	}
	if err != nil {
		return err
	}
	if len(g.Drawings) == 0 && g.On != "" {
		if _, _, err := k.roundWorld(ctx, player, g.On); err != nil { // given away since. An error here would stop the chain
			_, err := k.leaveGame(ctx, player, g)
			return err
		}
		if err := k.beginRound(ctx, player, &g, chance); err != nil {
			return err
		}
	} else if len(g.Drawings) == 0 {
		g.World = uint32(binary.BigEndian.Uint64(chance) % lanternWorlds)
		if g.Beep, err = k.beepsWay(ctx, player, g.World, chance[8]); err != nil {
			return err
		}
		g.Next, g.Squares = nextDraw, packSides(make([]byte, firstLantern*firstLantern))
	} else {
		d, seed := g.drawing(), binary.BigEndian.Uint32(chance)
		if g.Half == 0 {
			d.Seed = seed
		} else {
			d.HalfSeed = seed
		}
		g.Next = nextPip
	}
	tell(ctx, "lanterns_rolled", player, g, sdk.NewAttribute("chance", fmt.Sprintf("%x", chance)))
	return k.keep(ctx, player, &g)
}

// due loads a game for a move, and refuses one that is not its turn.
func (k Keeper) due(ctx context.Context, player, next string, board, half uint32) (sdk.AccAddress, LanternGame, error) {
	who, err := address("player", player)
	if err != nil {
		return nil, LanternGame{}, err
	}
	g, err := k.openGame(ctx, who)
	if err == nil && (g.Next != next || g.Board != board || g.Half != half) {
		err = sdkerrors.ErrInvalidRequest.Wrapf("this is not the next move: the game is on board %d, half %d, and waits for %q", g.Board, g.Half, g.Next)
	}
	return who, g, err
}

func (g LanternGame) mayMove(sender, player string) error {
	if sender != player && (g.Key == "" || sender != g.Key) {
		return sdkerrors.ErrUnauthorized.Wrap("only the player and the key of this game make its moves")
	}
	return nil
}

// drawing is what was drawn on the board of now, or nil before that.
func (g LanternGame) drawing() *LanternDrawing {
	if at := len(g.Rounds); at < len(g.Drawings) {
		return &g.Drawings[at]
	}
	return nil
}

// now is the board of a game as it stands.
func (g LanternGame) now() *lanternBoard {
	var b *lanternBoard
	if g.On != "" {
		b = roundBoard(g)
	} else {
		b = boardOf(g.World, int(g.Board), byte(g.Color), g.Beep, unpackSides(g.Squares, byte(g.Color)))
	}
	for i, side := range g.Lit {
		b.lit[i] = [4]byte{0, byte(g.Color), pipCell, beepCell}[side]
	}
	if d := g.drawing(); d != nil {
		b.used = len(d.Drawn) / squareSize(b.side)
	}
	return b
}

func dueKey(since int64, player sdk.AccAddress) []byte {
	return append(binary.BigEndian.AppendUint64(append([]byte{}, duePrefix...), uint64(since)), player...)
}

// keep saves a game, and lists it while an answer of Pip or Beep is due.
func (k Keeper) keep(ctx context.Context, player sdk.AccAddress, g *LanternGame) error {
	kv, waits := k.store.OpenKVStore(ctx), g.Next == nextPip || g.Next == nextBeep
	if waits && g.Due == 0 {
		g.Due = sdk.UnwrapSDKContext(ctx).BlockHeight()
		if err := kv.Set(dueKey(g.Due, player), []byte{1}); err != nil {
			return err
		}
	} else if !waits && g.Due > 0 {
		if err := kv.Delete(dueKey(g.Due, player)); err != nil {
			return err
		}
		g.Due = 0
	}
	return k.save(ctx, gameKey(player), g)
}

// sixth is the board whose work the board of now takes: a wide round is as much as the sixth.
func (g LanternGame) sixth() int { return int(min(g.Board, lanternBoards-1)) }

// put writes a board down in its game.
func (g *LanternGame) put(b *lanternBoard) {
	if g.Lit = nil; g.On != "" {
		g.Squares = writeSides(b.board)
	} else {
		g.Squares = packSides(b.board)
	}
	for _, cell := range b.lit {
		g.Lit = append(g.Lit, sideOf(cell))
	}
}

func (s server) DrawLanterns(ctx context.Context, msg *MsgDrawLanterns) (*MsgDrawLanternsResponse, error) {
	player, g, err := s.due(ctx, msg.Player, nextDraw, msg.Board, msg.Half)
	if err != nil {
		return nil, err
	}
	if err := g.mayMove(msg.Sender, msg.Player); err != nil {
		return nil, err
	}
	if err := s.games.MayPlay(ctx); err != nil {
		return nil, err
	}
	sdk.UnwrapSDKContext(ctx).GasMeter().ConsumeGas(drawGas[g.sixth()], "check a drawing")
	b := g.now()
	if err := b.lay(msg.Squares, int(g.Half)); err != nil {
		return nil, err
	}
	if g.Half == 0 {
		g.Drawings = append(g.Drawings, LanternDrawing{Drawn: msg.Squares})
	} else {
		g.drawing().Added = msg.Squares
	}
	g.put(b)
	g.Next = nextChance
	if err := s.wait(ctx, gameWaits, player); err != nil {
		return nil, err
	}
	tell(ctx, "lanterns_drawn", player, g, sdk.NewAttribute("squares", fmt.Sprint(len(msg.Squares)/squareSize(b.side))))
	return &MsgDrawLanternsResponse{}, s.keep(ctx, player, &g)
}

func (s server) DecideLanterns(ctx context.Context, msg *MsgDecideLanterns) (*MsgDecideLanternsResponse, error) {
	if msg.Who != nextPip && msg.Who != nextBeep {
		return nil, sdkerrors.ErrInvalidRequest.Wrap(`"pip" or "beep" decides`)
	}
	player, g, err := s.due(ctx, msg.Player, msg.Who, msg.Board, msg.Half)
	if err != nil {
		return nil, err
	}
	meter := sdk.UnwrapSDKContext(ctx).GasMeter()
	meter.ConsumeGas(decideGas[g.sixth()], "choose among drawings")
	b, cell, half := g.now(), byte(pipCell), int(g.Half)
	if msg.Who == nextBeep {
		cell = beepCell
	}
	before, seed := b.board, g.drawing().Seed
	if half == 1 {
		seed = g.drawing().HalfSeed
	}
	b.decide(cell, half, seed)
	var chosen []byte
	for i, v := range b.board {
		if v == cell && before[i] == 0 {
			if b.side > 256 {
				chosen = append(chosen, byte(i>>16))
			}
			chosen = binary.BigEndian.AppendUint16(chosen, uint16(i))
		}
	}
	switch {
	case cell == pipCell:
		g.Next = nextBeep
	case half == 0: // everybody has drawn, and the board lives until half-time
		meter.ConsumeGas(runGas[g.sixth()], "play half a round")
		b.run(0, nil)
		g.Next, g.Half = nextDraw, 1
	default:
		g.Next = nextGrow
	}
	g.put(b)
	tell(ctx, "lanterns_decided", player, g, sdk.NewAttribute("who", msg.Who), sdk.NewAttribute("of_half", fmt.Sprint(half)), sdk.NewAttribute("seed", fmt.Sprint(seed)),
		sdk.NewAttribute("plan", fmt.Sprint(g.Beep.Plan)), sdk.NewAttribute("squares", fmt.Sprint(len(chosen)/squareSize(b.side))))
	return &MsgDecideLanternsResponse{Seed: seed, Squares: chosen}, s.keep(ctx, player, &g)
}

func (s server) GrowLanterns(ctx context.Context, msg *MsgGrowLanterns) (*MsgGrowLanternsResponse, error) {
	player, g, err := s.due(ctx, msg.Player, nextGrow, msg.Board, 1)
	if err != nil {
		return nil, err
	}
	if err := g.mayMove(msg.Sender, msg.Player); err != nil {
		return nil, err
	}
	if err := s.games.MayPlay(ctx); err != nil {
		return nil, err
	}
	if g.Board == lanternBoards-1 {
		return s.finish(ctx, player, g)
	}
	sdk.UnwrapSDKContext(ctx).GasMeter().ConsumeGas(runGas[g.sixth()], "play half a round")
	if g.On != "" {
		return s.endRound(ctx, player, g)
	}
	b := g.now()
	b.run(1, nil)
	round, _ := b.ended()
	g.Rounds = append(g.Rounds, round)
	g.Board, g.Half, g.Next, g.Squares, g.Lit = g.Board+1, 0, nextDraw, packSides(b.grown()), nil
	if err := s.payBoard(ctx, &g); err != nil {
		return nil, err
	}
	tell(ctx, "lanterns_grown", player, g, sdk.NewAttribute("won", fmt.Sprint(round.Won)))
	return &MsgGrowLanternsResponse{Round: round}, s.keep(ctx, player, &g)
}

// finish plays the last half, and makes the last board a world. The chain plays the whole game again for that, from its
// drawings and its seeds, as anyone can later. Points and stars stay on the NFT, and no coin rides on them.
func (s server) finish(ctx context.Context, player sdk.AccAddress, open LanternGame) (*MsgGrowLanternsResponse, error) {
	now, kv := sdk.UnwrapSDKContext(ctx), s.store.OpenKVStore(ctx)
	now.GasMeter().ConsumeGas(lanternGas, "replay a lantern game")
	g := Lanterns{Player: player.String(), World: open.World, Color: open.Color, Drawings: open.Drawings, Beep: open.Beep}
	end, parts, marks, held, err := g.play()
	if err != nil {
		return nil, err
	}
	if !bytes.Equal(packSides(parts[len(parts)-1].Board), open.Squares) {
		return nil, sdkerrors.ErrLogic.Wrap("the replay came to another board")
	}
	id := g.id(now.ChainID())
	if there, err := kv.Has(key(worldPrefix, id)); err != nil {
		return nil, err
	} else if there {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this game is on the chain already")
	}
	packed := pack(end)
	whose := func(cell byte) []byte {
		only := make([]byte, len(end))
		for _, i := range cellsOf(end, cell) {
			only[i] = 1
		}
		return pack(only)
	}
	if err := s.keepColours(ctx, id, [3][]byte{packed, whose(pipCell), whose(beepCell)}); err != nil {
		return nil, err
	}
	w := World{Id: id, Owner: g.Player, Revision: lanternRevision, Generations: uint64(lanternSteps[lanternBoards-1].generations), Head: lanternHead(id, packed), Lanterns: &g}
	if err := s.save(ctx, key(worldPrefix, id), &w); err != nil {
		return nil, err
	}
	// Its land becomes a continent beside the world that came before it.
	if err := kv.Set(key(shapePrefix, id), []byte(shapeOf(g.World, marks)+"~"+PackRuns(held.holders()))); err != nil {
		return nil, err
	}
	if err := s.arrive(ctx, id); err != nil {
		return nil, err
	}
	if err := s.games.Recorded(ctx, player); err != nil {
		return nil, err
	}
	if err := s.games.Began(ctx, id, g.Player); err != nil {
		return nil, err
	}
	won := 0
	for _, round := range g.Rounds {
		if round.Won {
			won++
		}
	}
	if err := s.adapts(ctx, player, g.Beep, won); err != nil {
		return nil, err
	}
	// What is left aside is the fee for recording. If a vote has changed it meanwhile, the player pays no more than that.
	rules, err := s.rules(ctx)
	if err != nil {
		return nil, err
	}
	if fee := math.MinInt(micro(rules.MintFee), micro(open.Aside)); fee.IsPositive() {
		if err := s.bank.BurnCoins(ctx, ModuleName, coins(fee)); err != nil {
			return nil, err
		}
		open.Aside = micro(open.Aside).Sub(fee).String()
	}
	if _, err := s.leaveGame(ctx, player, open); err != nil {
		return nil, err
	}
	now.EventManager().EmitEvent(sdk.NewEvent("lanterns_played", sdk.NewAttribute("world", id), sdk.NewAttribute("player", g.Player),
		sdk.NewAttribute("won", fmt.Sprint(won)), sdk.NewAttribute("stars", fmt.Sprint(g.Stars))))
	return &MsgGrowLanternsResponse{Round: g.Rounds[lanternBoards-1], Id: id}, s.carrier.Checked(ctx, w, w.Generations)
}

func (s server) LeaveLanterns(ctx context.Context, msg *MsgLeaveLanterns) (*MsgLeaveLanternsResponse, error) {
	player, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	g, err := s.openGame(ctx, player)
	if err != nil {
		return nil, err
	}
	if err := g.mayMove(msg.Sender, msg.Player); err != nil {
		return nil, err
	}
	back, err := s.leaveGame(ctx, player, g)
	if err != nil {
		return nil, err
	}
	tell(ctx, "lanterns_left", player, g, sdk.NewAttribute("back", back.String()))
	return &MsgLeaveLanternsResponse{Back: back.String()}, nil
}

// PayMove takes the fee of a move out of what its game has set aside for that. It refuses whatever is not a move that is
// due now, so such a transaction does not come into a block.
func (k Keeper) PayMove(ctx context.Context, sender sdk.AccAddress, fee sdk.Coins, msgs []sdk.Msg) error {
	if len(msgs) != 1 {
		return sdkerrors.ErrUnauthorized.Wrap("a game pays for one move at a time")
	}
	var player string
	var g LanternGame
	var err error
	switch m := msgs[0].(type) {
	case *MsgDecideLanterns: // whoever sends it
		player = m.Player
		_, g, err = k.due(ctx, m.Player, m.Who, m.Board, m.Half)
		if err == nil && m.Who != nextPip && m.Who != nextBeep {
			err = sdkerrors.ErrInvalidRequest.Wrap("nobody decides that")
		}
	case *MsgDrawLanterns:
		player = m.Player
		if _, g, err = k.due(ctx, m.Player, nextDraw, m.Board, m.Half); err == nil {
			err = g.mayMove(sender.String(), m.Player)
		}
	case *MsgGrowLanterns:
		player = m.Player
		if _, g, err = k.due(ctx, m.Player, nextGrow, m.Board, 1); err == nil {
			err = g.mayMove(sender.String(), m.Player)
		}
	default:
		err = sdkerrors.ErrUnauthorized.Wrap("a game pays only for its own moves")
	}
	if err != nil {
		return err
	}
	cost, left := fee.AmountOf(dukat.Denom), micro(g.Fees)
	if len(fee) > 1 || cost.GT(math.NewInt(mostMoveFee)) || cost.GT(left) {
		return sdkerrors.ErrInsufficientFee.Wrapf("this game has %s%s left for fees, and pays at most %d for a move", left, dukat.Denom, mostMoveFee)
	}
	who, err := address("player", player)
	if err != nil {
		return err
	}
	return k.store.OpenKVStore(ctx).Set(leftKey(who), []byte(left.Sub(cost).String()))
}

func (s server) LanternGame(ctx context.Context, req *QueryLanternGameRequest) (*QueryLanternGameResponse, error) {
	player, err := address("player", req.Player)
	if err != nil {
		return nil, err
	}
	g, err := s.openGame(ctx, player)
	if sdkerrors.ErrNotFound.Is(err) {
		err = nil
	}
	return &QueryLanternGameResponse{Game: g}, err
}

func (s server) WaitingLanterns(ctx context.Context, _ *QueryWaitingLanternsRequest) (*QueryWaitingLanternsResponse, error) {
	it, err := s.store.OpenKVStore(ctx).Iterator(duePrefix, storetypes.PrefixEndBytes(duePrefix))
	if err != nil {
		return nil, err
	}
	defer it.Close()
	res := &QueryWaitingLanternsResponse{}
	for ; it.Valid() && len(res.Waiting) < mostWaiting; it.Next() {
		player := sdk.AccAddress(it.Key()[len(duePrefix)+8:])
		g, err := s.openGame(ctx, player)
		if err != nil {
			return nil, err
		}
		if g.Key == "" { // it has set no fees aside, so only its player sends its moves
			continue
		}
		res.Waiting = append(res.Waiting, WaitingLantern{Player: player.String(), Board: g.Board, Half: g.Half, Who: g.Next})
	}
	return res, nil
}

// tell writes a move into the block's events, where anyone can follow the game.
func tell(ctx context.Context, what string, player sdk.AccAddress, g LanternGame, more ...sdk.Attribute) {
	sdk.UnwrapSDKContext(ctx).EventManager().EmitEvent(sdk.NewEvent(what, append([]sdk.Attribute{sdk.NewAttribute("player", player.String()),
		sdk.NewAttribute("world", fmt.Sprint(g.World)), sdk.NewAttribute("board", fmt.Sprint(g.Board)), sdk.NewAttribute("half", fmt.Sprint(g.Half)), sdk.NewAttribute("next", g.Next)}, more...)...))
}

// ---------- a board in two bits a square ----------

func sideOf(cell byte) byte {
	switch cell {
	case 0:
		return 0
	case pipCell:
		return 2
	case beepCell:
		return 3
	}
	return 1
}

func packSides(board []byte) []byte {
	out := make([]byte, len(board)/4)
	for i, v := range board {
		out[i/4] |= sideOf(v) << (i % 4 * 2)
	}
	return out
}

func unpackSides(packed []byte, color byte) []byte {
	out := make([]byte, 4*len(packed))
	for i := range out {
		out[i] = [4]byte{0, color, pipCell, beepCell}[packed[i/4]>>(i%4*2)&3]
	}
	return out
}
