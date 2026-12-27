package dukat

import (
	"context"
	"errors"
	"slices"
	"strings"

	"cosmossdk.io/math"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"
)

// The validators' computers do more than keep blocks (register.go). Each operator says which jobs it takes, and once a
// day this rule gives every one of them the job that comes first there, by what the network needs. The model and what
// people ask never touch the chain: it only knows who offers what, how long requests waited, and the answers to its own
// daily question (proof.go).
//
// Every job earns from the contributor pool, and none changes a validator's weight. Training is paid by the task, once
// the results agree (training.go). The others share a small part of the pool each day, in equal parts. No new dukáty are
// made for it.

// mostReached is how many doors one report may name.
const mostReached = 200

func workerKey(operator sdk.ValAddress) []byte { return append([]byte{workerPrefix[0]}, operator...) }

func today(ctx context.Context) int64 { return sdk.UnwrapSDKContext(ctx).BlockTime().Unix() / Day }

func (w Worker) takes(job string) bool { return slices.Contains(w.Jobs, job) }

func (w Worker) waited(job string) uint64 {
	switch job {
	case jobAnswer:
		return uint64(w.Answer)
	case jobCharacters:
		return uint64(w.Characters)
	case jobWorlds:
		return uint64(w.Worlds)
	}
	for _, o := range w.Others {
		if o.Job == job {
			return uint64(o.Seconds)
		}
	}
	return 0
}

func (k Keeper) worker(ctx context.Context, operator sdk.ValAddress) (w Worker, found bool, err error) {
	data, err := k.store.OpenKVStore(ctx).Get(workerKey(operator))
	if err != nil || data == nil {
		return w, false, err
	}
	return w, true, w.Unmarshal(data)
}

func (k Keeper) setWorker(ctx context.Context, w Worker) error {
	operator, err := sdk.ValAddressFromBech32(w.Operator)
	if err != nil {
		return err
	}
	data, err := w.Marshal()
	if err != nil {
		return err
	}
	return k.store.OpenKVStore(ctx).Set(workerKey(operator), data)
}

// workers lists everyone who ever offered a job, in the order of their addresses.
func (k Keeper) workers(ctx context.Context) ([]Worker, error) {
	it, err := k.store.OpenKVStore(ctx).Iterator(workerPrefix, storetypes.PrefixEndBytes(workerPrefix))
	if err != nil {
		return nil, err
	}
	defer it.Close()
	var all []Worker
	for ; it.Valid(); it.Next() {
		var w Worker
		if err := w.Unmarshal(it.Value()); err != nil {
			return nil, err
		}
		all = append(all, w)
	}
	return all, nil
}

// offerJobs keeps what an operator takes. It begins with the next day's sharing, and what is no longer offered ends now.
func (k Keeper) offerJobs(ctx context.Context, operator sdk.ValAddress, jobs []string, helper, door string) error {
	if _, err := k.staking.GetValidator(ctx, operator); errors.Is(err, stakingtypes.ErrNoValidatorFound) {
		return sdkerrors.ErrUnauthorized.Wrap("only a validator's operator offers jobs")
	} else if err != nil {
		return err
	}
	for i, job := range jobs {
		if !slices.Contains(jobNames(), job) {
			return sdkerrors.ErrInvalidRequest.Wrap("the jobs are " + strings.Join(jobNames(), ", "))
		}
		if slices.Contains(jobs[:i], job) {
			return sdkerrors.ErrInvalidRequest.Wrap("name each job once")
		}
	}
	all, err := k.workers(ctx)
	if err != nil {
		return err
	}
	if err := fits(all, operator.String(), jobs, door); err != nil {
		return err
	}
	w, _, err := k.worker(ctx, operator)
	if err != nil {
		return err
	}
	if helper != "" {
		who, err := sdk.AccAddressFromBech32(helper)
		if err != nil {
			return sdkerrors.ErrInvalidAddress.Wrap("helper")
		}
		// An account must exist before it can sign. It needs no coins: the treasury pays for its reports.
		if !k.accounts.HasAccount(ctx, who) {
			k.accounts.SetAccount(ctx, k.accounts.NewAccountWithAddress(ctx, who))
		}
	}
	// The record stays after the last job, so nobody loses a count of training days by offering anew.
	w.Operator, w.Jobs, w.Helper, w.Door = operator.String(), jobs, helper, door
	if !w.takes(w.Duty) {
		w.Duty, w.Task = "", ""
	}
	return k.setWorker(ctx, w)
}

