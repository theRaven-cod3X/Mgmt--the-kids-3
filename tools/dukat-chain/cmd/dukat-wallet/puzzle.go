package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"sync"
	"time"

	"cosmossdk.io/math"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/puzzle"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/puzzle/prove"
)

// The puzzle of the day (../../puzzle, docs/PUZZLE-OF-THE-DAY.md). A miner's computer searches for it, and this program
// proves that a player solved it. The two squares go to nobody.

type dayPuzzleView struct {
	Day    uint32 `json:"day"`
	Given  []int  `json:"given"`
	End    []int  `json:"end"`
	Solved uint32 `json:"solved"` // by how many
	Mine   bool   `json:"mine"`   // this wallet found it
}

type puzzlesView struct {
	ChainID string         `json:"chainId"`
	Height  int64          `json:"height"`
	Open    *dayPuzzleView `json:"open"`
	Wanted  bool           `json:"wanted"` // nobody has found today's yet
	Done    bool           `json:"done"`
	Count   uint32         `json:"count"`
	Fee     string         `json:"fee"`
	Older   bool           `json:"older"` // the chain has no puzzles
}

func (c *chain) puzzleNow(ctx context.Context, who sdk.AccAddress) (*puzzle.QueryTodayResponse, error) {
	q := &puzzle.QueryTodayRequest{}
	if who != nil {
		q.Player = who.String()
	}
	return puzzle.NewQueryClient(c).Today(ctx, q)
}

func (c *chain) puzzles(ctx context.Context, who sdk.AccAddress) (*puzzlesView, error) {
	status, err := c.Client.Status(ctx)
	if err != nil {
		return nil, plain(err)
	}
	v := &puzzlesView{ChainID: c.ChainID, Height: status.SyncInfo.LatestBlockHeight, Fee: inDukaty(math.NewInt(puzzle.SolveFee))}
	got, err := c.puzzleNow(ctx, who)
	if olderChain(err) {
		v.Older = true
		return v, nil
	} else if err != nil {
		return nil, plain(err)
	}
	v.Wanted, v.Done, v.Count = got.Wanted != nil, got.Done, got.Solved
	if p := got.Open; p != nil {
		f, ok := p.Boards()
		if !ok {
			return nil, errors.New("the node gave no puzzle that can be read")
		}
		v.Open = &dayPuzzleView{Day: p.Day, Given: f.Given.Squares(), End: f.End.Squares(), Solved: p.Solved, Mine: who != nil && p.Finder == who.String()}
	}
	return v, nil
}

// solvers makes the proofs of the page, one after the other.
type solvers struct {
	mutex sync.Mutex
	now   *solving
}

type solving struct {
	who     string
	chain   string
	day     uint32
	squares []int
	done    chan struct{}
	proof   []byte
	err     error
}

// prove begins a proof, or tells whether the one it began is there. The page asks again until it is.
func (s *solvers) prove(r *http.Request, c *chain) (any, error) {
	var ask struct {
		Address string `json:"address"`
		Day     uint32 `json:"day"`
		Squares []int  `json:"squares"`
	}
	if err := json.NewDecoder(r.Body).Decode(&ask); err != nil {
		return nil, errors.New("this request cannot be read")
	}
	who, err := account(ask.Address)
	if err != nil {
		return nil, err
	}
	slices.Sort(ask.Squares)
	s.mutex.Lock()
	defer s.mutex.Unlock()
	n := s.now
	if n == nil || n.who != who.String() || n.chain != c.ChainID || n.day != ask.Day || !slices.Equal(n.squares, ask.Squares) {
		if n != nil {
			select {
			case <-n.done:
			default:
				return nil, errors.New("the last proof is still being made. Wait a moment")
			}
		}
		got, err := c.puzzleNow(r.Context(), who)
		if err != nil {
			return nil, plain(err)
		}
		switch p := got.Open; {
		case p == nil || p.Day != ask.Day:
			return nil, errors.New("a new puzzle is there. Load this page again")
		case got.Done:
			return nil, errors.New("you have solved this puzzle already")
		case p.Finder == who.String():
			return nil, errors.New("this wallet found the puzzle, so it cannot solve it")
		}
		f, ok := got.Open.Boards()
		if !ok || !f.Solves(ask.Squares) {
			return nil, errors.New("these squares are not the answer")
		}
		n = &solving{who: who.String(), chain: c.ChainID, day: ask.Day, squares: ask.Squares, done: make(chan struct{})}
		s.now = n
		go func() {
			defer close(n.done)
			n.proof, n.err = prove.Prove(f, n.squares, puzzle.Bind(n.chain, n.who, n.day))
		}()
	}
	select {
	case <-n.done:
	default:
		return object{"making": true}, nil
	}
	if n.err != nil {
		s.now = nil // the next press tries again
		return nil, n.err
	}
	return object{"making": false}, nil
}

