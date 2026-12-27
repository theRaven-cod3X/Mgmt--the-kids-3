package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"

	"cosmossdk.io/math"

	wasmtypes "github.com/CosmWasm/wasmd/x/wasm/types"

	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/cosmos/cosmos-sdk/types/tx/signing"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// The Senate (contracts/dao-senate) and the common life (contracts/dao-civic): elections under seal, what senators
// write, petitions, the emergency pause, grants, honours and the Games of Life. The contracts' answers go on to the app
// and the page as they are, with what this wallet may want to know beside them.

const (
	senateCode  = 5
	senateLabel = "senate"
	civicCode   = 6
	civicLabel  = "civic"
)

// seatNames are the Senate's seats, in the Charter's order. Seat 1 is mathematics (public/governance.js).
var seatNames = []string{"Mathematics", "Physics and astronomy", "Chemistry and materials", "Life sciences", "Earth, climate and environment",
	"Medicine and health", "Computing and artificial intelligence", "Engineering and technology", "Economics and work", "Law and justice",
	"Politics and public service", "Psychology and the mind", "Society and anthropology", "Education and teaching", "Philosophy and ethics",
	"History and heritage", "Languages and translation", "Faiths and beliefs", "Literature and poetry", "Visual arts", "Music",
	"Stage, film and dance", "Architecture and design", "Games and sport", "Food, farming and crafts", "Journalism and media",
	"Children and future generations"}

func seatName(n uint32) string {
	if n < 1 || int(n) > len(seatNames) {
		return fmt.Sprintf("seat %d", n)
	}
	return fmt.Sprintf("seat %d, %s", n, seatNames[n-1])
}

// ---------- what a wallet can do ----------

func orNull(text string) any {
	if text = strings.TrimSpace(text); text == "" {
		return nil
	}
	return text
}

var stances = []string{"for", "against", "amended", "interest"}

// daoMessage writes the chain's message for an intent about the Senate or the common life. It gives nil for another.
func (c *chain) daoMessage(ctx context.Context, from sdk.AccAddress, in intent) (sdk.Msg, error) {
	senate := func(msg object) (sdk.Msg, error) { return c.call(ctx, from, senateCode, msg) }
	civic := func(msg object) (sdk.Msg, error) { return c.call(ctx, from, civicCode, msg) }
	person := func(then func(string) (sdk.Msg, error)) (sdk.Msg, error) {
		who, err := account(in.To)
		if err != nil {
			return nil, err
		}
		return then(who.String())
	}
	say := strings.TrimSpace(in.Text)
	switch in.Do {
	case "stand":
		return senate(object{"stand": object{"election": in.ID, "seat": in.Seat, "name": strings.TrimSpace(in.Name), "statement": say, "link": orNull(in.Link)}})
	case "stand_down":
		return senate(object{"stand_down": object{"election": in.ID}})
	case "endorse_candidate":
		return person(func(who string) (sdk.Msg, error) {
			return senate(object{"endorse": object{"election": in.ID, "candidate": who}})
		})
	case "seal_ballot":
		if in.Ballot == "" || !saltOK(in.Salt) {
			return nil, errors.New("this ballot is empty")
		}
		hash, err := c.sealOn(ctx, "election", in.ID, in.Stage, from.String(), in.Ballot, in.Salt)
		if err != nil {
			return nil, err
		}
		return senate(object{"seal": object{"election": in.ID, "hash": hash}})
	case "open_ballot":
		return senate(object{"open": object{"election": in.ID, "ballot": in.Ballot, "salt": in.Salt}})
	case "seal_vote":
		if !slices.Contains(choices, in.Choice) || !saltOK(in.Salt) {
			return nil, errors.New("a vote is yes, no or abstain")
		}
		hash, err := c.sealOn(ctx, "proposal", in.ID, 1, from.String(), in.Choice, in.Salt)
		if err != nil {
			return nil, err
		}
		return c.call(ctx, from, assemblyCode, object{"seal": object{"id": in.ID, "hash": hash}})
	case "open_vote":
		return c.call(ctx, from, assemblyCode, object{"open": object{"id": in.ID, "choice": in.Choice, "salt": in.Salt}})
	case "draw_election":
		signature, err := c.electionLot(ctx, in.ID, in.Stage)
		if err != nil {
			return nil, err
		}
		return senate(object{"draw": object{"election": in.ID, "stage": in.Stage, "signature": signature}})
	case "count":
		return senate(object{"count": object{"election": in.ID}})
	case "position":
		if !slices.Contains(stances, in.Choice) {
			return nil, errors.New("a position is for, against, amended or interest")
		}
		return senate(object{"position": object{"proposal": in.ID, "stance": in.Choice, "reasons": say}})
	case "suggest":
		if in.Proposal == nil {
			return nil, errors.New("a suggestion needs its own wording")
		}
		p := in.Proposal
		return senate(object{"suggest": object{"proposal": in.ID, "title": p.Title, "summary": p.Summary, "link": orNull(p.Link), "reasons": say}})
	case "accept":
		return person(func(who string) (sdk.Msg, error) {
			return senate(object{"accept": object{"proposal": in.ID, "by": who}})
		})
	case "petition":
		return senate(object{"petition": object{"text": say, "link": orNull(in.Link)}})
	case "answer_petition":
		return senate(object{"answer": object{"petition": in.ID, "text": say}})
	case "publish":
		if in.Choice != "agenda" && in.Choice != "report" {
			return nil, errors.New("the Senate publishes an agenda or a report")
		}
		return senate(object{"publish": object{"paper": in.Choice, "text": say, "link": orNull(in.Link)}})
	case "pause":
		return senate(object{"pause": object{"reason": say}})
	case "lift":
		return senate(object{"lift": object{}})
	case "resign":
		return senate(object{"resign": object{}})
	case "release":
		return senate(object{"release": object{"seat": in.Seat}})

	case "deliver":
		return civic(object{"deliver": object{"grant": in.ID, "link": strings.TrimSpace(in.Link)}})
	case "settle":
		return civic(object{"settle": object{"grant": in.ID}})
	case "claim", "renounce":
		return civic(object{in.Do: object{"honour": in.Honour, "fact": in.Fact}})
	case "watch":
		return civic(object{"watch": object{}})
	case "enter":
		return civic(object{"enter": object{"event": in.Choice, "world": strings.TrimSpace(in.World)}})
	case "mosaic":
		return civic(object{"mosaic": object{"title": strings.TrimSpace(in.Name), "squares": in.Big}})
	case "approve":
		return civic(object{"approve": object{"entries": append([]uint32{}, in.Entries...)}})
	case "draw_games":
		signature, err := c.gamesLot(ctx, in.ID)
		if err != nil {
			return nil, err
		}
		return civic(object{"draw": object{"term": in.ID, "signature": signature}})
	}
	return nil, nil
}

