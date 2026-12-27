package dukat

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"regexp"
	"slices"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// The daily proof. With the first block of a day the chain draws a number nobody knew before. For each job a question
// follows from it by a public rule, and only a computer that can do the job knows the answer: what the model chooses in
// made-up scenes, or the checksum of an old block. The answer is sealed before noon (UTC) and opened after it, so nobody
// copies. The next day the chain compares.
//
// Nobody is punished. Who is alone with an answer is not paid for that day, and that is all, because a broken computer
// and a lazy one look the same from here. The chain never works out an answer itself, and what the computers agree on
// changes no coin. Three agreements reach a game: Beep's plans (BeepsPlans) change points and the shape of a world, his event
// (event.go) changes a day's trips on the first planet, and the map (Maps) says over which ground a hidden way can go. Two limits: if only one computer had a job, nobody can compare, and
// if most of them agree on a lie, it counts.

const noon = Day / 2

var (
	jobAnswerText = regexp.MustCompile(`^[0-9a-z]{1,192}$`)
	saltText      = regexp.MustCompile(`^[0-9a-z]{32,64}$`)
)

// AnswerSeal is the hash that hides an answer until noon. It holds the operator, so a copied seal cannot be opened.
func AnswerSeal(job string, day int64, operator, answer, salt string) string {
	sum := sha256.Sum256(fmt.Appendf(nil, "dukat-answer/1:%s:%d:%s:%s:%s", job, day, operator, answer, salt))
	return hex.EncodeToString(sum[:])
}

func answersFor(job string) []byte { return append(append([]byte{answerPrefix[0]}, job...), 0) }

func (k Keeper) answered(ctx context.Context, job string, operator sdk.ValAddress) (a Answered, found bool, err error) {
	data, err := k.store.OpenKVStore(ctx).Get(append(answersFor(job), operator...))
	if err != nil || data == nil {
		return a, false, err
	}
	return a, true, a.Unmarshal(data)
}

func (k Keeper) setAnswered(ctx context.Context, job string, operator sdk.ValAddress, a Answered) error {
	data, err := a.Marshal()
	if err != nil {
		return err
	}
	return k.store.OpenKVStore(ctx).Set(append(answersFor(job), operator...), data)
}

// asked lists the jobs whose question a computer answers today: its own, or for a watchdog every one it takes that
// somebody else has.
func asked(w Worker, all []Worker) []string {
	if w.Duty != jobWatch {
		if j, ok := dailyNamed(w.Duty); ok && !j.door {
			return []string{j.name}
		}
		return nil
	}
	var jobs []string
	for _, j := range daily {
		if j.name != jobWatch && !j.door && w.takes(j.name) && slices.ContainsFunc(all, func(o Worker) bool { return o.Duty == j.name }) {
			jobs = append(jobs, j.name)
		}
	}
	return jobs
}

// askedOf checks who speaks for a computer, and gives the jobs it is asked about today.
func (k Keeper) askedOf(ctx context.Context, sender, operator string) (sdk.ValAddress, []string, error) {
	who, err := sdk.AccAddressFromBech32(sender)
	if err != nil {
		return nil, nil, sdkerrors.ErrInvalidAddress.Wrap("sender")
	}
	if err := k.MayReport(ctx, who, operator); err != nil {
		return nil, nil, err
	}
	at, err := sdk.ValAddressFromBech32(operator)
	if err != nil {
		return nil, nil, err
	}
	w, _, err := k.worker(ctx, at)
	if err != nil {
		return nil, nil, err
	}
	all, err := k.workers(ctx)
	return at, asked(w, all), err
}

func afternoon(ctx context.Context) bool {
	return sdk.UnwrapSDKContext(ctx).BlockTime().Unix()%Day >= noon
}

func (k Keeper) sealAnswers(ctx context.Context, msg *MsgSealAnswers) error {
	operator, jobs, err := k.askedOf(ctx, msg.Sender, msg.Operator)
	if err != nil {
		return err
	}
	if afternoon(ctx) {
		return sdkerrors.ErrInvalidRequest.Wrap("answers are sealed before noon UTC")
	}
	if len(msg.Seals) == 0 {
		return sdkerrors.ErrInvalidRequest.Wrap("nothing is sealed")
	}
	for i, s := range msg.Seals {
		if !slices.Contains(jobs, s.Job) {
			return sdkerrors.ErrInvalidRequest.Wrap("this computer is not asked about that job today")
		}
		if slices.ContainsFunc(msg.Seals[:i], func(o JobSeal) bool { return o.Job == s.Job }) {
			return sdkerrors.ErrInvalidRequest.Wrap("name each job once")
		}
		if !hash.MatchString(s.Seal) {
			return sdkerrors.ErrInvalidRequest.Wrap("a seal is a SHA-256 in small letters")
		}
		if err := k.setAnswered(ctx, s.Job, operator, Answered{Seal: s.Seal}); err != nil {
			return err
		}
	}
	return nil
}

