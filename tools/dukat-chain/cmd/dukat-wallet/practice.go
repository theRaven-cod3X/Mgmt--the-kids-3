package main

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/spf13/cobra"

	"github.com/cosmos/cosmos-sdk/crypto/keyring"
)

// Practice members are ten made-up members of a practice chain, so one person can try a vote that is lost, a Senate and
// a jury. This program holds their keys and acts for them. Each has a character that everybody can read, and nothing
// about them is hidden. They only ever do what a member can do: they send no coins and carry out no decision.
//
// Their keys lie open in a folder of their own, because nobody types a passphrase for them. That is good enough for
// test coins, and the reason why no person's wallet belongs there.

type practiceMember struct {
	Name      string `json:"name"`
	Character string `json:"character"`
	Address   string `json:"address,omitempty"`

	seat      uint32  // the field they stand for in the Senate
	statement string  // what they say as a candidate
	patience  float64 // how much of the time for something passes before they do it
	rival     int     // from 1: waits for a person who stands, and stands for the same seat
	tidies    bool    // draws lots, counts and closes what is over
	forgets   bool
}

var practiceMembers = []practiceMember{
	{Name: "alma", Character: "says yes to nearly everything", seat: 14, patience: 0.05,
		statement: "Everyone should try things out. I want lessons that begin with a question."},
	{Name: "bruno", Character: "counts every coin, and says no when the treasury pays", seat: 9, patience: 0.15, rival: 1,
		statement: "I ask what it costs before I ask what it brings."},
	{Name: "cora", Character: "reads the reasons, and says no when there are hardly any", seat: 26, patience: 0.25,
		statement: "Whoever wants a yes should be able to say why."},
	{Name: "david", Character: "guards the Charter, and says no to every change to it", seat: 10, patience: 0.3, rival: 2,
		statement: "Rules are worth something when they do not change every week."},
	{Name: "ema", Character: "likes good reasons, and forgets about half of the votes", seat: 21, patience: 0.5, forgets: true,
		statement: "I will bring music. If I remember."},
	{Name: "felix", Character: "waits, and then votes with the majority", seat: 24, patience: 0.8, rival: 3,
		statement: "I listen first. Most people together know more than I do."},
	{Name: "greta", Character: "says no to most things, and to all without good reasons", seat: 15, patience: 0.2,
		statement: "Somebody has to ask whether we need this at all."},
	{Name: "hugo", Character: "decides each time anew, and hardly ever trusts what has no reasons", seat: 2, patience: 0.4, rival: 4,
		statement: "I look at every question as if it were the first one."},
	{Name: "iris", Character: "follows the Senate's advice, and abstains without any", seat: 5, patience: 0.6,
		statement: "The people who studied a question should be heard."},
	{Name: "jonas", Character: "keeps things tidy: draws lots, counts and closes, and likes good reasons", seat: 8, patience: 0.1, rival: 5, tidies: true,
		statement: "I make sure that what we began also ends."},
}

// enoughReasons is how many letters of explanation most of them want to read.
const enoughReasons = 60

// chance is a number from 0 to 1 that looks like luck and is the same after a restart.
func (m *practiceMember) chance(about ...any) float64 {
	sum := sha256.Sum256(fmt.Appendf(nil, "%s %v", m.Name, about))
	return float64(binary.BigEndian.Uint32(sum[:4])) / (1 << 32)
}

