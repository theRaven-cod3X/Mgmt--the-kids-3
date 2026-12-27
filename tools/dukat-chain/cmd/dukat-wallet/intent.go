package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"cosmossdk.io/math"

	wasmtypes "github.com/CosmWasm/wasmd/x/wasm/types"

	sdk "github.com/cosmos/cosmos-sdk/types"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"
	distrtypes "github.com/cosmos/cosmos-sdk/x/distribution/types"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/puzzle"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// intent is one thing a person wants to do. The terminal and the page both write it, so both do exactly the same.
type intent struct {
	Do        string    `json:"do"`
	To        string    `json:"to,omitempty"`        // send: who gets it
	Amount    string    `json:"amount,omitempty"`    // send, donate, stake, unstake: in dukáty
	Each      []string  `json:"each,omitempty"`      // supply: several who get the same amount
	Validator string    `json:"validator,omitempty"` // stake, unstake
	ID        uint64    `json:"id,omitempty"`        // of a proposal; for carry_out, its place in the timelock's list
	Choice    string    `json:"choice,omitempty"`    // vote
	Proposal  *proposal `json:"proposal,omitempty"`
	Matter    *matter   `json:"matter,omitempty"` // open_case (jury.go), where ID and Choice are a case's and a juror's
	Signer    string    `json:"signer,omitempty"` // new_key, create_validator: the public half, as it stands on a card
	From      string    `json:"from,omitempty"`   // move: the validator the stake leaves
	Name      string    `json:"name,omitempty"`   // create_validator, ask_planet
	Adult     bool      `json:"adult,omitempty"`  // join_map, ask_planet: the name is for adults
	Keeps     string    `json:"keeps,omitempty"`  // create_validator: the commission, in percent

	Jobs   []string `json:"jobs,omitempty"` // offer_jobs. None ends the offer
	door   string   // offer_jobs: where the node can be reached (knock.go). This program looks it up
	Waited *waited  `json:"waited,omitempty"` // report_day: what Pip counted today

	// In the Senate and the common life (senate.go), where ID is an election's, a proposal's, a petition's or a grant's.
	Seat    uint32   `json:"seat,omitempty"`
	Text    string   `json:"text,omitempty"` // a statement, reasons, a petition, a panel's advice
	Link    string   `json:"link,omitempty"`
	Ballot  string   `json:"ballot,omitempty"` // "3=1,4;14=": seats, and the numbers of the candidates approved
	Stage   uint8    `json:"stage,omitempty"`  // of an election: 1, or 2 for the runoff. Of a case: 2 for a second jury
	Salt    string   `json:"salt,omitempty"`   // of a sealed ballot. In the app and the terminal the key makes it
	Honour  string   `json:"honour,omitempty"`
	Fact    string   `json:"fact,omitempty"` // what an honour is for, such as jury:7
	Entries []uint32 `json:"entries,omitempty"`

	// In the game (game.go).
	World string `json:"world,omitempty"` // the ID of a world
	Small string `json:"small,omitempty"` // play: the 8 by 8 drawing, 0 or 1 for each square
	Big   string `json:"big,omitempty"`   // play: the 16 by 16 drawing
	Color uint32 `json:"color,omitempty"` // play, begin_lanterns: 1 red, 2 green, 3 blue
	// begin_lanterns: the address that makes the moves (lanterns.go). save_city with Appoint: the one that hands in the next
	// steps (mayors.go). This program chooses it
	gameKey string
	// begin_lanterns with World: the number of its board, whose lanterns wait
	Board  uint32 `json:"board,omitempty"`
	Guess  string `json:"guess,omitempty"`  // play: few, same or more; lives or dies on an older chain
	MaxFee string `json:"maxFee,omitempty"` // open_world: the fee the player saw, in millionths
	// open_world: what the owner draws on the next board (mining/hand.go), or nothing
	Drawing []byte `json:"drawing,omitempty"`
	Nonce   uint64 `json:"nonce,omitempty"` // solve_world, find_planet, find_puzzle: the answer
	File    string `json:"file,omitempty"`  // bring_world: what the website's game saved

	// In the big world (realm.go).
	Planet    uint32           `json:"planet,omitempty"`    // none is the first one
	Land      uint32           `json:"land,omitempty"`      // give_land, build, drill, banner, challenge: its number
	Base      uint32           `json:"base,omitempty"`      // challenge: the own land under a banner
	Swap      bool             `json:"swap,omitempty"`      // build: pay what the store lacks with what the land gives most of
	Lands     []uint32         `json:"lands,omitempty"`     // harvest
	Building  uint32           `json:"building,omitempty"`  // build: which one, from 0
	Hoplites  uint32           `json:"hoplites,omitempty"`  // drill: how many more
	Formation uint32           `json:"formation,omitempty"` // drill: how they stand, from 0
	Animal    uint32           `json:"animal,omitempty"`    // give_animal: its ID
	God       uint32           `json:"god,omitempty"`       // patron: which one, from 1
	trip      *realm.MsgTrip   // trip: written by this program, never by the page
	setOut    *realm.MsgSetOut // set_out: written by this program, which keeps the secret

	solved *puzzle.MsgSolvePuzzle // solve_puzzle: the proof that this program made

	unseen sdk.Msg      // walk_hidden, take_find, open_store and show_orders: with the proof or the secret that this program made, or asking a helper for one
	Unseen bool         `json:"unseen"`           // set_out: for a hidden way
	Orders uint32       `json:"orders,omitempty"` // drill: a formation to seal, from 1
	orders []byte       // its seal
	Fresh  bool         `json:"fresh,omitempty"` // take_find: begin a new secret store, because the old one is lost
	Goods  *realm.Goods `json:"goods,omitempty"` // open_store: what comes out

	Ship    uint32         `json:"ship,omitempty"` // give_ship: its number
	sail    *realm.MsgSail // sail: written by this program too
	Offer   uint32         `json:"offer,omitempty"` // take_place: which of the three, from 1
	East    int32          `json:"east,omitempty"`  // take_place, move_on: the place on the map of all planets
	South   int32          `json:"south,omitempty"`
	Log     []byte         `json:"log,omitempty"`     // save_city: the moves since the last save
	Number  uint32         `json:"number,omitempty"`  // save_city: how many saves came before. find_puzzle: the day
	Appoint bool           `json:"appoint,omitempty"` // save_city: let a key on this computer do the next ones
	Spirit  *realm.Spirit  `json:"spirit,omitempty"`  // spirit: the animal, its element, and if it is the one of the own year. Never a date
	Age     uint32         `json:"age,omitempty"`     // help_bridge, leave_bridge: whose bridge it is
	Role    uint32         `json:"role,omitempty"`    // help_bridge: from 1
	Answer  []byte         `json:"answer,omitempty"`  // help_bridge: the squares, each x + 16 * y
	Body    []byte         `json:"body,omitempty"`    // played: what the game's page in the app's window wrote (played.go)
}

