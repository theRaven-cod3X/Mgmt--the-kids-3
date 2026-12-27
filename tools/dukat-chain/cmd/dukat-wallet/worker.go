package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/cosmos/cosmos-sdk/crypto/keyring"
	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// "dukat-wallet work" does a validator's daily part without its owner: it finds out which job the chain gave this
// computer, answers the question of the day, hands the answer in sealed, opens it after noon and reports
// (../../dukat/proof.go). It signs with a helper's key that lies open in a folder of its own. On the chain that key can
// report for one validator, and it holds no coins. It also sends decisions of Pip and Beep, as anyone may (decider.go), and proofs
// for players who pick this computer (prover.go). The operator's key stays locked.

const (
	helperName = "helper"
	pipSample  = "http://127.0.0.1:26680/sample"
	lookEvery  = min(time.Minute, dukat.Day*time.Second/30)
)

func (p *program) helperDir() string { return filepath.Join(p.dir, "helper") }

// workday is what this computer must still know after a restart: without the salt nobody can open a sealed answer.
type workday struct {
	Operator string            `json:"operator"`
	Day      int64             `json:"day"`
	Salt     string            `json:"salt"`
	Answers  map[string]string `json:"answers"`
	Opened   bool              `json:"opened"`
	Reported int64             `json:"reported"` // the time of the last report
}

func workFile(dir string) string { return filepath.Join(dir, "work.json") }

func readWorkday(dir string) (w workday, err error) {
	data, err := os.ReadFile(workFile(dir))
	if err != nil {
		return w, errors.New("this computer has no key for its reports yet. Offer its jobs with: dukat-wallet offer WALLET answer --by-itself")
	}
	return w, json.Unmarshal(data, &w)
}

func (w *workday) keep(dir string) error {
	data, err := json.Marshal(w)
	if err != nil {
		return err
	}
	next := workFile(dir) + ".new"
	if err := os.WriteFile(next, data, 0o600); err != nil {
		return err
	}
	return os.Rename(next, workFile(dir))
}

// makeHelper makes the key this computer reports with, or finds the one it has, and gives its address.
func makeHelper(dir, operator string) (string, error) {
	ring, err := practiceRing(dir)
	if err != nil {
		return "", err
	}
	list, err := readAddresses(dir)
	if err != nil {
		return "", err
	}
	if list[helperName] == "" {
		words, err := newWords()
		if err != nil {
			return "", err
		}
		if _, err := store(dir, ring, helperName, strings.Join(words, " ")); err != nil {
			return "", err
		}
		if list, err = readAddresses(dir); err != nil {
			return "", err
		}
	}
	w, err := readWorkday(dir)
	if err != nil || w.Operator != operator {
		w = workday{Operator: operator}
	}
	return list[helperName], w.keep(dir)
}

// worker has what a day's work needs from outside, so a test can stand in for it.
type worker struct {
	dir    string
	now    func() time.Time
	jobs   func(context.Context) (*dukat.QueryJobsResponse, error)
	answer func(ctx context.Context, job string, today *dukat.QueryJobsResponse) (string, error)
	count  func(context.Context) (*waited, error)
	// reached lists whose doors this computer finds open.
	reached func(ctx context.Context, own string, all []dukat.Worker) []string
	send    func(context.Context, sdk.Msg) error
	who     string // the helper
	say     func(string, ...any)
}

