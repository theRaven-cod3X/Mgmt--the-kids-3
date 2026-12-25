package mining

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"strings"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/worldchain"
)

// The match against Pip is played as in the game (public/duel.js), square for square, and a test compares the two. What
// it is worth is the chain's own since the version "fairer-pip": a prophecy with three answers, and points for Pip's
// surviving squares too. Matches from before keep the game's points.
//
// Anyone can work out a game of Life in advance, so a prophecy is only a contest while something is still unknown.
// That is Pip's own squares: they follow the hash of the block after the one with the player's guess. Pip's
// prophecy follows from the board alone. The program that makes it never reads the player's.
//
// Winning gives points on the NFT and nothing else. No coin rides on it.

const (
	pipCell   = 4 // after red, green and blue
	pipTries  = 6 // how many ideas he compares
	pipLook   = 4 // and how many generations he looks ahead
	gameLimit = 24
	leastDraw = 3
	pipAhead  = 16 // how far he looks for his prophecy

	// matchGas pays for the replay in the next block.
	matchGas = 50_000
)

// dice is the small repeatable random source of public/duel.js (mulberry32). pick is Math.floor(roll() * n) there.
type dice uint32

func (d *dice) pick(n int) int {
	*d += 0x6D2B79F5
	a := uint32(*d)
	x := (a ^ a>>15) * (1 | a)
	x = (x + (x^x>>7)*(61|x)) ^ x
	return int(uint64(x^x>>14) * uint64(n) >> 32)
}

// The shapes he knows: a block, a blinker, a glider and the r-pentomino, as steps right and down.
var pipShapes = [][][2]int{
	{{0, 0}, {1, 0}, {0, 1}, {1, 1}},
	{{0, 0}, {1, 0}, {2, 0}},
	{{1, 0}, {2, 1}, {0, 2}, {1, 2}, {2, 2}},
	{{1, 0}, {2, 0}, {0, 1}, {1, 1}, {1, 2}},
}

func held(board []byte, color byte) int { return strings.Count(string(board), string([]byte{color})) }

func play(board []byte, n, generations int) []byte {
	next := make([]byte, len(board))
	for range generations {
		worldchain.Step(board, next, n)
		board, next = next, board
	}
	return board
}

// pipDraws answers on a board where the player drew, all on empty squares. "most" is how many he may use, and "spare" how
// many of them he may leave out.
func pipDraws(mine string, n, most, spare int, seed uint32) []bool {
	mix := seed
	for i, c := range mine {
		if c == '1' {
			mix = (mix ^ uint32(i+1)) * 16777619
		}
	}
	roll := dice(mix ^ uint32(n))
	budget := min(strings.Count(mine, "0"), most-roll.pick(spare+1))
	best := make([]bool, len(mine))
	if budget == 0 {
		return best
	}
	bestLead := -len(mine)
	for range pipTries {
		his, left := make([]bool, len(mine)), budget
	shapes:
		for miss := 0; left > 0 && miss < 40; miss++ {
			shape := pipShapes[roll.pick(len(pipShapes))]
			x, y := roll.pick(n), roll.pick(n)
			if len(shape) > left {
				continue
			}
			spots := make([]int, len(shape))
			for i, at := range shape {
				spots[i] = (y+at[1])%n*n + (x+at[0])%n
				if mine[spots[i]] == '1' || his[spots[i]] {
					continue shapes
				}
			}
			for _, i := range spots {
				his[i] = true
			}
			left -= len(shape)
		}
		var open []int
		for i := range mine {
			if mine[i] != '1' && !his[i] {
				open = append(open, i)
			}
		}
		for ; left > 0; left-- {
			i := roll.pick(len(open))
			his[open[i]] = true
			open = append(open[:i], open[i+1:]...)
		}
		board := make([]byte, len(mine))
		for i := range board {
			if mine[i] == '1' {
				board[i] = 1
			} else if his[i] {
				board[i] = pipCell
			}
		}
		board = play(board, n, pipLook)
		if lead := held(board, pipCell) - held(board, 1); lead > bestLead {
			best, bestLead = his, lead
		}
	}
	return best
}

func digits(cells []bool) string {
	out := make([]byte, len(cells))
	for i, on := range cells {
		out[i] = '0'
		if on {
			out[i] = '1'
		}
	}
	return string(out)
}

func share(part, all, points int) int { return (2*points*part + all) / (2 * all) } // rounded, a half goes up

// opening is the board with everybody's drawings.
func (m *Match) opening() []byte {
	board := make([]byte, firstSide*firstSide)
	put := func(drawing string, n, left, top int, color byte) {
		for i, c := range drawing {
			if at := (top+i/n)*firstSide + left + i%n; c == '1' && board[at] == 0 {
				board[at] = color
			}
		}
	}
	put(m.Small, 8, 3, 12, byte(m.Color))
	put(m.Big, 16, 13, 8, byte(m.Color))
	put(m.PipSmall, 8, 3, 12, pipCell)
	put(m.PipBig, 16, 13, 8, pipCell)
	return board
}

