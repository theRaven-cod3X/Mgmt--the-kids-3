package mining

import (
	"context"
	"math/rand/v2"
	"slices"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"cosmossdk.io/math"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	bankkeeper "github.com/cosmos/cosmos-sdk/x/bank/keeper"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// purse is a bank that only remembers what came into this module and what left it.
type purse struct {
	bankkeeper.Keeper
	in, back, shared math.Int
}

func (p *purse) SendCoinsFromAccountToModule(_ context.Context, _ sdk.AccAddress, _ string, c sdk.Coins) error {
	p.in = p.in.Add(c.AmountOf(dukat.Denom))
	return nil
}

func (p *purse) SendCoinsFromModuleToAccount(_ context.Context, _ string, _ sdk.AccAddress, c sdk.Coins) error {
	p.back = p.back.Add(c.AmountOf(dukat.Denom))
	return nil
}

func (p *purse) SendCoinsFromModuleToModule(_ context.Context, _, _ string, c sdk.Coins) error {
	p.shared = p.shared.Add(c.AmountOf(dukat.Denom))
	return nil
}

func (p *purse) BlockedAddr(sdk.AccAddress) bool { return false }

type anyKey struct{}

func (anyKey) Begin(context.Context, sdk.AccAddress) error { return nil }

// table is a world of 512 by 512 or 2,048 by 2,048 whose owner sits down to play its lanterns.
type table struct {
	t      *testing.T
	s      server
	ctx    sdk.Context
	bank   *purse
	player sdk.AccAddress
	key    string
	id     string
	gas    map[string]uint64
}

func newTable(t *testing.T, side int) *table {
	// Life has settled on such a board, as it has when somebody found it. On a wider one the new ground is more crowded: it
	// begins with three squares in eight alive, and the chain plays it for 2,000 generations.
	first, lived := puzzle(5, 0).start(1), 6_000
	if side > testSide {
		first, lived = newBoard(testSide), 2_000
		chance := rand.New(rand.NewPCG(1, 2))
		for i := range testSide * testSide {
			if chance.IntN(8) < 3 {
				first.set(i%testSide, i/testSide)
			}
		}
	}
	r := newRun(first)
	for range lived {
		r.step()
	}
	return tableOf(t, side, r.now)
}

// tableOf is a world on which the same 512 by 512 squares lie again and again.
func tableOf(t *testing.T, side int, life *board) *table {
	k, ctx, w := wideWorld(t)
	p := &table{t: t, ctx: ctx, bank: &purse{in: math.ZeroInt(), back: math.ZeroInt(), shared: math.ZeroInt()}, player: sdk.AccAddress("the player's address"),
		key: sdk.AccAddress("the key of this game").String(), id: w.Id, gas: map[string]uint64{}}
	k.bank, k.accounts = p.bank, anyKey{}
	p.s = server{k}
	rules := DefaultRules()
	require.NoError(t, k.save(ctx, rulesKey, &rules))
	board, whose := life.bytes(), threeSides(2, testSide)
	for i := range board {
		whose[1][i] &= board[i]
		whose[2][i] &= board[i]
	}
	whose[0] = board
	w.Owner, w.Lanterns = p.player.String(), &Lanterns{World: 7, Color: 2}
	if side == testSide {
		require.NoError(t, k.keepColours(ctx, w.Id, whose))
	} else {
		w.Side, w.Revision = uint32(side), 4+boardOfSide(side)-boardOfSide(testSide)
		b := newColored(side)
		for i := range (side / testSide) * (side / testSide) {
			b.lay(whose, testSide, i%(side/testSide)*testSide, i/(side/testSide)*testSide)
		}
		require.NoError(t, b.keepWide(k.store.OpenKVStore(ctx), w.Id, w.Side))
		w.WideRounds = make([]WideRound, boardOfSide(side)-lanternBoards)
	}
	require.NoError(t, k.save(ctx, key(worldPrefix, w.Id), &w))
	return p
}

func (p *table) world() World {
	p.t.Helper()
	w, err := p.s.world(p.ctx, p.id)
	require.NoError(p.t, err)
	return w
}

func (p *table) game() LanternGame {
	p.t.Helper()
	res, err := p.s.LanternGame(p.ctx, &QueryLanternGameRequest{Player: p.player.String()})
	require.NoError(p.t, err)
	return res.Game
}

// block rolls the chance, as every block does when it begins.
func (p *table) block() {
	p.t.Helper()
	header := p.ctx.BlockHeader()
	header.Height++
	p.ctx = p.ctx.WithBlockHeader(header).WithBlockHeight(header.Height).WithTxBytes([]byte{byte(header.Height)}).WithBlockTime(p.ctx.BlockTime().Add(5 * time.Second))
	require.NoError(p.t, p.s.rollChance(p.ctx))
}

// try sends one move and measures its gas. What fails leaves nothing behind.
func (p *table) try(msg sdk.Msg) error {
	p.t.Helper()
	cached, write := p.ctx.CacheContext()
	cached = cached.WithGasMeter(storetypes.NewInfiniteGasMeter())
	var err error
	if MoveGas(msg) > 0 { // the game pays for its move first, and that writes the game down once more
		if key, bad := sdk.AccAddressFromBech32(p.key); bad == nil {
			_ = p.s.PayMove(cached, key, sdk.Coins{}, []sdk.Msg{msg})
		}
	}
	name := "open"
	switch m := msg.(type) {
	case *MsgOpenLanterns:
		_, err = p.s.OpenLanterns(cached, m)
	case *MsgDrawLanterns:
		name = "draw"
		_, err = p.s.DrawLanterns(cached, m)
	case *MsgDecideLanterns:
		name = m.Who
		_, err = p.s.DecideLanterns(cached, m)
	case *MsgGrowLanterns:
		name = "grow"
		_, err = p.s.GrowLanterns(cached, m)
	case *MsgLeaveLanterns:
		_, err = p.s.LeaveLanterns(cached, m)
	case *MsgOpenWorld:
		_, err = p.s.OpenWorld(cached, m)
	case *MsgTransferWorld:
		_, err = p.s.TransferWorld(cached, m)
	default:
		p.t.Fatalf("%T", msg)
	}
	if err == nil {
		write()
		if most := MoveGas(msg); most > 0 {
			p.gas[name] = max(p.gas[name], cached.GasMeter().GasConsumed())
			require.Less(p.t, cached.GasMeter().GasConsumed()+100_000, most, "%s has to fit into the gas that it asks for", name)
		}
	}
	return err
}

func (p *table) open() *MsgOpenLanterns {
	return &MsgOpenLanterns{Player: p.player.String(), Key: p.key, World: p.id, Board: boardOfSide(p.world().Width())}
}

func (p *table) draw(squares ...int) *MsgDrawLanterns {
	g := p.game()
	msg := &MsgDrawLanterns{Sender: p.key, Player: p.player.String(), Board: g.Board, Half: g.Half}
	for _, i := range squares {
		msg.Squares = append(msg.Squares, byte(i>>16), byte(i>>8), byte(i))
	}
	return msg
}

func (p *table) decide(who string) *MsgDecideLanterns {
	g := p.game()
	return &MsgDecideLanterns{Sender: p.key, Player: p.player.String(), Board: g.Board, Half: g.Half, Who: who}
}

func (p *table) grow() *MsgGrowLanterns {
	return &MsgGrowLanterns{Sender: p.key, Player: p.player.String(), Board: p.game().Board}
}

// free lists squares that may be drawn on, spread over the board.
func (p *table) free(n int) (all []int) {
	b := p.game().now()
	for i := 5; i < len(b.board) && len(all) < n; i += 211 {
		if b.board[i] == 0 && !b.closed[i] {
			all = append(all, i)
		}
	}
	require.Len(p.t, all, n)
	return all
}

func TestAWideBoardIsPlayedLikeTheSmallOnes(t *testing.T) {
	for _, side := range []int{512, 2048} {
		p := newTable(t, side)
		before := p.world()
		board := boardOfSide(side)
		_, err := NextRound(before, DefaultRules())
		require.ErrorContains(t, err, "lanterns of this board first")
		require.ErrorContains(t, p.try(&MsgOpenWorld{Owner: p.player.String(), Id: p.id, MaxFee: "90000000"}), "lanterns of this board first")

		require.NoError(t, p.try(p.open()))
		require.Equal(t, LanternPrice(board)+roundFees, p.bank.in.Int64())
		require.Equal(t, LanternPrice(board), p.bank.shared.Int64())
		require.Equal(t, nextChance, p.game().Next)
		require.Empty(t, p.game().Lamps, "nobody knows where they stand yet")
		p.block()
		g := p.game()
		require.Equal(t, []any{nextDraw, board, uint32(2)}, []any{g.Next, g.Board, g.Color})
		require.Len(t, g.Lamps, roundStep.many)
		start := g.now()
		for k, i := range start.lamps {
			for y := -roundStep.near; y <= roundStep.near; y++ {
				for x := -roundStep.near; x <= roundStep.near; x++ {
					require.Zero(t, start.board[mod(i/512+y, 512)*512+mod(i%512+x, 512)], "nothing lives near lantern %d", k)
				}
			}
		}
		if n := side / pieceSide; n > 2 {
			require.True(t, int(g.Place&0xffff)+1 >= n/2 || int(g.Place>>16)+1 >= n/2, "it is played on new ground")
		}

		require.NoError(t, p.try(p.draw(p.free(600)...)))
		p.block()
		require.Len(t, func() []WaitingLantern {
			res, err := p.s.WaitingLanterns(p.ctx, &QueryWaitingLanternsRequest{})
			require.NoError(t, err)
			return res.Waiting
		}(), 1, "a validator's computer can answer")
		was := p.game().now().board
		require.NoError(t, p.try(p.decide(nextPip)))
		pips := len(cellsOf(p.game().now().board, pipCell)) - len(cellsOf(was, pipCell))
		require.InDelta(t, 300, pips, 5, "half as many as the player")
		require.NoError(t, p.try(p.decide(nextBeep)))
		require.Equal(t, []any{nextDraw, uint32(1)}, []any{p.game().Next, p.game().Half})
		require.NoError(t, p.try(p.draw(p.free(5)...)))
		p.block()
		require.NoError(t, p.try(p.decide(nextPip)))
		require.NoError(t, p.try(p.decide(nextBeep)))
		last := p.game().now()
		last.run(1, nil)
		require.NoError(t, p.try(p.grow()))

		after := p.world()
		require.Len(t, after.WideRounds, len(before.WideRounds)+1)
		done := after.WideRounds[len(after.WideRounds)-1]
		t.Log(side, done.Round, "stars", done.Stars, "gas", p.gas, "kept", len(writeSides(last.board)))
		require.EqualValues(t, side, done.Side)
		require.NotEqual(t, before.Head, after.Head)
		require.Zero(t, p.game().Height, "the game is over")
		require.Equal(t, p.bank.in, p.bank.back.Add(p.bank.shared), "nothing is left aside")
		x, y := int(g.Place&0xffff), int(g.Place>>16)
		sides, err := p.s.roundGround(p.ctx, after, x, y)
		require.NoError(t, err)
		require.Equal(t, partsOf(last.board), sides, "its squares are back in the world, in their colours")
		p.held(side, g.Place, last)
		again, parts, err := done.play(start.board, 2)
		require.NoError(t, err, "anyone can play it again")
		require.Equal(t, last.board, again)
		require.Len(t, parts, 2)
		var page struct {
			Board []byte
			Round LanternRound
			Stars uint32
		}
		js(t, `import { playRound } from '../tools/dukat-chain/mining/testdata/lantern-game.js';
			const { board, ...rest } = playRound(input.game, input.drawing);
			console.log(JSON.stringify({ ...rest, board: Buffer.from(board.map((v) => (v === 1 ? 2 : v))).toString('base64') }));`,
			map[string]any{"drawing": done.Drawing, "game": map[string]any{"number": g.World, "board": board, "half": 0, "next": "draw", "drawings": []int{}, "lamps": g.Lamps, "cells": g.Squares, "beep": g.Beep}}, &page)
		require.Equal(t, last.board, page.Board, "the wallet's page works out the same")
		require.Equal(t, []any{done.Round, done.Stars}, []any{page.Round, page.Stars})

		require.ErrorContains(t, p.try(p.open()), "no board whose lanterns wait")
		_, err = NextRound(after, DefaultRules())
		require.NoError(t, err, "now the world can grow")
	}
}

// held checks that a round gives the lands under its squares to whoever holds them at its end.
func (p *table) held(side int, place uint32, last *lanternBoard) {
	p.t.Helper()
	world, h, err := p.s.Held(p.ctx)
	require.NoError(p.t, err)
	require.Equal(p.t, p.id, world)
	fine := side / shapeSide
	require.Equal(p.t, []int{int(place&0xffff) * pieceSide / fine, int(place>>16) * pieceSide / fine, roundSide / fine, roundSide * roundSide / fine / fine}, []int{h.X, h.Y, h.Side, len(h.Holders)})
	require.LessOrEqual(p.t, max(h.X, h.Y)+h.Side, shapeSide)
	// Whoever holds a land has more squares than anybody else on all lands around it together, or lies nearer. So most of the
	// lands that one side has for itself are theirs.
	theirs, all := 0, 0
	for n, who := range h.Holders {
		var on [4]int
		for i := range fine * fine {
			cell := last.board[(n/h.Side*fine+i/fine)*roundSide+n%h.Side*fine+i%fine]
			if cell != 0 {
				on[max(1, sideOf(cell))]++
			}
		}
		if most := slices.Max(on[:]); most > 0 && 10*most > 9*(on[1]+on[2]+on[3]) {
			if all++; on[who] == most {
				theirs++
			}
		}
	}
	p.t.Log(side, "lands that one side has for itself", all, "held by it", theirs)
	world, _, err = p.s.Held(p.ctx)
	require.NoError(p.t, err)
	require.Empty(p.t, world, "it is said once after a round")
}

// No board can be fuller than one of blocks that stand one square apart: four squares in nine live, and all of them for ever.
// None grows like that by chance. Whatever a round meets costs less, so nobody gets stuck in one.
func TestTheFullestBoardFitsIntoTheFeesOfARound(t *testing.T) {
	life := newBoard(testSide)
	for i := range testSide * testSide {
		if x, y := i%testSide, i/testSide; x%3 < 2 && y%3 < 2 && x < 510 && y < 510 {
			life.set(x, y)
		}
	}
	for side := testSide; side <= 16_384; side *= 2 {
		p := tableOf(t, side, life)
		require.NoError(t, p.try(p.open()))
		p.block()
		require.Len(t, p.game().Squares, testSide*testSide/4, "a full board has a most that it takes")
		inked := []int{}
		for i, v := range p.game().now().board {
			if v == 0 && !p.game().now().closed[i] && len(inked) < roundStep.ink {
				inked = append(inked, i)
			}
			if len(inked) == roundStep.ink {
				break
			}
		}
		asked := uint64(0)
		for half := range 2 {
			if half == 1 {
				inked = p.free(5)
			}
			moves := []func() sdk.Msg{func() sdk.Msg { return p.draw(inked...) }, func() sdk.Msg { return p.decide(nextPip) }, func() sdk.Msg { return p.decide(nextBeep) }}
			for _, move := range moves {
				msg := move()
				asked += MoveGas(msg)
				require.NoError(t, p.try(msg))
				if msg, ok := msg.(*MsgDrawLanterns); ok && msg.Half == uint32(half) {
					p.block()
				}
			}
		}
		last := p.grow()
		asked += MoveGas(last)
		require.NoError(t, p.try(last))
		t.Log(side, "gas", p.gas, "all moves ask for", asked)
		require.LessOrEqual(t, asked*3/2, uint64(roundFees)*1_000, "a round can pay for all its moves, also after the price has risen")
	}
}

func TestAWideRoundRefusesToBeCheated(t *testing.T) {
	p := newTable(t, 512)
	stranger := sdk.AccAddress("somebody else's addr").String()
	other := p.open()
	other.Player = stranger
	require.ErrorContains(t, p.try(other), "only its owner")
	require.NoError(t, p.try(p.open()))
	p.block()
	free := p.free(769)
	taken := slices.IndexFunc(p.game().now().board, func(v byte) bool { return v != 0 })
	for why, msg := range map[string]sdk.Msg{
		"Pip before the player":   p.decide(nextPip),
		"the end before the game": p.grow(),
		"too many squares":        p.draw(free...),
		"a square outside":        p.draw(512 * 512),
		"a square twice":          p.draw(free[0], free[0]),
		"where something lives":   p.draw(taken),
		"beside a lantern":        p.draw(int(p.game().Lamps[0])),
		"half a square":           &MsgDrawLanterns{Sender: p.key, Player: p.player.String(), Board: 6, Squares: []byte{0, 0}},
		"another board":           &MsgDrawLanterns{Sender: p.key, Player: p.player.String(), Board: 7},
		"somebody else's drawing": &MsgDrawLanterns{Sender: stranger, Player: p.player.String(), Board: 6},
	} {
		was := p.game()
		require.Error(t, p.try(msg), why)
		require.Equal(t, was, p.game(), why)
	}
	first := p.draw(free[:9]...)
	require.NoError(t, p.try(first))
	require.Error(t, p.try(first), "a drawing is final")
	require.NoError(t, p.try(&MsgLeaveLanterns{Sender: p.player.String(), Player: p.player.String()}))
	require.Equal(t, p.bank.in, p.bank.back.Add(p.bank.shared))
	require.Empty(t, p.world().WideRounds, "a round that was left does not count")
	p.block() // the chance that nobody waits for any more

	// Whoever gives the world away between the first transaction and its chance has no round, and the chain goes on.
	require.NoError(t, p.try(p.open()))
	require.NoError(t, p.try(&MsgTransferWorld{Owner: p.player.String(), Id: p.id, To: stranger}))
	p.block()
	require.Zero(t, p.game().Height)
	require.Equal(t, p.bank.in, p.bank.back.Add(p.bank.shared))
}

func TestWhatLivesIsKeptShortly(t *testing.T) {
	board := make([]byte, 512*512)
	for i := range board {
		if i%97 == 3 || i%1001 < 3 || i == len(board)-1 {
			board[i] = []byte{2, pipCell, beepCell}[i%3]
		}
	}
	packed := writeSides(board)
	require.Equal(t, board, readSides(packed, 512, 2))
	require.Less(t, len(packed), 7_000)
	require.NotPanics(t, func() { readSides(append(packed, 0xff, 0xff), 512, 2) })

	for i := range board { // a crowded one takes a quarter of a byte for each square, and no more
		if i%3 > 0 && board[i] == 0 {
			board[i] = []byte{2, pipCell, beepCell}[i/7%3]
		}
	}
	full := writeSides(board)
	require.Len(t, full, len(board)/4)
	require.Equal(t, board, readSides(full, 512, 2))
	for _, kept := range [][]byte{packed, full} {
		var page []byte
		js(t, `import { cellsFrom } from '../tools/dukat-chain/cmd/dukat-wallet/page/lantern-again.js';
			console.log(JSON.stringify(Buffer.from(cellsFrom(input, 512).map((v) => (v === 1 ? 2 : v))).toString('base64')));`, kept, &page)
		require.Equal(t, readSides(kept, 512, 2), page, "the wallet's page reads the same")
	}
}