func (k Keeper) openAnswers(ctx context.Context, msg *MsgOpenAnswers) error {
	operator, jobs, err := k.askedOf(ctx, msg.Sender, msg.Operator)
	if err != nil {
		return err
	}
	if !afternoon(ctx) {
		return sdkerrors.ErrInvalidRequest.Wrap("answers are opened after noon UTC")
	}
	if len(msg.Answers) == 0 || !saltText.MatchString(msg.Salt) {
		return sdkerrors.ErrInvalidRequest.Wrap("opening needs answers, and their salt of 32 to 64 small letters and digits")
	}
	for i, a := range msg.Answers {
		if slices.ContainsFunc(msg.Answers[:i], func(o JobAnswer) bool { return o.Job == a.Job }) {
			return sdkerrors.ErrInvalidRequest.Wrap("name each job once")
		}
		if !slices.Contains(jobs, a.Job) || !jobAnswerText.MatchString(a.Answer) {
			return sdkerrors.ErrInvalidRequest.Wrap("this is no answer to a question of today")
		}
		held, found, err := k.answered(ctx, a.Job, operator)
		if err != nil {
			return err
		}
		if !found || held.Seal != AnswerSeal(a.Job, today(ctx), operator.String(), a.Answer, msg.Salt) {
			return sdkerrors.ErrInvalidRequest.Wrap("this answer does not fit the seal")
		}
		held.Answer = a.Answer
		if err := k.setAnswered(ctx, a.Job, operator, held); err != nil {
			return err
		}
	}
	return nil
}

// alike tells whether two answers differ in at most so many places.
func alike(a, b string, differs int) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range len(a) {
		if a[i] != b[i] {
			differs--
		}
	}
	return differs >= 0
}

// compare finds, for each answer, whether more than half of all answers are like it, and the one with the most like it.
// If several have as many, the one that was given most often word for word.
func compare(answers []string, differs int) (stands []bool, best, same int) {
	stands = make([]bool, len(answers))
	exact := 0
	for i, a := range answers {
		n, e := 0, 0
		for _, b := range answers {
			if alike(a, b, differs) {
				n++
			}
			if a == b {
				e++
			}
		}
		stands[i] = 2*n > len(answers)
		if n > same || n == same && e > exact {
			best, same, exact = i, n, e
		}
	}
	return stands, best, same
}

// proved looks at the day that ended: which operators really did the job they had. It notes what they agreed on, and
// clears the table for the new day.
func (k Keeper) proved(ctx context.Context, all []Worker, day int64) (map[string]bool, error) {
	kv, stood := k.store.OpenKVStore(ctx), map[string]map[string]bool{}
	for _, j := range daily {
		it, err := kv.Iterator(answersFor(j.name), storetypes.PrefixEndBytes(answersFor(j.name)))
		if err != nil {
			return nil, err
		}
		var keys [][]byte
		var who, said []string
		for ; it.Valid(); it.Next() {
			var a Answered
			if err := a.Unmarshal(it.Value()); err != nil {
				it.Close()
				return nil, err
			}
			keys = append(keys, slices.Clone(it.Key()))
			if a.Answer != "" {
				who, said = append(who, sdk.ValAddress(it.Key()[len(answersFor(j.name)):]).String()), append(said, a.Answer)
			}
		}
		it.Close()
		for _, key := range keys {
			if err := kv.Delete(key); err != nil {
				return nil, err
			}
		}
		if j.name == jobBeep {
			if err := k.beepsEvent(ctx, said, day+1); err != nil {
				return nil, err
			}
		}
		stands, best, same := compare(said, j.differs)
		stood[j.name] = map[string]bool{}
		for i, w := range who {
			stood[j.name][w] = stands[i]
		}
		if 2*same > len(said) {
			agreed := Agreed{Job: j.name, Day: day, Answer: said[best], Opened: uint32(len(said)), Same: uint32(same)}
			data, err := agreed.Marshal()
			if err != nil {
				return nil, err
			}
			if err := kv.Set(append([]byte{agreedPrefix[0]}, j.name...), data); err != nil {
				return nil, err
			}
		}
	}
	did := map[string]bool{} // looked up by name, never walked through
	for _, w := range all {
		if j, ok := dailyNamed(w.Duty); ok && j.door {
			did[w.Operator] = reachedBy(all, w.Operator, day)
			continue
		}
		jobs := asked(w, all)
		did[w.Operator] = len(jobs) > 0 && !slices.ContainsFunc(jobs, func(job string) bool { return !stood[job][w.Operator] })
	}
	return did, nil
}

