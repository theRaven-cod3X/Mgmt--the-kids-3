package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"cosmossdk.io/math"

	wasmtypes "github.com/CosmWasm/wasmd/x/wasm/types"

	sdk "github.com/cosmos/cosmos-sdk/types"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"
	distrtypes "github.com/cosmos/cosmos-sdk/x/distribution/types"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// intent is one thing a person wants to do. The terminal and the page both write it, so both do exactly the same.
type intent struct {
	Do        string    `json:"do"`
	To        string    `json:"to,omitempty"`        // send: who gets it
	Amount    string    `json:"amount,omitempty"`    // send, stake, unstake: in dukáty
	Validator string    `json:"validator,omitempty"` // stake, unstake
	ID        uint64    `json:"id,omitempty"`        // of a proposal; for carry_out, its place in the timelock's list
	Choice    string    `json:"choice,omitempty"`    // vote
	Proposal  *proposal `json:"proposal,omitempty"`
	Matter    *matter   `json:"matter,omitempty"` // open_case (jury.go), where ID and Choice are a case's and a juror's
	Signer    string    `json:"signer,omitempty"` // new_key, create_validator: the public half, as it stands on a card
	From      string    `json:"from,omitempty"`   // move: the validator the stake leaves
	Name      string    `json:"name,omitempty"`   // create_validator
	Keeps     string    `json:"keeps,omitempty"`  // create_validator: the commission, in percent

	// In the game (game.go).
	World  string `json:"world,omitempty"`  // the ID of a world
	Small  string `json:"small,omitempty"`  // play: the 8 by 8 drawing, 0 or 1 for each square
	Big    string `json:"big,omitempty"`    // play: the 16 by 16 drawing
	Color  uint32 `json:"color,omitempty"`  // play: 1 red, 2 green, 3 blue
	Guess  string `json:"guess,omitempty"`  // play: lives or dies
	MaxFee string `json:"maxFee,omitempty"` // open_world: the fee the player saw, in millionths
	Nonce  uint64 `json:"nonce,omitempty"`  // solve_world: the answer
	File   string `json:"file,omitempty"`   // bring_world: what the website's game saved

	// In the big world (realm.go).
	Land      uint32         `json:"land,omitempty"`      // give_land, build, drill: its number
	Lands     []uint32       `json:"lands,omitempty"`     // harvest
	Building  uint32         `json:"building,omitempty"`  // build: which one, from 0
	Hoplites  uint32         `json:"hoplites,omitempty"`  // drill: how many more
	Formation uint32         `json:"formation,omitempty"` // drill: how they stand, from 0
	Animal    uint32         `json:"animal,omitempty"`    // give_animal: its ID
	trip      *realm.MsgTrip // trip: written by this program, never by the page
}

type proposal struct {
	Kind    string `json:"kind"` // ordinary or charter
	Title   string `json:"title"`
	Summary string `json:"summary"`
	Link    string `json:"link,omitempty"`
	// What the timelock does if the proposal passes. Without one it is a statement.
	Action  string      `json:"action,omitempty"` // pay, add_member, remove_member, stake_treasury, set_verdict or let_in
	Who     string      `json:"who,omitempty"`
	Amount  string      `json:"amount,omitempty"`
	Fact    *factMatter `json:"fact,omitempty"` // set_verdict: an appeal against what a jury found
	Verdict string      `json:"verdict,omitempty"`
	// let_in: what it takes for Who to run a validator (validator.go). The chain is asked for these.
	member bool
	until  int64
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
	case "add_member", "remove_member":
		who, err := account(p.Who)
		if err != nil {
			return nil, err
		}
		add, remove := []string{who.String()}, []string{}
		if p.Action == "remove_member" {
			add, remove = remove, add
		}
		return []object{{"update_members": object{"add": add, "remove": remove}}}, nil
	case "stake_treasury":
		n, err := amount(p.Amount)
		if err != nil {
			return nil, err
		}
		return []object{{"stake_treasury": object{"amount": n.Amount.String()}}}, nil
	case "set_verdict":
		verdict, ok := verdicts[p.Verdict]
		if !ok || p.Fact == nil {
			return nil, errors.New("an appeal names a fact that a jury decided, and says true, false or between")
		}
		return []object{{"set_verdict": object{"world": p.Fact.World, "kind": p.Fact.Kind, "value": p.Fact.Value, "verdict": verdict}}}, nil
	}
	if p.Action == "let_in" {
		return p.letIn()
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
	msg, err := c.message(ctx, from, in)
	return []sdk.Msg{msg}, err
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
	case "propose":
		p := in.Proposal
		if p == nil || strings.TrimSpace(p.Title) == "" {
			return nil, errors.New("a proposal needs a title")
		}
		if p.Kind != "ordinary" && p.Kind != "charter" {
			return nil, errors.New("a proposal is an ordinary one, or a change to the Charter")
		}
		if p.Action == "let_in" {
			if err := c.readyToLetIn(ctx, p); err != nil {
				return nil, err
			}
		}
		do, err := p.actions()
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
	case "open_case", "draw", "answer", "close_case":
		return c.juryMessage(ctx, from, in)
	}
	if msg, ok, err := realmMessage(from, in); ok {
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

	State string       `json:"state"` // the contract's word for where it stands
	Round uint8        `json:"round,omitempty"`
	Mine  string       `json:"mine,omitempty"` // this wallet's ballot in the round that is open
	Does  []string     `json:"does"`           // the actions in words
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
	Votes      bool            `json:"votes"` // a member's vote counts only after some days
	Founder    bool            `json:"founder"`
	Founding   bool            `json:"founding"`
	DaySeconds uint64          `json:"daySeconds"`
	Members    uint64          `json:"members"`
	Treasury   string          `json:"treasury"`
	Validators []validatorView `json:"validators"`
	Proposals  []proposalView  `json:"proposals"`
	Juries     *juriesView     `json:"juries,omitempty"`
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
	return v, c.lookAtJuries(ctx, v)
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
	}
	if err := c.ask(ctx, assemblyCode, object{"config": object{}}, &rules); err != nil {
		return err
	}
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
		v.Member = me.Weight != nil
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
			if who != nil && p.State == "voting" {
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
		case a.GrantLicence != nil:
			return fmt.Sprintf("Let %s run a validator until %s", a.GrantLicence.Operator, time.Unix(a.GrantLicence.Until, 0).UTC().Format("2 January 2006"))
		case a.SetVerdict != nil:
			return fmt.Sprintf("Write down as %s: %s, %s, of the world %s", a.SetVerdict.Verdict, a.SetVerdict.Kind, a.SetVerdict.Value, a.SetVerdict.World)
		case a.SetFactKinds != nil:
			return "Let juries judge these kinds of facts: " + strings.Join(a.SetFactKinds.Kinds, ", ")
		case a.SetJuryRules != nil && !a.SetJuryRules.Rules.Share.IsNil():
			r := a.SetJuryRules.Rules
			return fmt.Sprintf("Give juries %d seats and %d days, with %s%% needed to agree", r.Seats, r.Days,
				strings.TrimSuffix(strings.TrimRight(r.Share.MulInt64(100).String(), "0"), "."))
		}
	}
	return "Do exactly this: " + string(raw)
}