func (c *chain) electionLot(ctx context.Context, id uint64, stage uint8) ([]byte, error) {
	var e electionView
	if err := c.ask(ctx, senateCode, object{"election": object{"id": id}}, &e); err != nil {
		return nil, err
	}
	for _, l := range e.Lots {
		if l.Stage == stage && !l.Drawn {
			return lotAt(ctx, l.Round, l.RoundAt)
		}
	}
	return nil, errors.New("there is no tie to break in this election")
}

func (c *chain) gamesLot(ctx context.Context, term uint64) ([]byte, error) {
	var g gamesView
	if err := c.ask(ctx, civicCode, object{"games": object{"term": term}}, &g); err != nil {
		return nil, err
	}
	if len(g.Tie) != 2 {
		return nil, errors.New("there is no tie to break in these Games")
	}
	return lotAt(ctx, g.Tie[0], g.Tie[1])
}

func lotAt(ctx context.Context, round, at uint64) ([]byte, error) {
	if wait := time.Until(time.Unix(int64(at), 0)); wait > 0 {
		return nil, fmt.Errorf("the number for this lot comes in %d seconds. Nobody knows it before", int(wait.Seconds())+1)
	}
	return fetchRound(ctx, round)
}

// ---------- the sealed ballot ----------

var choices = []string{"yes", "no", "abstain"}

// seal is what a member hands in while a secret vote is open: life::seal in contracts/dao-common.
func seal(vote string, id uint64, stage uint8, voter, ballot, salt string) string {
	return fmt.Sprintf("%x", sha256.Sum256(fmt.Appendf(nil, "%s\n%d\n%d\n%s\n%s\n%s", vote, id, stage, voter, ballot, salt)))
}

func saltOK(salt string) bool {
	data, err := hex.DecodeString(salt)
	return err == nil && len(data) == 32 && hex.EncodeToString(data) == salt
}

// salt is the secret of one ballot. The wallet's own key makes it, and makes the same one again when the ballot is
// opened, so nothing has to be kept. The text it signs is no transaction and cannot be used as one.
func (s *signer) salt(chainID, vote string, id uint64, stage uint8, ballot string) (string, error) {
	signature, _, err := s.ring.Sign(s.name, fmt.Appendf(nil, "dukat-ballot/1\n%s\n%s\n%d\n%d", chainID, vote, id, stage), signing.SignMode_SIGN_MODE_DIRECT)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%x", sha256.Sum256(append(append(signature, '\n'), ballot...))), nil
}

func isSecret(do string) bool {
	return slices.Contains([]string{"seal_ballot", "open_ballot", "seal_vote", "open_vote", "seal_answer", "open_answer"}, do)
}

// secret fills in what only the key can: the salt of a ballot, and on opening what was in it.
func (c *chain) secret(ctx context.Context, s *signer, dir string, who sdk.AccAddress, in *intent) (err error) {
	me := who.String()
	if in.Do == "seal_answer" || in.Do == "open_answer" {
		return c.secretAnswer(ctx, s, me, in)
	}
	if in.Do == "seal_vote" || in.Do == "open_vote" {
		in.Stage = 1
		if in.Do == "seal_vote" {
			in.Salt, err = s.salt(c.ChainID, "proposal", in.ID, 1, in.Choice)
			return err
		}
		var handedIn *string
		if err := c.ask(ctx, assemblyCode, object{"sealed": object{"id": in.ID, "voter": me}}, &handedIn); err != nil {
			return err
		}
		if handedIn == nil {
			return errors.New("this wallet has no sealed ballot there that is still closed")
		}
		for _, in.Choice = range choices {
			if in.Salt, err = s.salt(c.ChainID, "proposal", in.ID, 1, in.Choice); err != nil {
				return err
			}
			if mine, err := c.sealOn(ctx, "proposal", in.ID, 1, me, in.Choice, in.Salt); err != nil {
				return err
			} else if mine == *handedIn {
				return nil
			}
		}
		return errors.New("this ballot was sealed with another program, and only that one can open it")
	}
	var e electionView
	if err := c.ask(ctx, senateCode, object{"election": object{"id": in.ID}}, &e); err != nil {
		return err
	}
	state, stage := e.state()
	in.Stage = stage
	if in.Do == "seal_ballot" {
		if state != "voting" {
			return errors.New("no vote is open in this election now")
		}
		if in.Ballot == "" {
			return errors.New("this ballot is empty")
		}
		if in.Salt, err = s.salt(c.ChainID, "election", in.ID, stage, in.Ballot); err != nil {
			return err
		}
		// Only a help for later: with the same choices the ballot opens without it.
		return keepBallot(dir, ballotKey(c.ChainID, me, in.ID, stage), in.Ballot)
	}
	if state != "opening" {
		return errors.New("ballots are opened in the days after a vote has closed")
	}
	if in.Ballot == "" {
		kept, err := keptBallots(dir)
		if err != nil {
			return err
		}
		if in.Ballot = kept[ballotKey(c.ChainID, me, in.ID, stage)]; in.Ballot == "" {
			return errors.New("this computer does not remember what was on the ballot. Fill in the same paper again, and it opens")
		}
	}
	if in.Salt, err = s.salt(c.ChainID, "election", in.ID, stage, in.Ballot); err != nil {
		return err
	}
	var b ballotView
	if err := c.ask(ctx, senateCode, object{"ballot": object{"election": in.ID, "voter": me}}, &b); err != nil {
		return err
	}
	if h := b.Seals[stage-1]; h == nil {
		return errors.New("this wallet handed in no ballot in that vote")
	} else if mine, err := c.sealOn(ctx, "election", in.ID, stage, me, in.Ballot, in.Salt); err != nil {
		return err
	} else if *h != mine {
		return errors.New("this is not what you sealed. Fill in the paper as you did then")
	}
	return nil
}

