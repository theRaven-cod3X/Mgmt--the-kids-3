package main

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"

	"cosmossdk.io/math"
	sdk "github.com/cosmos/cosmos-sdk/types"
)

// Juries (contracts/dao-jury): a member brings a case, a public number draws the jury, the jurors answer, and anyone
// closes the case.

const (
	juryCode  = 4
	juryLabel = "jury"
	// casesShown is the most the contract gives at once. Older cases stay on the chain.
	casesShown = 30
	// quicknet is the name of the beacon the contract trusts, the League of Entropy's.
	quicknet = "52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971"
)

// beacons are places that publish the beacon's rounds. It does not matter which one answers: the contract checks the
// signature itself. They see the number of a round and this computer's address, and nothing about the wallet.
var beacons = []string{"https://api.drand.sh", "https://api2.drand.sh", "https://api3.drand.sh", "https://drand.cloudflare.com"}

// matter is what a jury decides, the way the contract reads and writes it. Exactly one is there.
type matter struct {
	Fact   *factMatter   `json:"fact,omitempty"`
	Review *reviewMatter `json:"review,omitempty"`
	Double *doubleMatter `json:"double,omitempty"`
	Panel  *panelMatter  `json:"panel,omitempty"`
	Grant  *grantMatter  `json:"grant,omitempty"`
	Honour *honourMatter `json:"honour,omitempty"`
	Mosaic *mosaicMatter `json:"mosaic,omitempty"`
	Urgent *urgentMatter `json:"urgent,omitempty"`
}

type urgentMatter struct {
	Proposal uint64 `json:"proposal"`
	Reason   string `json:"reason"`
}

type panelMatter struct {
	Proposal uint64 `json:"proposal"`
}

type grantMatter struct {
	Grant uint64 `json:"grant"`
}

type honourMatter struct {
	To     string `json:"to"`
	Honour string `json:"honour"`
	Fact   string `json:"fact"`
}

type mosaicMatter struct {
	Term  uint32 `json:"term"`
	Entry uint32 `json:"entry"`
}

type factMatter struct {
	World string `json:"world"`
	Kind  string `json:"kind"`
	Value string `json:"value"`
}

type reviewMatter struct {
	Proposal uint64 `json:"proposal"`
	Reason   string `json:"reason"`
}

type doubleMatter struct {
	Keep  string   `json:"keep"`
	Extra []string `json:"extra"`
}

// checked gives the matter with every address in the chain's own form.
func (m *matter) checked() (*matter, error) {
	n := 0
	if m != nil {
		for _, there := range []bool{m.Fact != nil, m.Review != nil, m.Double != nil, m.Panel != nil, m.Grant != nil, m.Honour != nil, m.Mosaic != nil, m.Urgent != nil} {
			if there {
				n++
			}
		}
	}
	switch {
	case n != 1:
	case m.Fact != nil:
		return &matter{Fact: &factMatter{World: strings.TrimSpace(m.Fact.World), Kind: m.Fact.Kind, Value: strings.TrimSpace(m.Fact.Value)}}, nil
	case m.Honour != nil:
		to, err := account(m.Honour.To)
		if err != nil {
			return nil, err
		}
		return &matter{Honour: &honourMatter{To: to.String(), Honour: m.Honour.Honour, Fact: m.Honour.Fact}}, nil
	case m.Double != nil:
		keep, err := account(m.Double.Keep)
		if err != nil {
			return nil, err
		}
		out := &doubleMatter{Keep: keep.String()}
		for _, text := range m.Double.Extra {
			who, err := account(text)
			if err != nil {
				return nil, err
			}
			out.Extra = append(out.Extra, who.String())
		}
		return &matter{Double: out}, nil
	default:
		return m, nil
	}
	return nil, errors.New("a case is about one thing: a fact, a proposal, a double membership, a grant, an honour, a mosaic or an urgent repair")
}

// question puts the matter so that "true" answers it.
func (m matter) question() string {
	switch {
	case m.Fact != nil:
		return fmt.Sprintf("Is it true of this world? %s: %s", m.Fact.Kind, m.Fact.Value)
	case m.Review != nil:
		return fmt.Sprintf("Would proposal %d break a promise of the Charter?", m.Review.Proposal)
	case m.Double != nil:
		return "Does one person hold all these memberships?"
	case m.Panel != nil:
		return fmt.Sprintf("Does the citizens' panel recommend proposal %d?", m.Panel.Proposal)
	case m.Grant != nil:
		return fmt.Sprintf("Was the work of grant %d done and published?", m.Grant.Grant)
	case m.Honour != nil:
		name, _ := honourWords(m.Honour.Honour, m.Honour.Fact)
		return fmt.Sprintf("Did it really happen, what the honour %q was given for?", name)
	case m.Mosaic != nil:
		return fmt.Sprintf("Does mosaic %d keep the rules?", m.Mosaic.Entry)
	case m.Urgent != nil:
		return fmt.Sprintf("Is the new code of proposal %d so urgent that it cannot wait for two votes?", m.Urgent.Proposal)
	}
	return "A case this program does not know"
}