// MayReport tells whether an account speaks for a validator's computer.
func (k Keeper) MayReport(ctx context.Context, who sdk.AccAddress, operator string) error {
	at, err := sdk.ValAddressFromBech32(operator)
	if err != nil {
		return sdkerrors.ErrInvalidAddress.Wrap("operator")
	}
	w, found, err := k.worker(ctx, at)
	if err != nil {
		return err
	}
	if !found || len(w.Jobs) == 0 {
		return sdkerrors.ErrInvalidRequest.Wrap("this validator offers no jobs")
	}
	if !who.Equals(sdk.AccAddress(at)) && who.String() != w.Helper {
		return sdkerrors.ErrUnauthorized.Wrap("only the operator or its helper reports for a validator")
	}
	return nil
}

// Provers are the validators whose computers make proofs for players (../realm/helper.go).
func (k Keeper) Provers(ctx context.Context) (operators []string, err error) {
	all, err := k.workers(ctx)
	for _, w := range all {
		if w.takes(jobProofs) {
			operators = append(operators, w.Operator)
		}
	}
	return operators, err
}

func (k Keeper) reportWaiting(ctx context.Context, msg *MsgReportWaiting) error {
	who, err := sdk.AccAddressFromBech32(msg.Sender)
	if err != nil {
		return sdkerrors.ErrInvalidAddress.Wrap("sender")
	}
	if err := k.MayReport(ctx, who, msg.Operator); err != nil {
		return err
	}
	for i, o := range msg.Others {
		_, known := dailyNamed(o.Job)
		if !known || slices.Contains([]string{jobAnswer, jobCharacters, jobWorlds}, o.Job) || slices.ContainsFunc(msg.Others[:i], func(b JobWait) bool { return b.Job == o.Job }) {
			return sdkerrors.ErrInvalidRequest.Wrap("name each other job once")
		}
	}
	if len(msg.Reached) > mostReached {
		return sdkerrors.ErrInvalidRequest.Wrapf("a report names at most %d doors", mostReached)
	}
	for i, at := range msg.Reached {
		if _, err := sdk.ValAddressFromBech32(at); err != nil || slices.Contains(msg.Reached[:i], at) {
			return sdkerrors.ErrInvalidAddress.Wrap("name each validator you reached once")
		}
	}
	operator, err := sdk.ValAddressFromBech32(msg.Operator)
	if err != nil {
		return err
	}
	w, _, err := k.worker(ctx, operator)
	if err != nil {
		return err
	}
	w.Reported, w.Answer, w.Characters, w.Worlds, w.Others, w.Reached = today(ctx), msg.Answer, msg.Characters, msg.Worlds, msg.Others, msg.Reached
	return k.setWorker(ctx, w)
}

