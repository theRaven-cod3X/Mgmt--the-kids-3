package app

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"regexp"
	"slices"
	"strconv"
	"time"

	abci "github.com/cometbft/cometbft/abci/types"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"

	wasmkeeper "github.com/CosmWasm/wasmd/x/wasm/keeper"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// Any node can carry out a proposal on a copy of the chain and tell what it changed. The copy is a branch of the
// node's own data, in memory, as for the simulation of a transaction: nothing is written and nothing is sent. The real
// contracts do the work, in the real order: the Assembly hands the decision to the timelock, the wait passes, and the
// timelock carries it out. The vote itself is taken as won.
//
// This is a question to one node, not a rule of the chain, so nodes with and without it agree on every block.

// TryPath is where a node answers. The question and the answer are JSON.
const TryPath = "/dukat/try"

const (
	tryGas    = 100_000_000 // more than any block takes
	tryBytes  = 64 << 10
	tryPeople = 40
)

// Trial names a proposal of the Assembly, or the actions of one that is not written yet.
type Trial struct {
	Proposal uint64          `json:"proposal,omitempty"`
	Kind     string          `json:"kind,omitempty"`
	Actions  json.RawMessage `json:"actions,omitempty"`
}

// Tried is what became of it. Why says in the chain's words what stopped it.
type Tried struct {
	Height  int64    `json:"height"`
	Works   bool     `json:"works"`
	Why     string   `json:"why,omitempty"`
	Wait    int64    `json:"wait"` // seconds between the vote and the moment it is carried out
	Changes []Change `json:"changes"`
}

// Change is one value that is different on the copy. Before or After is empty where there was or is none.
type Change struct {
	What   string `json:"what"` // such as "treasury", "coins dukat1..." or "assembly rules.vote_days"
	Before string `json:"before"`
	After  string `json:"after"`
}

// Query answers TryPath and leaves every other question to the SDK.
func (a *App) Query(ctx context.Context, req *abci.RequestQuery) (res *abci.ResponseQuery, err error) {
	if req.Path != TryPath {
		return a.BaseApp.Query(ctx, req)
	}
	defer func() {
		if r := recover(); r != nil {
			res, err = sdkerrors.QueryResult(sdkerrors.ErrPanic.Wrapf("%v", r), false), nil
		}
	}()
	var t Trial
	if len(req.Data) > tryBytes {
		return sdkerrors.QueryResult(sdkerrors.ErrInvalidRequest.Wrap("too long to try"), false), nil
	}
	if err := json.Unmarshal(req.Data, &t); err != nil {
		return sdkerrors.QueryResult(sdkerrors.ErrInvalidRequest.Wrap("not a proposal to try"), false), nil
	}
	copied, err := a.CreateQueryContext(0, false)
	if err != nil {
		return sdkerrors.QueryResult(err, false), nil
	}
	out, err := a.try(copied, t)
	if err != nil {
		return sdkerrors.QueryResult(err, false), nil
	}
	data, err := json.Marshal(out)
	if err != nil {
		return nil, err
	}
	return &abci.ResponseQuery{Value: data, Height: out.Height}, nil
}

// try works on ctx, which has to be a branch nobody writes back.
func (a *App) try(ctx sdk.Context, t Trial) (*Tried, error) {
	if !a.has(ctx, timelockCode) || !a.has(ctx, assemblyCode) {
		return nil, sdkerrors.ErrNotFound.Wrap("this chain has no Assembly")
	}
	ctx = ctx.WithGasMeter(storetypes.NewInfiniteGasMeter()).WithEventManager(sdk.NewEventManager())
	if t.Proposal != 0 {
		var p struct {
			Kind    string
			Actions json.RawMessage
		}
		if err := a.read(ctx, assemblyCode, object{"proposal": object{"id": t.Proposal}}, &p); err != nil {
			return nil, sdkerrors.ErrNotFound.Wrapf("there is no proposal %d", t.Proposal)
		}
		t.Kind, t.Actions = p.Kind, p.Actions
	}
	var actions []json.RawMessage
	if json.Unmarshal(t.Actions, &actions) != nil || len(actions) == 0 {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("a statement: it changes nothing on the chain")
	}
	out := &Tried{Height: ctx.BlockHeight(), Changes: []Change{}}
	people, validators := named(t.Actions)
	before, err := a.picture(ctx, people, validators)
	if err != nil {
		return nil, err
	}
	later, err := a.carryOutNow(ctx, t)
	if err != nil {
		out.Why = err.Error()
		return out, nil
	}
	out.Works, out.Wait = true, later.BlockTime().Unix()-ctx.BlockTime().Unix()
	// Both pictures are of the same moment, so what only time changes is no change.
	after, err := a.picture(later.WithBlockTime(ctx.BlockTime()), people, validators)
	if err != nil {
		return nil, err
	}
	keys := maps.Clone(before)
	maps.Copy(keys, after)
	for _, key := range slices.Sorted(maps.Keys(keys)) {
		if before[key] != after[key] {
			out.Changes = append(out.Changes, Change{key, before[key], after[key]})
		}
	}
	return out, nil
}