type proposal struct {
	Kind    string `json:"kind"` // ordinary, charter or recall
	Title   string `json:"title"`
	Summary string `json:"summary"`
	Link    string `json:"link,omitempty"`
	// What the timelock does if the proposal passes. Without one it is a statement.
	Action  string      `json:"action,omitempty"` // one of those in actions below, or let_in
	Who     string      `json:"who,omitempty"`
	Amount  string      `json:"amount,omitempty"`
	Fact    *factMatter `json:"fact,omitempty"` // set_verdict: an appeal against what a jury found
	Verdict string      `json:"verdict,omitempty"`
	Seat    uint32      `json:"seat,omitempty"`   // recall_senator, programme
	Days    uint64      `json:"days,omitempty"`   // ratify_pause
	Grants  []grant     `json:"grants,omitempty"` // programme
	Text    string      `json:"text,omitempty"`   // give_honour: what for. upgrade: the program's SHA-256, with its version in Who. exactly: the actions as the chain reads them
	// let_in: what it takes for Who to run a validator (validator.go). The chain is asked for these.
	member bool
	until  int64
}

type grant struct {
	To      string `json:"to"`
	Amount  string `json:"amount"` // in dukáty
	Purpose string `json:"purpose"`
}

type object = map[string]any

// actions writes the proposal's action the way contracts/dao-common reads it.
func (p *proposal) actions() ([]object, error) {
	switch p.Action {
	case "":
		return []object{}, nil
	case "pay":
		to, err := account(p.Who)
		if err != nil {
			return nil, err
		}
		n, err := amount(p.Amount)
		if err != nil {
			return nil, err
		}
		return []object{{"spend": object{"to": to.String(), "amount": object{"denom": n.Denom, "amount": n.Amount.String()}}}}, nil
	case "add_member":
		who, err := account(p.Who)
		if err != nil {
			return nil, err
		}
		return []object{{"update_members": object{"add": []string{who.String()}, "remove": []string{}}}}, nil
	case "stake_treasury":
		n, err := amount(p.Amount)
		if err != nil {
			return nil, err
		}
		return []object{{"stake_treasury": object{"amount": n.Amount.String()}}}, nil
	case "upgrade":
		return []object{{"upgrade": object{"name": strings.TrimSpace(p.Who), "program": strings.TrimSpace(p.Text)}}}, nil
	case "set_verdict":
		verdict, ok := verdicts[p.Verdict]
		if !ok || p.Fact == nil {
			return nil, errors.New("an appeal names a fact that a jury decided, and says true, false or between")
		}
		return []object{{"set_verdict": object{"world": p.Fact.World, "kind": p.Fact.Kind, "value": p.Fact.Value, "verdict": verdict}}}, nil
	}
	switch p.Action {
	case "let_in":
		return p.letIn()
	case "recall_senator", "give_honour", "recall_validator":
		who, err := account(p.Who)
		if err != nil {
			return nil, err
		}
		switch p.Action {
		case "recall_senator":
			return []object{{"recall_senator": object{"seat": p.Seat, "senator": who.String()}}}, nil
		case "recall_validator":
			return []object{{"revoke_licence": object{"operator": sdk.ValAddress(who).String()}}}, nil
		}
		return []object{{"give_honour": object{"to": who.String(), "fact": strings.TrimSpace(p.Text)}}}, nil
	case "censure":
		return []object{{"censure": object{}}}, nil
	case "ratify_pause":
		return []object{{"ratify_pause": object{"days": p.Days}}}, nil
	case "programme":
		grants := []object{}
		for _, g := range p.Grants {
			to, err := account(g.To)
			if err != nil {
				return nil, err
			}
			n, err := amount(g.Amount)
			if err != nil {
				return nil, err
			}
			grants = append(grants, object{"to": to.String(), "amount": n.Amount.String(), "purpose": strings.TrimSpace(g.Purpose)})
		}
		return []object{{"programme": object{"seat": p.Seat, "grants": grants}}}, nil
	case "exactly": // every other decision the Charter allows, such as a rule. The contract checks each word of it
		var list []object
		if json.Unmarshal([]byte(p.Text), &list) == nil {
			return list, nil
		}
		var one object
		if json.Unmarshal([]byte(p.Text), &one) != nil || len(one) == 0 {
			return nil, errors.New("write the actions as the contracts read them, such as {\"set_maturity\":{\"days\":40}}")
		}
		return []object{one}, nil
	}
	return nil, fmt.Errorf("%q is not something a proposal here can do", p.Action)
}

