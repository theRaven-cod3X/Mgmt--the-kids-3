package main

import (
	"context"
	"encoding/hex"
	"errors"
	"fmt"
	"runtime"
	"strconv"
	"sync"
	"sync/atomic"
	"time"

	"cosmossdk.io/math"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

// The game page: matches against Pip, the worlds they leave, and the search that makes a world grow
// (docs/LIFE-MINING.md). The rules are the chain's own, in ../../mining.

// gameMessage writes the chain's message for what a player does in the game.
func (c *chain) gameMessage(ctx context.Context, from sdk.AccAddress, in intent) (sdk.Msg, error) {
	me := from.String()
	switch in.Do {
	case "play":
		return &mining.MsgPlayPip{Player: me, Small: in.Small, Big: in.Big, Color: in.Color, Guess: in.Guess}, nil
	case "open_world":
		return &mining.MsgOpenWorld{Owner: me, Id: in.World, MaxFee: in.MaxFee}, nil
	case "close_world":
		return &mining.MsgCloseWorld{Owner: me, Id: in.World}, nil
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
		return &mining.MsgSolveWorld{Solver: me, Id: in.World, Revision: p.Revision, Target: p.Target, Nonce: in.Nonce}, nil
	}
	return nil, fmt.Errorf("%q is not something this program does", in.Do)
}

// puzzle is what this wallet has to solve to make a world grow now.
func (c *chain) puzzle(ctx context.Context, who sdk.AccAddress, id string) (p mining.Puzzle, err error) {
	got, err := mining.NewQueryClient(c).World(ctx, &mining.QueryWorldRequest{Id: id})
	if err != nil {
		return p, plain(err)
	}
	w := got.World
	if w.Round == nil {
		return p, errors.New("nobody asks for this world to grow now")
	}
	return mining.Puzzle{Chain: c.ChainID, World: w.Id, Head: w.Head, Solver: who.String(),
		Revision: w.Round.Revision, Target: w.Round.Target, Board: got.Board}, nil
}

// ---------- what the page shows ----------

type growth struct {
	Side   uint32 `json:"side"`
	Target uint64 `json:"target"`
	Fee    string `json:"fee"`
	MaxFee string `json:"maxFee"` // the same in millionths, for "open_world"
}

type worldView struct {
	ID          string        `json:"id"`
	Owner       string        `json:"owner"`
	Side        int           `json:"side"`
	Generations uint64        `json:"generations"`
	Players     uint32        `json:"players"`
	Stake       string        `json:"stake,omitempty"` // what this wallet has behind it
	Match       *mining.Match `json:"match,omitempty"`
	Settled     bool          `json:"settled"`
	Next        *growth       `json:"next,omitempty"`  // what a bigger board would take
	Asked       *growth       `json:"asked,omitempty"` // what the owner asks for now
}

type gameView struct {
	ChainID  string      `json:"chainId"`
	Height   int64       `json:"height"`
	Balance  string      `json:"balance,omitempty"`
	MintFee  string      `json:"mintFee"`
	MinStake string      `json:"minStake"`
	Times    uint32      `json:"times"`
	Burned   string      `json:"burned"` // the percentage of a stake that a false answer costs
	Worlds   []worldView `json:"worlds"`
	Search   *searchView `json:"search,omitempty"`
}

func inWhole(text string) string {
	n, ok := math.NewIntFromString(text)
	if !ok {
		return "?"
	}
	return inDukaty(n)
}

func viewOf(w mining.World, r mining.Rules) worldView {
	v := worldView{ID: w.Id, Owner: w.Owner, Side: 32 << w.Revision, Generations: w.Generations, Players: w.Players, Match: w.Match,
		Settled: w.Match == nil || w.Match.Winner != ""}
	grow := func(n mining.Round) *growth {
		return &growth{Side: n.Side, Target: n.Target, Fee: inWhole(n.Fee), MaxFee: n.Fee}
	}
	if w.Round != nil {
		v.Asked = grow(*w.Round)
	} else if next, err := mining.NextRound(w, r); err == nil && w.Generations > 0 {
		v.Next = grow(next)
	}
	return v
}

// game reads every world and the rules. Without a wallet it reads what everyone can see.
func (c *chain) game(ctx context.Context, who sdk.AccAddress) (*gameView, error) {
	status, err := c.Client.Status(ctx)
	if err != nil {
		return nil, errors.New("the node does not answer")
	}
	ask := mining.NewQueryClient(c)
	rules, err := ask.Rules(ctx, &mining.QueryRulesRequest{})
	if err != nil {
		return nil, errors.New("this practice chain has no game yet. It came with a newer dukatd, and needs a new chain")
	}
	r := rules.Rules
	v := &gameView{ChainID: c.ChainID, Height: status.SyncInfo.LatestBlockHeight, MintFee: inWhole(r.MintFee), MinStake: inWhole(r.MinStake),
		Times: r.Times, Burned: percent(r.FalseAnswer), Worlds: []worldView{}}
	if who != nil {
		has, err := c.balance(ctx, who.String())
		if err != nil {
			return nil, plain(err)
		}
		v.Balance = inDukaty(has.Amount)
	}
	for after := ""; ; {
		some, err := ask.Worlds(ctx, &mining.QueryWorldsRequest{After: after})
		if err != nil {
			return nil, plain(err)
		}
		if len(some.Worlds) == 0 {
			return v, nil
		}
		for _, w := range some.Worlds {
			after = w.Id
			x := viewOf(w, r)
			if who != nil && w.Players > 0 {
				mine, err := ask.Stake(ctx, &mining.QueryStakeRequest{Id: w.Id, Player: who.String()})
				if err != nil {
					return nil, plain(err)
				}
				if mine.Stake != "0" {
					x.Stake = inWhole(mine.Stake)
				}
			}
			v.Worlds = append(v.Worlds, x)
		}
	}
}

// percent writes hundredths of a percent.
func percent(hundredths uint32) string {
	return strconv.FormatFloat(float64(hundredths)/100, 'f', -1, 64)
}

// oneWorld is a world with its board, and every generation of the match it began with.
type oneWorld struct {
	worldView
	Board  []byte   `json:"board"`            // one bit a cell, row by row, the lowest bit of each byte first
	Boards []string `json:"boards,omitempty"` // 0 empty, 1 to 3 the player's colour, 4 Pip's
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
		for _, board := range m.Boards() {
			for i := range board {
				board[i] += '0'
			}
			out.Boards = append(out.Boards, string(board))
		}
	}
	return out, nil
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
		case sdk.MsgTypeURL(&mining.MsgSolveWorldResponse{}):
			var x mining.MsgSolveWorldResponse
			if err := x.Unmarshal(any.Value); err != nil {
				return err
			}
			out["accepted"], out["paid"] = x.Accepted, inWhole(x.Paid)
		}
	}
	return nil
}

