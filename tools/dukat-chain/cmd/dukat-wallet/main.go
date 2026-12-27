// dukat-wallet makes and uses wallets with test coins on a person's own computer. docs/PRACTICE-WALLET.md is its
// guide. It is a program of its own so that dukatd, which runs on servers, never holds a wallet key.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"maps"
	"os"
	"os/signal"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"syscall"
	"text/tabwriter"
	"time"
	"unicode"

	"github.com/spf13/cobra"

	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/cosmos/cosmos-sdk/types/bech32"
)

func main() {
	setPrefixes()
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := rootCommand().ExecuteContext(ctx); err != nil {
		fmt.Fprintln(os.Stderr, "dukat-wallet:", printable(err.Error()))
		os.Exit(1)
	}
}

type program struct{ dir, node string }

func rootCommand() *cobra.Command {
	p := &program{}
	home, _ := os.UserHomeDir()
	root := &cobra.Command{Use: "dukat-wallet", Short: "Wallets with test coins for the dukát's practice chain",
		Long: "Wallets with test coins for the dukát's practice chain. The coins are worth nothing.\n" +
			"WALLET is a name you gave with \"create\". Where only looking is needed, an address works too.\n" +
			"Amounts are in dukáty, such as 12.5.",
		SilenceErrors: true, SilenceUsage: true}
	root.CompletionOptions.HiddenDefaultCmd = true
	root.PersistentFlags().StringVar(&p.dir, "home", filepath.Join(home, ".dukat-wallet"), "where the wallets are kept")
	root.PersistentFlags().StringVar(&p.node, "node", "http://127.0.0.1:26657", "the practice chain's node on this computer")
	root.PersistentFlags().StringSliceVar(&beacons, "beacon", beacons, "where to ask for the public number that draws a jury")

	add := func(use, short string, args cobra.PositionalArgs, run func(context.Context, []string) error) *cobra.Command {
		c := &cobra.Command{Use: use, Short: short, Args: args, RunE: func(c *cobra.Command, a []string) error { return run(c.Context(), a) }}
		root.AddCommand(c)
		return c
	}
	one, two := cobra.ExactArgs(1), cobra.ExactArgs(2)

	add("create NAME", "Make a wallet and show its secret words once", one, func(_ context.Context, a []string) error {
		return p.newWallet(a[0], (*wallets).create)
	})
	add("restore NAME", "Bring a wallet back from its secret words", one, func(_ context.Context, a []string) error {
		return p.newWallet(a[0], (*wallets).restore)
	})
	add("list", "Show the wallets on this computer", cobra.NoArgs, func(context.Context, []string) error { return p.list() })
	add("forget NAME", "Take a wallet off this computer", one, func(_ context.Context, a []string) error {
		w, err := onTerminal(p.dir)
		if err != nil {
			return err
		}
		return w.forget(a[0])
	})
	add("passphrase", "Choose a new passphrase for the wallets on this computer", cobra.NoArgs, func(context.Context, []string) error {
		w, err := onTerminal(p.dir)
		if err != nil {
			return err
		}
		return w.renew()
	})
	add("balance WALLET", "Show coins, stake and rewards", one, p.balance)
	add("send WALLET TO AMOUNT", "Send test coins", cobra.ExactArgs(3), func(ctx context.Context, a []string) error {
		to, err := find(p.dir, a[1])
		if err != nil {
			return err
		}
		return p.do(ctx, a[0], intent{Do: "send", To: to.String(), Amount: a[2]}, fmt.Sprintf("Send %s DUKT to %s", a[2], to))
	})
	add("donate WALLET AMOUNT", "Give test coins: 80% to the treasury, 20% to the Founder", cobra.ExactArgs(2), func(ctx context.Context, a []string) error {
		return p.do(ctx, a[0], intent{Do: "donate", Amount: a[1]}, fmt.Sprintf("Give %s DUKT, 80%% to the treasury and 20%% to the Founder", a[1]))
	})
	add("validators", "Show who secures the chain", cobra.NoArgs, func(ctx context.Context, _ []string) error { return p.validators(ctx) })
	add("move WALLET AMOUNT FROM TO", "Move stake to another validator at once", cobra.ExactArgs(4), func(ctx context.Context, a []string) error {
		from, err := p.pick(ctx, a[2:3])
		if err != nil {
			return err
		}
		to, err := p.pick(ctx, a[3:])
		if err != nil {
			return err
		}
		return p.do(ctx, a[0], intent{Do: "move", Amount: a[1], From: from.Operator, Validator: to.Operator}, fmt.Sprintf("Move %s DUKT of stake from %s to %s", a[1], from.Name, to.Name))
	})
	for do, short := range map[string]string{"stake": "Stake test coins with a validator", "unstake": "Take stake back. It is free after 21 days"} {
		add(do+" WALLET AMOUNT [VALIDATOR]", short, cobra.RangeArgs(2, 3), func(ctx context.Context, a []string) error {
			v, err := p.pick(ctx, a[2:])
			if err != nil {
				return err
			}
			words := fmt.Sprintf("Stake %s DUKT with %s", a[1], v.Name)
			if do == "unstake" {
				words = fmt.Sprintf("Take %s DUKT back from %s. They are free after 21 days", a[1], v.Name)
			}
			return p.do(ctx, a[0], intent{Do: do, Amount: a[1], Validator: v.Operator}, words)
		})
	}
	add("collect WALLET [VALIDATOR]", "Collect the rewards of a stake", cobra.RangeArgs(1, 2), func(ctx context.Context, a []string) error {
		v, err := p.pick(ctx, a[1:])
		if err != nil {
			return err
		}
		return p.do(ctx, a[0], intent{Do: "collect", Validator: v.Operator}, "Collect the rewards from "+v.Name)
	})
	add("return WALLET", "Put your validator back to work after it stayed away", one, func(ctx context.Context, a []string) error {
		// The words need the messages, which say how much stake is missing. What is signed is written anew after that.
		who, err := find(p.dir, a[0])
		if err != nil {
			return err
		}
		c, err := dial(ctx, p.node)
		if err != nil {
			return err
		}
		msgs, err := c.comeBack(ctx, who)
		if err != nil {
			return err
		}
		return p.do(ctx, a[0], intent{Do: "return"}, comeBackWords(msgs))
	})
	add("new-key WALLET CARD.json", "Replace the key your validator signs blocks with", two, func(ctx context.Context, a []string) error {
		who, err := find(p.dir, a[0])
		if err != nil {
			return err
		}
		signer, err := signerOn(a[1], who)
		if err != nil {
			return err
		}
		return p.do(ctx, a[0], intent{Do: "new_key", Signer: signer}, "Replace your validator's signing key with "+signer+". "+
			"This costs 1 DUKT, which is burned, and the key cannot change again for 21 days. "+
			"Two blocks later the chain waits for the new key, and the old one counts no more")
	})
	keeps := "5"
	begin := add("validator WALLET CARD.json", "Begin a validator with the signing key on this card and 1,000 DUKT. It needs a licence", two, func(ctx context.Context, a []string) error {
		who, err := find(p.dir, a[0])
		if err != nil {
			return err
		}
		card, err := cardOf(a[1], who)
		if err != nil {
			return err
		}
		return p.do(ctx, a[0], intent{Do: "create_validator", Signer: card.Signer, Name: card.Name, Keeps: keeps, Amount: strconv.Itoa(bond)},
			fmt.Sprintf("Begin the validator %s with %d DUKT of your own. It keeps %s%% of the pay of whoever stakes with it", card.Name, bond, keeps))
	})
	begin.Flags().StringVar(&keeps, "keeps", keeps, "how many percent of the pay it keeps, 0 to 10")
	add("proposals", "Show what the Assembly decides", cobra.NoArgs, func(ctx context.Context, _ []string) error { return p.proposals(ctx) })
	p.addPropose(add)
	numbered := func(use, short, do, words string) {
		add(use, short, two, func(ctx context.Context, a []string) error {
			id, err := number(a[1])
			if err != nil {
				return err
			}
			return p.do(ctx, a[0], intent{Do: do, ID: id}, fmt.Sprintf(words, id))
		})
	}
	numbered("endorse WALLET PROPOSAL", "Support a member's initiative", "endorse", "Endorse number %d")
	add("vote WALLET PROPOSAL yes|no|abstain", "Vote. A ballot is final", cobra.ExactArgs(3), func(ctx context.Context, a []string) error {
		id, err := number(a[1])
		if err != nil {
			return err
		}
		_, v, err := p.look(ctx, "")
		if err != nil {
			return err
		}
		if i := slices.IndexFunc(v.Proposals, func(x proposalView) bool { return x.ID == id }); i >= 0 && v.Proposals[i].Secret != nil {
			return p.do(ctx, a[0], intent{Do: "seal_vote", ID: id, Choice: a[2]}, "")
		}
		return p.do(ctx, a[0], intent{Do: "vote", ID: id, Choice: a[2]}, fmt.Sprintf("Vote %s on number %d. A ballot is final and public", a[2], id))
	})
	add("leave-dao WALLET", "End your own membership. Your coins stay yours", one, func(ctx context.Context, a []string) error {
		return p.do(ctx, a[0], intent{Do: "leave_dao"}, "")
	})
	add("stay WALLET", "Answer a notice of the game's server that your membership would end", one, func(ctx context.Context, a []string) error {
		return p.do(ctx, a[0], intent{Do: "stay"}, "")
	})
	add("open-vote WALLET PROPOSAL", "Open your sealed ballot on a recall, in the week after the vote", two, func(ctx context.Context, a []string) error {
		id, err := number(a[1])
		if err != nil {
			return err
		}
		return p.do(ctx, a[0], intent{Do: "open_vote", ID: id}, "")
	})
	numbered("queue WALLET PROPOSAL", "Hand a passed proposal to the timelock. Until 2030 the Founder does, and after 14 days any member may", "queue", "Hand number %d to the timelock")
	add("carry-out WALLET PROPOSAL", "Carry out a decision once its wait is over", two, func(ctx context.Context, a []string) error {
		id, err := number(a[1])
		if err != nil {
			return err
		}
		_, v, err := p.look(ctx, "")
		if err != nil {
			return err
		}
		i := slices.IndexFunc(v.Proposals, func(x proposalView) bool { return x.ID == id })
		if i < 0 || v.Proposals[i].Wait == nil {
			return fmt.Errorf("number %d is not in the timelock", id)
		}
		if w := v.Proposals[i].Wait; !w.Done && int64(w.ReadyAt) > v.Time {
			return fmt.Errorf("too early for number %d. %s", id, standing(v.Proposals[i], time.Unix(v.Time, 0)))
		}
		return p.do(ctx, a[0], intent{Do: "carry_out", ID: v.Proposals[i].Wait.ID}, fmt.Sprintf("Carry out number %d", id))
	})
	p.addSenate(root)
	p.addCivic(root)
	p.addPractice(root)
	p.addTry(root)
	p.addPhone(root)
	p.addMinerMachine(root)
	p.addJobs(root)
	p.addToday(root)
	p.addNewVersion(root)
	p.addJury(root)
	p.addWorlds(root)
	var game, away string
	var piped bool
	page := add("page", "Open the page where Keplr uses the practice chain", cobra.NoArgs, func(ctx context.Context, _ []string) error {
		if piped {
			ends, stop := context.WithCancel(ctx)
			go func() {
				_, _ = io.Copy(io.Discard, os.Stdin)
				stop()
			}()
			ctx = ends
		}
		if away != "" {
			return serveAway(ctx, p.node, p.dir, away)
		}
		return servePage(ctx, p.node, p.dir, game, piped)
	})
	page.Flags().StringVar(&away, "away", "", "serve them for your own phone instead, under this https address of your Tailscale network (docs/DEVICES.md)")
	page.Flags().StringVar(&game, "game", "", "also serve the web build in this folder, for example of Godot, at /shell/ (docs/WORLD-DOORS.md)")
	// The desktop app may stop in any way, and its page must not stay behind.
	page.Flags().BoolVar(&piped, "with-app", false, "end when the input ends")
	_ = page.Flags().MarkHidden("with-app")
	desk := add("desktop", "Answer the desktop app (apps/dukat) over this program's own input and output", cobra.NoArgs, func(ctx context.Context, _ []string) error {
		return serveDesktop(ctx, p.dir, p.node, os.Stdin, os.Stdout)
	})
	desk.Hidden = true
	return root
}

