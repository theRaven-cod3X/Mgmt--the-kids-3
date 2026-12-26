package app

import (
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

const salt = "0123456789abcdef0123456789abcdef"

// theJobs asks the chain for its whole list.
func (c *chain) theJobs() (got dukat.QueryJobsResponse) {
	c.t.Helper()
	c.query("Jobs", &dukat.QueryJobsRequest{}, &got)
	return got
}

// hour goes on to an hour of the day (UTC), of the next one if it is past.
func (c *chain) hour(at int64) {
	c.t.Helper()
	wait := (at*3600 - c.ctx().BlockTime().Unix()%86_400 + 86_400) % 86_400
	c.block(time.Duration(wait)*time.Second, nil)
}

func (c *chain) seal(who *secp256k1.PrivKey, answers map[string]string) string {
	c.t.Helper()
	msg := &dukat.MsgSealAnswers{Sender: account(who).String(), Operator: operator(who)}
	for job, answer := range answers {
		msg.Seals = append(msg.Seals, dukat.JobSeal{Job: job, Seal: dukat.AnswerSeal(job, c.theJobs().Day, operator(who), answer, salt)})
	}
	return c.send(who, msg).Log
}

func (c *chain) open(who *secp256k1.PrivKey, answers map[string]string) string {
	c.t.Helper()
	msg := &dukat.MsgOpenAnswers{Sender: account(who).String(), Operator: operator(who), Salt: salt}
	for job, answer := range answers {
		msg.Answers = append(msg.Answers, dukat.JobAnswer{Job: job, Answer: answer})
	}
	return c.send(who, msg).Log
}

func (c *chain) reports(who *secp256k1.PrivKey, reached ...*secp256k1.PrivKey) {
	c.t.Helper()
	msg := &dukat.MsgReportWaiting{Sender: account(who).String(), Operator: operator(who)}
	for _, k := range reached {
		msg.Reached = append(msg.Reached, operator(k))
	}
	res := c.send(who, msg)
	require.Zero(c.t, res.Code, res.Log)
}

func (c *chain) earned() (all []string) {
	c.t.Helper()
	for _, k := range c.operators {
		all = append(all, c.workers()[operator(k)].Earned)
	}
	return all
}

func TestOnlyWhoAnswersTheDaysQuestionIsPaid(t *testing.T) {
	c := newChain(t, 5, nil)
	for _, k := range c.operators {
		require.Zero(t, c.send(k, offer(k, "", "answer")).Code)
	}
	require.Zero(t, c.send(c.operators[0], &dukat.MsgFundPool{Sender: account(c.operators[0]).String(), Pool: "training", Amount: "50000000"}).Code)
	c.block(24*time.Hour, nil)
	c.hour(1)
	first := c.theJobs()
	require.Equal(t, c.ctx().BlockTime().Unix()/86_400, first.Day)
	require.Len(t, first.Seed, 64)

	right := strings.Repeat("abcd", 8)
	say := func(places int) map[string]string {
		return map[string]string{"answer": strings.Repeat("x", places) + right[places:]}
	}
	// The third disagrees about three close choices, the fourth about half of them, and the fifth reports but answers nothing.
	answers := []map[string]string{say(0), say(0), say(3), say(16)}
	for i, k := range c.operators[:4] {
		require.Empty(t, c.seal(k, answers[i]))
	}
	require.Contains(t, c.seal(c.operators[4], map[string]string{"story": right}), "not asked about that job")
	require.Contains(t, c.open(c.operators[0], answers[0]), "after noon")
	c.hour(13)
	require.Contains(t, c.seal(c.operators[4], say(0)), "before noon")
	require.Contains(t, c.open(c.operators[4], say(0)), "does not fit the seal")
	require.Contains(t, c.open(c.operators[0], say(1)), "does not fit the seal")
	for i, k := range c.operators[:4] {
		require.Empty(t, c.open(k, answers[i]))
	}
	for _, k := range c.operators {
		c.reports(k)
	}
	c.hour(1)
	// Three of four are alike. The pool holds 50 dukáty, and two thirds of a 365th of it go to the three.
	require.Equal(t, []string{"30441", "30441", "30441", "", ""}, c.earned())
	now := c.theJobs()
	require.Equal(t, []dukat.Agreed{{Job: "answer", Day: first.Day, Answer: right, Opened: 4, Same: 3}}, now.Agreed)
	require.NotEqual(t, first.Seed, now.Seed)

	// Two who disagree: nobody can tell who is right, so neither is paid, and the older agreement stays in view.
	require.Empty(t, c.seal(c.operators[0], say(0)))
	require.Empty(t, c.seal(c.operators[1], say(32)))
	c.hour(13)
	require.Empty(t, c.open(c.operators[0], say(0)))
	require.Empty(t, c.open(c.operators[1], say(32)))
	c.reports(c.operators[0])
	c.reports(c.operators[1])
	c.hour(1)
	require.Equal(t, []string{"30441", "30441", "30441", "", ""}, c.earned())
	require.Equal(t, now.Agreed, c.theJobs().Agreed)
}

func TestAWatchdogAnswersForTheOthers(t *testing.T) {
	c := newChain(t, 4, nil)
	offers := [][]string{{"answer"}, {"chronicle"}, {"watch", "answer", "chronicle", "gate"}, {"gate"}}
	for i, k := range c.operators {
		require.Zero(t, c.send(k, offer(k, "", offers[i]...)).Code)
	}
	require.Zero(t, c.send(c.operators[0], &dukat.MsgFundPool{Sender: account(c.operators[0]).String(), Pool: "training", Amount: "40000000"}).Code)
	c.hour(1)
	require.Equal(t, []string{"answer", "chronicle", "watch", "gate"}, c.duties())

	block, words := strings.Repeat("f0", 32), strings.Repeat("abcd", 8)
	require.Empty(t, c.seal(c.operators[0], map[string]string{"answer": words}))
	require.Empty(t, c.seal(c.operators[1], map[string]string{"chronicle": block}))
	require.Contains(t, c.seal(c.operators[1], map[string]string{"answer": words}), "not asked")
	require.Contains(t, c.seal(c.operators[3], map[string]string{"gate": words}), "not asked", "a door has no question")
	both := map[string]string{"answer": words, "chronicle": strings.Repeat("0f", 32)}
	require.Empty(t, c.seal(c.operators[2], both))
	c.hour(13)
	require.Empty(t, c.open(c.operators[0], map[string]string{"answer": words}))
	require.Empty(t, c.open(c.operators[1], map[string]string{"chronicle": block}))
	require.Empty(t, c.open(c.operators[2], both))
	// Two of three reached the gate.
	c.reports(c.operators[0], c.operators[3])
	c.reports(c.operators[1], c.operators[3])
	c.reports(c.operators[2])
	c.reports(c.operators[3])
	c.hour(1)
	// The answer has two witnesses. About the old block two disagree, so neither the chronicler nor the watchdog is paid.
	require.Equal(t, []string{"36530", "", "", "36530"}, c.earned())

	// One of three reached the gate: not enough. The chronicler and the watchdog agree now.
	both["chronicle"] = block
	for i, a := range []map[string]string{{"answer": words}, {"chronicle": block}, both} {
		require.Empty(t, c.seal(c.operators[i], a))
	}
	c.hour(13)
	for i, a := range []map[string]string{{"answer": words}, {"chronicle": block}, both} {
		require.Empty(t, c.open(c.operators[i], a))
	}
	c.reports(c.operators[0], c.operators[3])
	for _, k := range c.operators[1:] {
		c.reports(k)
	}
	c.hour(1)
	require.Equal(t, []string{"60883", "24353", "24353", "36530"}, c.earned())
}

// Every computer offers every job that has a question, and one of them lies. From four computers up the honest ones are paid.
func TestOneWrongAnswerAmongFewAndMany(t *testing.T) {
	jobs := []string{"answer", "characters", "watch", "teach", "chronicle", "worlds", "weather", "story"}
	for _, n := range []int{1, 2, 3, 4, 6, 12} {
		t.Run(fmt.Sprint(n), func(t *testing.T) {
			c := newChain(t, n, nil)
			for _, k := range c.operators {
				require.Zero(t, c.send(k, offer(k, "", jobs...)).Code)
			}
			require.Zero(t, c.send(c.operators[0], &dukat.MsgFundPool{Sender: account(c.operators[0]).String(), Pool: "training", Amount: "10000000"}).Code)
			c.hour(1)
			duties, said := c.duties(), make([]map[string]string, n)
			liar := slices.IndexFunc(duties, func(d string) bool { return d != "watch" })
			var asked []string
			for _, d := range duties {
				if d != "watch" && !slices.Contains(asked, d) {
					asked = append(asked, d)
				}
			}
			for i, d := range duties {
				of := []string{d}
				if d == "watch" {
					of = asked
				}
				said[i] = map[string]string{}
				for _, job := range of {
					said[i][job] = strings.Repeat("a", 32)
					if i == liar {
						said[i][job] = strings.Repeat("z", 32)
					}
				}
				require.Empty(t, c.seal(c.operators[i], said[i]))
			}
			c.hour(13)
			for i, k := range c.operators {
				require.Empty(t, c.open(k, said[i]))
				c.reports(k)
			}
			c.hour(1)
			paid := 0
			for i, e := range c.earned() {
				if e != "" {
					paid++
				}
				if n >= 4 {
					require.Equal(t, i != liar, e != "", "%d is %s", i, duties[i])
				}
			}
			// Who is alone is paid, as decided for the practice chain. Of two who differ nobody is. Of three only the one is
			// whose answer the watchdog confirmed: the watchdog and the liar differ about the other question.
			require.Equal(t, map[int]int{1: 1, 2: 0, 3: 1, 4: 3, 6: 5, 12: 11}[n], paid)
			require.Equal(t, map[int]int{1: 0, 2: 1, 3: 1, 4: 2, 6: 2, 12: 2}[n], min(2, count(duties, "watch")))
		})
	}
}

func TestTeachersAreComparedAndPaid(t *testing.T) {
	c := newChain(t, 4, nil)
	for _, k := range c.operators {
		require.Zero(t, c.send(k, offer(k, "", "teach")).Code)
	}
	require.Zero(t, c.send(c.operators[0], &dukat.MsgFundPool{Sender: account(c.operators[0]).String(), Pool: "training", Amount: "30000000"}).Code)
	c.hour(1)
	require.Equal(t, []string{"teach", "teach", "teach", "teach"}, c.duties())
	// Another processor comes out a little different. Who has not done the lesson does not know the levels.
	diary := "yywyyxxxwyyxwyyywwyywyzyxyxxwzys"
	said := []string{diary, "yywyyxxxwyyxwyyywwyywyzyxyxxvyxr", diary, strings.Repeat("y", 32)}
	for i, k := range c.operators {
		require.Empty(t, c.seal(k, map[string]string{"teach": said[i]}))
	}
	c.hour(13)
	for i, k := range c.operators {
		require.Empty(t, c.open(k, map[string]string{"teach": said[i]}))
		c.reports(k)
	}
	c.hour(1)
	require.Equal(t, []string{"18264", "18264", "18264", ""}, c.earned())
}

// What the computers chose for Beep is how he plays the next day, and what one of them says alone is not.
func TestBeepPlaysByTheChosenPlans(t *testing.T) {
	c := newChain(t, 4, nil)
	for _, k := range c.operators {
		require.Zero(t, c.send(k, offer(k, "", "beep")).Code)
	}
	k := c.operators[0]
	begin := func() (plan uint32, animal int) {
		require.Zero(t, c.send(k, &mining.MsgOpenLanterns{Player: account(k).String(), Color: 1}).Code)
		c.block(5*time.Second, nil) // the chance comes with it
		var got mining.QueryLanternGameResponse
		c.ask("/pip.mining.v1.Query/LanternGame", &mining.QueryLanternGameRequest{Player: account(k).String()}, &got)
		require.EqualValues(t, 8, got.Game.Beep.Squares)
		return got.Game.Beep.Plan, int(got.Game.World % 12)
	}
	chosen := "abcdabcdabcd"
	chance := func() bool { // does any of a few games go another way?
		for range 12 {
			if plan, animal := begin(); plan != uint32(chosen[animal]-'a') {
				return true
			}
		}
		return false
	}
	c.hour(1)
	require.Equal(t, []string{"beep", "beep", "beep", "beep"}, c.duties())
	require.True(t, chance(), "nobody has chosen yet")
	said := []string{chosen, chosen, "abcdabcdabca", "dddddddddddd"}
	for i, o := range c.operators {
		require.Empty(t, c.seal(o, map[string]string{"beep": said[i]}))
	}
	c.hour(13)
	for i, o := range c.operators {
		require.Empty(t, c.open(o, map[string]string{"beep": said[i]}))
	}
	require.True(t, chance(), "the plans are for tomorrow")
	c.hour(1)
	require.False(t, chance())
	c.hour(23)
	require.False(t, chance(), "all day long")
	c.hour(1)
	require.True(t, chance(), "old plans do not count")
}

func TestTheRegisterIsOneList(t *testing.T) {
	c := newChain(t, 1, nil)
	k := c.operators[0]
	for _, job := range []string{"train", "answer", "characters", "teach", "beep", "watch", "chronicle", "worlds", "gate", "maps", "weather", "story", "post"} {
		require.Zero(t, c.send(k, offer(k, "", job)).Code, job)
	}
	require.Contains(t, c.send(k, offer(k, "", "mint")).Log, "the jobs are train, proofs, answer")
	// A watchdog alone has nothing to watch.
	require.Zero(t, c.send(k, offer(k, "", "watch", "answer")).Code)
	c.hour(1)
	require.Equal(t, []string{"answer"}, c.duties())
	require.Zero(t, c.send(k, offer(k, "", "watch")).Code)
	c.hour(2)
	c.hour(1)
	require.Equal(t, []string{""}, c.duties())
	for _, bad := range []*dukat.MsgReportWaiting{
		{Others: []dukat.JobWait{{Job: "mint"}}}, {Others: []dukat.JobWait{{Job: "answer"}}},
		{Others: []dukat.JobWait{{Job: "gate"}, {Job: "gate"}}}, {Reached: []string{"nobody"}}, {Reached: []string{operator(k), operator(k)}},
	} {
		bad.Sender, bad.Operator = account(k).String(), operator(k)
		require.NotZero(t, c.send(k, bad).Code, fmt.Sprint(bad))
	}
}

func TestAHelperAnswersForFree(t *testing.T) {
	d, _ := quickDAO(t)
	keeper, helper := d.operators[0], secp256k1.GenPrivKey()
	d.ok(d.send(keeper, offer(keeper, account(helper).String(), "answer")))
	d.block(24*time.Hour, nil)
	d.hour(1)
	answer, treasury := "abc", d.balance(assemblyAddress())
	d.ok(d.free(helper, 1_000_000, 1_100, &dukat.MsgSealAnswers{Sender: account(helper).String(), Operator: operator(keeper),
		Seals: []dukat.JobSeal{{Job: "answer", Seal: dukat.AnswerSeal("answer", d.theJobs().Day, operator(keeper), answer, salt)}}}))
	d.hour(13)
	open := func(who sdk.AccAddress) *dukat.MsgOpenAnswers {
		return &dukat.MsgOpenAnswers{Sender: who.String(), Operator: operator(keeper), Answers: []dukat.JobAnswer{{Job: "answer", Answer: answer}}, Salt: salt}
	}
	require.NotZero(t, d.free(d.ana, 1_000_000, 1_100, open(account(d.ana))).Code)
	d.ok(d.free(helper, 1_000_000, 1_100, open(account(helper))))
	require.Equal(t, treasury-2_200, d.balance(assemblyAddress()))
}
