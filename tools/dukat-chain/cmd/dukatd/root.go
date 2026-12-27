package main

import (
	"os"
	"runtime/debug"
	"time"

	"cosmossdk.io/log/v2"

	cmtcfg "github.com/cometbft/cometbft/config"
	dbm "github.com/cosmos/cosmos-db"
	"github.com/spf13/cobra"

	wasmcli "github.com/CosmWasm/wasmd/x/wasm/client/cli"

	"github.com/cosmos/cosmos-sdk/baseapp"
	"github.com/cosmos/cosmos-sdk/client"
	"github.com/cosmos/cosmos-sdk/client/config"
	"github.com/cosmos/cosmos-sdk/server"
	serverconfig "github.com/cosmos/cosmos-sdk/server/config"
	servertypes "github.com/cosmos/cosmos-sdk/server/types"
	pruningtypes "github.com/cosmos/cosmos-sdk/store/v2/pruning/types"
	simtestutil "github.com/cosmos/cosmos-sdk/testutil/sims"
	"github.com/cosmos/cosmos-sdk/version"
	authcmd "github.com/cosmos/cosmos-sdk/x/auth/client/cli"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/app"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// rootCommand has no command that makes, imports or signs with a wallet key. A validator's server never
// holds one: the owner signs elsewhere, and "broadcast" sends what is already signed.
// The second result removes the folder the commands work in: a running node has locked its own.
func rootCommand() (*cobra.Command, func()) {
	home := app.DefaultHome()
	scratch, err := os.MkdirTemp("", "dukatd")
	if err != nil {
		panic(err)
	}
	a := app.New(log.NewNopLogger(), dbm.NewMemDB(), true, simtestutil.NewAppOptionsWithFlagHome(scratch))
	base := client.Context{}.
		WithCodec(a.Codec()).
		WithInterfaceRegistry(a.InterfaceRegistry()).
		WithTxConfig(a.TxConfig()).
		WithLegacyAmino(a.LegacyAmino()).
		WithInput(os.Stdin).
		WithAccountRetriever(authtypes.AccountRetriever{}).
		WithHomeDir(home).
		WithViper("DUKATD")

	root := &cobra.Command{
		Use:           "dukatd",
		Short:         "A validator of the dukát chain. Test coins only.",
		SilenceErrors: true,
		SilenceUsage:  true,
		PersistentPreRunE: func(cmd *cobra.Command, _ []string) error {
			cmd.SetOut(cmd.OutOrStdout())
			cmd.SetErr(cmd.ErrOrStderr())
			ctx, err := client.ReadPersistentCommandFlags(base.WithCmdContext(cmd.Context()), cmd.Flags())
			if err != nil {
				return err
			}
			if ctx, err = config.ReadFromClientConfig(ctx); err != nil {
				return err
			}
			if err := client.SetCmdClientContextHandler(ctx, cmd); err != nil {
				return err
			}
			return server.InterceptConfigsPreRunHandler(cmd, serverconfig.DefaultConfigTemplate, appConfig(), cometConfig())
		},
	}
	query := &cobra.Command{Use: "query", Aliases: []string{"q"}, Short: "Ask a running node", RunE: client.ValidateCmd}
	query.AddCommand(server.QueryBlockCmd(), authcmd.QueryTxCmd())
	root.AddCommand(
		workshopCommand(a),
		worldCommand(),
		signerCommand(),
		server.StartCmd(newApp, home),
		server.StatusCommand(),
		query,
		authcmd.GetBroadcastCommand(),
		version.NewVersionCommand(),
	)
	query.AddCommand(wasmcli.GetQueryCmd())

	options := a.AutoCLI()
	options.ClientCtx = base
	// Queries only: the transaction commands would need a wallet key on this machine.
	for _, m := range options.ModuleOptions {
		m.Tx = nil
	}
	if err := options.EnhanceRootCommand(root); err != nil {
		panic(err)
	}
	for _, c := range root.Commands() {
		if c.Name() == "tx" {
			root.RemoveCommand(c)
		}
	}
	return root, func() { _ = os.RemoveAll(scratch) }
}

func newApp(logger log.Logger, db dbm.DB, options servertypes.AppOptions) servertypes.Application {
	// The usual caches count entries, not bytes. With pieces of a planet in them a node grew past 2 GB in a day, so they
	// are smaller here. Memory is also cleaned earlier than usual, because the boards alone take up to 128 MB, and one
	// validator machine has 1 GB for everything.
	debug.SetGCPercent(50)
	return app.New(logger, wholeDB{db}, true, options, append(server.DefaultBaseappOptions(options),
		baseapp.SetIAVLCacheSize(2_000), baseapp.SetIAVLDisableFastNode(true))...)
}

// appConfig keeps every extra door shut: no REST, no gRPC, nothing but the local RPC in cometConfig.
func appConfig() any {
	c := serverconfig.DefaultConfig()
	c.MinGasPrices = "0" + dukat.Denom
	// About an hour and a half of old states. Every block and transaction is still kept.
	c.Pruning, c.PruningKeepRecent, c.PruningInterval = pruningtypes.PruningOptionCustom, "2500", "10"
	// Only what dukat-wallet and the website (server/pip-grant.js) search for goes into the index. With every event in it, it takes more
	// room than the blocks.
	c.IndexEvents = []string{"message.sender", "transfer.sender", "transfer.recipient", "trip.player"}
	c.API.Enable = false
	c.GRPC.Enable = false
	c.GRPCWeb.Enable = false
	c.Telemetry.Enabled = false
	c.StateSync.SnapshotInterval = 0
	return *c
}

// cometConfig listens on this machine only and looks for no strangers.
func cometConfig() *cmtcfg.Config {
	c := cmtcfg.DefaultConfig()
	c.Moniker = "validator" // the default is the computer's own name
	c.LogLevel = "error"
	c.RPC.ListenAddress = "tcp://127.0.0.1:26657"
	c.P2P.ListenAddress = "tcp://127.0.0.1:26656"
	c.P2P.PexReactor = false
	c.P2P.AddrBookStrict = true
	c.Consensus.TimeoutCommit = 1_700 * time.Millisecond // with what the validators need to agree, app.BlockEvery
	c.Instrumentation.Prometheus = false
	return c
}