func number(text string) (uint64, error) {
	n, err := strconv.ParseUint(text, 10, 64)
	if err != nil {
		return 0, fmt.Errorf("%q is not the number of a proposal", text)
	}
	return n, nil
}

func (p *program) newWallet(name string, how func(*wallets, string) (sdk.AccAddress, error)) error {
	w, err := onTerminal(p.dir)
	if err != nil {
		return err
	}
	who, err := how(w, name)
	if err != nil {
		return err
	}
	same, err := bech32.ConvertAndEncode("cosmos", who)
	if err != nil {
		return err
	}
	fmt.Printf("\nThe wallet %q is ready. Its public address, which you can give to anyone:\n\n  %s\n\n", name, who)
	fmt.Printf("The same wallet in the form other Cosmos chains use:\n\n  %s\n", same)
	return nil
}

func (p *program) list() error {
	list, err := readAddresses(p.dir)
	if err != nil {
		return err
	}
	if len(list) == 0 {
		fmt.Println("There is no wallet here yet. Make one: dukat-wallet create my-first")
		return nil
	}
	return table(func(row func(...string)) {
		for _, name := range slices.Sorted(maps.Keys(list)) {
			row(name, list[name])
		}
	})
}

func (p *program) look(ctx context.Context, wallet string) (*chain, *view, error) {
	var who sdk.AccAddress
	if wallet != "" {
		var err error
		if who, err = find(p.dir, wallet); err != nil {
			return nil, nil, err
		}
	}
	c, err := dial(ctx, p.node)
	if err != nil {
		return nil, nil, err
	}
	v, err := c.look(ctx, who)
	return c, v, err
}