// about is what a juror has to look at.
func (m matter) about() []string {
	switch {
	case m.Fact != nil:
		return []string{"World " + m.Fact.World}
	case m.Review != nil:
		return []string{m.Review.Reason}
	case m.Double != nil:
		return []string{"This one stays: " + m.Double.Keep, "These would end: " + strings.Join(m.Double.Extra, ", ")}
	case m.Panel != nil:
		return []string{"A panel advises between the two votes on a change to the Charter. It decides nothing"}
	case m.Grant != nil:
		return []string{"If not, the second half goes back to the treasury"}
	case m.Honour != nil:
		_, reason := honourWords(m.Honour.Honour, m.Honour.Fact)
		return []string{reason, "Given to " + m.Honour.To}
	case m.Mosaic != nil:
		return []string{"If not, it leaves the Games. Its place in the record stays"}
	case m.Urgent != nil:
		return []string{m.Urgent.Reason, "If so, one vote of seven days decides, still by two thirds. If not, it is voted twice as always"}
	}
	return nil
}

// ---------- what a wallet can do ----------

var verdicts = map[string]string{"true": "true", "false": "false", "between": "contested", "contested": "contested"}

// juryMessage writes the chain's message for an intent about a jury.
func (c *chain) juryMessage(ctx context.Context, from sdk.AccAddress, in intent) (sdk.Msg, error) {
	var msg object
	switch in.Do {
	case "open_case":
		m, err := in.Matter.checked()
		if err != nil {
			return nil, err
		}
		msg = object{"open": object{"matter": m}}
	case "draw":
		signature, err := c.lot(ctx, in.ID)
		if err != nil {
			return nil, err
		}
		msg = object{"draw": object{"case": in.ID, "signature": signature}}
	case "seal_answer", "open_answer":
		verdict, ok := verdicts[in.Choice]
		if !ok || !saltOK(in.Salt) || in.Stage < 1 || in.Stage > 2 {
			return nil, errors.New("an answer is true, false or between")
		}
		if in.Do == "open_answer" {
			msg = object{"open_answer": object{"case": in.ID, "answer": verdict, "salt": in.Salt}}
		} else {
			msg = object{"seal": object{"case": in.ID, "hash": seal("case", in.ID, in.Stage, from.String(), verdict, in.Salt)}}
		}
	case "answer": // of a citizens' panel's member. A jury's answers go in sealed
		verdict, ok := verdicts[in.Choice]
		if !ok {
			return nil, errors.New("an answer is true, false or between")
		}
		say := object{"case": in.ID, "answer": verdict}
		if note := orNull(in.Text); note != nil { // only a panel's
			say["note"] = note
		}
		msg = object{"answer": say}
	case "close_case":
		msg = object{"close": object{"case": in.ID}}
	case "claim_pay":
		msg = object{"claim_pay": object{}}
	case "light_lantern":
		var l *lanternView
		if err := c.ask(ctx, juryCode, object{"lantern": object{"proposal": in.ID}}, &l); err != nil || l == nil {
			return nil, fmt.Errorf("proposal %d has no lantern to light", in.ID)
		}
		signature, err := roundOut(ctx, l.Round, l.RoundAt)
		if err != nil {
			return nil, err
		}
		msg = object{"light": object{"proposal": in.ID, "signature": signature}}
	case "write_against":
		msg = object{"against": object{"proposal": in.ID, "text": strings.TrimSpace(in.Text)}}
	default:
		return nil, fmt.Errorf("%q is not something this program does", in.Do)
	}
	return c.call(ctx, from, juryCode, msg)
}

// lot fetches the public number that draws the jury of this case.
func (c *chain) lot(ctx context.Context, id uint64) ([]byte, error) {
	var x caseView
	if err := c.ask(ctx, juryCode, object{"case": object{"id": id}}, &x); err != nil {
		return nil, fmt.Errorf("there is no case number %d", id)
	}
	if x.stage(); x.Stage != "lot" {
		return nil, errors.New("this jury is already drawn, or the case is over")
	}
	return roundOut(ctx, x.Round, x.RoundAt)
}

