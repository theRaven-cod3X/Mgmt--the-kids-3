package app

import (
	"bytes"
	"context"
	"crypto/sha256"
	"fmt"
	"slices"

	"cosmossdk.io/math"
	"github.com/spf13/cast"

	wasmkeeper "github.com/CosmWasm/wasmd/x/wasm/keeper"

	"github.com/cosmos/cosmos-sdk/baseapp"
	"github.com/cosmos/cosmos-sdk/client/flags"
	"github.com/cosmos/cosmos-sdk/runtime"
	"github.com/cosmos/cosmos-sdk/server"
	servertypes "github.com/cosmos/cosmos-sdk/server/types"
	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	"github.com/cosmos/cosmos-sdk/types/module"
	"github.com/cosmos/cosmos-sdk/x/upgrade"
	upgradekeeper "github.com/cosmos/cosmos-sdk/x/upgrade/keeper"
	upgradetypes "github.com/cosmos/cosmos-sdk/x/upgrade/types"
)

// A chain goes on with a new version of this program and keeps everything: coins, stake, votes, worlds, lands. The
// members decide it by the program's checksum (the timelock's action "upgrade"). At the block the plan names, the
// program they had stops, and the new one takes over from the same data. It is the SDK's own x/upgrade.

// step takes a chain from one version of the program to the next.
type step struct {
	// name is what the members vote on: small letters, digits and dashes.
	name string
	// stores are the keys of the modules that are new in this version.
	stores []string
	// change does what the modules' own migrations do not. It may be nil.
	change func(ctx context.Context, a *App) error
}

// Versions are the names of all upgrades this program knows, the newest last. A chain that begins with this program
// needs none of them.
func Versions() []string {
	names := []string{}
	for _, v := range versions {
		names = append(names, v.name)
	}
	return names
}

func (a *App) addUpgrades(options servertypes.AppOptions, key *storetypes.KVStoreKey) module.AppModule {
	skip := map[int64]bool{}
	for _, height := range cast.ToIntSlice(options.Get(server.FlagUnsafeSkipUpgrades)) {
		skip[int64(height)] = true
	}
	home := cast.ToString(options.Get(flags.FlagHome))
	a.Upgrade = upgradekeeper.NewKeeper(skip, runtime.NewKVStoreService(key), a.codec, home, a.BaseApp, assemblyAddress().String())
	return upgrades{upgrade.NewAppModule(a.Upgrade, a.Accounts.AddressCodec()), a.Upgrade}
}

// stepsKey stands among the modules' versions, which the chain writes in its first block and after every upgrade. Its
// number says how many of the versions above the chain has, so a later program knows which steps are still missing.
const stepsKey = "versions"

// lastUnwritten is the newest version that a chain from before stepsKey can have begun with, if it changed anything
// beyond its stores.
const lastUnwritten = "red-banners"

func place(name string) int {
	return slices.IndexFunc(versions, func(v step) bool { return v.name == name })
}

// had is how many of the versions a chain has already taken or begun with.
func (a *App) had(ctx context.Context, from module.VersionMap) (int, error) {
	if n, ok := from[stepsKey]; ok {
		if n > uint64(len(versions)) {
			return 0, fmt.Errorf("the chain has %d versions, and this program knows %d", n, len(versions))
		}
		return int(n), nil
	}
	n := place(lastUnwritten) + 1
	for i, v := range versions {
		height, err := a.Upgrade.GetDoneHeight(ctx, v.name)
		if err != nil {
			return 0, err
		}
		if height > 0 {
			n = max(n, i+1)
		}
	}
	return n, nil
}

// readyForUpgrades tells the chain what to do when a version begins. The members may vote for a later version than the
// next one, and then the steps of those between run too, the oldest first. The old program left a note on the disk when
// it stopped. Only then are the new modules' stores opened, at that one block.
func (a *App) readyForUpgrades(configurator module.Configurator) error {
	for i, v := range versions {
		a.Upgrade.SetUpgradeHandler(v.name, func(ctx context.Context, _ upgradetypes.Plan, from module.VersionMap) (module.VersionMap, error) {
			had, err := a.had(ctx, from)
			if err != nil {
				return nil, err
			}
			to, err := a.modules.RunMigrations(ctx, configurator, from)
			if err != nil {
				return nil, err
			}
			if err := a.changeContracts(sdk.UnwrapSDKContext(ctx)); err != nil {
				return nil, err
			}
			for _, missing := range versions[min(had, i) : i+1] {
				if missing.change == nil {
					continue
				}
				if err := missing.change(ctx, a); err != nil {
					return nil, fmt.Errorf("%s: %w", missing.name, err)
				}
			}
			to[stepsKey] = uint64(i + 1)
			return to, nil
		})
	}
	if len(versions) == 0 {
		return nil // the commands make an application too, and need no folder for the note
	}
	note, err := a.Upgrade.ReadUpgradeInfoFromDisk()
	if err != nil {
		return err
	}
	if i := place(note.Name); i >= 0 && !a.Upgrade.IsSkipHeight(note.Height) {
		var stores []string
		for _, v := range versions[:i+1] {
			stores = append(stores, v.stores...)
		}
		a.SetStoreLoader(openMissing(note.Height, stores))
	}
	return nil
}

