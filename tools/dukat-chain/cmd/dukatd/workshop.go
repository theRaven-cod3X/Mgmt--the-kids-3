package main

import (
	"cmp"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"time"

	"cosmossdk.io/log/v2"

	cmtcfg "github.com/cometbft/cometbft/config"
	"github.com/cometbft/cometbft/p2p"
	dbm "github.com/cosmos/cosmos-db"
	"github.com/spf13/cobra"

	"github.com/cosmos/cosmos-sdk/client"
	"github.com/cosmos/cosmos-sdk/server"
	"github.com/cosmos/cosmos-sdk/x/genutil"
	genutiltypes "github.com/cosmos/cosmos-sdk/x/genutil/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/app"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

var plainName = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9 _-]{0,31}$`)

func workshopCommand(a *app.App) *cobra.Command {
	cmd := &cobra.Command{Use: "workshop", Short: "Set up a private chain with test coins", RunE: client.ValidateCmd}
	cmd.AddCommand(identityCommand(), genesisCommand(a), carryCommand(), versionsCommand())
	return cmd
}

func exists(path string) bool {
	_, err := os.Lstat(path)
	return !errors.Is(err, os.ErrNotExist)
}

func identityCommand() *cobra.Command {
	var devicePath, listen, address string
	cmd := &cobra.Command{
		Use:   "identity NAME OPERATOR_ADDRESS",
		Short: "Make this node's block-signing key and print its public card",
		Long: "Makes the key this node signs blocks with, in the node's home, and prints a public card for the genesis.\n" +
			"OPERATOR_ADDRESS is a public address (cosmos1... or dukat1...). No wallet key or secret word is ever needed.\n" +
			"With --signer the key is on another device, and this node only gets its public half.",
		Args: cobra.ExactArgs(2),
		RunE: func(cmd *cobra.Command, args []string) error {
			if !plainName.MatchString(args[0]) {
				return errors.New("a name has up to 32 plain letters, digits, spaces or dashes")
			}
			operator, err := app.Operator(args[1])
			if err != nil {
				return err
			}
			if address != "" {
				if _, err := reachable(address); err != nil {
					return err
				}
			}
			cfg := server.GetServerContextFromCmd(cmd).Config
			if exists(cfg.PrivValidatorKeyFile()) || exists(cfg.PrivValidatorStateFile()) {
				return errors.New("this home already has a signing key; it stays as it is")
			}
			var node, signer, call string
			if devicePath != "" {
				d, err := readDevice(devicePath)
				if err != nil {
					return err
				}
				if call, err = listenFor(cfg, d, listen); err != nil {
					return err
				}
				key, err := p2p.LoadNodeKey(cfg.NodeKeyFile())
				if err != nil {
					return err
				}
				node, signer = string(key.ID()), d.Signer
			} else {
				id, key, err := genutil.InitializeNodeValidatorFiles(cfg)
				if err != nil {
					return err
				}
				node, signer = id, base64.StdEncoding.EncodeToString(key.Bytes())
			}
			// The SDK opens a debug port when it first writes this file, whatever cometConfig says. Close it.
			cfg.RPC.PprofListenAddress = ""
			cfg.Moniker = args[0]
			cmtcfg.WriteConfigFile(filepath.Join(cfg.RootDir, "config", "config.toml"), cfg)
			card := app.Identity{Name: args[0], Operator: operator.String(), Signer: signer, Node: node, Address: address}
			data, err := json.MarshalIndent(card, "", "  ")
			if err != nil {
				return err
			}
			cmd.Println(string(data))
			if call != "" { // not part of the card
				fmt.Fprintln(os.Stderr, "The signing device calls: --validator "+call)
			}
			return nil
		},
	}
	cmd.Flags().StringVar(&devicePath, "signer", "", "the file with what \"signer init\" printed on the signing device")
	cmd.Flags().StringVar(&address, "address", "", "where the other validators reach this node, such as 203.0.113.7:26656")
	cmd.Flags().StringVar(&listen, "signer-listen", "127.0.0.1:26659", "the private address where this node waits for the device")
	return cmd
}

func genesisCommand(a *app.App) *cobra.Command {
	var chainID, at, carryPath, firstPath string
	var extra []string
	var quickDays, readyWorld bool
	var foundingDays uint64
	cmd := &cobra.Command{
		Use:   "genesis CARD.json...",
		Short: "Write this home's genesis from the validators' public cards",
		Long: "Everyone runs this with the same cards in the same order and compares the checksum it prints.\n" +
			"The coins in it are test coins. They are worth nothing.\n" +
			"The operators are the first members of the Assembly, and the first card is the Founder's. With --carry the\n" +
			"members and the Founder come from the chain before, and every operator must be one of them.\n" +
			"Each --member adds one more, who runs no validator, begins with 100 test dukáty and can vote at once.\n" +
			"With --carry a --member has to be one of the members that move, and only gets the test dukáty.\n" +
			"If the cards have addresses, this node will also speak to those validators, and to nobody else.",
		Args: cobra.MinimumNArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			when, err := time.Parse(time.RFC3339, at)
			if err != nil {
				return errors.New("--time looks like 2027-01-10T12:00:00Z")
			}
			var cards []app.Identity
			for _, path := range args {
				data, err := os.ReadFile(path)
				if err != nil {
					return err
				}
				var card app.Identity
				if err := json.Unmarshal(data, &card); err != nil {
					return fmt.Errorf("%s is not a validator's card", path)
				}
				cards = append(cards, card)
			}
			if carryPath != "" && firstPath != "" || readyWorld && carryPath+firstPath != "" {
				return errors.New("take only one of --carry, --first-from and --ready-world")
			}
			with := app.Start{Members: extra, FounderFirst: !readyWorld}
			if with.Carried, err = carriedIn(carryPath); err != nil {
				return err
			}
			if with.FirstFrom, err = carriedIn(firstPath); err != nil {
				return err
			}
			var named, members []string
			for _, c := range cards {
				named = append(named, c.Operator)
			}
			for _, m := range append(named, extra...) {
				who, err := app.Operator(m)
				if err != nil {
					return err
				}
				members = append(members, who.String())
			}
			var moved *app.CarriedAssembly
			if with.Carried != nil {
				moved = with.Carried.Assembly
			}
			if with.Assembly, err = app.NewFounding(members, quickDays, moved); err != nil {
				return err
			}
			if foundingDays != 0 && !quickDays {
				return errors.New("--founding-days needs --quick-days; elsewhere the founding term ends on 25 April 2030")
			}
			if foundingDays != 0 && (foundingDays < app.QuickFoundingDays || foundingDays > 1_300) {
				return fmt.Errorf("--founding-days is from %d, which the first election needs, to 1300", app.QuickFoundingDays)
			}
			with.Assembly.FoundingDays = foundingDays
			genesis, err := a.WorkshopGenesis(chainID, when, cards, with)
			if err != nil {
				return err
			}
			cfg := server.GetServerContextFromCmd(cmd).Config
			if exists(cfg.GenesisFile()) {
				return errors.New("this home already has a genesis; it stays as it is")
			}
			if err := os.MkdirAll(filepath.Dir(cfg.GenesisFile()), 0o700); err != nil {
				return err
			}
			if err := meet(cfg, cards); err != nil {
				return err
			}
			if err := genesis.SaveAs(cfg.GenesisFile()); err != nil {
				return err
			}
			data, err := os.ReadFile(cfg.GenesisFile())
			if err != nil {
				return err
			}
			cmd.Printf("%s\nvalidators %d\nmembers %d\n", chainID, len(cards), len(members))
			if with.Carried != nil {
				cmd.Printf("carried from %s: %d worlds, %d licences\n", with.Carried.ChainID, len(with.Carried.Worlds), len(with.Carried.Licences))
				if moved != nil {
					cmd.Printf("and its Assembly: %d members, %d verdicts of juries, %d honours\n", len(moved.Members), len(moved.Facts), len(moved.Honours))
				}
			}
			switch before := cmp.Or(with.Carried, with.FirstFrom); {
			case readyWorld:
			case before != nil && before.First != nil:
				cmd.Printf("%s has the land that its founder made on %s\n", realm.FirstPlanet, before.ChainID)
			default:
				cmd.Printf("%s waits for its founder: the land of their first six boards becomes the first planet\n", realm.FirstPlanet)
			}
			cmd.Printf("sha256 %x\n", sha256.Sum256(data))
			return nil
		},
	}
	cmd.Flags().StringVar(&chainID, "chain-id", "dukat-workshop-1", "the chain's name; every new genesis needs a new one")
	cmd.Flags().BoolVar(&quickDays, "quick-days", false, "one of the Assembly's days lasts a minute, to practise votes")
	cmd.Flags().Uint64Var(&foundingDays, "founding-days", 0, "with --quick-days: how many of these days pass before the first Senate sits down (130, or as on the chain before)")
	cmd.Flags().StringVar(&carryPath, "carry", "", "what \"workshop carry\" wrote on the chain before")
	cmd.Flags().StringVar(&firstPath, "first-from", "", "what \"workshop carry\" wrote, of which only the first planet moves and who has a world and a mined board")
	cmd.Flags().BoolVar(&readyWorld, "ready-world", false, "for a rehearsal: the first planet is there from the first block, and validators earn at once")
	cmd.Flags().StringSliceVar(&extra, "member", nil, "the public address of one more first member with 100 test dukáty; repeat it for more")
	cmd.Flags().StringVar(&at, "time", "", "when the chain starts, in UTC")
	_ = cmd.MarkFlagRequired("time")
	return cmd
}

// carriedIn reads what an earlier chain hands over, or nothing without a file.
func carriedIn(path string) (c *app.Carried, err error) {
	if path == "" {
		return nil, nil
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	if err := json.Unmarshal(data, &c); err != nil || c == nil {
		return nil, fmt.Errorf("%s was not written by \"workshop carry\"", path)
	}
	return c, nil
}

func carryCommand() *cobra.Command {
	return &cobra.Command{
		Use:   "carry",
		Short: "Print what moves from this stopped node to a new chain: worlds, licences, members, rules and verdicts",
		Long: "Stop the node first. Coins, stake, open votes and open cases stay behind. Every node of a chain that stopped\n" +
			"at the same block prints the same bytes, so the operators can compare a checksum.",
		Args: cobra.NoArgs,
		RunE: func(cmd *cobra.Command, _ []string) error {
			ctx := server.GetServerContextFromCmd(cmd)
			genesis, err := genutiltypes.AppGenesisFromFile(ctx.Config.GenesisFile())
			if err != nil {
				return err
			}
			data := filepath.Join(ctx.Config.RootDir, "data")
			if !exists(filepath.Join(data, "application.db")) {
				return errors.New("this home has no blocks")
			}
			db, err := dbm.NewDB("application", server.GetAppDBBackend(ctx.Viper), data)
			if err != nil {
				return fmt.Errorf("stop the node first: %w", err)
			}
			defer db.Close()
			a := app.New(log.NewNopLogger(), db, true, ctx.Viper, app.OlderStores)
			defer a.Close()
			carried, err := a.Carry(genesis.ChainID)
			if err != nil {
				return err
			}
			out, err := json.MarshalIndent(carried, "", "  ")
			if err != nil {
				return err
			}
			cmd.Println(string(out))
			return nil
		},
	}
}

func versionsCommand() *cobra.Command {
	return &cobra.Command{
		Use:   "versions",
		Short: "Print the upgrades a running chain can take to reach this program, the newest last",
		Args:  cobra.NoArgs,
		RunE: func(cmd *cobra.Command, _ []string) error {
			for _, name := range app.Versions() {
				cmd.Println(name)
			}
			return nil
		},
	}
}