// roundOut fetches a round of the beacon, if its time has come.
func roundOut(ctx context.Context, round, at uint64) ([]byte, error) {
	if wait := time.Until(time.Unix(int64(at), 0)); wait > 0 {
		return nil, fmt.Errorf("the number for this lot comes in %d seconds. Nobody knows it before", int(wait.Seconds())+1)
	}
	return fetchRound(ctx, round)
}

func fetchRound(ctx context.Context, round uint64) ([]byte, error) {
	for _, at := range beacons {
		if signature, err := fetchRoundFrom(ctx, at, round); err == nil {
			return signature, nil
		}
	}
	return nil, fmt.Errorf("no public beacon answers with round %d. Check the internet connection and try again", round)
}

func fetchRoundFrom(ctx context.Context, at string, round uint64) ([]byte, error) {
	where, err := url.Parse(at)
	if err != nil {
		return nil, err
	}
	if ip := net.ParseIP(where.Hostname()); where.Scheme != "https" && (ip == nil || !ip.IsLoopback()) {
		return nil, errors.New("a beacon elsewhere is asked over https")
	}
	ctx, stop := context.WithTimeout(ctx, 5*time.Second)
	defer stop()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, where.JoinPath(quicknet, "public", fmt.Sprint(round)).String(), nil)
	if err != nil {
		return nil, err
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, errors.New(res.Status)
	}
	var out struct {
		Round     uint64 `json:"round"`
		Signature string `json:"signature"`
	}
	if err := json.NewDecoder(io.LimitReader(res.Body, 16<<10)).Decode(&out); err != nil {
		return nil, err
	}
	signature, err := hex.DecodeString(out.Signature)
	if err != nil || len(signature) == 0 || out.Round != round {
		return nil, errors.New("this is not the round")
	}
	return signature, nil
}

// ---------- what the chain answers ----------

type caseView struct {
	ID      uint64  `json:"id"`
	Matter  matter  `json:"matter"`
	By      string  `json:"by"`
	Round   uint64  `json:"round"`
	RoundAt uint64  `json:"round_at"`
	Closes  *uint64 `json:"closes"`
	// A jury seals its answers until SealUntil, or until all are in, and then opens them. A panel seals nothing.
	SealUntil *uint64         `json:"seal_until,omitempty"`
	Sealed    uint32          `json:"sealed,omitempty"`  // how many are in and still closed
	Redrawn   bool            `json:"redrawn,omitempty"` // too few of the first jury answered, and this is the second
	Seats     uint32          `json:"seats"`
	Needed    uint32          `json:"needed"`
	Yes       uint32          `json:"true"`
	No        uint32          `json:"false"`
	Between   uint32          `json:"between"`
	RawStage  json.RawMessage `json:"stage,omitempty"`
	Jurors    []struct {
		Addr   string  `json:"addr"`
		Answer *string `json:"answer"`
		Sealed bool    `json:"sealed"`
		Note   *string `json:"note"`
	} `json:"jurors,omitempty"`

	Stage    string   `json:"state"`             // the contract's word for where it stands
	Verdict  string   `json:"verdict,omitempty"` // of a jury that decided
	Question string   `json:"question"`
	About    []string `json:"about"`
	Juror    bool     `json:"juror"`            // this wallet sits on the jury
	Handed   bool     `json:"handed,omitempty"` // and its sealed answer is in, not opened yet
	Mine     string   `json:"mine,omitempty"`   // and gave this answer
	Advice   []string `json:"advice,omitempty"` // what a panel's members wrote
}

// lanternView is the case against a proposal, and the member the lot gave it to.
type lanternView struct {
	Round     uint64 `json:"round"`
	RoundAt   uint64 `json:"round_at"`
	Bearer    string `json:"bearer,omitempty"`
	Text      string `json:"text,omitempty"`
	Written   uint64 `json:"written,omitempty"`
	Open      bool   `json:"open"`       // somebody can still draw the member, or the member can still write a first text
	FinalFrom uint64 `json:"final_from"` // the vote opens, and a text stays as it is
	Mine      bool   `json:"mine,omitempty"`
}

// lookAtLanterns asks about the proposals whose vote is still to come or open. Juries from before the lantern do not
// know the question.
func (c *chain) lookAtLanterns(ctx context.Context, v *view) error {
	for i := range v.Proposals {
		p := &v.Proposals[i]
		if !slices.Contains([]string{"deliberation", "voting", "gap", "review"}, p.State) {
			continue
		}
		if err := c.ask(ctx, juryCode, object{"lantern": object{"proposal": p.ID}}, &p.Lantern); err != nil {
			if strings.Contains(err.Error(), "unknown variant") {
				return nil
			}
			return err
		}
		if l := p.Lantern; l != nil {
			l.Mine = v.Address != "" && l.Bearer == v.Address
		}
	}
	return nil
}