// openMissing adds those of these stores that the chain's last block does not have.
func openMissing(height int64, stores []string) baseapp.StoreLoader {
	return func(all storetypes.CommitMultiStore) error {
		last := all.LastCommitID().Version
		if known, ok := all.(interface {
			GetCommitInfo(int64) (*storetypes.CommitInfo, error)
		}); ok && height == last+1 && last > 0 {
			info, err := known.GetCommitInfo(last)
			if err != nil {
				return err
			}
			stores = slices.DeleteFunc(slices.Clone(stores), func(name string) bool {
				return slices.ContainsFunc(info.StoreInfos, func(s storetypes.StoreInfo) bool { return s.Name == name })
			})
		}
		return upgradetypes.UpgradeStoreLoader(height, &storetypes.StoreUpgrades{Added: stores})(all)
	}
}

// changeContracts gives each of the six contracts the code this program carries, if it is another. What a contract has
// stored stays, and its own "migrate" may change it.
func (a *App) changeContracts(ctx sdk.Context) error {
	keeper := wasmkeeper.NewGovPermissionKeeper(a.wasm)
	for i, name := range contractNames {
		if !a.has(ctx, uint64(i+1)) {
			continue
		}
		code, err := compiledContracts.ReadFile("wasm/dao_" + name + ".wasm")
		if err != nil {
			return err
		}
		at, sum := contractAddress(uint64(i+1)), sha256.Sum256(code)
		if bytes.Equal(a.wasm.GetCodeInfo(ctx, a.wasm.GetContractInfo(ctx, at).CodeID).CodeHash, sum[:]) {
			continue
		}
		id, err := a.storeCode(ctx, code)
		if err != nil {
			return fmt.Errorf("%s: %w", name, err)
		}
		if _, err := keeper.Migrate(ctx, at, assemblyAddress(), id, []byte("{}")); err != nil {
			return fmt.Errorf("%s: %w", name, err)
		}
	}
	return nil
}

// upgrades is the SDK's module, with a stricter door.
type upgrades struct {
	upgrade.AppModule
	keeper *upgradekeeper.Keeper
}

func (u upgrades) RegisterServices(cfg module.Configurator) {
	upgradetypes.RegisterMsgServer(cfg.MsgServer(), planner{upgradekeeper.NewMsgServerImpl(u.keeper), u.keeper})
	upgradetypes.RegisterQueryServer(cfg.QueryServer(), u.keeper)
}

type planner struct {
	upgradetypes.MsgServer
	keeper *upgradekeeper.Keeper
}

// SoftwareUpgrade refuses the plans that would only stop the chain: one for a version it already has, one that names no
// program, and a second one while the first still waits.
func (p planner) SoftwareUpgrade(ctx context.Context, msg *upgradetypes.MsgSoftwareUpgrade) (*upgradetypes.MsgSoftwareUpgradeResponse, error) {
	if slices.Contains(Versions(), msg.Plan.Name) {
		return nil, sdkerrors.ErrInvalidRequest.Wrapf("this chain runs %s already", msg.Plan.Name)
	}
	if !isChecksum(msg.Plan.Info) {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("a plan names the new program by its SHA-256")
	}
	if plan, err := p.keeper.GetUpgradePlan(ctx); err == nil {
		return nil, sdkerrors.ErrInvalidRequest.Wrapf("%s begins first, at block %d", plan.Name, plan.Height)
	}
	return p.MsgServer.SoftwareUpgrade(ctx, msg)
}

func isChecksum(text string) bool {
	return len(text) == 64 && !slices.ContainsFunc([]byte(text), func(b byte) bool { return (b < '0' || b > '9') && (b < 'a' || b > 'f') })
}

// silenceIsFree ends the penalty for staying away. The validator only rests until it comes back (../dukat/ground.go).
func silenceIsFree(ctx context.Context, a *App) error {
	params, err := a.Slashing.GetParams(ctx)
	if err != nil {
		return err
	}
	params.SlashFractionDowntime = math.LegacyZeroDec()
	return a.Slashing.SetParams(ctx, params)
}

// countMoreBlocks keeps the time in which a validator may be away, and in which an old lie can be punished, now that blocks
// come faster.
func countMoreBlocks(ctx context.Context, a *App) error {
	away, err := a.Slashing.GetParams(ctx)
	if err != nil {
		return err
	}
	away.SignedBlocksWindow = signedWindow
	if err := a.Slashing.SetParams(ctx, away); err != nil {
		return err
	}
	rules, err := a.Consensus.ParamsStore.Get(ctx)
	if err != nil {
		return err
	}
	rules.Evidence.MaxAgeNumBlocks = int64(rules.Evidence.MaxAgeDuration / BlockEvery)
	return a.Consensus.ParamsStore.Set(ctx, rules)
}

// partsBecomePlaces moves the parts of the first planet that ships had found to the map of all planets.
func partsBecomePlaces(ctx context.Context, a *App) error { return a.Realm.PartsBecomePlaces(ctx) }
