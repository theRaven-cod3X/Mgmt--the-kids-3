package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"slices"
	"strings"
	"time"

	"cosmossdk.io/math"

	"github.com/spf13/cobra"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// A validator's computer can do more than keep blocks. Its operator says which jobs it takes, the chain gives it one of
// them for the day, and a report at the end of the day earns a share of the contributor pool (../../dukat/jobs.go).

const pipStatus = "http://127.0.0.1:26680/status"

type job struct{ name, does string }

// jobs are those that a computer can really do today. The chain knows more (../../dukat/register.go), which nothing
// serves yet.
var jobs = []job{
	{"answer", "answer questions as Pip"},
	{"characters", "play the characters of the world game"},
	{"watch", "check the answers of the other jobs it takes"},
	{"chronicle", "keep every block since the first"},
	{"story", "tell the day's news"},
	{"maps", "map the first planet for hidden ways"},
	{"proofs", "prove hidden walks for players who pick this computer, for a groš each"},
	{"weather", "make the weather over the first planet"},
	{"worlds", "play the world game for members without a node"},
	{"gate", "let the other computers in"},
	{"beep", "choose Beep's plans for tomorrow's lantern games"},
	{"teach", "teach Pip's model in the background"},
	{"train", "teach Pip's model when the Assembly posts a task"},
}

func jobNames() (names []string) {
	for _, j := range jobs {
		names = append(names, j.name)
	}
	return names
}

func jobInWords(name string) string {
	if i := slices.IndexFunc(jobs, func(j job) bool { return j.name == name }); i >= 0 {
		return jobs[i].does
	}
	return name
}

// offerJobs says what this operator's computer takes. No jobs ends the offer.
func offerJobs(from sdk.AccAddress, in intent) (sdk.Msg, error) {
	for i, name := range in.Jobs {
		if !slices.ContainsFunc(jobs, func(j job) bool { return j.name == name }) {
			return nil, errors.New("the jobs are " + strings.Join(jobNames(), ", "))
		}
		if slices.Contains(in.Jobs[:i], name) {
			return nil, errors.New("name each job once")
		}
	}
	if in.To != "" {
		if helper, err := account(in.To); err != nil || helper.Equals(from) {
			return nil, errors.New("the helper needs an address of its own")
		}
	}
	return &dukat.MsgOfferJobs{Sender: from.String(), Jobs: in.Jobs, Helper: in.To, Door: in.door}, nil
}

// waited is what Pip on this computer counted today: the seconds that all requests of a job waited, added up. He never
// keeps what anybody asked.
type waited struct {
	Day        int64  `json:"day"`
	Answer     uint32 `json:"answer"`
	Characters uint32 `json:"characters"`
}

func reportDay(from sdk.AccAddress, w *waited) (sdk.Msg, error) {
	if w == nil {
		return nil, errors.New("a report needs what Pip counted")
	}
	return &dukat.MsgReportWaiting{Sender: from.String(), Operator: sdk.ValAddress(from).String(), Answer: w.Answer, Characters: w.Characters}, nil
}

// askPip reads the count of today. Without a running Pip there is nothing to report.
func askPip(ctx context.Context, at string) (*waited, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, at, nil)
	if err != nil {
		return nil, err
	}
	pip := &http.Client{Timeout: 10 * time.Second, Transport: &http.Transport{DisableKeepAlives: true},
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := pip.Do(req)
	if err != nil {
		return nil, errors.New("Pip does not run on this computer, so there is nothing to report. Start him with: dukat-pip start")
	}
	defer res.Body.Close()
	var said struct {
		Model  string
		Waited *waited
	}
	if res.StatusCode != http.StatusOK || json.NewDecoder(io.LimitReader(res.Body, 16<<10)).Decode(&said) != nil || said.Waited == nil {
		return nil, errors.New("the Pip on this computer is older than this program and counts nothing. Install him again")
	}
	if said.Model != "ready" {
		return nil, errors.New("Pip's model rests, so this computer does no job for him now")
	}
	if said.Waited.Day != time.Now().Unix()/86_400 {
		return nil, errors.New("Pip's count is of another day")
	}
	return said.Waited, nil
}

func jobWords(msg sdk.Msg) string {
	switch m := msg.(type) {
	case *dukat.MsgOfferJobs:
		if len(m.Jobs) == 0 {
			return "Your computer takes no more jobs. Your validator goes on as before"
		}
		var does []string
		for _, name := range m.Jobs {
			does = append(does, jobInWords(name))
		}
		words := "Your computer offers to " + strings.Join(does, ", to ") + ". The chain gives it one job at midnight UTC"
		if m.Helper != "" {
			words += ". " + m.Helper + " may report for it"
		}
		if m.Door != "" {
			words += ". The others find your node at " + m.Door + ", and everybody can read that"
		}
		return words
	case *dukat.MsgReportWaiting:
		return fmt.Sprintf("Report today's work of your computer: questions waited %d seconds in all, the game's characters %d. Nobody sees what was asked", m.Answer, m.Characters)
	}
	return ""
}