// messages writes everything one intent sends. Only a world with a history, and a validator that returns, need more
// than one message.
func (c *chain) messages(ctx context.Context, from sdk.AccAddress, in intent) ([]sdk.Msg, error) {
	if in.Do == "bring_world" {
		return c.bring(ctx, from, in.File)
	}
	if in.Do == "return" {
		return c.comeBack(ctx, from)
	}
	if in.Do == "open_world" && in.Amount != "" { // the owner's own computer looks for the board, and that takes a stake
		join := in
		join.Do, in.Amount = "join_world", ""
		open, err := c.gameMessage(ctx, from, in)
		if err != nil {
			return nil, err
		}
		stake, err := c.gameMessage(ctx, from, join)
		return []sdk.Msg{open, stake}, err
	}
	if in.Do == "offer_jobs" && slices.ContainsFunc(in.Jobs, dukat.HasDoor) {
		var err error
		if in.door, err = c.ownDoor(ctx); err != nil {
			return nil, err
		}
	}
	msg, err := c.message(ctx, from, in)
	if err == nil && in.Do == "save_city" && in.gameKey != "" {
		first, err := appoint(from, in.gameKey, time.Now().Add(mayorStays))
		return append(first, msg), err
	}
	if err == nil && in.Do == "propose" && in.Proposal.Kind == "ordinary" {
		var do []object
		if do, err = in.Proposal.actions(); err == nil {
			err = c.ordinary(ctx, do)
		}
	}
	return []sdk.Msg{msg}, err
}

// decision checks a proposal and writes what it does, the way the contracts read it.
func (c *chain) decision(ctx context.Context, p *proposal) ([]object, error) {
	if p == nil || strings.TrimSpace(p.Title) == "" {
		return nil, errors.New("a proposal needs a title")
	}
	if p.Kind != "ordinary" && p.Kind != "charter" && p.Kind != "recall" {
		return nil, errors.New("a proposal is an ordinary one, a change to the Charter or a recall")
	}
	if (p.Kind == "recall") != slices.Contains([]string{"recall_senator", "censure", "recall_validator"}, p.Action) && p.Action != "exactly" {
		return nil, errors.New("a recall takes back a seat, the whole Senate or a validator's licence, and nothing else is voted that way")
	}
	if p.Action == "let_in" {
		if err := c.readyToLetIn(ctx, p); err != nil {
			return nil, err
		}
	}
	return p.actions()
}