// opinion is what this member thinks of a proposal: yes, no or abstain.
func (m *practiceMember) opinion(v *view, p *proposalView) string {
	reasons := utf8.RuneCountInString(strings.TrimSpace(p.Summary)) >= enoughReasons
	when := func(yes bool) string {
		if yes {
			return "yes"
		}
		return "no"
	}
	switch m.Name {
	case "bruno":
		return when(!slices.ContainsFunc(p.Actions, func(raw json.RawMessage) bool {
			var does map[string]json.RawMessage
			_ = json.Unmarshal(raw, &does)
			return does["spend"] != nil || does["programme"] != nil || does["stake_treasury"] != nil || does["fund_reserve"] != nil || does["post_task"] != nil
		}))
	case "cora", "ema", "jonas":
		return when(reasons)
	case "david":
		return when(p.Kind != "charter")
	case "felix":
		if p.Round < 1 || int(p.Round) > len(p.Rounds) {
			return "abstain" // a secret vote has no majority to follow
		}
		switch now := p.Rounds[p.Round-1]; {
		case p.Secret != nil || now.Yes == now.No:
			return "abstain"
		default:
			return when(now.Yes > now.No)
		}
	case "greta":
		return when(reasons && m.chance(v.ChainID, p.ID) > 0.85)
	case "hugo":
		return when(m.chance(v.ChainID, p.ID) > 0.5 && (reasons || m.chance(v.ChainID, p.ID) > 0.9))
	case "iris":
		yes, no := v.advice(p.ID)
		if yes == no {
			return "abstain"
		}
		return when(yes > no)
	}
	return "yes"
}

// advice counts the senators for and against a proposal.
func (v *view) advice(id uint64) (yes, no int) {
	if v.Senate == nil {
		return 0, 0
	}
	var said struct {
		Positions []struct {
			Stance string `json:"stance"`
		} `json:"positions"`
	}
	_ = json.Unmarshal(v.Senate.Opinions[id], &said)
	for _, p := range said.Positions {
		switch p.Stance {
		case "for":
			yes++
		case "against":
			no++
		}
	}
	return yes, no
}

// step is one thing a practice member does now, and the line that tells about it.
type step struct {
	intent
	says string
	key  string // the same thing is not tried again right away
}