func (p *program) balance(ctx context.Context, a []string) error {
	_, v, err := p.look(ctx, a[0])
	if err != nil {
		return err
	}
	fmt.Printf("%s on %s\n\n", v.Address, v.ChainID)
	if err := table(func(row func(...string)) {
		row("To spend", v.Balance)
		row("Staked", v.Staked)
		for _, x := range v.Validators {
			if x.Mine != "" {
				row("  with "+x.Name, x.Mine+", rewards "+x.Rewards)
			}
		}
		for _, x := range v.Leaving {
			row("Free on "+time.Unix(x.Until, 0).Format("2 January 2006, 15:04"), x.Amount)
		}
	}); err != nil {
		return err
	}
	switch {
	case v.Founder:
		fmt.Println("\nThis wallet is the Founder's. It has one vote in the Assembly, like every member.")
	case v.Votes:
		fmt.Println("\nThis wallet is a member of the Assembly. It has one vote.")
	case v.Member:
		fmt.Println("\nThis wallet is a new member. Its vote does not count yet.")
	}
	fmt.Println("Test coins are worth nothing.")
	return nil
}

func (p *program) validators(ctx context.Context) error {
	_, v, err := p.look(ctx, "")
	if err != nil {
		return err
	}
	return table(func(row func(...string)) {
		row("NAME", "STAKE", "COMMISSION", "ADDRESS", "")
		for _, x := range v.Validators {
			row(x.Name, x.Stake, x.Commission+"%", x.Operator, x.Standing)
		}
	})
}