// needs is which vote these actions take today, and one sentence that says why. The timelock compares every rule with
// the one in force. An older chain does not know the question, and then the answer is empty.
type needs struct {
	Kind string `json:"kind"`
	Why  string `json:"why"`
}

func (c *chain) needs(ctx context.Context, do []object) (n needs, err error) {
	if len(do) == 0 {
		return needs{Kind: "ordinary"}, nil
	}
	if ok, err := c.has(ctx, senateCode, senateLabel); err != nil || !ok {
		return n, err
	}
	var said struct {
		Kind string
		Why  *string
	}
	if err := c.ask(ctx, timelockCode, object{"needs": object{"actions": do}}, &said); err != nil {
		return needs{}, nil // proposing it tells what is wrong with it
	}
	if n.Kind = said.Kind; said.Why != nil {
		n.Why = *said.Why
	}
	return n, nil
}

// ordinary refuses, before anything is signed, what an ordinary vote cannot decide.
func (c *chain) ordinary(ctx context.Context, do []object) error {
	n, err := c.needs(ctx, do)
	if err != nil {
		return err
	}
	if n.Kind == "charter" {
		return errors.New(n.Why)
	}
	return nil
}

// message writes the chain's message for an intent.
func (c *chain) message(ctx context.Context, from sdk.AccAddress, in intent) (sdk.Msg, error) {
	switch in.Do {
	case "send":
		to, err := account(in.To)
		if err != nil {
			return nil, err
		}
		n, err := amount(in.Amount)
		if err != nil {
			return nil, err
		}
		if to.Equals(from) {
			return nil, errors.New("this is the same wallet")
		}
		return banktypes.NewMsgSend(from, to, sdk.NewCoins(n)), nil
	case "donate":
		n, err := amount(in.Amount)
		if err != nil {
			return nil, err
		}
		g, err := c.giving(ctx)
		if err != nil {
			return nil, err
		}
		return g.gift(from, n)
	case "supply":
		n, err := amount(in.Amount)
		if err != nil {
			return nil, err
		}
		return supply(from, in.Each, n)
	case "stake", "unstake":
		n, err := amount(in.Amount)
		if err != nil {
			return nil, err
		}
		if _, err := sdk.ValAddressFromBech32(in.Validator); err != nil {
			return nil, errors.New("choose a validator")
		}
		if in.Do == "stake" {
			return stakingtypes.NewMsgDelegate(from.String(), in.Validator, n), nil
		}
		return stakingtypes.NewMsgUndelegate(from.String(), in.Validator, n), nil
	case "collect":
		if _, err := sdk.ValAddressFromBech32(in.Validator); err != nil {
			return nil, errors.New("choose a validator")
		}
		return distrtypes.NewMsgWithdrawDelegatorReward(from.String(), in.Validator), nil
	case "move":
		return move(from, in)
	case "new_key":
		return newKey(from, in.Signer)
	case "create_validator":
		return createValidator(from, in)
	case "offer_jobs":
		return offerJobs(from, in)
	case "report_day":
		return reportDay(from, in.Waited)
	case "propose":
		p := in.Proposal
		do, err := c.decision(ctx, p)
		if err != nil {
			return nil, err
		}
		var link any
		if p.Link != "" {
			link = p.Link
		}
		return c.call(ctx, from, assemblyCode, object{"propose": object{"kind": p.Kind, "title": p.Title, "summary": p.Summary, "link": link, "actions": do}})
	case "endorse", "queue":
		return c.call(ctx, from, assemblyCode, object{in.Do: object{"id": in.ID}})
	case "vote":
		if in.Choice != "yes" && in.Choice != "no" && in.Choice != "abstain" {
			return nil, errors.New("a vote is yes, no or abstain")
		}
		return c.call(ctx, from, assemblyCode, object{"vote": object{"id": in.ID, "choice": in.Choice}})
	case "carry_out":
		return c.call(ctx, from, timelockCode, object{"execute": object{"id": in.ID}})
	}
	switch in.Do {
	case "open_case", "draw", "seal_answer", "open_answer", "answer", "close_case", "claim_pay", "light_lantern", "write_against":
		return c.juryMessage(ctx, from, in)
	case "leave_dao":
		return c.call(ctx, from, membersCode, object{"leave": object{}})
	case "stay":
		return c.call(ctx, from, membersCode, object{"stay": object{}})
	}
	if msg, err := c.daoMessage(ctx, from, in); msg != nil || err != nil {
		return msg, err
	}
	if msg, ok, err := realmMessage(from, in); ok {
		return msg, err
	}
	if msg, ok, err := puzzleMessage(from, in); ok {
		return msg, err
	}
	return c.gameMessage(ctx, from, in)
}