// words says who writes against the proposal, and what is there. now is the chain's clock.
func (l *lanternView) words(id uint64, now int64) string {
	switch {
	case l.Text != "":
		return "The case against, by a member drawn by lot (" + l.Bearer + "): " + printable(l.Text)
	case l.Mine && l.Open:
		return fmt.Sprintf("The lot gave you the lantern: write the best case against it with \"jury against WALLET %d TEXT\"", id)
	case l.Bearer != "":
		return "The lot chose " + l.Bearer + " to write the best case against it. Nothing is there yet, and the vote does not wait"
	case l.Open && now >= int64(l.RoundAt):
		return fmt.Sprintf("Anyone can now draw the member who writes the case against it: \"jury lantern WALLET %d\"", id)
	case l.Open:
		return "The lot will choose a member to write the best case against it"
	}
	return "Nobody wrote a case against it"
}

// stage reads "lot" or {"decided":{"verdict":"true"}}.
func (x *caseView) stage() {
	if json.Unmarshal(x.RawStage, &x.Stage) == nil {
		return
	}
	var more map[string]struct{ Verdict string }
	x.Stage = "unknown"
	if json.Unmarshal(x.RawStage, &more) == nil {
		for word, with := range more {
			x.Stage, x.Verdict = word, with.Verdict
		}
	}
}

type juriesView struct {
	Seats uint32     `json:"seats"`
	Days  uint64     `json:"days"`
	Kinds []string   `json:"kinds"`
	Cases []caseView `json:"cases"` // the newest first
	// Pay for jury duty, in dukáty. On a chain begun before there was pay, all of it is empty.
	Pay   string `json:"pay,omitempty"`   // what a juror who answers gets for a new case. Nothing until a vote names it
	Owed  string `json:"owed,omitempty"`  // what waits for this wallet
	Purse string `json:"purse,omitempty"` // what the juries' contract holds to pay with
	Short bool   `json:"short,omitempty"` // the purse holds less than the jurors are owed together

	share   string // the rules a vote on the pay keeps as they are
	address string // the contract's, for a vote that fills its purse
}

// payRules writes the juries' rules with a new pay, the way the timelock reads them.
func (j *juriesView) payRules(dukaty string) (string, error) {
	pay := math.ZeroInt()
	if strings.TrimSpace(dukaty) != "0" {
		n, err := amount(dukaty)
		if err != nil {
			return "", err
		}
		pay = n.Amount
	}
	if j.share == "" {
		return "", errors.New("this practice chain's juries know no pay. It came with a newer version of the chain's program")
	}
	rules := object{"seats": j.Seats, "days": j.Days, "share": j.share, "pay": pay.String()}
	text, err := json.Marshal([]object{{"set_jury_rules": object{"rules": rules}}})
	return string(text), err
}

// lookAtJuries leaves the view without juries on a chain begun before there were any.
func (c *chain) lookAtJuries(ctx context.Context, v *view) error {
	if ok, err := c.has(ctx, juryCode, juryLabel); err != nil || !ok {
		return err
	}
	var config struct {
		Rules struct {
			Seats uint32    `json:"seats"`
			Days  uint64    `json:"days"`
			Share string    `json:"share"`
			Pay   *math.Int `json:"pay"`
		} `json:"rules"`
		Kinds []string `json:"kinds"`
	}
	if err := c.ask(ctx, juryCode, object{"config": object{}}, &config); err != nil {
		return err
	}
	j := &juriesView{Seats: config.Rules.Seats, Days: config.Rules.Days, Kinds: config.Kinds, Cases: []caseView{}}
	if config.Rules.Pay != nil { // older juries have no pay, and no question about it
		j.share, j.Pay = config.Rules.Share, inDukaty(*config.Rules.Pay)
		at, err := c.contract(ctx, juryCode)
		if err != nil {
			return err
		}
		j.address = at
		who := v.Address
		if who == "" {
			who = j.address // any address: without a wallet only the purse is shown
		}
		var pay struct {
			Owed      math.Int `json:"owed"`
			OwedToAll math.Int `json:"owed_to_all"`
			Purse     math.Int `json:"purse"`
		}
		if err := c.ask(ctx, juryCode, object{"pay": object{"addr": who}}, &pay); err != nil {
			return err
		}
		j.Purse, j.Short = inDukaty(pay.Purse), pay.Purse.LT(pay.OwedToAll)
		if v.Address != "" && pay.Owed.IsPositive() {
			j.Owed = inDukaty(pay.Owed)
		}
	}
	if err := c.ask(ctx, juryCode, object{"cases": object{"limit": casesShown}}, &j.Cases); err != nil {
		return err
	}
	for i := range j.Cases {
		x := &j.Cases[i]
		x.stage()
		x.Question, x.About = x.Matter.question(), x.Matter.about()
		for _, juror := range x.Jurors {
			if juror.Note != nil {
				x.Advice = append(x.Advice, *juror.Note)
			}
			if v.Address != "" && juror.Addr == v.Address {
				x.Juror, x.Handed = true, juror.Sealed
				if juror.Answer != nil {
					x.Mine = *juror.Answer
				}
			}
		}
		x.RawStage, x.Jurors = nil, nil
	}
	v.Juries = j
	return c.lookAtLanterns(ctx, v)
}

