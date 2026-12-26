package main

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync/atomic"
	"time"

	"github.com/spf13/cobra"

	"github.com/cosmos/cosmos-sdk/crypto/keyring"
	upgradetypes "github.com/cosmos/cosmos-sdk/x/upgrade/types"
)

// Two things go through their votes with one command: a new version, and coins for the pool that pays the validators' jobs.
//
// A new version of the chain's program is decided like a change to the Charter: two votes, with two thirds each time.
// Between the first step and the last there are some short times in which each wallet has to act. This command stays
// open, does each step when its time comes, and can be stopped and run again at any point.

const (
	// The Charter's days from a proposal to the end of the wait after its second vote.
	charterVoteDays  = 21 + 14 + 30 + 14 + 14
	ordinaryVoteDays = 21 + 14 + 7
	// A step further away than this is one to come back for.
	staysFor = 2 * time.Hour
)

const newVersionReasons = "All validators change to this program at the same block. Coins, stake, votes and worlds stay as they are. " +
	"It is a practice chain with test coins."

// ofVersion finds the proposal for exactly this program: one that is still under way or carried out, or else the last
// one that failed. A proposal that does anything besides is left alone, because every wallet here votes yes unasked.
func ofVersion(all []proposalView, name, program string) (now, failed *proposalView) {
	for i := range all {
		p := &all[i]
		if len(p.Actions) != 1 || !slices.ContainsFunc(p.Actions, func(raw json.RawMessage) bool {
			var does struct {
				Upgrade *struct{ Name, Program string } `json:"upgrade"`
			}
			return json.Unmarshal(raw, &does) == nil && does.Upgrade != nil && does.Upgrade.Name == name && does.Upgrade.Program == program
		}) {
			continue
		}
		if over(p) {
			failed = p
		} else {
			now = p
		}
	}
	return now, failed
}

// errand is what this command takes through the Assembly: a proposal with one action, and how to know it again.
type errand struct {
	draft *proposal
	says  string // "version x"
	ends  string // what happens once it is carried out
	find  func([]proposalView) (now, failed *proposalView)
	// Of a new version: its name and its program. The chain then says at which block it stops.
	name, sum string
}

func versionErrand(name, sum string) errand {
	return errand{name: name, sum: sum, says: "version " + name, ends: "the chain stops for the new program",
		draft: &proposal{Kind: "charter", Title: "Version " + name, Summary: newVersionReasons, Action: "upgrade", Who: name, Text: sum},
		find:  func(all []proposalView) (*proposalView, *proposalView) { return ofVersion(all, name, sum) }}
}

// poolErrand moves coins of the treasury to the pool that pays the validators' jobs. One that is carried out is over:
// the members may fill the pool with the same amount again.
func poolErrand(dukaty string) (errand, error) {
	n, err := amount(dukaty)
	if err != nil {
		return errand{}, err
	}
	raw, err := json.Marshal(object{"fund_pool": object{"pool": "training", "amount": object{"denom": n.Denom, "amount": n.Amount.String()}}})
	if err != nil {
		return errand{}, err
	}
	much := inDukaty(n.Amount)
	return errand{says: "to move " + much + " to the contributor pool", ends: "the coins are in the pool",
		draft: &proposal{Kind: "ordinary", Title: much + " for the validators' jobs", Action: "exactly", Text: "[" + string(raw) + "]",
			Summary: "The treasury moves " + much + " to the contributor pool. Each day two thirds of a 365th of the year's pool pay the validators who did a job. It is a practice chain with test coins."},
		find: func(all []proposalView) (now, failed *proposalView) {
			for i := range all {
				p := &all[i]
				var does struct {
					Fund *struct {
						Pool   string
						Amount struct{ Denom, Amount string }
					} `json:"fund_pool"`
				}
				if len(p.Actions) != 1 || json.Unmarshal(p.Actions[0], &does) != nil || does.Fund == nil || does.Fund.Pool != "training" ||
					does.Fund.Amount.Denom != n.Denom || does.Fund.Amount.Amount != n.Amount.String() || p.Wait != nil && p.Wait.Done {
					continue
				}
				if over(p) {
					failed = p
				} else {
					now = p
				}
			}
			return now, failed
		}}, nil
}