// next lists what this member does now, given what the chain shows them. ours are the addresses of all practice
// members, so that they know who is a person.
func (m *practiceMember) next(v *view, ours map[string]bool) (all []step) {
	add := func(says string, in intent) {
		all = append(all, step{in, says, fmt.Sprint(in.Do, " ", in.ID, " ", in.Stage, " ", in.To, " ", in.Seat)})
	}
	// waited tells whether enough of a stretch of time has passed for this member.
	waited := func(from, to uint64) bool {
		return float64(v.Time) >= float64(from)+m.patience*(float64(to)-float64(from))
	}
	forgot := func(about ...any) bool { return m.forgets && m.chance(v.ChainID, "forgets", about) < 0.5 }

	for i := range v.Proposals {
		p := &v.Proposals[i]
		switch p.State {
		case "initiative":
			if p.Proposer != v.Address && v.Votes { // to back it only means that everybody should vote on it
				add(fmt.Sprintf("backs proposal %d, so that there is a vote", p.ID), intent{Do: "endorse", ID: p.ID})
			}
		case "deliberation", "gap":
			if s := v.Senate; s == nil || s.Seat == nil || !s.Steers || strings.Contains(string(s.Opinions[p.ID]), v.Address) {
				continue
			}
			switch m.opinion(v, p) {
			case "yes":
				add(fmt.Sprintf("advises for proposal %d as a senator", p.ID), intent{Do: "position", ID: p.ID, Choice: "for", Text: "I am a practice member who " + m.Character + "."})
			case "no":
				add(fmt.Sprintf("advises against proposal %d as a senator", p.ID), intent{Do: "position", ID: p.ID, Choice: "against", Text: "I am a practice member who " + m.Character + "."})
			}
		case "voting":
			if !v.Votes || p.Mine != "" || p.Handed || p.Round < 1 || int(p.Round) > len(p.Rounds) || forgot("vote", p.ID, p.Round) {
				continue
			}
			if r := p.Rounds[p.Round-1]; !waited(r.Opens, r.Closes) {
				continue
			}
			vote := intent{Do: "vote", ID: p.ID, Choice: m.opinion(v, p), Stage: p.Round}
			if p.Secret != nil {
				vote.Do = "seal_vote"
				add(fmt.Sprintf("hands in a sealed ballot on proposal %d", p.ID), vote)
				continue
			}
			add(fmt.Sprintf("votes %s on proposal %d", vote.Choice, p.ID), vote)
		case "opening":
			if p.Handed && !p.Shown {
				add(fmt.Sprintf("opens the ballot on proposal %d", p.ID), intent{Do: "open_vote", ID: p.ID})
			}
		}
	}
	for i := range v.Proposals {
		p := &v.Proposals[i]
		switch l := p.Lantern; {
		case l == nil || !l.Open:
		case l.Mine:
			add(fmt.Sprintf("writes the case against proposal %d", p.ID), intent{Do: "write_against", ID: p.ID,
				Text: "I am a practice member who " + m.Character + ". Ask what it costs, who carries it, and what happens if we do nothing."})
		case m.tidies && l.Bearer == "" && uint64(v.Time) >= l.RoundAt+v.DaySeconds:
			add(fmt.Sprintf("lights the lantern of proposal %d", p.ID), intent{Do: "light_lantern", ID: p.ID})
		}
	}
	if v.Juries != nil {
		for i := range v.Juries.Cases {
			x := &v.Juries.Cases[i]
			switch {
			case x.Stage == "open" && x.Juror && x.Mine == "" && !x.Handed && x.Closes != nil && !forgot("jury", x.ID):
				until := *x.Closes
				if x.SealUntil != nil {
					until = *x.SealUntil
				}
				if !waited(*x.Closes-min(*x.Closes, v.Juries.Days*v.DaySeconds), until) {
					continue
				}
				answer := intent{Do: "seal_answer", ID: x.ID, Choice: m.verdict(v, x), Stage: x.draw()}
				if x.Matter.Panel != nil {
					answer.Do, answer.Text = "answer", "I am a practice member who "+m.Character+"."
					add(fmt.Sprintf("answers %q in case %d", answer.Choice, x.ID), answer)
					continue
				}
				add(fmt.Sprintf("hands in a sealed answer in case %d", x.ID), answer)
			case x.Stage == "opening" && x.Handed:
				add(fmt.Sprintf("opens the answer in case %d", x.ID), intent{Do: "open_answer", ID: x.ID, Stage: x.draw()})
			case m.tidies && x.Stage == "lot" && uint64(v.Time) >= x.RoundAt+v.DaySeconds:
				add(fmt.Sprintf("draws the jury of case %d", x.ID), intent{Do: "draw", ID: x.ID})
			case m.tidies && x.Stage == "ready":
				add(fmt.Sprintf("closes case %d", x.ID), intent{Do: "close_case", ID: x.ID})
			}
		}
	}
	if s := v.Senate; s != nil {
		for i := range s.Elections {
			m.elect(v, &s.Elections[i], ours, waited, forgot, add)
		}
		for _, p := range s.Petitions {
			if s.Seat != nil && s.Steers && (len(p.Answer) == 0 || string(p.Answer) == "null") && waited(p.At, p.Due) {
				add(fmt.Sprintf("answers petition %d as a senator", p.ID), intent{Do: "answer_petition", ID: p.ID,
					Text: "I am a practice member who " + m.Character + ". I read your letter, and a person should answer it properly."})
			}
		}
	}
	return all
}

// verdict is a guess. A practice member cannot look a fact up, so mostly the case goes the way that changes least.
func (m *practiceMember) verdict(v *view, x *caseView) string {
	usual, other := "true", "false"
	if x.Matter.Review != nil || x.Matter.Double != nil {
		usual, other = other, usual
	}
	switch luck := m.chance(v.ChainID, "case", x.ID); {
	case luck < 0.75:
		return usual
	case luck < 0.95:
		return other
	}
	return "between"
}