func ballotKey(chainID, who string, election uint64, stage uint8) string {
	return fmt.Sprintf("%s %s election %d vote %d", chainID, who, election, stage)
}

// ballots.json remembers what this computer sealed until the ballot is opened, and which ones it opened. It is as private as
// this folder.
func keptBallots(dir string) (map[string]string, error) {
	list := map[string]string{}
	data, err := os.ReadFile(filepath.Join(dir, "ballots.json"))
	if errors.Is(err, os.ErrNotExist) {
		return list, nil
	}
	if err != nil {
		return nil, err
	}
	return list, json.Unmarshal(data, &list)
}

func keepBallot(dir, key, ballot string) error {
	return changeBallots(dir, func(list map[string]string) { list[key] = ballot })
}

func changeBallots(dir string, change func(map[string]string)) error {
	list, err := keptBallots(dir)
	if err != nil {
		return err
	}
	change(list)
	data, err := json.MarshalIndent(list, "", "  ")
	if err != nil {
		return err
	}
	at := filepath.Join(dir, "ballots.json")
	if err := os.WriteFile(at+".new", append(data, '\n'), 0o600); err != nil {
		return err
	}
	return os.Rename(at+".new", at)
}

// inside says what the message itself cannot show: what is on a ballot that is about to be sealed, and who a candidate is.
func (c *chain) inside(ctx context.Context, in intent) (string, error) {
	switch in.Do {
	case "seal_vote", "open_vote", "seal_answer":
		return "Inside is: " + in.Choice, nil
	case "seal_ballot", "open_ballot", "endorse_candidate":
		var e electionView
		if err := c.ask(ctx, senateCode, object{"election": object{"id": in.ID}}, &e); err != nil {
			return "", err
		}
		if in.Do != "endorse_candidate" {
			return "Inside is:\n" + e.read(in.Ballot), nil
		}
		for _, x := range e.Candidates {
			if x.Addr == strings.TrimSpace(in.To) {
				return "This is " + printable(x.Name) + ", for " + seatName(x.Seat), nil
			}
		}
	}
	return "", nil
}

// read says in words what a ballot such as "3=1,4;14=" means.
func (e *electionView) read(ballot string) string {
	var lines []string
	for _, part := range strings.Split(ballot, ";") {
		seat, numbers, _ := strings.Cut(part, "=")
		n, _ := strconv.ParseUint(seat, 10, 32)
		var names []string
		for _, text := range strings.Split(numbers, ",") {
			for _, x := range e.Candidates {
				if fmt.Sprint(x.Number) == text {
					names = append(names, printable(x.Name))
				}
			}
		}
		line := "nobody"
		if len(names) > 0 {
			line = strings.Join(names, ", ")
		}
		name := seatName(uint32(n))
		lines = append(lines, strings.ToUpper(name[:1])+name[1:]+": "+line)
	}
	return strings.Join(lines, "\n")
}

// ---------- free votes ----------

// decides tells whether these messages only speak to the DAO's own contracts and bring no coins. The treasury pays the
// fee of such a transaction for a member (app/free.go).
func (c *chain) decides(ctx context.Context, msgs []sdk.Msg) (bool, error) {
	if ok, err := c.has(ctx, senateCode, senateLabel); err != nil || !ok {
		return false, err
	}
	for _, msg := range msgs {
		call, ok := msg.(*wasmtypes.MsgExecuteContract)
		if !ok || !call.Funds.IsZero() {
			return false, nil
		}
		ours := false
		for code := uint64(membersCode); code <= civicCode; code++ {
			at, err := c.contract(ctx, code)
			if err != nil {
				return false, err
			}
			ours = ours || at == call.Contract
		}
		if !ours {
			return false, nil
		}
	}
	return len(msgs) > 0, nil
}

// has tells whether the chain began with this contract. On an older chain a vote may have started another one from the
// same number of code.
func (c *chain) has(ctx context.Context, code uint64, label string) (bool, error) {
	at, err := c.contract(ctx, code)
	if errors.Is(err, errNoContract) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	about, err := wasmtypes.NewQueryClient(c).ContractInfo(ctx, &wasmtypes.QueryContractInfoRequest{Address: at})
	if err != nil {
		return false, plain(err)
	}
	return about.Label == label, nil
}

// ---------- what the chain answers ----------

type holderView struct {
	Addr string  `json:"addr"`
	Name string  `json:"name"`
	From uint64  `json:"from"`
	Left *uint64 `json:"left"`
}