// draw is which jury of the case answers now: the first, or the second after a silent one. A seal names it.
func (x *caseView) draw() uint8 {
	if x.Redrawn {
		return 2
	}
	return 1
}

// secretAnswer fills in what only the key can: the salt of a juror's answer, and on opening the answer itself.
func (c *chain) secretAnswer(ctx context.Context, s *signer, me string, in *intent) error {
	var x caseView
	if err := c.ask(ctx, juryCode, object{"case": object{"id": in.ID}}, &x); err != nil {
		return fmt.Errorf("there is no case number %d", in.ID)
	}
	in.Stage = x.draw()
	salted := func(verdict string) (err error) {
		in.Choice = verdict
		in.Salt, err = s.salt(c.ChainID, "case", in.ID, in.Stage, verdict)
		return err
	}
	if in.Do == "seal_answer" {
		verdict, ok := verdicts[in.Choice]
		if !ok {
			return errors.New("an answer is true, false or between")
		}
		return salted(verdict)
	}
	var handedIn *string
	if err := c.ask(ctx, juryCode, object{"sealed": object{"case": in.ID, "juror": me}}, &handedIn); err != nil {
		return err
	}
	if handedIn == nil {
		return errors.New("this wallet has no sealed answer there that is still closed")
	}
	for _, verdict := range []string{"true", "false", "contested"} {
		if err := salted(verdict); err != nil {
			return err
		}
		if seal("case", in.ID, in.Stage, me, verdict, in.Salt) == *handedIn {
			return nil
		}
	}
	return errors.New("this answer was sealed with another program, and only that one can open it")
}

// sitting says in words where a case is and what happens next.
func (x *caseView) sitting(now time.Time) string {
	at := func(s uint64) string { return time.Unix(int64(s), 0).Format("2 January, 15:04:05") }
	switch x.Stage {
	case "lot":
		if now.Unix() < int64(x.RoundAt) {
			return "The number that draws the jury comes on " + at(x.RoundAt)
		}
		return "The number is out. The next step is \"jury draw\""
	case "open":
		second := ""
		if x.Redrawn {
			second = "Too few of the first jury answered. "
		}
		if x.SealUntil != nil {
			return fmt.Sprintf("%sThe jurors seal their answers until %s. %d of %d are in, and %d must agree", second, at(*x.SealUntil), x.Sealed, x.Seats, x.Needed)
		}
		if x.Closes != nil {
			return fmt.Sprintf("%sThe jury answers until %s. %d of %d must agree", second, at(*x.Closes), x.Needed, x.Seats)
		}
	case "opening":
		if x.Closes != nil {
			return fmt.Sprintf("The jurors open their answers (\"jury open\") until %s. %d are still closed, and %d of %d must agree", at(*x.Closes), x.Sealed, x.Needed, x.Seats)
		}
	case "ready":
		return "The next step is \"jury close\""
	case "lapsed":
		return "Over without a verdict, because no jury was drawn or two of them stayed silent"
	case "decided":
		switch x.Verdict {
		case "true":
			return "The jury says yes"
		case "false":
			return "The jury says no"
		case "contested":
			return "The jury did not agree"
		}
	}
	return "Its state is \"" + x.Stage + "\""
}

// payWords says what jury duty pays and whether the purse can pay it.
func (j *juriesView) payWords() string {
	switch {
	case j.Pay == "":
		return "This chain's juries know no pay."
	case j.Pay == "0 DUKT":
		return "Jury duty is not paid until the members vote an amount (\"propose --jury-pay\")."
	case j.Short:
		return fmt.Sprintf("A juror who answers is paid %s for a case. The juries' purse holds %s, less than the jurors are owed. The members fill it by vote (\"propose --fill-juries\").", j.Pay, j.Purse)
	}
	return fmt.Sprintf("A juror who answers is paid %s for a case. The juries' purse holds %s.", j.Pay, j.Purse)
}
