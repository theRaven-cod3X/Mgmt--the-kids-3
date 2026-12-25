package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"cosmossdk.io/math"
	"github.com/spf13/cobra"

	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// A proposal can be tried before anybody votes on it: the node carries it out on a copy of the chain in its memory and
// tells what it changed (../../app/try.go). No wallet is opened and nothing is signed or sent.

type trial struct {
	Proposal uint64   `json:"proposal,omitempty"`
	Kind     string   `json:"kind,omitempty"`
	Actions  []object `json:"actions,omitempty"`
}

type tried struct {
	Height  int64      `json:"height"`
	Works   bool       `json:"works"`
	Why     string     `json:"why,omitempty"` // what stopped it
	Wait    int64      `json:"wait"`          // seconds between the vote and the moment it is carried out
	Changes []changing `json:"changes"`
	// Needs is the vote it takes, "ordinary", "charter" or "recall", and NeedsWhy says in a sentence why it is not an
	// ordinary one. Only of a draft, and empty on an older chain.
	Needs    string `json:"needs,omitempty"`
	NeedsWhy string `json:"needsWhy,omitempty"`
}

type changing struct {
	What   string `json:"what"`
	Before string `json:"before"`
	After  string `json:"after"`
	Says   string `json:"says"` // the same in words
}

// try asks for a proposal by its number, or for one that is not sent yet.
func (c *chain) try(ctx context.Context, id uint64, p *proposal) (*tried, error) {
	t := trial{Proposal: id}
	var asks needs
	if p != nil {
		do, err := c.decision(ctx, p)
		if err != nil {
			return nil, err
		}
		t = trial{Kind: p.Kind, Actions: do}
		if asks, err = c.needs(ctx, do); err != nil {
			return nil, err
		}
		if asks.Kind == "charter" && t.Kind == "ordinary" {
			t.Kind = "charter" // so that it still shows what it would change
		}
	}
	if t.Proposal == 0 && len(t.Actions) == 0 {
		return nil, errors.New("this proposal is a statement. It changes nothing on the chain, so there is nothing to try")
	}
	data, err := json.Marshal(t)
	if err != nil {
		return nil, err
	}
	res, err := c.Client.ABCIQuery(ctx, "/dukat/try", data)
	if err != nil {
		return nil, errors.New("the node does not answer")
	}
	switch at := res.Response; {
	case at.Code == sdkerrors.ErrUnknownRequest.ABCICode() && at.Codespace == sdkerrors.RootCodespace:
		return nil, errors.New("this node's program is older and cannot try a proposal")
	case at.Code != 0 && strings.HasPrefix(at.Log, "a statement"):
		return nil, errors.New("this proposal is a statement. It changes nothing on the chain, so there is nothing to try")
	case at.Code != 0:
		return nil, plain(errors.New(at.Log))
	}
	out := tried{Needs: asks.Kind, NeedsWhy: asks.Why}
	if err := json.Unmarshal(res.Response.Value, &out); err != nil {
		return nil, err
	}
	if out.Why != "" {
		out.Why = plain(errors.New(out.Why)).Error()
	}
	for i := range out.Changes {
		out.Changes[i].Says = out.Changes[i].words()
	}
	return &out, nil
}

// words names what a person knows by a name. Everything else is shown the way the contracts call it.
func (x changing) words() string {
	name, coins := x.What, true
	first, rest, _ := strings.Cut(x.What, " ")
	switch {
	case x.What == "supply":
		name = "all dukáty there are"
	case x.What == "treasury", x.What == "treasury's stake", x.What == "validators' reserve", x.What == "training pool":
		name = "the " + x.What
	case first == "coins":
		name = rest
	default:
		coins = false
	}
	value := func(v string) string {
		if v == "" {
			return "nothing"
		}
		n, err := strconv.ParseInt(v, 10, 64)
		if amount, ok := math.NewIntFromString(v); ok && coins {
			return inDukaty(amount)
		}
		last := x.What[strings.LastIndexAny(x.What, " .")+1:]
		if err == nil && n > 1e9 && (first == "licence" || last == "until" || strings.HasSuffix(last, "_until") || strings.HasSuffix(last, "_at") || last == "at") {
			return time.Unix(n, 0).Format("2 January 2006, 15:04")
		}
		return v
	}
	return printable(fmt.Sprintf("%s: %s, then %s", name, value(x.Before), value(x.After)))
}

func (t *tried) print() {
	if t.Needs == "charter" {
		fmt.Println(printable(t.NeedsWhy), "Two votes, two thirds each time: propose it with --charter.")
	}
	if !t.Works {
		fmt.Println("On a copy of the chain it did NOT work:", printable(t.Why))
		return
	}
	fmt.Printf("On a copy of the chain it worked. After a won vote it waits %s.\n", wait(t.Wait))
	if len(t.Changes) == 0 {
		fmt.Println("It changed none of the values that are compared here.")
	}
	for _, x := range t.Changes {
		fmt.Println("  " + x.Says)
	}
	fmt.Println("Nothing was sent, and the chain itself has not changed.")
}

// wait is short on a practice chain with quick days.
func wait(seconds int64) string {
	d := time.Duration(seconds) * time.Second
	switch {
	case d == 0:
		return "no time at all"
	case d%(24*time.Hour) == 0:
		return fmt.Sprintf("%d days", d/(24*time.Hour))
	}
	return d.String()
}

func (p *program) addTry(root *cobra.Command) {
	var asJSON bool
	c := &cobra.Command{Use: "try PROPOSAL", Short: "Carry a proposal out on a copy of the chain and see what it changes", Args: cobra.ExactArgs(1),
		Long: "The node carries the proposal out on a copy of the chain in its memory, as if the vote were won today. Nothing is\n" +
			"signed or sent. To try one before you send it, add --try to \"propose\".",
		RunE: func(cmd *cobra.Command, a []string) error {
			id, err := number(a[0])
			if err != nil {
				return err
			}
			return p.try(cmd.Context(), id, nil, asJSON)
		}}
	c.Flags().BoolVar(&asJSON, "json", false, "for a program")
	root.AddCommand(c)
}

func (p *program) try(ctx context.Context, id uint64, draft *proposal, asJSON bool) error {
	c, err := dial(ctx, p.node)
	if err != nil {
		return err
	}
	out, err := c.try(ctx, id, draft)
	if err != nil {
		return err
	}
	if asJSON {
		data, err := json.MarshalIndent(out, "", "  ")
		if err != nil {
			return err
		}
		fmt.Println(string(data))
		return nil
	}
	out.print()
	return nil
}
