package main

import (
	"context"
	"errors"
	"fmt"
	"os"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/spf13/cobra"
)

// The terminal's commands for the Senate and the common life. What each will do is said in the words of the message
// itself (carry in main.go).

func at(s uint64) string { return time.Unix(int64(s), 0).Format("2 January 2006, 15:04") }

type adder func(use, short string, args cobra.PositionalArgs, run func(context.Context, []string) error)

func group(root *cobra.Command, use, short, long string) adder {
	g := &cobra.Command{Use: use, Short: short, Long: long}
	root.AddCommand(g)
	return func(use, short string, args cobra.PositionalArgs, run func(context.Context, []string) error) {
		g.AddCommand(&cobra.Command{Use: use, Short: short, Args: args, RunE: func(c *cobra.Command, a []string) error { return run(c.Context(), a) }})
	}
}

// from adds a command whose arguments make an intent.
func (p *program) from(add adder) func(use, short string, args int, write func(ctx context.Context, a []string) (intent, error)) {
	return func(use, short string, args int, write func(context.Context, []string) (intent, error)) {
		add(use, short, cobra.ExactArgs(args), func(ctx context.Context, a []string) error {
			in, err := write(ctx, a)
			if err != nil {
				return err
			}
			return p.do(ctx, a[0], in, "")
		})
	}
}

func seatNumber(text string) (uint32, error) {
	n, err := strconv.ParseUint(text, 10, 32)
	if err != nil || n < 1 || int(n) > len(seatNames) {
		return 0, fmt.Errorf("a seat is a number from 1 to %d. \"dukat-wallet senate list\" shows them", len(seatNames))
	}
	return uint32(n), nil
}

func (p *program) addSenate(root *cobra.Command) {
	add := group(root, "senate", "Elect the Senate, sit in it, ask it something",
		"27 seats, one for each field. Members back a candidate, seal a ballot while the vote is open, and open it in the\n"+
			"week after. A ballot names seats and the numbers of the candidates you approve of: \"3=1,4;14=7\".")
	do := p.from(add)
	numbered := func(use, short, what string) {
		do(use, short, 2, func(_ context.Context, a []string) (intent, error) {
			id, err := number(a[1])
			return intent{Do: what, ID: id}, err
		})
	}
	add("list", "Show the seats, the elections and what the Senate wrote", cobra.NoArgs, func(ctx context.Context, _ []string) error { return p.senate(ctx) })
	add("election NUMBER", "Show one election: the days, the candidates and the count", cobra.ExactArgs(1), func(ctx context.Context, a []string) error { return p.election(ctx, a[0]) })
	do("stand WALLET ELECTION SEAT NAME STATEMENT", "Stand for a seat. Everyone can read it, for ever", 5, func(_ context.Context, a []string) (intent, error) {
		id, err := number(a[1])
		if err != nil {
			return intent{}, err
		}
		seat, err := seatNumber(a[2])
		return intent{Do: "stand", ID: id, Seat: seat, Name: a[3], Text: a[4]}, err
	})
	numbered("stand-down WALLET ELECTION", "Take your candidacy back, before the vote opens", "stand_down")
	do("back WALLET ELECTION CANDIDATE", "Back a candidate, so they come on the ballot", 3, func(_ context.Context, a []string) (intent, error) {
		id, err := number(a[1])
		if err != nil {
			return intent{}, err
		}
		who, err := find(p.dir, a[2])
		return intent{Do: "endorse_candidate", ID: id, To: who.String()}, err
	})
	do("vote WALLET ELECTION BALLOT", "Seal your ballot, such as \"3=1,4;14=7\". Another one replaces it while the vote is open", 3, func(_ context.Context, a []string) (intent, error) {
		id, err := number(a[1])
		return intent{Do: "seal_ballot", ID: id, Ballot: strings.ReplaceAll(a[2], " ", "")}, err
	})
	add("open WALLET ELECTION [BALLOT]", "Open your ballot, so it counts. Write it again if you sealed it on another computer", cobra.RangeArgs(2, 3), func(ctx context.Context, a []string) error {
		id, err := number(a[1])
		if err != nil {
			return err
		}
		in := intent{Do: "open_ballot", ID: id}
		if len(a) == 3 {
			in.Ballot = strings.ReplaceAll(a[2], " ", "")
		}
		return p.do(ctx, a[0], in, "")
	})
	do("draw WALLET ELECTION STAGE", "Bring the public number that breaks a tie: 1 after the vote, 2 after the runoff", 3, func(_ context.Context, a []string) (intent, error) {
		id, err := number(a[1])
		if err != nil {
			return intent{}, err
		}
		if a[2] != "1" && a[2] != "2" {
			return intent{}, errors.New("the stage is 1, or 2 after the runoff")
		}
		return intent{Do: "draw_election", ID: id, Stage: a[2][0] - '0'}, nil
	})
	numbered("count WALLET ELECTION", "Count the ballots and give the winners their seats", "count")
	do("position WALLET PROPOSAL for|against|amended|interest REASONS", "Say as a senator where you stand", 4, func(_ context.Context, a []string) (intent, error) {
		id, err := number(a[1])
		return intent{Do: "position", ID: id, Choice: a[2], Text: a[3]}, err
	})
	do("suggest WALLET PROPOSAL TITLE SUMMARY REASONS", "Suggest as a senator another wording", 5, func(_ context.Context, a []string) (intent, error) {
		id, err := number(a[1])
		return intent{Do: "suggest", ID: id, Proposal: &proposal{Title: a[2], Summary: a[3]}, Text: a[4]}, err
	})
	do("accept WALLET PROPOSAL SENATOR", "Take the wording a senator suggested for your proposal", 3, func(_ context.Context, a []string) (intent, error) {
		id, err := number(a[1])
		if err != nil {
			return intent{}, err
		}
		who, err := find(p.dir, a[2])
		return intent{Do: "accept", ID: id, To: who.String()}, err
	})
	do("petition WALLET TEXT", "Ask the Senate something. It answers within 30 days", 2, func(_ context.Context, a []string) (intent, error) {
		return intent{Do: "petition", Text: a[1]}, nil
	})
	do("answer WALLET PETITION TEXT", "Answer a petition as a senator", 3, func(_ context.Context, a []string) (intent, error) {
		id, err := number(a[1])
		return intent{Do: "answer_petition", ID: id, Text: a[2]}, err
	})
	do("publish WALLET agenda|report TEXT", "Publish the Senate's agenda or its report", 3, func(_ context.Context, a []string) (intent, error) {
		return intent{Do: "publish", Choice: a[1], Text: a[2]}, nil
	})
	do("pause WALLET REASON", "Stop the game's writes for up to seven days, to end an attack or a serious bug", 2, func(_ context.Context, a []string) (intent, error) {
		return intent{Do: "pause", Text: a[1]}, nil
	})
	simple := func(use, short, what string) {
		do(use, short, 1, func(context.Context, []string) (intent, error) { return intent{Do: what}, nil })
	}
	simple("lift WALLET", "End the pause", "lift")
	simple("resign WALLET", "Give up your seat", "resign")
	do("release WALLET SEAT", "Empty the seat of someone who is no member any more", 2, func(_ context.Context, a []string) (intent, error) {
		seat, err := seatNumber(a[1])
		return intent{Do: "release", Seat: seat}, err
	})
}