func (c *chain) call(ctx context.Context, from sdk.AccAddress, code uint64, msg object) (sdk.Msg, error) {
	at, err := c.contract(ctx, code)
	if err != nil {
		return nil, err
	}
	data, err := json.Marshal(msg)
	if err != nil {
		return nil, err
	}
	return &wasmtypes.MsgExecuteContract{Sender: from.String(), Contract: at, Msg: data}, nil
}

// ---------- what the chain answers ----------

type validatorView struct {
	Operator   string `json:"operator"`
	Name       string `json:"name"`
	Stake      string `json:"stake"`
	Commission string `json:"commission"` // in percent
	Mine       string `json:"mine,omitempty"`
	Rewards    string `json:"rewards,omitempty"`
	Jailed     bool   `json:"jailed,omitempty"`
	Standing   string `json:"standing,omitempty"` // of a jailed one: why, and until when
}

type leavingView struct {
	Amount string `json:"amount"`
	Until  int64  `json:"until"`
}

type round struct {
	Opens      uint64  `json:"opens"`
	Closes     uint64  `json:"closes"`
	Electorate *uint64 `json:"electorate"`
	Yes        uint64  `json:"yes"`
	No         uint64  `json:"no"`
	Abstain    uint64  `json:"abstain"`
}

type proposalView struct {
	ID                 uint64            `json:"id"`
	Kind               string            `json:"kind"`
	Title              string            `json:"title"`
	Summary            string            `json:"summary"`
	Link               string            `json:"link,omitempty"`
	Actions            []json.RawMessage `json:"actions"`
	Proposer           string            `json:"proposer"`
	Endorsements       uint64            `json:"endorsements"`
	EndorsementsNeeded uint64            `json:"endorsements_needed"`
	Rounds             []round           `json:"rounds"`
	SetAside           []round           `json:"set_aside,omitempty"` // a vote that a contested review set aside
	RawStatus          json.RawMessage   `json:"status,omitempty"`
	Secret             *struct {
		Sealed uint64 `json:"sealed"`
		Opened uint64 `json:"opened"`
		Until  uint64 `json:"until"` // the last moment to open a ballot
	} `json:"secret,omitempty"` // of a recall
	Original *struct {
		Title   string `json:"title"`
		Summary string `json:"summary"`
	} `json:"original,omitempty"` // before the proposer took a senator's wording

	// Rules are the ones in force when its deliberation began. They hold to its end.
	Rules json.RawMessage `json:"rules,omitempty"`
	// Urgent: a jury found that this new code cannot wait, so one vote of seven days decides, by the Charter's majority.
	Urgent bool `json:"urgent,omitempty"`
	// Lantern is the case against it, by a member drawn by lot. Nothing on a chain that does not know it yet.
	Lantern *lanternView `json:"lantern,omitempty"`

	State string `json:"state"` // the contract's word for where it stands
	Round uint8  `json:"round,omitempty"`
	Mine  string `json:"mine,omitempty"` // this wallet's ballot in the round that is open
	// Handed tells that this wallet's sealed ballot is in, and not opened yet.
	Handed bool `json:"handed,omitempty"`
	// Shown tells that this computer opened it without a name.
	Shown bool         `json:"shown,omitempty"`
	Does  []string     `json:"does"` // the actions in words
	Wait  *waitingView `json:"wait,omitempty"`
}

// waitingView is a decision in the timelock.
type waitingView struct {
	ID         uint64 `json:"id"`
	ProposalID uint64 `json:"proposal_id"`
	ReadyAt    uint64 `json:"ready_at"`
	Done       bool   `json:"done"`
	Dropped    bool   `json:"dropped,omitempty"` // after a jury's review
}

type view struct {
	ChainID  string `json:"chainId"`
	Height   int64  `json:"height"`
	Time     int64  `json:"time"`
	GasPrice string `json:"gasPrice"` // for a million gas, in millionths

	Address    string          `json:"address,omitempty"`
	Balance    string          `json:"balance,omitempty"`
	Staked     string          `json:"staked,omitempty"`
	Leaving    []leavingView   `json:"leaving,omitempty"`
	Member     bool            `json:"member"`
	Nameless   bool            `json:"nameless,omitempty"` // opened ballots say nobody's name
	Votes      bool            `json:"votes"`              // a member's vote counts only after some days
	EndsFrom   uint64          `json:"endsFrom,omitempty"` // the game's server gave notice, and only "stay" stops it
	Rules      *rulesView      `json:"rules,omitempty"`
	Founder    bool            `json:"founder"`
	Founding   bool            `json:"founding"`
	DaySeconds uint64          `json:"daySeconds"`
	Members    uint64          `json:"members"`
	Treasury   string          `json:"treasury"`
	Validators []validatorView `json:"validators"`
	Proposals  []proposalView  `json:"proposals"`
	Juries     *juriesView     `json:"juries,omitempty"`
	Senate     *senateView     `json:"senate,omitempty"`
	Civic      *civicView      `json:"civic,omitempty"`
	// Asleep: a member who did nothing for a year. The next thing they do wakes them, and until then they are not counted.
	Asleep     bool   `json:"asleep,omitempty"`
	SleepsFrom uint64 `json:"sleepsFrom,omitempty"`
}