func over(p *proposalView) bool {
	return p.State == "rejected" || p.State == "stopped" || p.Wait != nil && p.Wait.Dropped
}

// clock is a time of the chain on this computer's clock, rounded up so that it is never too early.
func clock(s uint64) string {
	at := time.Unix(int64(s)+59, 0)
	if at.Format(time.DateOnly) == time.Now().Format(time.DateOnly) {
		return at.Format("15:04")
	}
	return at.Format("15:04 on 2 January")
}

// schedule says what comes next for a proposal, when the next thing happens, and what follows after that.
func schedule(p *proposalView, day uint64, ends string) (says string, next uint64, later []string) {
	opens := func(i int) uint64 { return p.Rounds[i].Opens }
	closes := func(i int) uint64 { return p.Rounds[i].Closes }
	stop := func(i int) string {
		return "about " + clock(closes(i)+15*day) + "  " + ends
	}
	vote := func(i int, word string) string {
		return fmt.Sprintf("%s to %s  the %s vote", clock(opens(i)), clock(closes(i)), word)
	}
	switch {
	case p.State == "initiative":
		return fmt.Sprintf("Proposal %d has %d of the %d members behind it that a vote needs", p.ID, p.Endorsements, p.EndorsementsNeeded), 0, nil
	case p.State == "review":
		return fmt.Sprintf("A jury looks at proposal %d. Everything waits for its verdict", p.ID), 0, nil
	case p.State == "passed":
		return fmt.Sprintf("Proposal %d has passed", p.ID), 0, nil
	case p.State == "queued" && p.Wait != nil && p.Wait.Done:
		return fmt.Sprintf("Proposal %d is carried out", p.ID), 0, nil
	case p.State == "queued" && p.Wait != nil:
		return fmt.Sprintf("Proposal %d has passed and waits until %s", p.ID, clock(p.Wait.ReadyAt)), p.Wait.ReadyAt, []string{"about " + clock(p.Wait.ReadyAt+day) + "  " + ends}
	case len(p.Rounds) == 0:
	case p.State == "deliberation":
		says, next = fmt.Sprintf("The members talk about proposal %d. The %s opens at %s", p.ID, map[bool]string{true: "first vote", false: "vote"}[len(p.Rounds) > 1], clock(opens(0))), opens(0)
		if len(p.Rounds) > 1 {
			return says, next, []string{vote(0, "first"), vote(1, "second"), stop(1)}
		}
		return says, next, []string{vote(0, "only"), "after it  a wait, and then " + ends}
	case p.State == "gap" && len(p.Rounds) > 1:
		return fmt.Sprintf("Proposal %d has passed its first vote. The second opens at %s", p.ID, clock(opens(1))), opens(1), []string{vote(1, "second"), stop(1)}
	case p.State == "voting" && p.Round >= 1 && int(p.Round) <= len(p.Rounds):
		i := int(p.Round) - 1
		says, next = fmt.Sprintf("Vote %d of %d on proposal %d is open until %s: %d yes, %d no", p.Round, len(p.Rounds), p.ID, clock(closes(i)), p.Rounds[i].Yes, p.Rounds[i].No), closes(i)
		if i+1 < len(p.Rounds) {
			return says, next, []string{vote(i+1, "second"), stop(i + 1)}
		}
		return says, next, nil
	}
	return fmt.Sprintf("Proposal %d stands at %q", p.ID, p.State), 0, nil
}

// ownWallet is a wallet on this computer whose vote counts, and what it sees.
type ownWallet struct {
	practiceMember
	sees *view
}

func (p *program) voters(ctx context.Context, c *chain) ([]ownWallet, error) {
	list, err := readAddresses(p.dir)
	if err != nil {
		return nil, err
	}
	var all []ownWallet
	for _, name := range slices.Sorted(maps.Keys(list)) {
		who, err := account(list[name])
		if err != nil {
			return nil, err
		}
		v, err := c.sees(ctx, p.dir, who.String())
		if err != nil {
			return nil, err
		}
		if v.Votes {
			all = append(all, ownWallet{practiceMember{Name: name, Address: who.String()}, v})
		}
	}
	if len(all) == 0 {
		return nil, fmt.Errorf("no wallet on this computer may vote on %s", c.ChainID)
	}
	// The chain's first wallet goes first, because in the founding term it alone hands on what has passed.
	slices.SortStableFunc(all, func(a, b ownWallet) int { return cmp.Compare(first(b), first(a)) })
	return all, nil
}