// elect does this member's part in an election.
func (m *practiceMember) elect(v *view, e *electionView, ours map[string]bool, waited func(from, to uint64) bool, forgot func(...any) bool, add func(string, intent)) {
	id := uint64(e.ID)
	switch e.State {
	case "nominations":
		standing := false
		var people []candidateView
		for _, x := range e.Candidates {
			switch {
			case x.StoodDown:
			case x.Addr == v.Address:
				standing = true
			default:
				if !ours[x.Addr] {
					people = append(people, x)
				}
				if !x.Backed && x.Endorsements < x.Needed && v.Votes {
					add(fmt.Sprintf("backs %s for %s", x.Name, seatName(x.Seat)), intent{Do: "endorse_candidate", ID: id, To: x.Addr})
				}
			}
		}
		if standing || v.Senate.Seat != nil && e.Occasion != "term" {
			return
		}
		seat := m.seat
		if m.rival > 0 {
			// The first person who stands gets the first two rivals, the next one the next two.
			if at := (m.rival - 1) / 2; at < len(people) {
				seat = people[at].Seat
			} else if v.Time < int64(e.Opens+(e.Closes-e.Opens)*3/5) {
				return
			}
		}
		if slices.Contains(e.Seats, seat) && waited(e.Opens, e.Opens+(e.Closes-e.Opens)/5) {
			add("stands for "+seatName(seat), intent{Do: "stand", ID: id, Seat: seat, Name: m.shown(), Text: m.statement + " I am not a person. I am a practice member who " + m.Character + "."})
		}
	case "voting":
		from, to := e.Closes, e.VotesEnd
		if e.Vote == 2 {
			from, to = e.OpenedBy, e.RunoffEnds
		}
		if !e.May || e.Handed || !waited(from, to) || forgot("election", id, e.Vote) {
			return
		}
		if paper := m.paper(v, e); paper != "" {
			add(fmt.Sprintf("hands in a sealed ballot in election %d", id), intent{Do: "seal_ballot", ID: id, Stage: e.Vote, Ballot: paper})
		}
	case "opening":
		if e.Handed && !e.Shown && !forgot("open", id, e.Vote) {
			add(fmt.Sprintf("opens the ballot of election %d", id), intent{Do: "open_ballot", ID: id, Stage: e.Vote})
		}
	case "ready":
		if m.tidies {
			add(fmt.Sprintf("counts election %d", id), intent{Do: "count", ID: id})
		}
	}
	for _, l := range e.Lots {
		if m.tidies && !l.Drawn && uint64(v.Time) >= l.RoundAt+v.DaySeconds {
			add(fmt.Sprintf("draws the lot that breaks a tie in election %d", id), intent{Do: "draw_election", ID: id, Stage: l.Stage})
		}
	}
}

// shown is how a practice member's name stands on a ballot, so that nobody takes them for a person.
func (m *practiceMember) shown() string {
	return strings.ToUpper(m.Name[:1]) + m.Name[1:] + " (practice member)"
}

// paper fills in a ballot. In the first vote each candidate gets a yes or not, in a runoff one of the two gets the vote.
func (m *practiceMember) paper(v *view, e *electionView) string {
	likes := func(x candidateView) float64 {
		if x.Addr == v.Address {
			return 1
		}
		return m.chance(v.ChainID, "likes", e.ID, x.Number)
	}
	var parts []string
	for _, seat := range e.Seats {
		var on []candidateView
		for _, x := range e.Candidates {
			if x.Seat == seat && !x.StoodDown && x.Endorsements >= x.Needed {
				on = append(on, x)
			}
		}
		var names []string
		if e.Vote == 1 {
			for _, x := range on {
				if likes(x) > 0.4 {
					names = append(names, fmt.Sprint(x.Number))
				}
			}
		} else {
			on = slices.DeleteFunc(on, func(x candidateView) bool {
				return !slices.ContainsFunc(e.Results, func(r seatResult) bool { return r.Seat == seat && slices.Contains(r.Runoff, x.Number) })
			})
			if len(on) > 0 {
				names = append(names, fmt.Sprint(slices.MaxFunc(on, func(a, b candidateView) int {
					if likes(a) < likes(b) {
						return -1
					}
					return 1
				}).Number))
			}
		}
		if len(on) > 0 {
			parts = append(parts, fmt.Sprintf("%d=%s", seat, strings.Join(names, ",")))
		}
	}
	return strings.Join(parts, ";")
}

// ---------- their folder ----------