// rulesView holds the rules in force today, the votes' and the timelock's as the contracts return them. A form for a
// new rule starts from these.
type rulesView struct {
	Votes        json.RawMessage `json:"votes"`
	Timelock     json.RawMessage `json:"timelock"`
	MaturityDays uint64          `json:"maturityDays"` // before a new member's vote counts
	DailyCap     uint32          `json:"dailyCap"`     // how many members the game's server may add a day
	Registrar    bool            `json:"registrar"`    // whether it may add any
}

func (c *chain) lookAtRules(ctx context.Context, v *view) error {
	var votes, wait struct{ Rules json.RawMessage }
	var members struct {
		MaturityDays uint64 `json:"maturity_days"`
		DailyCap     uint32 `json:"daily_cap"`
		Registrar    *string
	}
	for code, into := range map[uint64]any{assemblyCode: &votes, timelockCode: &wait, membersCode: &members} {
		if err := c.ask(ctx, code, object{"config": object{}}, into); err != nil {
			return err
		}
	}
	v.Rules = &rulesView{votes.Rules, wait.Rules, members.MaturityDays, members.DailyCap, members.Registrar != nil}
	return nil
}

const pageOf = 50 // the most the contracts give at once

// look reads everything the page and the terminal show. Without a wallet it reads what everyone can see.
func (c *chain) look(ctx context.Context, who sdk.AccAddress) (*view, error) {
	status, err := c.Client.Status(ctx)
	if err != nil {
		return nil, errors.New("the node does not answer")
	}
	price, err := c.gasPrice(ctx)
	if err != nil {
		return nil, plain(err)
	}
	v := &view{ChainID: c.ChainID, Height: status.SyncInfo.LatestBlockHeight, Time: status.SyncInfo.LatestBlockTime.Unix(),
		GasPrice: price.String(), Validators: []validatorView{}, Proposals: []proposalView{}}
	if err := c.lookAtStake(ctx, who, v); err != nil {
		return nil, plain(err)
	}
	if err := c.lookAtAssembly(ctx, who, v); err != nil {
		return nil, err
	}
	if err := c.lookAtRules(ctx, v); err != nil {
		return nil, err
	}
	if err := c.lookAtJuries(ctx, v); err != nil {
		return nil, err
	}
	if err := c.lookAtSenate(ctx, v); err != nil {
		return nil, err
	}
	if v.Senate != nil && v.Member {
		var a struct {
			Asleep     bool   `json:"asleep"`
			SleepsFrom uint64 `json:"sleeps_from"`
		}
		if err := c.ask(ctx, membersCode, object{"activity": object{"addr": v.Address}}, &a); err != nil {
			return nil, err
		}
		v.Asleep, v.SleepsFrom = a.Asleep, a.SleepsFrom
	}
	return v, c.lookAtCivic(ctx, v)
}

func (c *chain) balance(ctx context.Context, address string) (sdk.Coin, error) {
	res, err := banktypes.NewQueryClient(c).Balance(ctx, &banktypes.QueryBalanceRequest{Address: address, Denom: dukat.Denom})
	if err != nil {
		return sdk.Coin{}, err
	}
	return *res.Balance, nil
}