// pick finds the validator a person means. With only one on the chain nobody has to say which.
func (p *program) pick(ctx context.Context, given []string) (*validatorView, error) {
	_, v, err := p.look(ctx, "")
	if err != nil {
		return nil, err
	}
	if len(given) == 0 {
		if len(v.Validators) == 1 {
			return &v.Validators[0], nil
		}
		return nil, errors.New("say which validator. \"dukat-wallet validators\" lists them")
	}
	var found []*validatorView
	for i, x := range v.Validators {
		if x.Operator == given[0] {
			return &v.Validators[i], nil
		}
		if x.Name == given[0] {
			found = append(found, &v.Validators[i])
		}
	}
	if len(found) != 1 { // two may share a name
		return nil, fmt.Errorf("there is not exactly one validator called %q. Use its address", given[0])
	}
	return found[0], nil
}

func (p *program) proposals(ctx context.Context) error {
	_, v, err := p.look(ctx, "")
	if err != nil {
		return err
	}
	fmt.Printf("%d in the Assembly. The treasury has %s.\n", v.Members, v.Treasury)
	if len(v.Proposals) == 0 {
		fmt.Println("There is no proposal yet.")
	}
	for _, x := range slices.Backward(v.Proposals) {
		fmt.Printf("\n%d. %s\n   %s\n", x.ID, printable(x.Title), standing(x, time.Now()))
		for _, r := range x.Rounds {
			if r.Yes+r.No+r.Abstain > 0 {
				fmt.Printf("   yes %d, no %d, abstain %d\n", r.Yes, r.No, r.Abstain)
			}
		}
		for _, d := range x.Does {
			fmt.Println("   If it passes:", printable(d))
		}
		if x.Lantern != nil {
			fmt.Println("  ", x.Lantern.words(x.ID, v.Time))
		}
	}
	return nil
}

// standing says where a proposal is and what happens next.
func standing(x proposalView, now time.Time) string {
	at := func(s uint64) string { return time.Unix(int64(s), 0).Format("2 January, 15:04") }
	switch x.State {
	case "initiative":
		return fmt.Sprintf("An initiative with %d of %d endorsements", x.Endorsements, x.EndorsementsNeeded)
	case "deliberation":
		if len(x.Rounds) > 0 {
			return "Being discussed. The vote opens on " + at(x.Rounds[0].Opens)
		}
	case "voting":
		if n := int(x.Round); n >= 1 && n <= len(x.Rounds) {
			return "Open for votes until " + at(x.Rounds[n-1].Closes)
		}
	case "opening":
		if x.Secret != nil {
			return fmt.Sprintf("The vote is closed. Everyone opens their ballot (\"open-vote\") until %s. %d of %d are open", at(x.Secret.Until), x.Secret.Opened, x.Secret.Sealed)
		}
	case "gap":
		if len(x.Rounds) > 1 {
			return "Passed its first vote. The second opens on " + at(x.Rounds[1].Opens)
		}
	case "passed":
		if len(x.Actions) == 0 {
			return "Passed"
		}
		return "Passed. The next step is \"queue\""
	case "rejected":
		return "Not passed"
	case "review":
		return "A jury looks at it. Everything about it waits for the verdict (\"jury list\")"
	case "stopped":
		return "Stopped. A jury found that it would break a promise of the Charter"
	case "queued":
		switch {
		case x.Wait == nil:
			return "In the timelock"
		case x.Wait.Done:
			return "Passed and carried out"
		case now.Unix() < int64(x.Wait.ReadyAt):
			return "Passed. It can be carried out from " + at(x.Wait.ReadyAt)
		}
		return "Passed. The next step is \"carry-out\""
	}
	return "Its state is \"" + x.State + "\""
}