// reachedBy tells whether more than half of the others who reported that day reached a computer's door. Like an answer
// without a second one, a door that nobody else could try counts.
func reachedBy(all []Worker, operator string, day int64) bool {
	reported, reached := 0, 0
	for _, w := range all {
		if w.Operator == operator || w.Reported != day {
			continue
		}
		reported++
		if slices.Contains(w.Reached, operator) {
			reached++
		}
	}
	return reported == 0 || 2*reached > reported
}

// drawSeed gives the day the number its questions are made of.
func (k Keeper) drawSeed(ctx context.Context, day int64) error {
	now := sdk.UnwrapSDKContext(ctx)
	sum := sha256.Sum256(fmt.Appendf(nil, "dukat-day/1\n%d\n%x\n%x", day, now.HeaderHash(), now.BlockHeader().AppHash))
	data := append(sdk.Uint64ToBigEndian(uint64(day)), sdk.Uint64ToBigEndian(uint64(now.BlockHeight()))...)
	return k.store.OpenKVStore(ctx).Set(seedKey, append(data, sum[:]...))
}

// seed is the newest number, its day and its block. Before the first one the day is 0.
func (k Keeper) seed(ctx context.Context) (day, height int64, number string, err error) {
	data, err := k.store.OpenKVStore(ctx).Get(seedKey)
	if err != nil || len(data) < 16 {
		return 0, 0, "", err
	}
	return int64(sdk.BigEndianToUint64(data[:8])), int64(sdk.BigEndianToUint64(data[8:16])), hex.EncodeToString(data[16:]), nil
}

func (k Keeper) agreements(ctx context.Context) ([]Agreed, error) {
	var all []Agreed
	for _, j := range daily {
		data, err := k.store.OpenKVStore(ctx).Get(append([]byte{agreedPrefix[0]}, j.name...))
		if err != nil {
			return nil, err
		}
		if data == nil {
			continue
		}
		var a Agreed
		if err := a.Unmarshal(data); err != nil {
			return nil, err
		}
		all = append(all, a)
	}
	return all, nil
}

// BeepsPlans are what the computers agreed on yesterday for Beep: a letter for each animal that a lantern game can begin
// with (../mining/beep.go). Older plans no longer count, and what is not a plan the game leaves to chance.
func (k Keeper) BeepsPlans(ctx context.Context) (string, error) {
	plans, _, err := k.yesterdays(ctx, jobBeep)
	return plans, err
}

// Maps is what the computers agreed on yesterday about the first planet's map (../realm/unseen.go), and on which day.
func (k Keeper) Maps(ctx context.Context) (string, int64, error) { return k.yesterdays(ctx, jobMaps) }

func (k Keeper) yesterdays(ctx context.Context, job string) (string, int64, error) {
	data, err := k.store.OpenKVStore(ctx).Get(append([]byte{agreedPrefix[0]}, job...))
	if err != nil || data == nil {
		return "", 0, err
	}
	var a Agreed
	if err := a.Unmarshal(data); err != nil || today(ctx)-a.Day > 1 {
		return "", 0, err
	}
	return a.Answer, a.Day, nil
}

// DaysWork names the validator for whom a message tells about the day's work: the report, the sealed answers or the
// opened ones.
func DaysWork(msg sdk.Msg) (operator string, ok bool) {
	switch m := msg.(type) {
	case *MsgReportWaiting:
		return m.Operator, true
	case *MsgSealAnswers:
		return m.Operator, true
	case *MsgOpenAnswers:
		return m.Operator, true
	}
	return "", false
}