// Boards replays a settled match and gives every generation of it, the last one included. A cell is empty (0), the
// player's colour (1 to 3) or Pip's (4). Without Pip's drawings it replays a game that was played without him.
func (m *Match) Boards() [][]byte {
	all := [][]byte{m.opening()}
	for seen := map[string]bool{}; ; {
		board := all[len(all)-1]
		shape := string(pack(board))
		if held(board, 0) == len(board) || seen[shape] || len(all) > gameLimit {
			return all
		}
		seen[shape] = true
		next := make([]byte, len(board))
		worldchain.Step(board, next, firstSide)
		all = append(all, next)
	}
}

// settle plays a match to its end. It returns the last board and its generation.
func (m *Match) settle(seed uint32) ([]byte, uint64) {
	m.Seed = seed
	small, big := strings.Count(m.Small, "1"), strings.Count(m.Big, "1")
	if m.Guess == "lives" || m.Guess == "dies" { // from before the version "fairer-pip"
		m.PipSmall, m.PipBig = digits(pipDraws(m.Small, 8, small, small/4, seed)), digits(pipDraws(m.Big, 16, big, big/4, seed))
	} else {
		// The board of the present is the player's alone. On the board of the future Pip answers both drawings, with as many
		// squares or up to 5% fewer.
		m.PipSmall, m.PipBig = strings.Repeat("0", len(m.Small)), digits(pipDraws(m.Big, 16, small+big, (small+big)/20, seed))
	}
	all := m.Boards()

	m.PipGuess = "dies"
	if ahead := play(append([]byte{}, all[0]...), firstSide, pipLook); len(ahead)-held(ahead, 0) > 8 {
		m.PipGuess = "lives"
	}
	board, generations := all[len(all)-1], len(all)-1

	yours, his := held(board, byte(m.Color)), held(board, pipCell)
	m.Lived = yours+his > 0
	if m.Guess != "lives" && m.Guess != "dies" {
		start := all[0]
		m.PipGuess = ending(start, play(append([]byte{}, start...), firstSide, pipAhead))
		m.score(yours, his, held(start, byte(m.Color)), held(start, pipCell), ending(start, board))
		return board, uint64(generations)
	}
	truth := "dies"
	points, pipPoints := 0, 0
	if m.Lived {
		truth = "lives"
		points = share(yours, yours+his, 10)
		pipPoints = 10 - points
	}
	drawn := strings.Count(m.Small+m.Big, "1")
	points += share(min(100, share(yours, drawn, 100)), 100, 5) // how much of the player's own life survived
	if m.Guess == truth {
		points += 10
	}
	if m.PipGuess == truth {
		pipPoints += 10
	}
	m.Points, m.PipPoints, m.Winner = uint32(points), uint32(pipPoints), "draw"
	if points > pipPoints {
		m.Winner = "player"
	} else if points < pipPoints {
		m.Winner = "pip"
	}
	return board, uint64(generations)
}

// ending says how many squares live at the end, beside those at the start: "few" is less than two thirds, "more" is over
// a quarter more, and "same" is what lies between. Over many kinds of drawings each of them comes about as often.
func ending(start, end []byte) string {
	from, to := len(start)-held(start, 0), len(end)-held(end, 0)
	switch {
	case to*3 < from*2:
		return "few"
	case to*4 > from*5:
		return "more"
	}
	return "same"
}

// score counts the points. Both sides are judged alike: 10 for a right prophecy, 10 shared by the squares left, and up to
// 5 for how much of the own life survived.
func (m *Match) score(yours, his, drew, pipDrew int, truth string) {
	side := func(left, drawn int, guess string) int {
		points := 0
		if drawn > 0 {
			points = share(min(100, share(left, drawn, 100)), 100, 5)
		}
		if guess == truth {
			points += 10
		}
		return points
	}
	points, pipPoints := side(yours, drew, m.Guess), side(his, pipDrew, m.PipGuess)
	if yours+his > 0 {
		part := share(yours, yours+his, 10)
		points, pipPoints = points+part, pipPoints+10-part
	}
	m.Points, m.PipPoints, m.Winner = uint32(points), uint32(pipPoints), "draw"
	if points > pipPoints {
		m.Winner = "player"
	} else if points < pipPoints {
		m.Winner = "pip"
	}
}

// pack keeps which cells live, one bit each, and drops their colours.
func pack(cells []byte) []byte {
	out := make([]byte, len(cells)/8)
	for i, c := range cells {
		if c != 0 {
			out[i/8] |= 1 << (i % 8)
		}
	}
	return out
}