func first(w ownWallet) int {
	if w.sees.Founder {
		return 1
	}
	return 0
}

// leader takes an errand through its votes.
type leader struct {
	*program
	errand
	hands *crowd              // signs for the person's own wallets
	tried map[string]struct{} // an endorsement does not show in what a wallet sees, so each is tried once
	id    atomic.Uint64       // the proposal. The practice members ask for it too
	next  uint64              // when the next thing happens, as far as it is known
	began time.Time
	told  string
}

func (l *leader) say(format string, a ...any) {
	if text := printable(fmt.Sprintf(format, a...)); text != l.told {
		l.told = text
		fmt.Println(time.Now().Format("15:04 ") + text)
	}
}

// sign lets one wallet do one thing and waits for the block.
func (l *leader) sign(ctx context.Context, c *chain, w ownWallet, says string, in intent) error {
	hash, err := l.hands.act(ctx, c, &w.practiceMember, in)
	if err == nil {
		_, err = c.wait(ctx, hash)
	}
	if err != nil {
		return fmt.Errorf("%s could not: %s. The chain says: %w", w.Name, says, plain(err))
	}
	l.say("%s %s.", w.Name, says)
	return nil
}

// step does everything that can be done now. It gives how long to wait for the next look, and whether the members have
// decided and the chain knows its block.
func (l *leader) step(ctx context.Context) (wait time.Duration, done bool, err error) {
	const soon = 5 * time.Second
	c, err := dial(ctx, l.node)
	if err != nil {
		l.say("Waiting: %s", err)
		return soon, false, nil
	}
	plan, err := upgradetypes.NewQueryClient(c).CurrentPlan(ctx, &upgradetypes.QueryCurrentPlanRequest{})
	if err != nil {
		l.say("Waiting: %s", plain(err))
		return soon, false, nil
	}
	if at := plan.Plan; at != nil && l.name != "" {
		if at.Name != l.name || at.Info != l.sum {
			return 0, false, fmt.Errorf("the members decided for another program, version %s, from block %d", at.Name, at.Height)
		}
		l.say("The members have decided. The chain stops for version %s at block %d.", l.name, at.Height)
		return 0, true, nil
	}
	own, err := l.voters(ctx, c)
	if err != nil {
		l.say("Waiting: %s", err)
		return soon, false, nil
	}
	v := own[0].sees
	p, failed := l.find(v.Proposals)
	if i := slices.IndexFunc(v.Proposals, func(x proposalView) bool { return x.ID == l.id.Load() && x.Wait != nil && x.Wait.Done }); i >= 0 && l.name == "" {
		l.say("Proposal %d is carried out: %s.", l.id.Load(), l.ends)
		return 0, true, nil
	}
	if p == nil && l.id.Load() != 0 {
		why := "The members did not agree"
		if failed != nil && failed.State == "stopped" {
			why = "A jury found that it would break a promise of the Charter"
		} else if failed != nil {
			for i, r := range failed.Rounds {
				if r.Yes+r.No > 0 {
					why += fmt.Sprintf(". Vote %d: %d yes, %d no", i+1, r.Yes, r.No)
				}
			}
		}
		return 0, false, fmt.Errorf("proposal %d is over. %s. Nothing has changed, and the chain goes on. Run this again to put it before the members once more", l.id.Load(), why)
	}
	if p == nil {
		return soon, false, l.sign(ctx, c, own[0], "proposes "+l.says, intent{Do: "propose", Proposal: l.draft})
	}
	l.id.Store(p.ID)
	says, next, _ := schedule(p, v.DaySeconds, l.ends)
	l.next = next
	switch p.State {
	case "initiative":
		for _, w := range own {
			if _, ok := l.tried[w.Name]; ok || w.Address == p.Proposer {
				continue
			}
			l.tried[w.Name] = struct{}{}
			if l.sign(ctx, c, w, fmt.Sprintf("backs proposal %d", p.ID), intent{Do: "endorse", ID: p.ID}) != nil {
				continue // it has backed the proposal in an earlier run, or somebody was the last one needed
			}
		}
	case "voting":
		voted := false
		for _, w := range own {
			i := slices.IndexFunc(w.sees.Proposals, func(x proposalView) bool { return x.ID == p.ID })
			if i < 0 || w.sees.Proposals[i].Mine != "" || w.sees.Proposals[i].State != "voting" {
				continue
			}
			if err := l.sign(ctx, c, w, fmt.Sprintf("votes yes in vote %d of %d", p.Round, len(p.Rounds)), intent{Do: "vote", ID: p.ID, Choice: "yes"}); err != nil {
				l.say("%s. It tries again.", err)
			}
			voted = true
		}
		if voted {
			return soon, false, nil // the next look counts these votes
		}
	case "passed":
		if err := l.sign(ctx, c, own[0], fmt.Sprintf("hands proposal %d to the timelock", p.ID), intent{Do: "queue", ID: p.ID}); err != nil {
			l.say("%s. It tries again.", err)
		}
		return soon, false, nil
	case "queued":
		if p.Wait != nil && !p.Wait.Done && uint64(v.Time) >= p.Wait.ReadyAt {
			if err := l.sign(ctx, c, own[0], fmt.Sprintf("carries out proposal %d", p.ID), intent{Do: "carry_out", ID: p.Wait.ID}); err != nil {
				l.say("%s. It tries again.", err)
			}
			return soon, false, nil
		}
	}
	if p.State != "initiative" || time.Since(l.began) > time.Minute { // the backing itself is told already
		l.say("%s.", says)
	}
	return min(max(soon, time.Until(time.Unix(int64(next), 0))), 15*time.Second), false, nil
}