// work goes through the days until the program ends. "say" tells what was done, and what is in the way.
func (p *program) work(ctx context.Context, say func(trouble bool, words string)) error {
	dir := p.helperDir()
	if _, err := readWorkday(dir); err != nil {
		return err
	}
	// Two programs with one key would hand in everything twice.
	lock, err := alone(filepath.Join(dir, "working"))
	if errors.Is(err, errTaken) {
		return errors.New("another program on this computer does the jobs already")
	} else if err != nil {
		return err
	}
	defer lock.Close()
	ring, err := practiceRing(dir)
	if err != nil {
		return err
	}
	w := &worker{dir: dir, now: time.Now, answer: p.answerOf, reached: p.reached, count: func(ctx context.Context) (*waited, error) { return askPip(ctx, pipStatus) },
		say: func(form string, a ...any) { say(false, printable(fmt.Sprintf(form, a...))) }}
	list, err := readAddresses(dir)
	if err != nil {
		return err
	}
	w.who = list[helperName]
	w.jobs = func(ctx context.Context) (*dukat.QueryJobsResponse, error) {
		c, err := dial(ctx, p.node)
		if err != nil {
			return nil, err
		}
		got, err := dukat.NewQueryClient(c).Jobs(ctx, &dukat.QueryJobsRequest{})
		if err != nil {
			return nil, plain(err)
		}
		return got, nil
	}
	var sending sync.Mutex // one key, so one transaction after the other
	w.send = func(ctx context.Context, msg sdk.Msg) error {
		sending.Lock()
		defer sending.Unlock()
		return p.sendAsHelper(ctx, ring, w.who, msg)
	}
	d := &decider{who: w.who, say: w.say, waiting: p.waitingGames, jobs: w.jobs, send: func(ctx context.Context, msgs []sdk.Msg) error {
		sending.Lock()
		defer sending.Unlock()
		return p.movesAsHelper(ctx, ring, w.who, msgs)
	}}
	go d.run(ctx)
	help := &prover{who: w.who, say: w.say, look: p.proofs, jobs: w.jobs, send: w.send, prove: p.proveFor}
	if help.operator, err = operatorOf(dir); err != nil {
		return err
	}
	if help.key, err = letterKey(dir); err != nil {
		return err
	}
	go help.run(ctx)
	w.say("This computer looks for its job of the day. Stop it with Ctrl+C.")
	last := ""
	for {
		// A node that restarts or a Pip that rests is no reason to give up. The same trouble is told once.
		trouble := ""
		if err := w.step(ctx); err != nil && ctx.Err() == nil {
			trouble = err.Error()
		}
		if trouble != "" && trouble != last {
			say(true, printable(trouble))
		}
		last = trouble
		select {
		case <-ctx.Done():
			return nil
		case <-time.After(lookEvery):
		}
	}
}

func (p *program) sendAsHelper(ctx context.Context, ring keyring.Keyring, who string, msg sdk.Msg) error {
	from, err := account(who)
	if err != nil {
		return err
	}
	s, err := signerIn(ring, helperName, from)
	if err != nil {
		return err
	}
	c, err := dial(ctx, p.node)
	if err != nil {
		return err
	}
	_, err = c.signAndSend(ctx, s, msg)
	return err
}

// movesAsHelper sends moves of a lantern game, which pays for them.
func (p *program) movesAsHelper(ctx context.Context, ring keyring.Keyring, who string, msgs []sdk.Msg) error {
	from, err := account(who)
	if err != nil {
		return err
	}
	s, err := signerIn(ring, helperName, from)
	if err != nil {
		return err
	}
	c, err := dial(ctx, p.node)
	if err != nil {
		return err
	}
	_, err = c.moves(ctx, &secp256k1.PubKey{Key: s.public}, s.sign, msgs)
	return err
}

// questions are the jobs a computer is asked about today, as the chain sees it (asked in ../../dukat/proof.go).
func questions(me dukat.Worker, all []dukat.Worker) []string {
	if me.Duty != "watch" {
		if me.Duty == "" || me.Duty == "train" || dukat.HasDoor(me.Duty) {
			return nil
		}
		return []string{me.Duty}
	}
	var asked []string
	for _, job := range me.Jobs {
		if job != "watch" && job != "train" && !dukat.HasDoor(job) && slices.ContainsFunc(all, func(o dukat.Worker) bool { return o.Duty == job }) {
			asked = append(asked, job)
		}
	}
	return asked
}