// shareJobs gives out the jobs at the first block of each day.
func (k Keeper) shareJobs(ctx context.Context) error {
	kv, day := k.store.OpenKVStore(ctx), today(ctx)
	last, err := kv.Get(jobsDayKey)
	if err != nil {
		return err
	}
	if last != nil && int64(sdk.BigEndianToUint64(last)) >= day {
		return nil
	}
	if err := kv.Set(jobsDayKey, sdk.Uint64ToBigEndian(uint64(day))); err != nil {
		return err
	}
	all, err := k.workers(ctx)
	if err != nil {
		return err
	}
	tasks, err := k.openTasks(ctx)
	if err != nil {
		return err
	}
	needs := neededBy(all, day-1)
	// On the first day of a chain, or of this rule on an older one, there was no question yet, and a report is enough.
	drawn, _, _, err := k.seed(ctx)
	if err != nil {
		return err
	}
	did, err := k.proved(ctx, all, day-1)
	if err != nil {
		return err
	}
	if err := k.drawSeed(ctx, day); err != nil {
		return err
	}
	var ready []*Worker
	before := map[string]Worker{} // looked up by name, never walked through
	for i := range all {
		w := &all[i]
		before[w.Operator] = *w
		w.Duty, w.Task = "", ""
		operator, err := sdk.ValAddressFromBech32(w.Operator)
		if err != nil {
			return err
		}
		v, err := k.staking.GetValidator(ctx, operator)
		if errors.Is(err, stakingtypes.ErrNoValidatorFound) {
			continue
		} else if err != nil {
			return err
		}
		if len(w.Jobs) > 0 && v.IsBonded() && !v.Jailed {
			ready = append(ready, w)
		}
	}
	if err := k.payJobs(ctx, ready, before, day-1, func(operator string) bool { return drawn < day-1 || did[operator] }); err != nil {
		return err
	}
	for _, t := range tasks {
		if err := k.callTrainers(ctx, t, ready, before); err != nil {
			return err
		}
	}
	divide(ready, needs)
	for _, w := range all {
		if err := k.setWorker(ctx, w); err != nil {
			return err
		}
	}
	return nil
}

// payJobs pays for the day that has ended: everyone who had a job, reported that day, proved it and is still at work.
func (k Keeper) payJobs(ctx context.Context, ready []*Worker, before map[string]Worker, day int64, proved func(operator string) bool) error {
	var worked []*Worker
	for _, w := range ready {
		if earns, err := k.earns(ctx, w.Operator); err != nil {
			return err
		} else if !earns {
			continue
		}
		if _, had := dailyNamed(before[w.Operator].Duty); had && w.Reported == day && proved(w.Operator) {
			worked = append(worked, w)
		}
	}
	jobs, b, err := k.newDay(ctx)
	if err != nil {
		return err
	}
	share := math.ZeroInt() // with nobody at work, the day's part stays in the pool
	if len(worked) > 0 {
		share = jobs.QuoRaw(int64(len(worked)))
	}
	for _, w := range worked {
		if !share.IsPositive() {
			break
		}
		operator, err := sdk.ValAddressFromBech32(w.Operator)
		if err != nil {
			return err
		}
		if err := k.spend(ctx, &b, sdk.AccAddress(operator), share); err != nil {
			return err
		}
		earned, ok := math.NewIntFromString(w.Earned)
		if !ok {
			earned = math.ZeroInt() // the first time
		}
		w.Earned = earned.Add(share).String()
	}
	return k.setBudget(ctx, b)
}

// openTasks are the training tasks that still wait for a result, in the order of their names.
func (k Keeper) openTasks(ctx context.Context) ([]Task, error) {
	it, err := k.store.OpenKVStore(ctx).Iterator(taskPrefix, storetypes.PrefixEndBytes(taskPrefix))
	if err != nil {
		return nil, err
	}
	defer it.Close()
	var open []Task
	for ; it.Valid(); it.Next() {
		var t Task
		if err := t.Unmarshal(it.Value()); err != nil {
			return nil, err
		}
		if !t.Closed {
			open = append(open, t)
		}
	}
	return open, nil
}

// callTrainers gives a task the trainers it still lacks. Whoever trained for it yesterday goes on, then come those who
// trained least. Any member may still train without being called, as before.
func (k Keeper) callTrainers(ctx context.Context, t Task, ready []*Worker, before map[string]Worker) error {
	free := []*Worker{}
	for _, w := range ready {
		operator, err := sdk.ValAddressFromBech32(w.Operator)
		if err != nil {
			return err
		}
		who := sdk.AccAddress(operator)
		if w.Duty != "" || !w.takes(jobTrain) || who.String() == t.Auditor {
			continue
		}
		if done, err := k.store.OpenKVStore(ctx).Has(append(sealsOf(t.Id), who...)); err != nil {
			return err
		} else if !done {
			free = append(free, w)
		}
	}
	began := func(w *Worker) bool { b := before[w.Operator]; return b.Duty == jobTrain && b.Task == t.Id }
	slices.SortStableFunc(free, func(a, b *Worker) int {
		if x, y := began(a), began(b); x != y {
			if x {
				return -1
			}
			return 1
		}
		return int(a.Trained) - int(b.Trained)
	})
	lacks := int(t.TrainersNeeded) - int(t.Submissions)
	for _, w := range free {
		if lacks <= 0 {
			break
		}
		if lastFor(jobAnswer, w, ready) {
			continue // somebody always stays with Pip
		}
		w.Duty, w.Task = jobTrain, t.Id
		w.Trained++
		lacks--
	}
	return nil
}