// solved is the message of the proof that was made last.
func (s *solvers) solved(address string) (*puzzle.MsgSolvePuzzle, error) {
	s.mutex.Lock()
	defer s.mutex.Unlock()
	if n := s.now; n != nil && n.who == address {
		select {
		case <-n.done:
			if n.err == nil {
				return &puzzle.MsgSolvePuzzle{Player: n.who, Day: n.day, Proof: n.proof}, nil
			}
		default:
		}
	}
	return nil, errors.New("solve the puzzle on the page first")
}

func puzzleMessage(from sdk.AccAddress, in intent) (sdk.Msg, bool, error) {
	switch in.Do {
	case "find_puzzle":
		return &puzzle.MsgFindPuzzle{Finder: from.String(), Day: in.Number, Nonce: in.Nonce}, true, nil
	case "solve_puzzle":
		if in.solved == nil {
			return nil, true, errors.New("the puzzle is solved on the page")
		}
		return in.solved, true, nil
	}
	return nil, false, nil
}

const lookFor = 8 * time.Second // at once, so that the miner sees in between whether an owner asks for a board

// puzzleOfTheDay is what the miner does while no owner asks for a board: it looks for the day's puzzle and hands it in.
// Each player who solves it pays a groš, and the finder gets six ninths of that.
func (d *digger) puzzleOfTheDay(ctx context.Context, c *chain, signs *signer, who sdk.AccAddress) (state string, err error) {
	got, err := c.puzzleNow(ctx, who)
	if olderChain(err) || err == nil && got.Wanted == nil {
		return "nothing", nil
	} else if err != nil {
		return "", plain(err)
	}
	has, err := c.balance(ctx, who.String())
	if err != nil {
		return "", plain(err)
	}
	if has.Amount.LT(math.NewInt(digReserve)) {
		return "nothing", nil // for a board that an owner asks for it says that coins are missing
	}
	d.say("looking", "")
	some, stop := context.WithTimeout(ctx, lookFor)
	defer stop()
	nonce, ok := got.Wanted.Asked(who.String()).Find(some, d.looking.most())
	if !ok {
		return "looking", nil
	}
	if now, err := c.puzzleNow(ctx, who); err != nil {
		return "", plain(err)
	} else if now.Wanted == nil || now.Wanted.Day != got.Wanted.Day {
		return "nothing", nil // somebody else was faster, and a late answer only costs its fee
	}
	d.say("handing", "")
	if _, err := c.does(ctx, signs, who, intent{Do: "find_puzzle", Number: got.Wanted.Day, Nonce: nonce}); err != nil {
		return "", err
	}
	return "nothing", nil
}

func puzzleWords(msg sdk.Msg) string {
	switch m := msg.(type) {
	case *puzzle.MsgFindPuzzle:
		return fmt.Sprintf("Hand in a puzzle of the day, number %d", m.Nonce)
	case *puzzle.MsgSolvePuzzle:
		return "Show that I solved the puzzle of the day, for " + inDukaty(math.NewInt(puzzle.SolveFee)) + ". Nobody sees my answer"
	}
	return ""
}