type seatView struct {
	Seat   uint32      `json:"seat"`
	Name   string      `json:"name"` // of the field
	Holder *holderView `json:"holder"`
}

type candidateView struct {
	Number       uint32  `json:"number"`
	Addr         string  `json:"addr"`
	Seat         uint32  `json:"seat"`
	Name         string  `json:"name"`
	Statement    string  `json:"statement"`
	Link         *string `json:"link"`
	Endorsements uint64  `json:"endorsements"`
	Needed       uint64  `json:"needed"`
	StoodDown    bool    `json:"stood_down"`
	Approvals    uint64  `json:"approvals"`
	RunoffVotes  uint64  `json:"runoff_votes"`
	Backed       bool    `json:"backed"` // by this wallet
}

type seatResult struct {
	Seat          uint32          `json:"seat"`
	Ballots       uint64          `json:"ballots"`
	RunoffBallots uint64          `json:"runoff_ballots"`
	Runoff        []uint32        `json:"runoff"`
	RawOutcome    json.RawMessage `json:"outcome,omitempty"`
	State         string          `json:"state"`         // open, tie, empty or won
	Won           uint32          `json:"won,omitempty"` // the candidate's number
}

type electionView struct {
	ID             uint32          `json:"id"`
	Occasion       string          `json:"occasion"`
	Term           uint32          `json:"term"`
	Seats          []uint32        `json:"seats"`
	Opens          uint64          `json:"opens"`
	Closes         uint64          `json:"closes"`
	VotesEnd       uint64          `json:"votes_end"`
	OpenedBy       uint64          `json:"opened_by"`
	RunoffEnds     uint64          `json:"runoff_ends"`
	RunoffOpenedBy uint64          `json:"runoff_opened_by"`
	TakesSeat      uint64          `json:"takes_seat"`
	RawStage       json.RawMessage `json:"stage,omitempty"`
	Candidates     []candidateView `json:"candidates"`
	Results        []seatResult    `json:"results"`
	Sealed         [2]uint64       `json:"sealed"`
	Opened         [2]uint64       `json:"opened"`
	Lots           []struct {
		Stage   uint8  `json:"stage"`
		Round   uint64 `json:"round"`
		RoundAt uint64 `json:"round_at"`
		Drawn   bool   `json:"drawn"`
	} `json:"lots"`

	State string `json:"state"`          // soon, nominations, voting, opening, ready or counted
	Vote  uint8  `json:"vote,omitempty"` // 1, or 2 for the runoff
	// This wallet's part in the vote that is open now, or was last.
	May    bool   `json:"may"`
	Handed bool   `json:"handed"`         // a sealed ballot is in
	Shown  bool   `json:"shown"`          // and it is opened
	Kept   string `json:"kept,omitempty"` // what this computer remembers of it
}

type ballotView struct {
	May    bool       `json:"may"`
	Seals  [2]*string `json:"seals"`
	Opened [2]bool    `json:"opened"`
}

// state reads "soon" or {"voting":{"stage":1}}.
func (e *electionView) state() (string, uint8) {
	var word string
	if json.Unmarshal(e.RawStage, &word) == nil {
		return word, 1
	}
	var more map[string]struct{ Stage uint8 }
	if json.Unmarshal(e.RawStage, &more) == nil {
		for word, with := range more {
			return word, with.Stage
		}
	}
	return "unknown", 1
}

func (r *seatResult) read() {
	if json.Unmarshal(r.RawOutcome, &r.State) != nil {
		var more map[string]struct{ Number uint32 }
		_ = json.Unmarshal(r.RawOutcome, &more)
		for word, with := range more {
			r.State, r.Won = word, with.Number
		}
	}
	r.RawOutcome = nil
}

type pauseView struct {
	Paused      bool     `json:"paused"`
	Until       uint64   `json:"until"`
	Reason      string   `json:"reason"`
	Ratified    bool     `json:"ratified"`
	NextFrom    uint64   `json:"next_from"`
	Asked       []uint32 `json:"asked"`
	AskedReason string   `json:"asked_reason"`
	Needed      uint32   `json:"needed"`
}

type petitionView struct {
	ID     uint64          `json:"id"`
	By     string          `json:"by"`
	Text   string          `json:"text"`
	Link   *string         `json:"link"`
	At     uint64          `json:"at"`
	Due    uint64          `json:"due"`
	Answer json.RawMessage `json:"answer"`
}

type senateView struct {
	Founder    string          `json:"founder"`
	Founding   bool            `json:"founding"`
	Term       uint32          `json:"term"`
	TermStarts uint64          `json:"term_starts"`
	TermEnds   uint64          `json:"term_ends"`
	Seated     uint32          `json:"seated"`
	Rules      json.RawMessage `json:"rules"`

	Seats     []seatView                 `json:"seats"`
	Elections []electionView             `json:"elections"` // the newest first
	Opinions  map[uint64]json.RawMessage `json:"opinions"`  // on the proposals that are still talked or voted about
	Petitions []petitionView             `json:"petitions"`
	Papers    json.RawMessage            `json:"papers"`
	Pause     pauseView                  `json:"pause"`

	// This wallet: the seat it holds, the one it won for the next term, and whether it speaks for the Senate now.
	Seat   *uint32 `json:"seat"`
	Next   *uint32 `json:"next"`
	Steers bool    `json:"steers"`
}

// electionsShown is enough for the last Senate's election, this one's, and what fell empty between.
const electionsShown = 6