// jobsNow is what the app shows of the jobs. Amounts are in whole dukáty and their parts, as everywhere there.
type jobsNow struct {
	Pool string   `json:"pool"`           // what the contributor pool can pay from: without what training has been promised
	Mine *jobMine `json:"mine,omitempty"` // of this wallet's own validator, once it has offered something
	Pip  string   `json:"pip,omitempty"`  // why there is nothing to report from this computer now
	// Before is what this wallet's validator still lacks until it earns: "world", "board" or both.
	Before []string `json:"before,omitempty"`
	Self   bool     `json:"self,omitempty"` // the app does the jobs by itself on this computer (chores.go)
	Snag   string   `json:"snag,omitempty"` // what is in its way
}
type jobMine struct {
	Jobs     []string `json:"jobs"`
	Duty     string   `json:"duty"` // today's job, or none
	Reported bool     `json:"reported"`
	Earned   string   `json:"earned"`
	helper   string
}

// jobsOf reads the pool and what one operator offers.
func (c *chain) jobsOf(ctx context.Context, who sdk.AccAddress, pip string) (*jobsNow, error) {
	chain := dukat.NewQueryClient(c)
	pool, err := chain.Training(ctx, &dukat.QueryTrainingRequest{})
	if err != nil {
		return nil, plain(err)
	}
	all, err := chain.Jobs(ctx, &dukat.QueryJobsRequest{})
	if err != nil {
		return nil, plain(err)
	}
	now := &jobsNow{Pool: inDukaty(micro(pool.Balance).Sub(micro(pool.Promised)))}
	if who != nil {
		now.Before = c.before(ctx, who)
	}
	me := sdk.ValAddress(who).String()
	if i := slices.IndexFunc(all.Workers, func(w dukat.Worker) bool { return who != nil && w.Operator == me }); i >= 0 {
		w := all.Workers[i]
		now.Mine = &jobMine{Jobs: append([]string{}, w.Jobs...), Duty: w.Duty, Reported: w.Reported == time.Now().Unix()/86_400, Earned: inDukaty(micro(w.Earned)), helper: w.Helper}
	}
	if now.Mine != nil && len(now.Mine.Jobs) > 0 {
		if _, err := askPip(ctx, pip); err != nil {
			now.Pip = err.Error()
		}
	}
	return now, nil
}

// before is what a validator of this account still lacks until it earns (../../dukat/took.go). A chain from before that rule
// asks for nothing.
func (c *chain) before(ctx context.Context, who sdk.AccAddress) (lacks []string) {
	got, err := dukat.NewQueryClient(c).Took(ctx, &dukat.QueryTookRequest{Address: who.String()})
	if err != nil || !got.Asked {
		return nil
	}
	if !got.Took.World {
		lacks = append(lacks, "world")
	}
	if !got.Took.Board {
		lacks = append(lacks, "board")
	}
	return lacks
}

func lackInWords(lacks []string) string {
	does := map[string]string{"world": "record a world of its own (six boards of the lantern game)", "board": "mine one board"}
	var words []string
	for _, l := range lacks {
		words = append(words, does[l])
	}
	return strings.Join(words, " and ")
}

// micro reads millionths of a dukát. The chain leaves the text empty before the first one.
func micro(text string) math.Int {
	if n, ok := math.NewIntFromString(text); ok {
		return n
	}
	return math.ZeroInt()
}