// ---------- the search ----------

// miner looks for one answer at a time. It holds no key: what it finds waits for the wallet's signature.
type miner struct {
	mutex sync.Mutex
	now   *search
}

type search struct {
	puzzle mining.Puzzle
	began  time.Time
	tries  atomic.Uint64
	stop   context.CancelFunc
	done   chan struct{}
	// Set before done closes.
	nonce uint64
	took  time.Duration
	err   error
}

type searchView struct {
	World   string `json:"world"`
	Address string `json:"address"`
	Tries   uint64 `json:"tries"`
	Seconds int64  `json:"seconds"`
	Found   bool   `json:"found"`
	Nonce   uint64 `json:"nonce"`
}

// start begins a search and ends the one before. It goes on when the page is closed, and ends with the program.
func (m *miner) start(p mining.Puzzle) {
	ctx, stop := context.WithCancel(context.Background())
	s := &search{puzzle: p, began: time.Now(), stop: stop, done: make(chan struct{})}
	m.mutex.Lock()
	defer m.mutex.Unlock()
	if m.now != nil {
		m.now.stop()
	}
	m.now = s
	go func() {
		defer close(s.done)
		defer stop()
		// One processor stays free for the node and the browser.
		s.nonce, s.err = p.Search(ctx, max(1, runtime.NumCPU()-1), &s.tries)
		s.took = time.Since(s.began)
	}()
}

func (m *miner) end() {
	m.mutex.Lock()
	defer m.mutex.Unlock()
	if m.now != nil {
		m.now.stop()
		m.now = nil
	}
}

// look shows the search. One whose question is no longer asked ends here.
func (m *miner) look(chainID string, worlds []worldView) *searchView {
	m.mutex.Lock()
	defer m.mutex.Unlock()
	s := m.now
	if s == nil {
		return nil
	}
	asked := false
	for _, w := range worlds {
		asked = asked || w.ID == s.puzzle.World && w.Asked != nil && w.Asked.Target == s.puzzle.Target && s.puzzle.Chain == chainID
	}
	v := &searchView{World: s.puzzle.World, Address: s.puzzle.Solver, Tries: s.tries.Load(), Seconds: int64(time.Since(s.began).Seconds())}
	select {
	case <-s.done:
		v.Found, v.Nonce, v.Seconds = s.err == nil, s.nonce, int64(s.took.Seconds())
		asked = asked && s.err == nil
	default:
	}
	if !asked {
		s.stop()
		m.now = nil
		return nil
	}
	return v
}