func (m Match) validate() error {
	// Pip needs room for his answer to both.
	for _, d := range []struct {
		cells      string
		size, most int
	}{{m.Small, 64, 32}, {m.Big, 256, 96}} {
		if len(d.cells) != d.size || strings.Trim(d.cells, "01") != "" {
			return sdkerrors.ErrInvalidRequest.Wrap("the drawings have 64 and 256 squares, 0 or 1")
		}
		if strings.Count(d.cells, "1") > d.most {
			return sdkerrors.ErrInvalidRequest.Wrap("at most 32 squares on the first board and 96 on the next one")
		}
	}
	if strings.Count(m.Small+m.Big, "1") < leastDraw {
		return sdkerrors.ErrInvalidRequest.Wrapf("a game starts with at least %d living squares", leastDraw)
	}
	if m.Color < 1 || m.Color > 3 {
		return sdkerrors.ErrInvalidRequest.Wrap("the colour is 1, 2 or 3")
	}
	if m.Guess != "few" && m.Guess != "same" && m.Guess != "more" {
		return sdkerrors.ErrInvalidRequest.Wrap(`a prophecy is "few", "same" or "more"`)
	}
	return nil
}

func (s server) PlayPip(ctx context.Context, msg *MsgPlayPip) (*MsgPlayPipResponse, error) {
	player, err := address("player", msg.Player)
	if err != nil {
		return nil, err
	}
	m := Match{Player: player.String(), Small: msg.Small, Big: msg.Big, Color: msg.Color, Guess: msg.Guess}
	if err := m.validate(); err != nil {
		return nil, err
	}
	if err := s.games.MayPlay(ctx); err != nil {
		return nil, err
	}
	if err := s.payMintFee(ctx, player); err != nil {
		return nil, err
	}
	now := sdk.UnwrapSDKContext(ctx)
	now.GasMeter().ConsumeGas(matchGas, "settle a match in the next block")
	kv := s.store.OpenKVStore(ctx)
	count := uint64(0)
	if data, err := kv.Get(matchCountKey); err != nil {
		return nil, err
	} else if data != nil {
		count = binary.BigEndian.Uint64(data)
	}
	if err := kv.Set(matchCountKey, binary.BigEndian.AppendUint64(nil, count+1)); err != nil {
		return nil, err
	}
	sum := sha256.Sum256(fmt.Appendf(nil, "pip-match/1\n%s\n%d\n%s\n%s\n%s\n%d\n%s", now.ChainID(), count, m.Player, m.Small, m.Big, m.Color, m.Guess))
	w := World{Id: hex.EncodeToString(sum[:]), Owner: m.Player, Match: &m}
	if err := kv.Set(key(pendingPrefix, w.Id), []byte{1}); err != nil {
		return nil, err
	}
	if err := s.games.Began(ctx, w.Id, w.Owner); err != nil {
		return nil, err
	}
	return &MsgPlayPipResponse{Id: w.Id}, s.save(ctx, key(worldPrefix, w.Id), &w)
}

// BeginBlock settles the matches of the block before.
func (k Keeper) BeginBlock(ctx context.Context) error { return k.settleMatches(ctx) }

// settleMatches finds what each match came to. Each has paid its gas, which bounds how many there are.
func (k Keeper) settleMatches(ctx context.Context) error {
	kv := k.store.OpenKVStore(ctx)
	it, err := kv.Iterator(pendingPrefix, storetypes.PrefixEndBytes(pendingPrefix))
	if err != nil {
		return err
	}
	var ids []string
	for ; it.Valid(); it.Next() {
		ids = append(ids, string(it.Key()[len(pendingPrefix):]))
	}
	if err := it.Close(); err != nil {
		return err
	}
	now := sdk.UnwrapSDKContext(ctx)
	for _, id := range ids {
		w, err := k.world(ctx, id)
		if err != nil {
			return err
		}
		// The block's own hash, and the fingerprint of everything the block before did.
		sum := sha256.Sum256(fmt.Appendf(nil, "pip-squares/1\n%s\n%x\n%x", id, now.HeaderHash(), now.BlockHeader().AppHash))
		board, generations := w.Match.settle(binary.BigEndian.Uint32(sum[:]))
		packed := pack(board)
		w.Generations, w.Head = generations, matchHead(id, w.Match.Seed, packed)
		if err := kv.Set(key(boardPrefix, id), packed); err != nil {
			return err
		}
		if err := k.save(ctx, key(worldPrefix, id), &w); err != nil {
			return err
		}
		if err := kv.Delete(key(pendingPrefix, id)); err != nil {
			return err
		}
		if err := k.carrier.Checked(ctx, w, w.Generations); err != nil {
			return err
		}
		now.EventManager().EmitEvent(sdk.NewEvent("match_settled", sdk.NewAttribute("world", id), sdk.NewAttribute("player", w.Match.Player),
			sdk.NewAttribute("winner", w.Match.Winner), sdk.NewAttribute("points", fmt.Sprint(w.Match.Points)), sdk.NewAttribute("pip_points", fmt.Sprint(w.Match.PipPoints))))
	}
	return nil
}