func (c *chain) lookAtStake(ctx context.Context, who sdk.AccAddress, v *view) error {
	staking := stakingtypes.NewQueryClient(c)
	mine, rewards := map[string]string{}, map[string]string{}
	if who != nil {
		v.Address = who.String()
		has, err := c.balance(ctx, v.Address)
		if err != nil {
			return err
		}
		v.Balance = inDukaty(has.Amount)
		stakes, err := staking.DelegatorDelegations(ctx, &stakingtypes.QueryDelegatorDelegationsRequest{DelegatorAddr: v.Address})
		if err != nil {
			return err
		}
		total := sdk.NewInt64Coin(dukat.Denom, 0)
		for _, s := range stakes.DelegationResponses {
			mine[s.Delegation.ValidatorAddress] = inDukaty(s.Balance.Amount)
			total = total.Add(s.Balance)
		}
		v.Staked = inDukaty(total.Amount)
		if len(mine) > 0 {
			owed, err := distrtypes.NewQueryClient(c).DelegationTotalRewards(ctx, &distrtypes.QueryDelegationTotalRewardsRequest{DelegatorAddress: v.Address})
			if err != nil {
				return err
			}
			for _, r := range owed.Rewards {
				rewards[r.ValidatorAddress] = inDukaty(r.Reward.AmountOf(dukat.Denom).TruncateInt())
			}
		}
		leaving, err := staking.DelegatorUnbondingDelegations(ctx, &stakingtypes.QueryDelegatorUnbondingDelegationsRequest{DelegatorAddr: v.Address})
		if err != nil {
			return err
		}
		for _, u := range leaving.UnbondingResponses {
			for _, e := range u.Entries {
				v.Leaving = append(v.Leaving, leavingView{inDukaty(e.Balance), e.CompletionTime.Unix()})
			}
		}
	}
	all, err := staking.Validators(ctx, &stakingtypes.QueryValidatorsRequest{})
	if err != nil {
		return err
	}
	for _, x := range all.Validators {
		standing := ""
		if x.Jailed {
			j, err := c.jailOf(ctx, x)
			if err != nil {
				return err
			}
			standing = j.String()
		}
		v.Validators = append(v.Validators, validatorView{Operator: x.OperatorAddress, Name: x.Description.Moniker, Stake: inDukaty(x.Tokens),
			Commission: strings.TrimSuffix(strings.TrimRight(x.Commission.Rate.MulInt64(100).String(), "0"), "."),
			Mine:       mine[x.OperatorAddress], Rewards: rewards[x.OperatorAddress], Jailed: x.Jailed, Standing: standing})
	}
	return nil
}

func (c *chain) lookAtAssembly(ctx context.Context, who sdk.AccAddress, v *view) error {
	var rules struct {
		Founder    string `json:"founder"`
		Founding   bool   `json:"founding"`
		DaySeconds uint64 `json:"day_secs"`
		Timelock   string `json:"timelock"`
		Teller     string `json:"teller"`
	}
	if err := c.ask(ctx, assemblyCode, object{"config": object{}}, &rules); err != nil {
		return err
	}
	v.Nameless = rules.Teller != ""
	v.Founding, v.DaySeconds, v.Founder = rules.Founding, rules.DaySeconds, v.Address != "" && rules.Founder == v.Address
	treasury, err := c.balance(ctx, rules.Timelock)
	if err != nil {
		return plain(err)
	}
	v.Treasury = inDukaty(treasury.Amount)
	var members struct{ Weight uint64 }
	if err := c.ask(ctx, membersCode, object{"total_weight": object{}}, &members); err != nil {
		return err
	}
	v.Members = members.Weight
	if who != nil {
		var me struct{ Weight *uint64 }
		if err := c.ask(ctx, membersCode, object{"member": object{"addr": v.Address}}, &me); err != nil {
			return err
		}
		if v.Member = me.Weight != nil; v.Member {
			var about *struct {
				EndsFrom uint64 `json:"ends_from"`
			}
			if err := c.ask(ctx, membersCode, object{"member_info": object{"addr": v.Address}}, &about); err != nil {
				return err
			}
			if about != nil {
				v.EndsFrom = about.EndsFrom
			}
		}
		if err := c.ask(ctx, membersCode, object{"may_vote": object{"addr": v.Address, "at": v.Time}}, &v.Votes); err != nil {
			return err
		}
	}

	waiting := map[uint64]waitingView{}
	for after := uint64(0); ; {
		var some []waitingView
		if err := c.ask(ctx, timelockCode, object{"list": object{"start_after": after, "limit": pageOf}}, &some); err != nil {
			return err
		}
		for _, w := range some {
			waiting[w.ProposalID], after = w, w.ID
		}
		if len(some) < pageOf {
			break
		}
	}
	for after := uint64(0); ; {
		var some []proposalView
		if err := c.ask(ctx, assemblyCode, object{"proposals": object{"start_after": after, "limit": pageOf}}, &some); err != nil {
			return err
		}
		for _, p := range some {
			after = p.ID
			p.State, p.Round = readStatus(p.RawStatus)
			p.RawStatus = nil
			if w, ok := waiting[p.ID]; ok {
				p.Wait = &w
			}
			p.Does = []string{}
			for _, a := range p.Actions {
				p.Does = append(p.Does, inWords(a))
			}
			if who != nil && p.Secret != nil && (p.State == "voting" || p.State == "opening") {
				var handedIn *string
				if err := c.ask(ctx, assemblyCode, object{"sealed": object{"id": p.ID, "voter": v.Address}}, &handedIn); err != nil {
					return err
				}
				p.Handed = handedIn != nil
			}
			if who != nil && (p.State == "voting" || p.State == "opening") {
				if p.Round == 0 {
					p.Round = 1
				}
				var ballot *string
				if err := c.ask(ctx, assemblyCode, object{"ballot": object{"id": p.ID, "round": p.Round, "voter": v.Address}}, &ballot); err != nil {
					return err
				}
				if ballot != nil {
					p.Mine = *ballot
				}
			}
			v.Proposals = append(v.Proposals, p)
		}
		if len(some) < pageOf {
			break
		}
	}
	return nil
}