// carryOutNow queues the actions as the Assembly does, lets the wait pass, and has the timelock carry them out.
func (a *App) carryOutNow(ctx sdk.Context, t Trial) (later sdk.Context, err error) {
	ctx = ctx.WithGasMeter(storetypes.NewGasMeter(tryGas))
	defer func() {
		if r := recover(); r != nil {
			if _, ok := r.(storetypes.ErrorOutOfGas); !ok {
				panic(r)
			}
			err = errors.New("it takes more work than a block has room for")
		}
	}()
	keeper := wasmkeeper.NewDefaultPermissionKeeper(a.wasm)
	call := func(ctx sdk.Context, msg object) ([]byte, error) {
		data, err := json.Marshal(msg)
		if err != nil {
			return nil, err
		}
		return keeper.Execute(ctx, contractAddress(timelockCode), contractAddress(assemblyCode), data, nil)
	}
	answer, err := call(ctx, object{"queue": object{"proposal_id": t.Proposal, "kind": t.Kind, "counted_at": ctx.BlockTime().Unix(), "actions": t.Actions}})
	if err != nil {
		return ctx, err
	}
	id, err := strconv.ParseUint(string(answer), 10, 64)
	if err != nil {
		return ctx, fmt.Errorf("the timelock's answer: %w", err)
	}
	var queued struct {
		ReadyAt int64 `json:"ready_at"`
	}
	if err := a.read(ctx, timelockCode, object{"queued": object{"id": id}}, &queued); err != nil {
		return ctx, err
	}
	later = ctx.WithBlockTime(time.Unix(queued.ReadyAt, 0).UTC())
	if _, err = call(later, object{"execute": object{"id": id}}); err != nil {
		return ctx, err
	}
	return later.WithGasMeter(storetypes.NewInfiniteGasMeter()), nil
}

var addressed = regexp.MustCompile(Name + `(?:valoper)?1[02-9ac-hj-np-z]{38,58}\b`)

// named finds the accounts and the validators that the actions name.
func named(actions json.RawMessage) (people, validators []string) {
	found := addressed.FindAllString(string(actions), -1)
	slices.Sort(found)
	for _, at := range slices.Compact(found) {
		if len(people)+len(validators) == tryPeople {
			break
		}
		if operator, err := sdk.ValAddressFromBech32(at); err == nil {
			validators, people = append(validators, at), append(people, sdk.AccAddress(operator).String())
		} else if _, err := sdk.AccAddressFromBech32(at); err == nil {
			people = append(people, at)
		}
	}
	slices.Sort(people)
	return slices.Compact(people), validators
}

// picture writes down what a decision of the Assembly can change: its money, its rules, its offices, and the people
// it names.
func (a *App) picture(ctx sdk.Context, people, validators []string) (map[string]string, error) {
	p := map[string]string{}
	coins := func(what string, who sdk.AccAddress) {
		p[what] = a.Bank.GetBalance(ctx, who, dukat.Denom).Amount.String()
	}
	coins("treasury", assemblyAddress())
	coins("validators' reserve", authtypes.NewModuleAddress(dukat.ReserveName))
	coins("training pool", authtypes.NewModuleAddress(dukat.ContributorsName))
	p["supply"] = a.Bank.GetSupply(ctx, dukat.Denom).Amount.String()
	staked, err := a.Staking.GetDelegatorBonded(ctx, assemblyAddress())
	if err != nil {
		return nil, err
	}
	p["treasury's stake"] = staked.String()
	if plan, err := a.Upgrade.GetUpgradePlan(ctx); err == nil {
		p["upgrade"] = plan.Name + ", block " + strconv.FormatInt(plan.Height, 10)
	}
	type question struct {
		what     string
		contract uint64
		asks     object
	}
	questions := []question{
		{"members", membersCode, object{"config": object{}}}, {"assembly", assemblyCode, object{"config": object{}}},
		{"timelock", timelockCode, object{"config": object{}}}, {"jury", juryCode, object{"config": object{}}},
		{"senate", senateCode, object{"config": object{}}}, {"civic", civicCode, object{"config": object{}}},
		{"senate's pause", senateCode, object{"pause": object{}}}, {"seats", senateCode, object{"seats": object{}}},
		{"grants", civicCode, object{"grants": object{"limit": 5}}},
	}
	for _, at := range people {
		who := sdk.MustAccAddressFromBech32(at)
		coins("coins "+at, who)
		questions = append(questions, question{"member " + at, membersCode, object{"member_info": object{"addr": at}}}, question{"honours " + at, civicCode, object{"honours_of": object{"addr": at}}})
	}
	for _, q := range questions {
		if !a.has(ctx, q.contract) {
			continue
		}
		var answer any
		if err := a.read(ctx, q.contract, q.asks, &answer); err != nil {
			return nil, fmt.Errorf("%s: %w", q.what, err)
		}
		flatten(p, q.what, " ", answer)
	}
	for _, at := range validators {
		operator, err := sdk.ValAddressFromBech32(at)
		if err != nil {
			return nil, err
		}
		l, found, err := a.Dukat.Licence(ctx, operator)
		if err != nil {
			return nil, err
		}
		if found {
			p["licence "+at] = strconv.FormatInt(l.Until, 10)
			if l.Revoked {
				p["licence "+at] = "revoked"
			}
		}
		if v, err := a.Staking.GetValidator(ctx, operator); err == nil {
			p["jailed "+at] = strconv.FormatBool(v.Jailed)
		}
	}
	return p, nil
}

// flatten names every single value inside an answer by the way to it.
func flatten(p map[string]string, at, by string, value any) {
	switch v := value.(type) {
	case nil:
	case map[string]any:
		for key, one := range v {
			flatten(p, at+by+key, ".", one)
		}
	case []any:
		for i, one := range v {
			flatten(p, at+by+strconv.Itoa(i+1), ".", one)
		}
	case string:
		p[at] = v
	default:
		data, _ := json.Marshal(v)
		p[at] = string(data)
	}
}