// lastFor tells whether nobody but this one is left for a job.
func lastFor(job string, w *Worker, ready []*Worker) bool {
	return w.takes(job) && !slices.ContainsFunc(ready, func(other *Worker) bool { return other != w && other.Duty == "" && other.takes(job) })
}

// neededBy reads yesterday's reports: for each job the middle report of those who had it, times how many they were. So
// one of three who exaggerates changes nothing. If nobody had the job, everyone who takes it is heard.
func neededBy(all []Worker, day int64) map[string]uint64 {
	needs := map[string]uint64{}
	for _, j := range daily {
		job := j.name
		var had, take []uint64
		for _, w := range all {
			if w.Reported != day || !w.takes(job) {
				continue
			}
			take = append(take, w.waited(job))
			if w.Duty == job {
				had = append(had, w.waited(job))
			}
		}
		if len(had) == 0 {
			had = take
		}
		if len(had) > 0 {
			slices.Sort(had)
			needs[job] = had[(len(had)-1)/2] * uint64(len(had))
		}
	}
	return needs
}

// somethingToWatch tells whether somebody already has a job that this computer could check.
func somethingToWatch(w *Worker, count map[string]uint64) bool {
	return slices.ContainsFunc(daily, func(j dailyJob) bool { return j.name != jobWatch && !j.door && w.takes(j.name) && count[j.name] > 0 })
}

// watchdog finds the free computer that can check the most jobs, if one is due. The second computer of a day watches, so
// that two can be compared, and the fourth does too: with three answers to each question, one wrong answer is outvoted
// instead of leaving two that nobody can tell apart.
func watchdog(ready []*Worker, count map[string]uint64) (best *Worker) {
	others := uint64(0)
	for _, d := range daily {
		if d.name != jobWatch {
			others += count[d.name]
		}
	}
	if has := count[jobWatch]; has > 1 || others <= has {
		return nil
	}
	for _, w := range ready {
		if w.Duty == "" && w.takes(jobWatch) && somethingToWatch(w, count) && (best == nil || len(w.Jobs) > len(best.Jobs)) {
			best = w
		}
	}
	return best
}

// divide gives each computer that does not train one job. The first two watchdogs come early (see above). Apart from
// them, no job gets a second computer while another has none, and the next one goes where the wait for each computer
// would be longest. Among those who take that job it goes to the one with the least choice.
func divide(ready []*Worker, needs map[string]uint64) {
	count := map[string]uint64{}
	for {
		if w := watchdog(ready, count); w != nil {
			w.Duty = jobWatch
			count[jobWatch]++
			continue
		}
		job, best := "", (*Worker)(nil)
		for _, d := range daily {
			j := d.name
			// One is added so that quiet days spread the computers evenly.
			if job != "" && !(count[j] == 0 && count[job] > 0) &&
				(count[j] > 0 && count[job] == 0 || (needs[j]+1)*(count[job]+1) <= (needs[job]+1)*(count[j]+1)) {
				continue
			}
			var next *Worker
			for _, w := range ready {
				if w.Duty == "" && w.takes(j) && (j != jobWatch || somethingToWatch(w, count)) && (next == nil || len(w.Jobs) < len(next.Jobs)) {
					next = w
				}
			}
			if next != nil {
				job, best = j, next
			}
		}
		if best == nil {
			return
		}
		best.Duty = job
		count[job]++
	}
}