func (p *program) addPropose(add func(string, string, cobra.PositionalArgs, func(context.Context, []string) error) *cobra.Command) {
	var draft proposal
	var charter bool
	kinds := map[string]*string{"pay": new(string), "add-member": new(string)}
	stake, appeal := new(string), new(uint64)
	var recall, honour, grants, exactly string
	var recallValidator, version, newProgram, juryPay, fillJuries string
	var pause int
	var censure, tryIt, show bool
	var letIn []string
	c := add("propose WALLET", "Put a proposal before the Assembly", cobra.ExactArgs(1), func(ctx context.Context, a []string) error {
		draft.Kind = "ordinary"
		if charter {
			draft.Kind = "charter"
		}
		for _, name := range []string{"pay", "add-member"} {
			if *kinds[name] == "" {
				continue
			}
			who, err := find(p.dir, *kinds[name])
			if err != nil {
				return err
			}
			draft.Action, draft.Who = strings.ReplaceAll(name, "-", "_"), who.String()
		}
		if *stake != "" {
			draft.Action, draft.Amount = "stake_treasury", *stake
		}
		if *appeal != 0 {
			x, err := p.oneCase(ctx, *appeal)
			if err != nil {
				return err
			}
			if x.Matter.Fact == nil || x.Stage != "decided" {
				return fmt.Errorf("case %d is not a fact that a jury decided", *appeal)
			}
			draft.Action, draft.Fact = "set_verdict", x.Matter.Fact
		}
		if juryPay != "" || fillJuries != "" {
			j, err := p.juries(ctx)
			if err != nil {
				return err
			}
			if juryPay != "" {
				draft.Action = "exactly"
				if draft.Text, err = j.payRules(juryPay); err != nil {
					return err
				}
			} else if j.address == "" {
				return errors.New("this practice chain's juries know no pay. It came with a newer version of the chain's program")
			} else {
				draft.Action, draft.Who, draft.Amount = "pay", j.address, fillJuries
			}
		}
		switch {
		case juryPay != "":
		case recall != "":
			draft.Action, draft.Who = "recall_senator", recall
		case recallValidator != "":
			draft.Action, draft.Who = "recall_validator", recallValidator
		case honour != "":
			draft.Action, draft.Who = "give_honour", honour
		case censure:
			draft.Action = "censure"
		case pause >= 0:
			draft.Action, draft.Days = "ratify_pause", uint64(pause)
		case grants != "":
			var err error
			if draft.Grants, err = readGrants(p.dir, grants); err != nil {
				return err
			}
			draft.Action = "programme"
		case version != "":
			draft.Action, draft.Who, draft.Text = "upgrade", version, newProgram
			draft.Kind = "charter" // new code is never decided any other way
		case len(letIn) > 0:
			does, err := p.letAllIn(ctx, letIn)
			if err != nil {
				return err
			}
			draft.Action, draft.Text = "exactly", does
		case exactly != "":
			data, err := os.ReadFile(exactly)
			if err != nil {
				return err
			}
			draft.Action, draft.Text = "exactly", string(data)
		}
		switch draft.Action {
		case "recall_senator", "recall_validator", "censure":
			draft.Kind = "recall"
			fallthrough
		case "give_honour":
			if draft.Who != "" {
				who, err := find(p.dir, draft.Who)
				if err != nil {
					return err
				}
				draft.Who = who.String()
			}
		}
		words := "Propose: " + draft.Title
		if draft.Kind == "recall" {
			words = "Propose a recall, which is voted in secret: " + draft.Title
		}
		does, err := draft.actions()
		if err != nil {
			return err
		}
		for _, x := range does {
			raw, err := json.Marshal(x)
			if err != nil {
				return err
			}
			words += ". If it passes: " + inWords(raw)
		}
		if show {
			raw, err := json.Marshal(does)
			if err != nil {
				return err
			}
			fmt.Println(string(raw))
			return nil
		}
		if tryIt {
			fmt.Println(words)
			return p.try(ctx, 0, &draft, false)
		}
		return p.do(ctx, a[0], intent{Do: "propose", Proposal: &draft}, words)
	})
	f := c.Flags()
	f.StringVar(&draft.Title, "title", "", "one line, up to 140 characters")
	f.StringVar(&draft.Summary, "summary", "", "what and why, up to 2,000 characters")
	f.StringVar(&draft.Link, "link", "", "the full text, https://...")
	f.BoolVar(&charter, "charter", false, "a change to the Charter, a looser protective rule or new code: two votes, two thirds each time")
	f.StringVar(kinds["pay"], "pay", "", "pay this wallet from the treasury, with --amount")
	f.StringVar(&draft.Amount, "amount", "", "how many dukáty --pay pays")
	f.StringVar(kinds["add-member"], "add-member", "", "make this wallet a member")
	f.StringVar(stake, "stake-treasury", "", "stake this many of the treasury's dukáty")
	f.Uint64Var(appeal, "appeal", 0, "ask the members to change what a jury found in this case, with --verdict")
	f.StringVar(&draft.Verdict, "verdict", "", "true, false or between")
	f.StringVar(&recall, "recall-senator", "", "take this senator's seat away, with --seat")
	f.Uint32Var(&draft.Seat, "seat", 0, "the number of a seat, for --recall-senator and --grants")
	f.BoolVar(&censure, "censure", false, "send the whole Senate home")
	f.StringVar(&recallValidator, "recall-validator", "", "take this wallet's validator licence away")
	f.StringVar(&grants, "grants", "", "the grants of one field: a file with an address, dukáty and what for on each line, with --seat")
	f.StringVar(&honour, "give-honour", "", "give this wallet the translators' honour, with --for")
	f.StringVar(&draft.Text, "for", "", "which translation, such as \"The game in Polish\"")
	f.IntVar(&pause, "pause", -1, "pause the game's writes for so many days, up to 30. 0 ends a pause")
	f.StringVar(&version, "upgrade", "", "go on with this version of the chain's program, with --program")
	f.StringVar(&newProgram, "program", "", "the SHA-256 of the new program")
	f.StringSliceVar(&letIn, "let-in", nil, "let this wallet run a validator; repeat it for more. A stranger becomes a member first, and the same again gives a member the licence and the test coins for the stake")
	f.StringVar(&exactly, "exactly", "", "any other decision: a file with the actions as the contracts read them")
	f.StringVar(&juryPay, "jury-pay", "", "pay each juror who answers this many dukáty for a case, at most 10. 0 ends the pay")
	f.StringVar(&fillJuries, "fill-juries", "", "move this many of the treasury's dukáty to the juries' purse, which pays the jurors")
	f.BoolVar(&tryIt, "try", false, "send nothing: carry it out on a copy of the chain and see what it changes")
	f.BoolVar(&show, "show", false, "send nothing: print the actions as the contracts read them, to propose them with Keplr under \"A rule changes\"")
	_ = c.MarkFlagRequired("title")
	c.MarkFlagsMutuallyExclusive("pay", "add-member", "stake-treasury", "appeal", "recall-senator", "censure", "recall-validator", "grants", "give-honour", "pause", "upgrade", "let-in", "exactly", "jury-pay", "fill-juries")
	c.MarkFlagsRequiredTogether("upgrade", "program")
	c.MarkFlagsRequiredTogether("give-honour", "for")
	c.MarkFlagsRequiredTogether("pay", "amount")
	c.MarkFlagsRequiredTogether("appeal", "verdict")
}