func (c *chain) lookAtSenate(ctx context.Context, v *view) error {
	if ok, err := c.has(ctx, senateCode, senateLabel); err != nil || !ok {
		return err
	}
	s := &senateView{Opinions: map[uint64]json.RawMessage{}}
	ask := func(question object, answer any) error { return c.ask(ctx, senateCode, question, answer) }
	if err := errors.Join(ask(object{"config": object{}}, s), ask(object{"seats": object{}}, &s.Seats), ask(object{"pause": object{}}, &s.Pause),
		ask(object{"elections": object{"limit": electionsShown}}, &s.Elections), ask(object{"papers": object{"limit": 10}}, &s.Papers),
		ask(object{"petitions": object{"limit": 20}}, &s.Petitions)); err != nil {
		return err
	}
	for i := range s.Seats {
		s.Seats[i].Name = seatNames[s.Seats[i].Seat-1]
	}
	if v.Address != "" {
		if err := ask(object{"office": object{"addr": v.Address}}, s); err != nil {
			return err
		}
	}
	for i := range s.Elections {
		e := &s.Elections[i]
		e.State, e.Vote = e.state()
		e.RawStage = nil
		for n := range e.Results {
			e.Results[n].read()
		}
		if v.Address == "" || e.State == "soon" || e.State == "counted" {
			continue
		}
		var b ballotView
		if err := ask(object{"ballot": object{"election": e.ID, "voter": v.Address}}, &b); err != nil {
			return err
		}
		if e.Vote >= 1 && e.Vote <= 2 {
			e.May, e.Handed, e.Shown = b.May, b.Seals[e.Vote-1] != nil, b.Opened[e.Vote-1]
		}
		if e.State != "nominations" {
			continue
		}
		for n := range e.Candidates {
			x := &e.Candidates[n]
			if err := ask(object{"endorsed": object{"election": e.ID, "candidate": x.Addr, "member": v.Address}}, &x.Backed); err != nil {
				return err
			}
		}
	}
	for _, p := range v.Proposals {
		if !slices.Contains([]string{"initiative", "deliberation", "voting", "gap", "opening", "review"}, p.State) {
			continue
		}
		var opinion json.RawMessage
		if err := ask(object{"opinion": object{"proposal": p.ID}}, &opinion); err != nil {
			return err
		}
		s.Opinions[p.ID] = opinion
	}
	v.Senate = s
	return nil
}

// remember adds what this computer sealed and opened.
func (v *view) remember(dir string) error {
	if v.Senate == nil || v.Address == "" {
		return nil
	}
	kept, err := keptBallots(dir)
	if err != nil {
		return err
	}
	for i := range v.Senate.Elections {
		e := &v.Senate.Elections[i]
		key := ballotKey(v.ChainID, v.Address, uint64(e.ID), e.Vote)
		e.Shown = e.Shown || kept[key+openedMark] != ""
		if e.Handed && !e.Shown {
			e.Kept = kept[key]
		}
	}
	for i := range v.Proposals {
		p := &v.Proposals[i]
		p.Shown = p.Handed && kept[voteKey(v.ChainID, v.Address, intent{Do: "open_vote", ID: p.ID})+openedMark] != ""
	}
	return nil
}

type gamesView struct {
	Term     uint32 `json:"term"`
	Opens    uint64 `json:"opens"`
	Closes   uint64 `json:"closes"`
	On       bool   `json:"on"`
	LongLife []struct {
		By          string `json:"by"`
		World       string `json:"world"`
		Generations uint64 `json:"generations"`
		Cells       uint32 `json:"cells"`
		At          uint64 `json:"at"`
	} `json:"long_life"`
	SharedWorld []struct {
		World       string   `json:"world"`
		Members     []string `json:"members"`
		Generations uint64   `json:"generations"`
		Last        uint64   `json:"last"`
	} `json:"shared_world"`
	Mosaics []struct {
		ID        uint32 `json:"id"`
		By        string `json:"by"`
		Title     string `json:"title"`
		Squares   string `json:"squares"`
		Approvals uint64 `json:"approvals"`
		Struck    bool   `json:"struck"`
	} `json:"mosaics"`
	BestMosaic *uint32  `json:"best_mosaic"`
	Tie        []uint64 `json:"tie"`

	Approved []uint32 `json:"approved"` // by this wallet
}

type grantView struct {
	ID              uint64  `json:"id"`
	Seat            uint32  `json:"seat"`
	To              string  `json:"to"`
	Amount          string  `json:"amount"`
	Purpose         string  `json:"purpose"`
	Granted         uint64  `json:"granted"`
	Due             uint64  `json:"due"`
	Link            *string `json:"link"`
	ObjectionsUntil *uint64 `json:"objections_until"`
	Stage           string  `json:"stage"`
}

type honourView struct {
	To     string  `json:"to"`
	Honour string  `json:"honour"`
	Fact   string  `json:"fact"`
	At     uint64  `json:"at"`
	Ended  *string `json:"ended"`
	Name   string  `json:"name"`
	For    string  `json:"for"`
}

type civicView struct {
	Rules struct {
		FieldsShare   math.LegacyDec `json:"fields_share"`
		MaxGrantShare math.LegacyDec `json:"max_grant_share"`
		GamesDays     uint64         `json:"games_days"`
	} `json:"rules"`
	Games    []gamesView  `json:"games"` // this term's, and the ones before it
	Grants   []grantView  `json:"grants"`
	Honours  []honourView `json:"honours"`   // this wallet's
	Earned   []honourView `json:"earned"`    // what the record shows and this wallet has not taken
	Watching bool         `json:"watching"`  // this wallet's validator keeps the watch in this term
	MayWatch bool         `json:"may_watch"` // it could still begin
}

// watchDays is how long after a term begins a validator may still begin the watch.
const watchDays = 30