func (p *program) addJobs(root *cobra.Command) {
	add := func(use, short string, args cobra.PositionalArgs, run func(context.Context, []string) error) *cobra.Command {
		c := &cobra.Command{Use: use, Short: short, Args: args, RunE: func(c *cobra.Command, a []string) error { return run(c.Context(), a) }}
		root.AddCommand(c)
		return c
	}
	add("jobs", "Show the validators' jobs of today and what they have earned", cobra.NoArgs, func(ctx context.Context, _ []string) error { return p.jobs(ctx) })
	language := ""
	add("news", "Tell the newest news of Kocúrkovo, and count what happened on the last full day by UTC. It names nobody", cobra.NoArgs, func(ctx context.Context, _ []string) error { return p.news(ctx, language) }).
		Flags().StringVar(&language, "language", "en", "en, sk or cs")
	alone := false
	offer := add("offer WALLET JOB...|none", "Say which jobs your validator's computer takes: "+strings.Join(jobNames(), ", "), cobra.MinimumNArgs(2), func(ctx context.Context, a []string) error {
		in := intent{Do: "offer_jobs", Jobs: a[1:]}
		if len(a) == 2 && a[1] == "none" {
			in.Jobs = nil
		} else if alone {
			who, err := find(p.dir, a[0])
			if err != nil {
				return err
			}
			if in.To, err = makeHelper(p.helperDir(), sdk.ValAddress(who).String()); err != nil {
				return err
			}
		}
		return p.do(ctx, a[0], in, "")
	})
	offer.Flags().BoolVar(&alone, "by-itself", false, "let this computer report by itself with \"dukat-wallet work\". It gets a key of its own that can do nothing else")
	add("helper VALIDATOR", "Make the key this computer reports with, and show its address. For the desktop app", cobra.ExactArgs(1), func(_ context.Context, a []string) error {
		if _, err := sdk.ValAddressFromBech32(a[0]); err != nil {
			return errors.New("this is not a validator's address")
		}
		who, err := makeHelper(p.helperDir(), a[0])
		if err == nil {
			fmt.Println(who)
		}
		return err
	}).Hidden = true
	add("work", "Do the job of the day: answer the chain's question and report, until you stop it", cobra.NoArgs, func(ctx context.Context, _ []string) error {
		return p.work(ctx, func(trouble bool, words string) {
			if trouble {
				words = "Not yet: " + words
			}
			fmt.Println(words)
		})
	})
	add("report WALLET", "Report what your computer did for Pip today. A later report on the same day replaces it", cobra.ExactArgs(1), func(ctx context.Context, a []string) error {
		w, err := askPip(ctx, pipStatus)
		if err != nil {
			return err
		}
		return p.do(ctx, a[0], intent{Do: "report_day", Waited: w}, "")
	})
}

func (p *program) jobs(ctx context.Context) error {
	c, err := dial(ctx, p.node)
	if err != nil {
		return err
	}
	chain := dukat.NewQueryClient(c)
	got, err := chain.Jobs(ctx, &dukat.QueryJobsRequest{})
	if err != nil {
		return plain(err)
	}
	pool, err := chain.Training(ctx, &dukat.QueryTrainingRequest{})
	if err != nil {
		return plain(err)
	}
	names, err := c.names(ctx)
	if err != nil {
		return err
	}
	if held := micro(pool.Balance); held.IsPositive() {
		fmt.Printf("The contributor pool holds %s. It pays for the jobs, and no new coins are made for them.\n", inDukaty(held))
	} else {
		fmt.Println("The contributor pool is empty, so jobs pay nothing now. The Assembly can fill it by a vote.")
	}
	if !slices.ContainsFunc(got.Workers, func(w dukat.Worker) bool { return len(w.Jobs) > 0 }) {
		fmt.Println("No validator offers a job yet. To begin: dukat-wallet offer WALLET answer characters")
		return nil
	}
	fmt.Println()
	day := time.Now().Unix() / dukat.Day
	var waits []string
	if err := table(func(row func(...string)) {
		row("VALIDATOR", "TODAY", "TAKES", "REPORTED TODAY", "EARNED")
		for _, w := range got.Workers {
			if len(w.Jobs) == 0 {
				continue
			}
			duty, reported := w.Duty, "no"
			if duty == "" {
				duty = "from midnight UTC"
			}
			if w.Reported == day {
				reported = "yes"
			}
			if at, err := sdk.ValAddressFromBech32(w.Operator); err == nil {
				if lacks := c.before(ctx, sdk.AccAddress(at)); len(lacks) > 0 {
					waits = append(waits, fmt.Sprintf("%s earns nothing until its wallet does this once: %s.", names.of(w.Operator), lackInWords(lacks)))
				}
			}
			row(names.of(w.Operator), duty, strings.Join(w.Jobs, ", "), reported, inDukaty(micro(w.Earned)))
		}
	}); err != nil {
		return err
	}
	for _, line := range waits {
		fmt.Println(line)
	}
	if len(got.Agreed) == 0 {
		return nil
	}
	fmt.Println("\nThe chain asks a question every day. The last answers:")
	return table(func(row func(...string)) {
		for _, a := range got.Agreed {
			alike := fmt.Sprintf("%d of %d alike", a.Same, a.Opened)
			if a.Opened == 1 {
				alike = "not compared, only one answered"
			}
			row(a.Job, time.Unix(a.Day*dukat.Day, 0).UTC().Format("2 January 2006"), alike, a.Answer)
		}
	})
}