// addJury adds the commands for a case, from bringing it to its end.
func (p *program) addJury(root *cobra.Command) {
	jury := &cobra.Command{Use: "jury", Short: "Bring a case to a jury, draw it, answer and close it",
		Long: "A jury of members drawn by lot answers one question. A member whose vote counts brings the case. After the lot\n" +
			"each juror hands in a sealed answer, and opens it once the time to seal is over. Until then nobody knows what the\n" +
			"others said. Anyone may draw the jury and close the case."}
	root.AddCommand(jury)
	add := func(use, short string, args cobra.PositionalArgs, run func(context.Context, []string) error) {
		jury.AddCommand(&cobra.Command{Use: use, Short: short, Args: args, RunE: func(c *cobra.Command, a []string) error { return run(c.Context(), a) }})
	}
	open := func(ctx context.Context, wallet string, m matter) error {
		words := "Bring this case to a jury: " + m.question()
		for _, line := range m.about() {
			words += " " + line
		}
		return p.do(ctx, wallet, intent{Do: "open_case", Matter: &m}, words)
	}
	add("list", "Show the cases", cobra.NoArgs, func(ctx context.Context, _ []string) error { return p.cases(ctx) })
	add("fact WALLET WORLD KIND VALUE", "Ask if a fact about a world is true, such as Myth Icarus", cobra.ExactArgs(4), func(ctx context.Context, a []string) error {
		return open(ctx, a[0], matter{Fact: &factMatter{World: a[1], Kind: a[2], Value: a[3]}})
	})
	add("review WALLET PROPOSAL PROMISE", "Claim that a proposal would break a promise of the Charter", cobra.ExactArgs(3), func(ctx context.Context, a []string) error {
		id, err := number(a[1])
		if err != nil {
			return err
		}
		return open(ctx, a[0], matter{Review: &reviewMatter{Proposal: id, Reason: a[2]}})
	})
	add("urgent WALLET PROPOSAL REASON", "Ask that new code is voted once, in seven days, because it cannot wait", cobra.ExactArgs(3), func(ctx context.Context, a []string) error {
		id, err := number(a[1])
		if err != nil {
			return err
		}
		return open(ctx, a[0], matter{Urgent: &urgentMatter{Proposal: id, Reason: a[2]}})
	})
	add("double WALLET KEEP EXTRA...", "Claim that one person holds several memberships. Only KEEP would stay", cobra.RangeArgs(3, 12), func(ctx context.Context, a []string) error {
		all := make([]string, len(a)-1)
		for i, text := range a[1:] {
			who, err := find(p.dir, text)
			if err != nil {
				return err
			}
			all[i] = who.String()
		}
		return open(ctx, a[0], matter{Double: &doubleMatter{Keep: all[0], Extra: all[1:]}})
	})
	about := func(use, short string, write func(n uint64) matter) {
		add(use, short, cobra.ExactArgs(2), func(ctx context.Context, a []string) error {
			id, err := number(a[1])
			if err != nil {
				return err
			}
			return open(ctx, a[0], write(id))
		})
	}
	about("panel WALLET PROPOSAL", "Call the citizens' panel between the two votes on a change to the Charter", func(n uint64) matter { return matter{Panel: &panelMatter{n}} })
	about("grant WALLET GRANT", "Ask if a grant's work was done and published", func(n uint64) matter { return matter{Grant: &grantMatter{n}} })
	add("honour WALLET HOLDER HONOUR FACT", "Ask if what an honour was given for really happened", cobra.ExactArgs(4), func(ctx context.Context, a []string) error {
		who, err := find(p.dir, a[1])
		if err != nil {
			return err
		}
		return open(ctx, a[0], matter{Honour: &honourMatter{To: who.String(), Honour: a[2], Fact: a[3]}})
	})
	add("mosaic WALLET TERM MOSAIC", "Ask if a mosaic keeps the rules", cobra.ExactArgs(3), func(ctx context.Context, a []string) error {
		term, err := number(a[1])
		if err != nil {
			return err
		}
		id, err := number(a[2])
		if err != nil {
			return err
		}
		return open(ctx, a[0], matter{Mosaic: &mosaicMatter{uint32(term), uint32(id)}})
	})
	add("advise WALLET CASE true|false|between ADVICE", "Answer on a citizens' panel, with a sentence of advice", cobra.ExactArgs(4), func(ctx context.Context, a []string) error {
		id, err := number(a[1])
		if err != nil {
			return err
		}
		return p.do(ctx, a[0], intent{Do: "answer", ID: id, Choice: a[2], Text: a[3]}, "")
	})
	numbered := func(use, short string, args int, write func(x *caseView, a []string) (intent, string)) {
		add(use, short, cobra.ExactArgs(args), func(ctx context.Context, a []string) error {
			id, err := number(a[1])
			if err != nil {
				return err
			}
			x, err := p.oneCase(ctx, id)
			if err != nil {
				return err
			}
			in, words := write(x, a)
			in.ID = id
			return p.do(ctx, a[0], in, words)
		})
	}
	numbered("draw WALLET CASE", "Bring the public number that draws the jury", 2, func(x *caseView, _ []string) (intent, string) {
		return intent{Do: "draw"}, fmt.Sprintf("Draw the jury of case %d", x.ID)
	})
	numbered("answer WALLET CASE true|false|between", "Hand in your sealed answer as a juror. Another one replaces it while the jury seals", 3, func(x *caseView, a []string) (intent, string) {
		if x.Matter.Panel != nil {
			return intent{Do: "answer", Choice: a[2]}, fmt.Sprintf("Answer %s to: %s An answer is final and public", a[2], x.Question)
		}
		return intent{Do: "seal_answer", Choice: a[2]}, fmt.Sprintf("Seal %s as your answer to: %s Come back with \"jury open\" once the time to seal is over, or it does not count", a[2], x.Question)
	})
	numbered("open WALLET CASE", "Open your sealed answer, so it counts. Then it is final and public", 2, func(x *caseView, _ []string) (intent, string) {
		return intent{Do: "open_answer"}, ""
	})
	numbered("close WALLET CASE", "Close a case whose outcome is certain or whose time is over", 2, func(x *caseView, _ []string) (intent, string) {
		return intent{Do: "close_case"}, fmt.Sprintf("Close case %d", x.ID)
	})
	add("lantern WALLET PROPOSAL", "Bring the public number that draws the member who writes the case against a proposal", cobra.ExactArgs(2), func(ctx context.Context, a []string) error {
		id, err := number(a[1])
		if err != nil {
			return err
		}
		return p.do(ctx, a[0], intent{Do: "light_lantern", ID: id}, "")
	})
	add("against WALLET PROPOSAL TEXT", "Write the best case against a proposal, if the lot gave you its lantern", cobra.ExactArgs(3), func(ctx context.Context, a []string) error {
		id, err := number(a[1])
		if err != nil {
			return err
		}
		return p.do(ctx, a[0], intent{Do: "write_against", ID: id, Text: a[2]}, "")
	})
	add("claim WALLET", "Take the pay that waits for you as a juror", cobra.ExactArgs(1), func(ctx context.Context, a []string) error {
		return p.do(ctx, a[0], intent{Do: "claim_pay"}, "Take your pay for jury duty, as far as the juries' purse holds it. The rest stays owed")
	})
}