func (c *chain) lookAtCivic(ctx context.Context, v *view) error {
	if v.Senate == nil {
		return nil
	}
	if ok, err := c.has(ctx, civicCode, civicLabel); err != nil || !ok {
		return err
	}
	o := &civicView{Games: []gamesView{}, Grants: []grantView{}, Honours: []honourView{}, Earned: []honourView{}}
	ask := func(question object, answer any) error { return c.ask(ctx, civicCode, question, answer) }
	if err := errors.Join(ask(object{"config": object{}}, o), ask(object{"grants": object{"limit": 30}}, &o.Grants)); err != nil {
		return err
	}
	for i := range o.Grants {
		if n, ok := math.NewIntFromString(o.Grants[i].Amount); ok {
			o.Grants[i].Amount = inDukaty(n)
		}
	}
	term := v.Senate.Term
	for t := term; ; t-- {
		var g gamesView
		if err := ask(object{"games": object{"term": t}}, &g); err != nil {
			return err
		}
		if v.Address != "" {
			if err := ask(object{"approvals": object{"term": t, "addr": v.Address}}, &g.Approved); err != nil {
				return err
			}
		}
		o.Games = append(o.Games, g)
		if t == 0 || term-t == 1 {
			break
		}
	}
	if v.Address != "" {
		if err := ask(object{"honours_of": object{"addr": v.Address}}, &o.Honours); err != nil {
			return err
		}
		for i := range o.Honours {
			o.Honours[i].words()
		}
		if err := ask(object{"watching": object{"term": term, "addr": v.Address}}, &o.Watching); err != nil {
			return err
		}
		who, err := account(v.Address)
		if err != nil {
			return err
		}
		mine := sdk.ValAddress(who).String()
		keeps := slices.ContainsFunc(v.Validators, func(x validatorView) bool { return x.Operator == mine && !x.Jailed })
		o.MayWatch = keeps && !o.Watching && uint64(v.Time) < v.Senate.TermStarts+watchDays*v.DaySeconds
		if err := c.earned(ctx, v, o, keeps); err != nil {
			return err
		}
	}
	v.Civic = o
	return nil
}

// earned finds what this wallet could take an honour for. The contract looks again when it does.
func (c *chain) earned(ctx context.Context, v *view, o *civicView, keeps bool) error {
	add := func(honour, fact string) {
		if !slices.ContainsFunc(o.Honours, func(h honourView) bool { return h.Honour == honour && h.Fact == fact }) {
			h := honourView{To: v.Address, Honour: honour, Fact: fact}
			h.words()
			o.Earned = append(o.Earned, h)
		}
	}
	if v.Juries != nil {
		for _, x := range v.Juries.Cases {
			if x.Stage == "decided" && x.Mine != "" {
				if x.Matter.Panel != nil {
					add("panelist", fmt.Sprint("panel:", x.ID))
				} else {
					add("juror", fmt.Sprint("jury:", x.ID))
				}
			}
		}
	}
	for _, g := range o.Grants {
		if g.To == v.Address && g.Stage == "paid" {
			add("grantee", fmt.Sprint("grant:", g.ID))
		}
	}
	for t := uint32(0); t < v.Senate.Term; t++ {
		fact := fmt.Sprint("term:", t)
		if t > 0 {
			var served bool
			if err := c.ask(ctx, senateCode, object{"served": object{"addr": v.Address, "term": t}}, &served); err != nil {
				return err
			}
			if served {
				add("senator", fact)
			}
		}
		var watched bool
		if err := c.ask(ctx, civicCode, object{"watching": object{"term": t, "addr": v.Address}}, &watched); err != nil {
			return err
		}
		if watched && keeps {
			add("validator", fact)
		}
	}
	for _, g := range o.Games {
		if uint64(v.Time) < g.Closes {
			continue
		}
		fact, played := fmt.Sprint("games:", g.Term), false
		for i, l := range g.LongLife {
			if l.By == v.Address {
				if played = true; i == 0 {
					add("wreath", fact+":long-life")
				}
			}
		}
		for i, w := range g.SharedWorld {
			if slices.Contains(w.Members, v.Address) {
				if played = true; i == 0 {
					add("wreath", fact+":shared-world")
				}
			}
		}
		for _, m := range g.Mosaics {
			if m.By == v.Address && !m.Struck {
				if played = true; g.BestMosaic != nil && *g.BestMosaic == m.ID {
					add("wreath", fact+":mosaic")
				}
			}
		}
		if played {
			add("player", fact)
		}
	}
	return nil
}

// ---------- in words ----------

var honourNames = map[string]string{"juror": "The pebble", "panelist": "The panel", "senator": "The seat", "validator": "The watch",
	"translator": "The bridge", "grantee": "The work", "player": "The starting line", "wreath": "The wreath", "founder": "The first day"}

func (h *honourView) words() {
	h.Name, h.For = honourWords(h.Honour, h.Fact)
}

func termWords(text string) string {
	if text == "0" {
		return "the founding term"
	}
	return "term " + text
}

// honourWords gives an honour's name and what it was given for.
func honourWords(honour, fact string) (name, reason string) {
	name = honourNames[honour]
	if name == "" {
		name = honour
	}
	about, rest, _ := strings.Cut(fact, ":")
	switch about {
	case "jury":
		return name, "For sitting on the jury of case " + rest
	case "panel":
		return name, "For the citizens' panel of case " + rest
	case "grant":
		return name, "For the work of grant " + rest
	case "genesis":
		return name, "For beginning this chain"
	case "term":
		if honour == "validator" {
			return name, "For keeping the chain through " + termWords(rest)
		}
		return name, "For a whole term in the Senate, " + termWords(rest)
	case "games":
		term, event, won := strings.Cut(rest, ":")
		if !won {
			return name, "For taking part in the Games of Life of " + termWords(term)
		}
		return name, "For winning the " + map[string]string{"long-life": "long life", "shared-world": "shared world", "mosaic": "mosaic"}[event] + " in the Games of Life of " + termWords(term)
	}
	return name, "For " + fact
}