// step does what the hour asks for, if anything.
func (w *worker) step(ctx context.Context) error {
	day, err := readWorkday(w.dir)
	if err != nil {
		return err
	}
	today, err := w.jobs(ctx)
	if err != nil {
		return err
	}
	i := slices.IndexFunc(today.Workers, func(o dukat.Worker) bool { return o.Operator == day.Operator })
	if i < 0 || today.Workers[i].Helper != w.who {
		return errors.New("the chain does not know this computer's key yet. Offer the jobs with --by-itself")
	}
	now := w.now().Unix()
	if today.Seed != "" && today.Day != now/dukat.Day {
		return errors.New("the chain has not begun this day yet, or this computer's clock is wrong")
	}
	if day.Day != now/dukat.Day {
		salt := make([]byte, 32)
		if _, err := rand.Read(salt); err != nil {
			return err
		}
		day = workday{Operator: day.Operator, Day: now / dukat.Day, Salt: hex.EncodeToString(salt), Answers: map[string]string{}}
	}
	me := today.Workers[i]
	if me.Duty == "" {
		return nil // the first job comes at midnight
	}
	afternoon := now%dukat.Day >= dukat.Day/2
	asked := questions(me, today.Workers)
	if today.Seed != "" && !afternoon {
		seal := &dukat.MsgSealAnswers{Sender: w.who, Operator: day.Operator}
		var trouble error
		for _, job := range asked {
			if day.Answers[job] != "" {
				continue
			}
			answer, err := w.answer(ctx, job, today)
			if err != nil {
				trouble = err // the others can still be answered
				continue
			}
			day.Answers[job] = answer
			seal.Seals = append(seal.Seals, dukat.JobSeal{Job: job, Seal: dukat.AnswerSeal(job, day.Day, day.Operator, answer, day.Salt)})
		}
		if len(seal.Seals) == 0 {
			return trouble
		}
		// The salt is on the disk before the seal is on the chain. If sending fails, the answer is worked out again.
		if err := day.keep(w.dir); err != nil {
			return err
		}
		if err := w.send(ctx, seal); err != nil {
			for _, s := range seal.Seals {
				delete(day.Answers, s.Job)
			}
			return errors.Join(err, day.keep(w.dir))
		}
		w.say("Sealed the answer of the day for %s.", strings.Join(sealedJobs(seal.Seals), ", "))
		return trouble
	}
	if today.Seed != "" && !day.Opened && len(day.Answers) > 0 {
		open := &dukat.MsgOpenAnswers{Sender: w.who, Operator: day.Operator, Salt: day.Salt}
		for _, job := range asked {
			if day.Answers[job] != "" {
				open.Answers = append(open.Answers, dukat.JobAnswer{Job: job, Answer: day.Answers[job]})
			}
		}
		if len(open.Answers) > 0 {
			if err := w.send(ctx, open); err != nil {
				return err
			}
			w.say("Opened the answer of the day.")
		}
		day.Opened = true
		if err := day.keep(w.dir); err != nil {
			return err
		}
	}
	// One report after noon, and one near the end of the day with the whole count.
	late := day.Day*dukat.Day + dukat.Day*11/12
	if !afternoon || day.Reported >= late || day.Reported > 0 && now < late {
		return nil
	}
	report := &dukat.MsgReportWaiting{Sender: w.who, Operator: day.Operator, Reached: w.reached(ctx, day.Operator, today.Workers)}
	if slices.Contains(me.Jobs, "answer") || slices.Contains(me.Jobs, "characters") {
		count, err := w.count(ctx)
		switch {
		case err == nil:
			report.Answer, report.Characters = count.Answer, count.Characters
		case me.Duty == "answer" || me.Duty == "characters":
			return err // without Pip this computer did not do that job
		}
	}
	if err := w.send(ctx, report); err != nil {
		return err
	}
	day.Reported = now
	w.say("Reported the day.")
	return day.keep(w.dir)
}

func sealedJobs(seals []dukat.JobSeal) (jobs []string) {
	for _, s := range seals {
		jobs = append(jobs, s.Job)
	}
	return jobs
}