func practiceRing(dir string) (keyring.Keyring, error) {
	if err := notOnServer(); err != nil {
		return nil, err
	}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	c, _, _, err := language()
	if err != nil {
		return nil, err
	}
	return keyring.New(prefix, keyring.BackendTest, dir, nil, c)
}

// makePractice makes the members that are not there yet. Their secret words are never shown and never kept.
func makePractice(dir string) ([]practiceMember, error) {
	ring, err := practiceRing(dir)
	if err != nil {
		return nil, err
	}
	list, err := readAddresses(dir)
	if err != nil {
		return nil, err
	}
	for _, m := range practiceMembers {
		if list[m.Name] != "" {
			continue
		}
		words, err := newWords()
		if err != nil {
			return nil, err
		}
		if _, err := store(dir, ring, m.Name, strings.Join(words, " ")); err != nil {
			return nil, err
		}
	}
	return practiceIn(dir)
}

func practiceIn(dir string) ([]practiceMember, error) {
	list, err := readAddresses(dir)
	if err != nil {
		return nil, err
	}
	all := slices.Clone(practiceMembers)
	for i := range all {
		if all[i].Address = list[all[i].Name]; all[i].Address == "" {
			return nil, errors.New("there are no practice members here yet. Make them with \"dukat-wallet practice make\"")
		}
	}
	return all, nil
}

// ---------- acting ----------

// crowd is the ten at work.
type crowd struct {
	dir, node string
	members   []practiceMember
	ring      keyring.Keyring
	say       func(string, ...any)
	later     map[string]time.Time // what not to try again before then
	told      string               // the last trouble, so that it is told once
	only      func(step) bool      // if set, they do nothing else
}

func (w *crowd) trouble(err error) {
	if text := printable(err.Error()); text != w.told {
		w.told = text
		w.say("Waiting: %s", text)
	}
}

// round lets each member do at most one thing, and says how long to wait for the next round.
func (w *crowd) round(ctx context.Context) time.Duration {
	const soon = 15 * time.Second
	c, err := dial(ctx, w.node)
	if err != nil {
		w.trouble(err)
		return soon
	}
	ours := map[string]bool{}
	for _, m := range w.members {
		ours[m.Address] = true
	}
	day, here := uint64(0), 0
	for i := range w.members {
		m := &w.members[i]
		v, err := c.sees(ctx, w.dir, m.Address)
		if err != nil {
			w.trouble(err)
			return soon
		}
		day = v.DaySeconds
		if !v.Member {
			continue
		}
		here++
		for _, s := range m.next(v, ours) {
			key := c.ChainID + " " + m.Name + " " + s.key
			if time.Now().Before(w.later[key]) || w.only != nil && !w.only(s) {
				continue
			}
			// If it works, the next look shows it. Until then, and after a refusal, it is left alone for a while.
			w.later[key] = time.Now().Add(max(time.Minute, min(time.Hour, 2*time.Duration(v.DaySeconds)*time.Second)))
			if _, err := w.act(ctx, c, m, s.intent); err != nil {
				if s.Do != "endorse" { // the view does not show whom a member backed, so after a restart they try again
					w.say("%s could not: %s. The chain says: %s", m.Name, s.says, printable(plain(err).Error()))
				}
				continue
			}
			w.say("%s %s", m.Name, s.says)
			break
		}
	}
	if here == 0 {
		w.trouble(fmt.Errorf("no practice member belongs to %s. They join in its first block, or by a vote", c.ChainID))
	} else {
		w.told = ""
	}
	return max(soon, min(5*time.Minute, time.Duration(day/20)*time.Second))
}

// sees is what a practice member needs to know, and nothing about coins.
func (c *chain) sees(ctx context.Context, dir, address string) (*view, error) {
	who, err := account(address)
	if err != nil {
		return nil, err
	}
	status, err := c.Client.Status(ctx)
	if err != nil {
		return nil, errors.New("the node does not answer")
	}
	v := &view{ChainID: c.ChainID, Address: address, Height: status.SyncInfo.LatestBlockHeight, Time: status.SyncInfo.LatestBlockTime.Unix()}
	for _, look := range []func() error{
		func() error { return c.lookAtAssembly(ctx, who, v) },
		func() error { return c.lookAtJuries(ctx, v) },
		func() error { return c.lookAtSenate(ctx, v) },
		func() error { return v.remember(dir) },
	} {
		if err := look(); err != nil {
			return nil, err
		}
	}
	return v, nil
}