func (p *program) addCivic(root *cobra.Command) {
	add := group(root, "honours", "Your honours, the grants and the Games of Life",
		"An honour rests on what the chain has recorded. It cannot be sold or given away, and brings no coins.")
	do := p.from(add)
	add("list WALLET", "Show a wallet's honours, and what it could take", cobra.ExactArgs(1), func(ctx context.Context, a []string) error {
		v, err := p.civic(ctx, a[0])
		if err != nil {
			return err
		}
		if len(v.Civic.Honours)+len(v.Civic.Earned) == 0 {
			fmt.Println("No honours yet.")
		}
		for _, h := range v.Civic.Honours {
			note := ""
			if h.Ended != nil {
				note = " (" + *h.Ended + ")"
			}
			fmt.Printf("%s. %s%s\n", h.Name, printable(h.For), note)
		}
		for _, h := range v.Civic.Earned {
			fmt.Printf("To take: %s. %s\n   honours take %s %s %s\n", h.Name, printable(h.For), a[0], h.Honour, h.Fact)
		}
		return nil
	})
	for name, what := range map[string][2]string{"take": {"claim", "Take an honour the record shows you earned"}, "give-back": {"renounce", "Give an honour back, for ever"}} {
		do(name+" WALLET HONOUR FACT", what[1], 3, func(_ context.Context, a []string) (intent, error) {
			return intent{Do: what[0], Honour: a[1], Fact: a[2]}, nil
		})
	}
	do("watch WALLET", "Begin the watch with your validator, in the first 30 days of a term", 1, func(context.Context, []string) (intent, error) {
		return intent{Do: "watch"}, nil
	})
	add("grants", "Show the grants", cobra.NoArgs, func(ctx context.Context, _ []string) error {
		v, err := p.civic(ctx, "")
		if err != nil {
			return err
		}
		return table(func(row func(...string)) {
			row("GRANT", "FIELD", "AMOUNT", "WHAT FOR", "STANDS AT")
			for _, g := range v.Civic.Grants {
				row(fmt.Sprint(g.ID), seatNames[g.Seat-1], g.Amount, g.Purpose, g.Stage)
			}
		})
	})
	do("deliver WALLET GRANT LINK", "Publish the work of your grant", 3, func(_ context.Context, a []string) (intent, error) {
		id, err := number(a[1])
		return intent{Do: "deliver", ID: id, Link: a[2]}, err
	})
	do("settle WALLET GRANT", "Pay the second half once a week passed without an objection", 2, func(_ context.Context, a []string) (intent, error) {
		id, err := number(a[1])
		return intent{Do: "settle", ID: id}, err
	})
	add("games", "Show the Games of Life", cobra.NoArgs, func(ctx context.Context, _ []string) error { return p.games(ctx) })
	do("enter WALLET long-life|shared-world WORLD", "Enter a world in the Games", 3, func(_ context.Context, a []string) (intent, error) {
		return intent{Do: "enter", Choice: strings.ReplaceAll(a[1], "-", "_"), World: a[2]}, nil
	})
	do("mosaic WALLET TITLE FILE", "Enter a mosaic: 16 lines of 16 digits, 0 for empty and 1 to 9 for colours", 3, func(_ context.Context, a []string) (intent, error) {
		data, err := os.ReadFile(a[2])
		if err != nil {
			return intent{}, err
		}
		squares := strings.Join(strings.Fields(string(data)), "")
		if len(squares) != 256 {
			return intent{}, errors.New("a mosaic has 16 lines of 16 digits")
		}
		return intent{Do: "mosaic", Name: a[1], Big: squares}, nil
	})
	do("approve WALLET MOSAICS", "Approve of mosaics by number, such as 1,4. It replaces what you approved before", 2, func(_ context.Context, a []string) (intent, error) {
		in := intent{Do: "approve"}
		for _, text := range strings.Split(a[1], ",") {
			n, err := strconv.ParseUint(strings.TrimSpace(text), 10, 32)
			if err != nil {
				return in, fmt.Errorf("%q is not the number of a mosaic", text)
			}
			in.Entries = append(in.Entries, uint32(n))
		}
		return in, nil
	})
	do("draw WALLET TERM", "Bring the public number that breaks a tie between mosaics", 2, func(_ context.Context, a []string) (intent, error) {
		id, err := number(a[1])
		return intent{Do: "draw_games", ID: id}, err
	})
}