// daoInWords says what a call to the Senate, the common life or a secret vote does. It gives "" for another one.
func daoInWords(raw []byte) string {
	var m struct {
		Stand *struct {
			Election        uint64
			Seat            uint32
			Name, Statement string
		}
		StandDown *struct{ Election uint64 } `json:"stand_down"`
		Endorse   *struct {
			Election  *uint64
			Candidate string
		}
		Seal       *struct{ Election, ID, Case *uint64 }
		OpenAnswer *struct {
			Case   uint64
			Answer string
		} `json:"open_answer"`
		Leave, Stay *struct{}
		Light       *struct{ Proposal uint64 }
		Against     *struct {
			Proposal uint64
			Text     string
		}
		ClaimPay *struct{} `json:"claim_pay"`
		Open     *struct {
			Election, ID   *uint64
			Ballot, Choice string
		}
		Draw *struct {
			Election, Term *uint64
		}
		Count    *struct{ Election uint64 }
		Position *struct {
			Proposal        uint64
			Stance, Reasons string
		}
		Suggest *struct {
			Proposal                uint64
			Title, Summary, Reasons string
		}
		Accept *struct {
			Proposal uint64
			By       string
		}
		Petition *struct{ Text string }
		Answer   *struct {
			Petition *uint64
			Text     string
			Case     uint64
			Note     *string
			Answer   string
		}
		Publish *struct{ Paper, Text string }
		Pause   *struct{ Reason string }
		Lift    *struct{}
		Resign  *struct{}
		Release *struct{ Seat uint32 }
		Deliver *struct {
			Grant uint64
			Link  string
		}
		Settle          *struct{ Grant uint64 }
		Claim, Renounce *struct{ Honour, Fact string }
		Watch           *struct{}
		Enter           *struct{ Event, World string }
		Mosaic          *struct{ Title string }
		Approve         *struct{ Entries []uint32 }
	}
	if json.Unmarshal(raw, &m) != nil {
		return ""
	}
	honour := func(h, fact string) string {
		name, reason := honourWords(h, fact)
		return fmt.Sprintf("%q. %s", name, printable(reason))
	}
	switch {
	case m.Stand != nil:
		return fmt.Sprintf("Stand for %s in election %d as %q. Everyone can read this: %s", seatName(m.Stand.Seat), m.Stand.Election, printable(m.Stand.Name), printable(m.Stand.Statement))
	case m.StandDown != nil:
		return fmt.Sprintf("Take your candidacy in election %d back", m.StandDown.Election)
	case m.Endorse != nil && m.Endorse.Election != nil:
		return fmt.Sprintf("Back %s in election %d. Everyone can see it, and it cannot be taken back", m.Endorse.Candidate, *m.Endorse.Election)
	case m.Seal != nil && m.Seal.Election != nil:
		return fmt.Sprintf("Hand in a sealed ballot in election %d. Nobody can read it before you open it, and you have to open it in the week after the vote, or it does not count", *m.Seal.Election)
	case m.Seal != nil && m.Seal.ID != nil:
		return fmt.Sprintf("Hand in a sealed ballot on proposal %d. Nobody can read it before you open it, and you have to open it in the week after the vote, or it does not count", *m.Seal.ID)
	case m.Seal != nil && m.Seal.Case != nil:
		return fmt.Sprintf("Hand in your sealed answer in case %d. Nobody can read it before you open it, and you have to open it once the time to seal is over, or it does not count", *m.Seal.Case)
	case m.OpenAnswer != nil:
		return fmt.Sprintf("Open your answer in case %d, so it counts. From then on it is final, and everyone can read it: %s", m.OpenAnswer.Case, printable(m.OpenAnswer.Answer))
	case m.ClaimPay != nil:
		return "Take your pay for jury duty, as far as the juries' purse holds it. The rest stays owed"
	case m.Light != nil:
		return fmt.Sprintf("Bring the public number that draws the member who writes the case against proposal %d", m.Light.Proposal)
	case m.Against != nil:
		return fmt.Sprintf("Write the case against proposal %d. You can change it until the vote opens, and everyone can read it: %s", m.Against.Proposal, printable(m.Against.Text))
	case m.Leave != nil:
		return "Leave the DAO. You lose your vote at once. If you hold a seat in the Senate, anyone can then empty it, and a validator's licence runs to its end and is not renewed. Your coins, your stake and your worlds stay yours. To come back you join like anyone new"
	case m.Stay != nil:
		return "Say that you stay a member. The game's server can then no longer end your membership"
	case m.Open != nil && m.Open.Election != nil:
		return fmt.Sprintf("Open your ballot in election %d, so it counts. From then on everyone can read it: %s", *m.Open.Election, printable(m.Open.Ballot))
	case m.Open != nil && m.Open.ID != nil:
		return fmt.Sprintf("Open your ballot on proposal %d, so it counts. From then on everyone can read it: %s", *m.Open.ID, printable(m.Open.Choice))
	case m.Draw != nil && m.Draw.Election != nil:
		return fmt.Sprintf("Bring the public number that breaks the tie in election %d", *m.Draw.Election)
	case m.Draw != nil && m.Draw.Term != nil:
		return "Bring the public number that breaks the tie between the mosaics"
	case m.Count != nil:
		return fmt.Sprintf("Count election %d and give the winners their seats", m.Count.Election)
	case m.Position != nil:
		side := map[string]string{"for": "for it", "against": "against it", "amended": "for it with another wording", "interest": "a conflict of interest, so you stay out"}[m.Position.Stance]
		return fmt.Sprintf("Say where you stand on proposal %d: %s. %s", m.Position.Proposal, side, printable(m.Position.Reasons))
	case m.Suggest != nil:
		return fmt.Sprintf("Suggest another wording for proposal %d: %s\n%s\nWhy: %s", m.Suggest.Proposal, printable(m.Suggest.Title), printable(m.Suggest.Summary), printable(m.Suggest.Reasons))
	case m.Accept != nil:
		return fmt.Sprintf("Take the wording that %s suggested for your proposal %d", m.Accept.By, m.Accept.Proposal)
	case m.Petition != nil:
		return "Ask the Senate, where everyone can read it: " + printable(m.Petition.Text)
	case m.Answer != nil && m.Answer.Petition != nil:
		return fmt.Sprintf("Answer petition %d: %s", *m.Answer.Petition, printable(m.Answer.Text))
	case m.Answer != nil && m.Answer.Note != nil:
		return fmt.Sprintf("Answer %q in case %d, with this advice: %s\nAn answer is final, and everyone can see it", m.Answer.Answer, m.Answer.Case, printable(*m.Answer.Note))
	case m.Publish != nil:
		return fmt.Sprintf("Publish the Senate's %s: %s", m.Publish.Paper, printable(m.Publish.Text))
	case m.Pause != nil:
		return "Pause the game's writes for up to seven days, or ask the other senators to: " + printable(m.Pause.Reason)
	case m.Lift != nil:
		return "End the pause of the game, or ask the other senators to"
	case m.Resign != nil:
		return "Give up your seat in the Senate. This cannot be undone"
	case m.Release != nil:
		return fmt.Sprintf("Empty %s, because whoever held it is no member any more", seatName(m.Release.Seat))
	case m.Deliver != nil:
		return fmt.Sprintf("Publish the work of grant %d: %s", m.Deliver.Grant, printable(m.Deliver.Link))
	case m.Settle != nil:
		return fmt.Sprintf("Settle grant %d: its second half is paid, or goes back to the treasury", m.Settle.Grant)
	case m.Claim != nil:
		return "Take the honour " + honour(m.Claim.Honour, m.Claim.Fact)
	case m.Renounce != nil:
		return "Give back the honour " + honour(m.Renounce.Honour, m.Renounce.Fact) + ". This cannot be undone"
	case m.Watch != nil:
		return "Begin the watch: keep the chain with your validator until the term ends"
	case m.Enter != nil:
		if m.Enter.Event == "shared_world" {
			return "Enter this world in the Games of Life, as one that many grew: " + printable(m.Enter.World)
		}
		return "Enter this world in the Games of Life, for the longest life: " + printable(m.Enter.World)
	case m.Mosaic != nil:
		return "Enter a mosaic in the Games of Life: " + printable(m.Mosaic.Title)
	case m.Approve != nil:
		if len(m.Approve.Entries) == 0 {
			return "Approve of no mosaic any more"
		}
		return "Approve of the mosaics " + strings.Trim(fmt.Sprint(m.Approve.Entries), "[]") + ", in place of what you approved before"
	}
	return ""
}