func (p *program) juries(ctx context.Context) (*juriesView, error) {
	_, v, err := p.look(ctx, "")
	if err != nil {
		return nil, err
	}
	if v.Juries == nil {
		return nil, errors.New("this practice chain has no juries. They came with a newer dukatd, and need a new chain")
	}
	return v.Juries, nil
}

func (p *program) oneCase(ctx context.Context, id uint64) (*caseView, error) {
	j, err := p.juries(ctx)
	if err != nil {
		return nil, err
	}
	i := slices.IndexFunc(j.Cases, func(x caseView) bool { return x.ID == id })
	if i < 0 {
		return nil, fmt.Errorf("number %d is not among the last %d cases", id, casesShown)
	}
	return &j.Cases[i], nil
}

func (p *program) cases(ctx context.Context) error {
	j, err := p.juries(ctx)
	if err != nil {
		return err
	}
	fmt.Printf("A jury has up to %d members and %d of the Charter's days. Kinds of facts: %s.\n", j.Seats, j.Days, printable(strings.Join(j.Kinds, ", ")))
	fmt.Println(j.payWords())
	if len(j.Cases) == 0 {
		fmt.Println("There is no case yet.")
	}
	for _, x := range j.Cases {
		fmt.Printf("\n%d. %s\n", x.ID, printable(x.Question))
		for _, line := range x.About {
			fmt.Println("  ", printable(line))
		}
		fmt.Println("  ", x.sitting(time.Now()))
		if x.Seats > 0 {
			fmt.Printf("   true %d, false %d, between %d, of %d jurors\n", x.Yes, x.No, x.Between, x.Seats)
		}
		for _, line := range x.Advice {
			fmt.Println("   Advice:", printable(line))
		}
	}
	return nil
}