func (p *program) newVersion(ctx context.Context, name, sum, members string, look bool) error {
	if !regexp.MustCompile(`^[0-9a-f]{64}$`).MatchString(sum) {
		return errors.New("the program is named by its SHA-256, 64 signs from 0 to 9 and a to f")
	}
	return p.lead(ctx, versionErrand(name, sum), members, look)
}

// lead takes an errand to its end, and asks once before it signs.
func (p *program) lead(ctx context.Context, e errand, members string, look bool) error {
	c, err := dial(ctx, p.node)
	if err != nil {
		return err
	}
	own, err := p.voters(ctx, c)
	if err != nil {
		return err
	}
	v := own[0].sees
	at, failed := e.find(v.Proposals)
	days, votes := uint64(charterVoteDays+2), "in both votes"
	if e.name != "" {
		fmt.Printf("Version %s on %s, %s now.\n", e.name, c.ChainID, time.Now().Format("15:04"))
		fmt.Println("New code takes two votes, and two thirds of the votes each time.")
	} else {
		days, votes = ordinaryVoteDays+1, "in the vote"
		fmt.Printf("%s, on %s, %s now.\n", e.draft.Title, c.ChainID, time.Now().Format("15:04"))
		fmt.Println("It takes one vote, and more than half of the votes.")
	}
	if at != nil {
		says, _, later := schedule(at, v.DaySeconds, e.ends)
		fmt.Println("\n" + says + ".")
		for _, line := range later {
			fmt.Println("  " + line)
		}
	} else {
		if failed != nil {
			fmt.Printf("\nAn earlier try, proposal %d, did not pass. This begins a new one.\n", failed.ID)
		}
		fmt.Printf("\nNobody has proposed it yet. If it begins now, %s at about %s.\n", e.ends, clock(uint64(time.Now().Unix())+days*v.DaySeconds))
	}
	if look {
		return nil
	}
	// With real days it does what can be done today, and says when to come back.
	stays := v.DaySeconds*30 < uint64(staysFor/time.Second)

	w, err := onTerminal(p.dir)
	if err != nil {
		return err
	}
	var names []string
	for _, x := range own {
		names = append(names, x.Name)
	}
	crowdKeys, ten, lock := p.practice(members)
	if lock != nil {
		defer lock()
	}
	w.say("\nIf you say yes, this command signs these things for you and nothing else:")
	w.say("  - propose %s, if nobody has", strings.Replace(e.says, "version "+e.name, "this version", 1))
	w.say("  - back it and vote yes %s, with %s", votes, strings.Join(names, ", "))
	w.say("  - hand it on and carry it out, with %s", names[0])
	w.say("A ballot is final and public.")
	if e.sum != "" {
		w.say("The program has the SHA-256 %s.", e.sum)
	}
	if ten != nil {
		w.say("Your ten practice members back it and vote too, each as they see it.")
	}
	if stays {
		w.say("You type your passphrase once. Then leave this window open until the end. If it closes, run the same command again.")
	}
	if answer, err := w.read("\nBegin? Type yes: "); err != nil || !strings.EqualFold(answer, "yes") {
		return errors.New("nothing was sent")
	}
	// The passphrase is asked for once, and the wallets stay open for as long as this command runs.
	ring, err := w.open()
	if err != nil {
		return err
	}
	if _, err := ring.Key(names[0]); err != nil {
		return errPassphrase
	}
	l := &leader{program: p, began: time.Now(), errand: e, tried: map[string]struct{}{}, hands: &crowd{dir: p.dir, node: p.node, ring: ring}}
	if at != nil {
		l.id.Store(at.ID)
	}
	if ten != nil {
		w := &crowd{dir: members, node: p.node, members: ten, ring: crowdKeys, later: map[string]time.Time{}, only: func(s step) bool {
			return (s.Do == "endorse" || s.Do == "vote") && s.ID == l.id.Load()
		}, say: func(format string, a ...any) { fmt.Printf(time.Now().Format("15:04 ")+format+".\n", a...) }}
		ends, stop := context.WithCancel(ctx)
		defer stop()
		go func() {
			for {
				select {
				case <-ends.Done():
					return
				case <-time.After(w.round(ends)):
				}
			}
		}()
	}
	for {
		wait, done, err := l.step(ctx)
		if err != nil || done {
			return err
		}
		if !stays && wait > 5*time.Second {
			if l.next != 0 {
				fmt.Printf("Run this again at %s.\n", clock(l.next))
			}
			return nil
		}
		select {
		case <-ctx.Done():
			return errors.New("stopped. Run the same command again to go on")
		case <-time.After(wait):
		}
	}
}