// daoActionInWords says what a proposal's action about the Senate or the common life does. It gives "" for another.
func daoActionInWords(raw json.RawMessage) string {
	var a struct {
		RecallSenator *struct {
			Seat    uint32
			Senator string
		} `json:"recall_senator"`
		Censure     *struct{}
		RatifyPause *struct{ Days uint64 } `json:"ratify_pause"`
		Programme   *struct {
			Seat   uint32
			Grants []struct{ To, Amount, Purpose string }
		}
		GiveHonour    *struct{ To, Fact string } `json:"give_honour"`
		RevokeLicence *struct{ Operator string } `json:"revoke_licence"`
		FundPool      *struct {
			Pool   string
			Amount sdk.Coin
		} `json:"fund_pool"`
		SetMaturity *struct{ Days uint64 } `json:"set_maturity"`
	}
	if json.Unmarshal(raw, &a) != nil {
		return ""
	}
	switch {
	case a.RecallSenator != nil:
		return fmt.Sprintf("Take %s from %s, at once", seatName(a.RecallSenator.Seat), a.RecallSenator.Senator)
	case a.Censure != nil:
		return "Send the whole Senate home. A new one is elected within 60 days"
	case a.RatifyPause != nil && a.RatifyPause.Days == 0:
		return "End the pause of the game"
	case a.RatifyPause != nil:
		return fmt.Sprintf("Pause the game's writes for %d days. Voting goes on", a.RatifyPause.Days)
	case a.Programme != nil:
		words := "Grants for " + seatName(a.Programme.Seat) + ". Half of each is paid at once, and half when the work is published:"
		for _, g := range a.Programme.Grants {
			n, ok := math.NewIntFromString(g.Amount)
			if !ok {
				return ""
			}
			words += fmt.Sprintf("\n%s to %s: %s", inDukaty(n), g.To, printable(g.Purpose))
		}
		return words
	case a.GiveHonour != nil:
		return fmt.Sprintf("Give %s the honour \"The bridge\", for %s", a.GiveHonour.To, printable(a.GiveHonour.Fact))
	case a.RevokeLicence != nil:
		return "Take the validator licence from " + a.RevokeLicence.Operator + ", at once"
	case a.FundPool != nil && a.FundPool.Amount.Denom == dukat.Denom && !a.FundPool.Amount.Amount.IsNil():
		pool := map[string]string{"validators": "the validators' reserve", "training": "the pool for training work"}[a.FundPool.Pool]
		return fmt.Sprintf("Move %s from the treasury to %s", inDukaty(a.FundPool.Amount.Amount), pool)
	case a.SetMaturity != nil:
		return fmt.Sprintf("Let a new member's vote count after %d days", a.SetMaturity.Days)
	}
	return ""
}