// own finds a wallet whose key is on this computer. An address alone cannot sign.
func (p *program) own(wallet string) (*wallets, sdk.AccAddress, error) {
	w, err := onTerminal(p.dir)
	if err != nil {
		return nil, nil, err
	}
	list, err := readAddresses(p.dir)
	if err != nil {
		return nil, nil, err
	}
	if _, ok := list[wallet]; !ok {
		return nil, nil, fmt.Errorf("there is no wallet called %q here. \"dukat-wallet list\" shows them", wallet)
	}
	who, err := account(list[wallet])
	return w, who, err
}

func (p *program) do(ctx context.Context, wallet string, in intent, words string) error {
	_, err := p.carry(ctx, wallet, in, words)
	return err
}

// carry shows what will happen and what it costs, asks, signs, sends, and waits for the block. It gives what the
// chain answered.
func (p *program) carry(ctx context.Context, wallet string, in intent, words string) (object, error) {
	w, who, err := p.own(wallet)
	if err != nil {
		return nil, err
	}
	c, err := dial(ctx, p.node)
	if err != nil {
		return nil, err
	}
	var s *signer
	inside := ""
	if isSecret(in.Do) { // only the key can seal and open
		if s, err = w.unlock(wallet, who); err != nil {
			return nil, err
		}
		if err := c.secret(ctx, s, p.dir, who, &in); err != nil {
			return nil, err
		}
		if inside, err = c.inside(ctx, in); err != nil {
			return nil, err
		}
	}
	if tx, err := c.unnamed(ctx, in); err != nil {
		return nil, err
	} else if tx != nil {
		return nil, p.carryBallot(ctx, w, c, tx, in, voteKey(c.ChainID, who.String(), in))
	}
	msgs, err := c.messages(ctx, who, in)
	if err != nil {
		return nil, err
	}
	if words == "" {
		names, err := c.names(ctx)
		if err != nil {
			return nil, err
		}
		var say []string
		for _, m := range msgs {
			say = append(say, names.tell(m, who.String()))
		}
		words = strings.Join(append(say, inside), "\n")
	}
	if s == nil {
		if s, err = w.unlock(wallet, who); err != nil {
			return nil, err
		}
	}
	d, err := c.prepare(ctx, s.public, msgs...)
	if err != nil {
		return nil, err
	}
	fee := d.Fee
	if d.Free {
		fee = "none for you. The treasury pays " + d.Fee
	}
	w.say("\n%s\n  from     %s (%s)\n  fee      %s\n  chain    %s, test coins", printable(words), wallet, who, fee, c.ChainID)
	if d.Warning != "" {
		w.say("\n%s.", d.Warning)
	}
	if answer, err := w.read("\nSign and send it? Type yes: "); err != nil || !strings.EqualFold(answer, "yes") {
		return nil, errors.New("nothing was sent")
	}
	signature, err := s.sign(d)
	if err != nil {
		return nil, err
	}
	hash, err := c.send(d.Body, d.AuthInfo, signature)
	if err != nil {
		return nil, err
	}
	w.say("Sent. Waiting for the next block.")
	res, err := c.wait(ctx, hash)
	if err != nil {
		return nil, err
	}
	fmt.Printf("Done, in block %d.\n  %s\n", res.Height, hash)
	out := object{}
	return out, c.answered(res, out)
}

// carryBallot sends an opened ballot, which nobody signs.
func (p *program) carryBallot(ctx context.Context, w *wallets, c *chain, tx []byte, in intent, key string) error {
	words, err := c.unnamedWords(ctx, in)
	if err != nil {
		return err
	}
	w.say("\n%s\n  fee      none\n  chain    %s, test coins", words, c.ChainID)
	if answer, err := w.read("\nSend it? Type yes: "); err != nil || !strings.EqualFold(answer, "yes") {
		return errors.New("nothing was sent")
	}
	hash, err := c.sendBallot(p.dir, key, tx)
	if err != nil {
		return err
	}
	w.say("Sent. Waiting for the next block.")
	res, err := c.wait(ctx, hash)
	if err != nil {
		return err
	}
	fmt.Printf("Done, in block %d.\n  %s\n", res.Height, hash)
	return openedOne(p.dir, key)
}

// printable takes out what a terminal would obey instead of show. Other people write the names and titles.
func printable(text string) string {
	return strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || unicode.Is(unicode.Bidi_Control, r) {
			return ' '
		}
		return r
	}, text)
}

func table(fill func(row func(...string))) error {
	t := tabwriter.NewWriter(os.Stdout, 0, 4, 2, ' ', 0)
	fill(func(cells ...string) {
		for i := range cells {
			cells[i] = printable(cells[i])
		}
		fmt.Fprintln(t, strings.Join(cells, "\t"))
	})
	return t.Flush()
}