// practice gives the ten practice members of this computer, if there are any and nobody else lets them act.
func (p *program) practice(dir string) (keyring.Keyring, []practiceMember, func()) {
	all, err := practiceIn(dir)
	if err != nil {
		return nil, nil, nil
	}
	lock, err := alone(filepath.Join(dir, "running"))
	if err != nil {
		return nil, nil, nil // the app lets them take part already
	}
	ring, err := practiceRing(dir)
	if err != nil {
		lock.Close()
		return nil, nil, nil
	}
	return ring, all, func() { lock.Close() }
}

func (p *program) addNewVersion(root *cobra.Command) {
	var look bool
	var members string
	c := &cobra.Command{Use: "new-version VERSION SHA256", Short: "Take a new version of the chain's program through its two votes", Args: cobra.ExactArgs(2),
		Long: "Takes a new version of the chain's program through its two votes, with every wallet on this computer that may vote.\n" +
			"It says what comes next and at what time, and does it when the time comes. Stop it and run it again as you like.\n" +
			"You rarely need it by itself: deploy/dukat-upgrade.sh runs it for you.",
		RunE: func(c *cobra.Command, a []string) error { return p.newVersion(c.Context(), a[0], a[1], members, look) }}
	c.Flags().BoolVar(&look, "look", false, "sign nothing: only say what comes next and when")
	c.Flags().StringVar(&members, "members-home", practiceHome(), "where the practice members' keys are kept")
	root.AddCommand(c)

	f := &cobra.Command{Use: "fill-pool DUKATY", Short: "Move coins of the treasury to the pool that pays the validators' jobs, through its vote", Args: cobra.ExactArgs(1),
		Long: "Takes an ordinary proposal through its vote, with every wallet on this computer that may vote: the treasury moves so many\n" +
			"dukáty to the contributor pool. Each day two thirds of a 365th of the year's pool pay the validators who did a job.\n" +
			"It says what comes next and at what time, and does it when the time comes. Stop it and run it again as you like.",
		RunE: func(c *cobra.Command, a []string) error {
			e, err := poolErrand(a[0])
			if err != nil {
				return err
			}
			return p.lead(c.Context(), e, members, look)
		}}
	f.Flags().AddFlagSet(c.Flags())
	root.AddCommand(f)
}