// readStatus takes "passed" or {"voting":{"round":1}}. A word this program does not know goes through as it is.
func readStatus(raw json.RawMessage) (string, uint8) {
	var word string
	if json.Unmarshal(raw, &word) == nil {
		return word, 0
	}
	var more map[string]struct {
		Round uint8 `json:"round"`
	}
	if json.Unmarshal(raw, &more) == nil {
		for word, with := range more {
			return word, with.Round
		}
	}
	return "unknown", 0
}

// inWords says what an action does. One it does not know is shown as the chain has it, never left out.
func inWords(raw json.RawMessage) string {
	var a struct {
		Spend *struct {
			To     string
			Amount sdk.Coin
		}
		UpdateMembers *struct{ Add, Remove []string } `json:"update_members"`
		StakeTreasury *struct{ Amount string }        `json:"stake_treasury"`
		Upgrade       *struct{ Name, Program string } `json:"upgrade"`
		GrantLicence  *struct {
			Operator string
			Until    int64
		} `json:"grant_licence"`
		SetVerdict *struct {
			factMatter
			Verdict string
		} `json:"set_verdict"`
		SetFactKinds *struct{ Kinds []string } `json:"set_fact_kinds"`
		SetJuryRules *struct {
			Rules struct {
				Seats uint32
				Days  uint64
				Share math.LegacyDec
				Pay   *math.Int
			}
		} `json:"set_jury_rules"`
	}
	if json.Unmarshal(raw, &a) == nil {
		switch {
		case a.Spend != nil && a.Spend.Amount.Denom == dukat.Denom && !a.Spend.Amount.Amount.IsNil():
			return fmt.Sprintf("Pay %s from the treasury to %s", inDukaty(a.Spend.Amount.Amount), a.Spend.To)
		case a.UpdateMembers != nil:
			var say []string
			if len(a.UpdateMembers.Add) > 0 {
				say = append(say, "Make a member of "+strings.Join(a.UpdateMembers.Add, ", "))
			}
			if len(a.UpdateMembers.Remove) > 0 {
				say = append(say, "End the membership of "+strings.Join(a.UpdateMembers.Remove, ", "))
			}
			if len(say) > 0 {
				return strings.Join(say, ". ")
			}
		case a.StakeTreasury != nil:
			if n, err := sdk.ParseCoinNormalized(a.StakeTreasury.Amount + dukat.Denom); err == nil {
				return fmt.Sprintf("Stake %s of the treasury, in equal parts with every validator", inDukaty(n.Amount))
			}
		case a.Upgrade != nil:
			return fmt.Sprintf("Go on with version %s of the chain's program, SHA-256 %s. The chain stops about a day later until its validators have started it. Everything on it stays", a.Upgrade.Name, a.Upgrade.Program)
		case a.GrantLicence != nil:
			return fmt.Sprintf("Let %s run a validator until %s", a.GrantLicence.Operator, time.Unix(a.GrantLicence.Until, 0).UTC().Format("2 January 2006"))
		case a.SetVerdict != nil:
			return fmt.Sprintf("Write down as %s: %s, %s, of the world %s", a.SetVerdict.Verdict, a.SetVerdict.Kind, a.SetVerdict.Value, a.SetVerdict.World)
		case a.SetFactKinds != nil:
			return "Let juries judge these kinds of facts: " + strings.Join(a.SetFactKinds.Kinds, ", ")
		case a.SetJuryRules != nil && !a.SetJuryRules.Rules.Share.IsNil():
			r := a.SetJuryRules.Rules
			words := fmt.Sprintf("Give juries %d seats and %d days, with %s%% needed to agree", r.Seats, r.Days,
				strings.TrimSuffix(strings.TrimRight(r.Share.MulInt64(100).String(), "0"), "."))
			if r.Pay != nil && r.Pay.IsPositive() {
				words += ", and pay each juror who answers " + inDukaty(*r.Pay) + " for a case"
			} else if r.Pay != nil {
				words += ", and no pay"
			}
			return words
		}
	}
	if words := daoActionInWords(raw); words != "" {
		return words
	}
	return "Do exactly this: " + string(raw)
}