var errNoSenate = errors.New("this practice chain has no Senate. It came with a newer dukatd, and needs a new chain")

func (p *program) withSenate(ctx context.Context, wallet string) (*view, error) {
	_, v, err := p.look(ctx, wallet)
	if err == nil && v.Senate == nil {
		err = errNoSenate
	}
	return v, err
}

func (p *program) civic(ctx context.Context, wallet string) (*view, error) {
	v, err := p.withSenate(ctx, wallet)
	if err == nil && v.Civic == nil {
		err = errNoSenate
	}
	return v, err
}

func (e *electionView) sitting() string {
	switch e.State {
	case "soon":
		return "Nominations open on " + at(e.Opens)
	case "nominations":
		return "Members may stand and back candidates until " + at(e.Closes)
	case "voting":
		if e.Vote == 2 {
			return "The runoff is open until " + at(e.RunoffEnds)
		}
		return "The vote is open until " + at(e.VotesEnd)
	case "opening":
		if e.Vote == 2 {
			return "Everyone opens their ballot of the runoff until " + at(e.RunoffOpenedBy)
		}
		return "Everyone opens their ballot until " + at(e.OpenedBy)
	case "ready":
		return "Over. The next step is \"senate count\", after \"senate draw\" if there is a tie"
	case "counted":
		return "Counted"
	}
	return "Its state is \"" + e.State + "\""
}