// act signs and sends one thing, and gives the hash of the transaction.
func (w *crowd) act(ctx context.Context, c *chain, m *practiceMember, in intent) (string, error) {
	who, err := account(m.Address)
	if err != nil {
		return "", err
	}
	s, err := signerIn(w.ring, m.Name, who)
	if err != nil {
		return "", err
	}
	if isSecret(in.Do) {
		if err := c.secret(ctx, s, w.dir, who, &in); err != nil {
			return "", err
		}
	}
	if tx, err := c.unnamed(ctx, in); err != nil {
		return "", err
	} else if tx != nil {
		key := voteKey(c.ChainID, m.Address, in)
		hash, err := c.sendBallot(w.dir, key, tx)
		if err != nil {
			return "", err
		}
		return hash, openedOne(w.dir, key)
	}
	msgs, err := c.messages(ctx, who, in)
	if err != nil {
		return "", err
	}
	d, err := c.prepare(ctx, s.public, msgs...)
	if err != nil {
		return "", err
	}
	signature, err := s.sign(d)
	if err != nil {
		return "", err
	}
	return c.send(d.Body, d.AuthInfo, signature)
}

func practiceHome() string {
	home, _ := os.UserHomeDir()
	return filepath.Join(home, ".dukat-practice-members")
}

func (p *program) addPractice(root *cobra.Command) {
	var dir string
	add := group(root, "practice", "Ten made-up members who vote beside you on a practice chain",
		"Ten made-up members for a practice chain, so one person can try votes, a Senate and juries. They are no people.\n"+
			"They have keys of their own, apart from your wallets, and only ever act as members: they send no coins.")
	parent, _, _ := root.Find([]string{"practice"})
	parent.PersistentFlags().StringVar(&dir, "members-home", practiceHome(), "where the practice members' keys are kept")
	add("make", "Make them once, and print their addresses for MEMBERS", cobra.NoArgs, func(context.Context, []string) error {
		all, err := makePractice(dir)
		if err != nil {
			return err
		}
		var at []string
		for _, m := range all {
			at = append(at, m.Address)
		}
		fmt.Println(strings.Join(at, " "))
		return nil
	})
	var asJSON bool
	add("list", "Show who they are and how they vote", cobra.NoArgs, func(context.Context, []string) error {
		all, err := practiceIn(dir)
		if err != nil {
			return err
		}
		if asJSON {
			return json.NewEncoder(os.Stdout).Encode(all)
		}
		return table(func(row func(...string)) {
			for _, m := range all {
				row(m.Name, m.Character, m.Address)
			}
		})
	})
	list, _, _ := parent.Find([]string{"list"})
	list.Flags().BoolVar(&asJSON, "json", false, "for a program")
	add("run", "Let them take part until you stop it with Ctrl+C", cobra.NoArgs, func(ctx context.Context, _ []string) error {
		all, err := practiceIn(dir)
		if err != nil {
			return err
		}
		lock, err := alone(filepath.Join(dir, "running"))
		if err != nil {
			if errors.Is(err, errTaken) {
				return errors.New("the practice members are at work already")
			}
			return fmt.Errorf("the practice members cannot begin: %w", err)
		}
		defer lock.Close()
		ring, err := practiceRing(dir)
		if err != nil {
			return err
		}
		w := &crowd{dir: dir, node: p.node, members: all, ring: ring, later: map[string]time.Time{}, say: func(format string, a ...any) {
			fmt.Printf(time.Now().Format("15:04:05 ")+format+"\n", a...)
		}}
		w.say("Ten practice members take part now. Stop them with Ctrl+C.")
		for {
			wait := w.round(ctx)
			select {
			case <-ctx.Done():
				return nil
			case <-time.After(wait):
			}
		}
	})
}