// answerOf works out the answer to the question of the day.
func (p *program) answerOf(ctx context.Context, job string, today *dukat.QueryJobsResponse) (string, error) {
	switch job {
	case "answer", "characters", "beep":
		return askSample(ctx, pipSample, object{"job": job, "seed": today.Seed})
	case "maps":
		return p.mapOfTheDay(ctx, today)
	case "worlds":
		return p.worldsOfTheDay(ctx, today)
	case "weather":
		return p.weatherOfTheDay(ctx, today)
	case "teach":
		return dayLesson(ctx, today.Seed)
	case "story":
		c, err := dial(ctx, p.node)
		if err != nil {
			return "", err
		}
		return c.story(ctx, pipSample, today.Day-1, today.Height)
	case "chronicle":
		c, err := dial(ctx, p.node)
		if err != nil {
			return "", err
		}
		return c.oldBlock(ctx, today.Seed, today.Height)
	}
	return "", fmt.Errorf("this program cannot do the job %q yet", job)
}

// dayLesson lets Pip's model learn the small lesson of the day, and brings the diary of its 32 steps. dukat-pip does it
// with the lowest priority and a limit on memory. What the model learns there is thrown away.
func dayLesson(ctx context.Context, seed string) (string, error) {
	if len(seed) != 64 || strings.Trim(seed, "0123456789abcdef") != "" {
		return "", errors.New("the chain's number of the day is not one")
	}
	pip, err := exec.LookPath("dukat-pip")
	if err != nil {
		home, _ := os.UserHomeDir()
		pip = filepath.Join(home, ".local", "bin", "dukat-pip")
	}
	ctx, stop := context.WithTimeout(ctx, time.Hour)
	defer stop()
	out, err := exec.CommandContext(ctx, pip, "lesson", seed).Output()
	diary := strings.TrimSpace(string(out))
	if err != nil || len(diary) != 32 || strings.Trim(diary, "0123456789abcdefghijklmnopqrstuvwxyz") != "" {
		return "", errors.New("the teacher could not learn today's lesson now. Look with: dukat-pip teach status")
	}
	return diary, nil
}

// oldBlock is the checksum of one block of the past, which the number of the day names. The number goes into it, so only
// who has the whole block can work it out.
func (c *chain) oldBlock(ctx context.Context, seed string, newest int64) (string, error) {
	height, err := drawnHeight(seed, newest)
	if err != nil {
		return "", err
	}
	res, err := c.Client.Block(ctx, &height)
	if err != nil || res.Block == nil {
		return "", fmt.Errorf("this computer's node no longer has block %d, so it cannot be a chronicler", height)
	}
	block, err := res.Block.ToProto()
	if err != nil {
		return "", err
	}
	data, err := block.Marshal()
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256(append([]byte("dukat-chronicle/1\n"+seed+"\n"), data...))
	return hex.EncodeToString(sum[:]), nil
}

func drawnHeight(seed string, newest int64) (int64, error) {
	if newest < 2 {
		return 0, errors.New("the chain has no past yet")
	}
	sum := sha256.Sum256([]byte("dukat-chronicle/1\n" + seed))
	return 1 + int64(sdk.BigEndianToUint64(sum[:8])%uint64(newest-1)), nil
}

func askSample(ctx context.Context, at string, question object) (string, error) {
	body, err := json.Marshal(question)
	if err != nil {
		return "", err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, at, bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	// 32 small choices: seconds on a quiet laptop, minutes on a busy one.
	pip := &http.Client{Timeout: 15 * time.Minute, Transport: &http.Transport{DisableKeepAlives: true},
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := pip.Do(req)
	if err != nil {
		return "", errors.New("Pip does not run on this computer. Start him with: dukat-pip start")
	}
	defer res.Body.Close()
	var said struct{ Answer string }
	if res.StatusCode != http.StatusOK || json.NewDecoder(io.LimitReader(res.Body, 4<<10)).Decode(&said) != nil || said.Answer == "" {
		return "", errors.New("Pip's model rests or is busy, or he is older than this program")
	}
	return said.Answer, nil
}