func (p *program) senate(ctx context.Context) error {
	v, err := p.withSenate(ctx, "")
	if err != nil {
		return err
	}
	s := v.Senate
	if s.Founding {
		fmt.Printf("The founding term. The Founder steers until %s, when the first Senate sits down.\n\n", at(s.TermEnds))
	} else {
		fmt.Printf("Term %d, until %s. %d of 27 seats are taken.\n\n", s.Term, at(s.TermEnds), s.Seated)
	}
	if err := table(func(row func(...string)) {
		for _, x := range s.Seats {
			who := "empty"
			if x.Holder != nil && x.Holder.Left == nil {
				who = x.Holder.Name + ", " + x.Holder.Addr
			}
			row(fmt.Sprint(x.Seat), x.Name, who)
		}
	}); err != nil {
		return err
	}
	if s.Pause.Paused {
		fmt.Printf("\nThe game's writes are paused until %s: %s\n", at(s.Pause.Until), printable(s.Pause.Reason))
	}
	for _, e := range s.Elections {
		fmt.Printf("\nElection %d. %s\n", e.ID, e.sitting())
	}
	for _, x := range s.Petitions {
		state := "to be answered by " + at(x.Due)
		if string(x.Answer) != "null" {
			state = "answered"
		}
		fmt.Printf("\nPetition %d, %s\n   %s\n", x.ID, state, printable(x.Text))
	}
	return nil
}

func (p *program) election(ctx context.Context, text string) error {
	id, err := number(text)
	if err != nil {
		return err
	}
	v, err := p.withSenate(ctx, "")
	if err != nil {
		return err
	}
	i := slices.IndexFunc(v.Senate.Elections, func(e electionView) bool { return uint64(e.ID) == id })
	if i < 0 {
		return fmt.Errorf("election %d is not among the last %d", id, electionsShown)
	}
	e := &v.Senate.Elections[i]
	fmt.Printf("Election %d. %s\n%d ballots sealed, %d opened. In the runoff %d and %d.\n", e.ID, e.sitting(), e.Sealed[0], e.Opened[0], e.Sealed[1], e.Opened[1])
	for _, r := range e.Results {
		standing := slices.DeleteFunc(slices.Clone(e.Candidates), func(x candidateView) bool { return x.Seat != r.Seat })
		if len(standing) == 0 {
			continue
		}
		name := seatName(r.Seat)
		fmt.Printf("\n%s\n", strings.ToUpper(name[:1])+name[1:])
		for _, x := range standing {
			note := fmt.Sprintf("%d of %d back them", x.Endorsements, x.Needed)
			switch {
			case x.StoodDown:
				note = "stood down"
			case r.State == "won" && r.Won == x.Number:
				note = fmt.Sprintf("won, with %d of %d", x.Approvals, r.Ballots)
			case e.State != "nominations" && x.Endorsements < x.Needed:
				note = "not on the ballot"
			case e.State != "nominations":
				note = fmt.Sprintf("%d of %d", x.Approvals, r.Ballots)
			}
			fmt.Printf("  %d. %s, %s\n     %s\n", x.Number, printable(x.Name), note, printable(x.Statement))
		}
	}
	return nil
}

func (p *program) games(ctx context.Context) error {
	v, err := p.civic(ctx, "")
	if err != nil {
		return err
	}
	for _, g := range v.Civic.Games {
		fmt.Printf("The Games of Life of %s, from %s to %s\n", termWords(fmt.Sprint(g.Term)), at(g.Opens), at(g.Closes))
		for i, l := range g.LongLife {
			fmt.Printf("  Long life %d. %d generations from %d cells, %s\n", i+1, l.Generations, l.Cells, l.By)
		}
		for i, w := range g.SharedWorld {
			fmt.Printf("  Shared world %d. %d members, %s\n", i+1, len(w.Members), w.World)
		}
		for _, m := range g.Mosaics {
			note := ""
			if m.Struck {
				note = ", out of the Games"
			} else if g.BestMosaic != nil && *g.BestMosaic == m.ID {
				note = ", the best one"
			}
			fmt.Printf("  Mosaic %d. %s, %d approve%s\n", m.ID, printable(m.Title), m.Approvals, note)
		}
		fmt.Println()
	}
	return nil
}

// readGrants reads one grant a line: the address or wallet, the dukáty, and what for.
func readGrants(dir, file string) ([]grant, error) {
	data, err := os.ReadFile(file)
	if err != nil {
		return nil, err
	}
	var all []grant
	for _, line := range strings.Split(string(data), "\n") {
		if strings.TrimSpace(line) == "" {
			continue
		}
		parts := strings.SplitN(strings.TrimSpace(line), " ", 3)
		if len(parts) != 3 {
			return nil, fmt.Errorf("%q is not a grant, such as: dukat1... 25 A lesson about gliders", line)
		}
		to, err := find(dir, parts[0])
		if err != nil {
			return nil, err
		}
		all = append(all, grant{To: to.String(), Amount: parts[1], Purpose: parts[2]})
	}
	return all, nil
}
