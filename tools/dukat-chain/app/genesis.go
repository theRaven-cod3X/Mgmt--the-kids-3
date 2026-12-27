package app

import (
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"cosmossdk.io/math"

	cmtproto "github.com/cometbft/cometbft/proto/tendermint/types"
	cmttypes "github.com/cometbft/cometbft/types"

	"github.com/cosmos/cosmos-sdk/baseapp"
	codectypes "github.com/cosmos/cosmos-sdk/codec/types"
	"github.com/cosmos/cosmos-sdk/crypto/keys/ed25519"
	"github.com/cosmos/cosmos-sdk/store/v2/rootmulti"
	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/cosmos/cosmos-sdk/types/bech32"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"
	distrtypes "github.com/cosmos/cosmos-sdk/x/distribution/types"
	genutiltypes "github.com/cosmos/cosmos-sdk/x/genutil/types"
	slashingtypes "github.com/cosmos/cosmos-sdk/x/slashing/types"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"
	upgradetypes "github.com/cosmos/cosmos-sdk/x/upgrade/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/daily"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/envelope"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/puzzle"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// Identity is what a validator tells the others about itself. Everything in it is public.
type Identity struct {
	Name     string `json:"name"`
	Operator string `json:"operator"` // the account that owns the validator
	Signer   string `json:"signer"`   // the public half of the block-signing key, base64
	Node     string `json:"node"`     // the node's ID on the peer network
	// Address is where the other validators reach this node: a public IP address and a port. A workshop of one
	// has none. It is not part of the genesis.
	Address string `json:"address,omitempty"`
}

const (
	udukat = 1_000_000
	// supply is the genesis supply in docs/TOKENOMICS.md. How it is split between the project and the team
	// is not part of a workshop: whatever no validator holds sits in the keyless treasury.
	supply = 11_666_667 * udukat
	// reserve is a round workshop amount: enough to pay four validators for 50 years. The Assembly sets the real one.
	reserve = 10_000 * udukat
	// pocket is what each operator, and each member without a validator, holds to spend.
	pocket = 100 * udukat
	// maxMembers is how many members without a validator a workshop may begin with.
	maxMembers = 50
	// licenceYears is the founding term, after which the Assembly confirms each licence again.
	licenceYears = 3

	// A block holds at most this much, so a small server always keeps up.
	maxBlockBytes = 1 << 20
	maxBlockGas   = 40_000_000

	// BlockEvery is about how long a block takes. ../cmd/dukatd sets the validators' pause between two.
	BlockEvery = 2 * time.Second
	// signedWindow is how many of the last blocks count when a validator was away: about 14 hours.
	signedWindow = 25_000
)

// Start is what a workshop may begin with, beside its validators.
type Start struct {
	// Assembly is nil for a chain without the six contracts, where nobody decides anything. Only tests do that.
	Assembly *Founding
	// Members are the public addresses of first members who run no validator. Each begins with a pocket of test coins.
	Members []string
	// Carried is what an earlier chain hands over.
	Carried *Carried
	// FounderFirst is how every real workshop begins: its founder makes the first planet, and a validator earns after it
	// has a world and has mined a board. A chain that carries begins so too.
	FounderFirst bool
	// FirstFrom is an earlier chain of which nothing moves but the first planet and who has done those two.
	FirstFrom *Carried
}

// Carried is what "workshop carry" writes. Two nodes of one chain write the same bytes at the same height.
type Carried struct {
	ChainID string `json:"chain_id"`
	Height  int64  `json:"height"`
	// AppHash is the chain's own fingerprint of its whole state at that height.
	AppHash  string          `json:"app_hash"`
	Licences []dukat.Licence `json:"licences"`
	Worlds   []string        `json:"worlds"`
	// Assembly is nil if the chain had none.
	Assembly *CarriedAssembly `json:"assembly,omitempty"`
	// First is the first planet, if the chain's founder made it there. Otherwise they make it on the new chain.
	First *realm.Made `json:"first_planet,omitempty"`
	// Took is who has made a world and mined a board, which a validator needs before it earns.
	Took []dukat.Took `json:"took,omitempty"`
}

// OlderStores opens a chain that began before the program had all the parts it has now. Only "workshop carry" reads
// one: a node still refuses it, because its blocks would no longer match.
func OlderStores(b *baseapp.BaseApp) {
	b.SetStoreLoader(func(ms storetypes.CommitMultiStore) error {
		all, ok := ms.(*rootmulti.Store)
		if !ok || ms.LastCommitID().Version == 0 {
			return ms.LoadLatestVersion()
		}
		last, err := all.GetCommitInfo(ms.LastCommitID().Version)
		if err != nil {
			return err
		}
		var missing storetypes.StoreUpgrades
		for _, name := range newerStores {
			if !slices.ContainsFunc(last.StoreInfos, func(i storetypes.StoreInfo) bool { return i.Name == name }) {
				missing.Added = append(missing.Added, name)
			}
		}
		return ms.LoadLatestVersionAndUpgrade(&missing)
	})
}

// newerStores came after the first workshops. Add the name of every new part's store here.
var newerStores = []string{mining.StoreKey, envelope.StoreKey, realm.StoreKey, upgradetypes.StoreKey, puzzle.StoreKey, daily.StoreKey}

// Carry reads the last finished block of a stopped node.
func (a *App) Carry(chainID string) (*Carried, error) {
	height := a.LastBlockHeight()
	if height < 1 {
		return nil, errors.New("this chain has no blocks yet")
	}
	// Contracts need some time to run at. Nothing asked here depends on it.
	ctx := a.NewUncachedContext(false, cmtproto.Header{ChainID: chainID, Height: height, Time: time.Unix(1, 0).UTC()})
	g, err := a.Dukat.Carry(ctx)
	if err != nil {
		return nil, err
	}
	assembly, err := a.carryAssembly(ctx)
	if err != nil {
		return nil, fmt.Errorf("the Assembly's contracts: %w", err)
	}
	first, err := a.Realm.Carry(ctx)
	if err != nil {
		return nil, err
	}
	return &Carried{First: first, Took: g.Took, ChainID: chainID, Height: height, AppHash: hex.EncodeToString(a.LastCommitID().Hash), Licences: g.Licences, Worlds: g.Worlds, Assembly: assembly}, nil
}

// Operator reads an account address with the cosmos or the dukat prefix. Both name the same key.
func Operator(text string) (sdk.AccAddress, error) {
	prefix, data, err := bech32.DecodeAndConvert(strings.TrimSpace(text))
	if err != nil || len(data) != 20 || (prefix != "cosmos" && prefix != Name) {
		return nil, errors.New("the operator is a public address that starts with cosmos1 or dukat1")
	}
	return data, nil
}

// WorkshopGenesis writes the first block's state for a workshop: test coins only, every validator with the
// same bond. The same input always gives the same bytes, so everyone can compare one checksum.
func (a *App) WorkshopGenesis(chainID string, at time.Time, validators []Identity, with Start) (*genutiltypes.AppGenesis, error) {
	if !strings.HasPrefix(chainID, "dukat-workshop-") {
		return nil, errors.New("a workshop's chain ID starts with dukat-workshop-")
	}
	if len(validators) == 0 || len(validators) > dukat.MaxValidators {
		return nil, fmt.Errorf("a workshop has 1 to %d validators", dukat.MaxValidators)
	}
	state := a.basics.DefaultGenesis(a.codec)
	coins := func(n int64) sdk.Coins { return sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, n)) }
	bond := dukat.SelfBond

	var (
		accounts    []authtypes.GenesisAccount
		balances    []banktypes.Balance
		vals        []stakingtypes.Validator
		delegations []stakingtypes.Delegation
		signers     []slashingtypes.SigningInfo
		rules       dukat.GenesisState
		carried     = map[string]dukat.Licence{}
		seen        = map[string]bool{}
	)
	if with.Carried != nil {
		if with.Carried.ChainID == chainID {
			return nil, errors.New("a new chain needs a new chain ID")
		}
		if moved := with.Carried.Assembly; moved != nil {
			for _, m := range moved.Members {
				if m.JoinedAt > at.Unix() {
					return nil, fmt.Errorf("the new chain starts before %s joined on %s", m.Addr, with.Carried.ChainID)
				}
			}
		}
		rules.Licences, rules.Worlds = slices.Clone(with.Carried.Licences), with.Carried.Worlds
		for _, l := range rules.Licences {
			carried[l.Operator] = l
		}
	}
	before := with.Carried
	if before == nil {
		before = with.FirstFrom
	}
	founded := with.FounderFirst || before != nil
	if before == nil {
		before = &Carried{}
	}
	rules.WorldFirst, rules.Took = founded, before.Took
	for _, v := range validators {
		operator, err := Operator(v.Operator)
		if err != nil {
			return nil, err
		}
		signer, err := base64.StdEncoding.DecodeString(v.Signer)
		if err != nil || len(signer) != ed25519.PubKeySize {
			return nil, fmt.Errorf("%q has no valid signer", v.Name)
		}
		if v.Name == "" || seen[operator.String()] || seen[v.Signer] {
			return nil, errors.New("every validator needs its own name, operator and signer")
		}
		seen[operator.String()], seen[v.Signer] = true, true
		key := &ed25519.PubKey{Key: signer}
		packed, err := codectypes.NewAnyWithValue(key)
		if err != nil {
			return nil, err
		}
		valoper := sdk.ValAddress(operator).String()
		accounts = append(accounts, authtypes.NewBaseAccountWithAddress(operator))
		balances = append(balances, banktypes.Balance{Address: operator.String(), Coins: coins(pocket)})
		vals = append(vals, stakingtypes.Validator{
			OperatorAddress: valoper, ConsensusPubkey: packed, Status: stakingtypes.Bonded,
			Tokens: bond, DelegatorShares: math.LegacyNewDecFromInt(bond), MinSelfDelegation: bond,
			Description:   stakingtypes.Description{Moniker: v.Name},
			UnbondingTime: time.Unix(0, 0).UTC(),
			Commission:    stakingtypes.NewCommissionWithTime(math.LegacyZeroDec(), dukat.MaxCommission, math.LegacyNewDecWithPrec(1, 2), at),
		})
		delegations = append(delegations, stakingtypes.NewDelegation(operator.String(), valoper, math.LegacyNewDecFromInt(bond)))
		// x/slashing opens this record when a validator joins later. In a genesis it has to be there already,
		// or the chain stops at its third block.
		who := sdk.ConsAddress(key.Address())
		signers = append(signers, slashingtypes.SigningInfo{Address: who.String(),
			ValidatorSigningInfo: slashingtypes.NewValidatorSigningInfo(who, 0, 0, time.Unix(0, 0).UTC(), false, 0)})
		if l, ok := carried[valoper]; !ok {
			rules.Licences = append(rules.Licences, dukat.Licence{Operator: valoper, Until: at.AddDate(licenceYears, 0, 0).Unix()})
		} else if l.Revoked || l.Until <= at.Unix() {
			return nil, fmt.Errorf("the licence of %q was taken back or has run out on %s", v.Name, with.Carried.ChainID)
		}
	}
	if len(with.Members) > maxMembers {
		return nil, fmt.Errorf("a workshop begins with at most %d members who run no validator", maxMembers)
	}
	for _, m := range with.Members {
		who, err := Operator(m)
		if err != nil {
			return nil, errors.New("a member is a public address that starts with cosmos1 or dukat1")
		}
		if seen[who.String()] {
			return nil, fmt.Errorf("%s is named twice. An operator is a member already", who)
		}
		seen[who.String()] = true
		accounts = append(accounts, authtypes.NewBaseAccountWithAddress(who))
		balances = append(balances, banktypes.Balance{Address: who.String(), Coins: coins(pocket)})
	}
	n := int64(len(validators))
	module := func(name string, amount int64) {
		balances = append(balances, banktypes.Balance{Address: authtypes.NewModuleAddress(name).String(), Coins: coins(amount)})
	}
	module(stakingtypes.BondedPoolName, n*bond.Int64())
	module(dukat.ReserveName, reserve)
	module(dukat.TreasuryName, supply-reserve-n*(bond.Int64()+pocket)-int64(len(with.Members))*pocket)

	stakingParams := stakingtypes.DefaultParams()
	stakingParams.BondDenom = dukat.Denom
	stakingParams.MaxValidators = dukat.MaxValidators
	stakingParams.KeyRotationFee.Denom = dukat.Denom
	slashingParams := slashingtypes.NewParams(signedWindow, math.LegacyNewDecWithPrec(5, 2), 10*time.Minute,
		math.LegacyNewDecWithPrec(5, 2), math.LegacyZeroDec())
	distrState := distrtypes.DefaultGenesisState()
	distrState.Params.CommunityTax = math.LegacyZeroDec()
	metadata := []banktypes.Metadata{{
		Description: "Test dukáty of a workshop. They are worth nothing.",
		DenomUnits:  []*banktypes.DenomUnit{{Denom: dukat.Denom}, {Denom: Name, Exponent: 6}},
		Base:        dukat.Denom, Display: Name, Name: "test dukát", Symbol: "DUKT",
	}}

	state[authtypes.ModuleName] = a.codec.MustMarshalJSON(authtypes.NewGenesisState(authtypes.DefaultParams(), accounts))
	state[banktypes.ModuleName] = a.codec.MustMarshalJSON(banktypes.NewGenesisState(banktypes.DefaultParams(), balances, coins(supply), metadata, nil))
	state[stakingtypes.ModuleName] = a.codec.MustMarshalJSON(stakingtypes.NewGenesisState(stakingParams, vals, delegations))
	state[slashingtypes.ModuleName] = a.codec.MustMarshalJSON(slashingtypes.NewGenesisState(slashingParams, signers, nil))
	state[distrtypes.ModuleName] = a.codec.MustMarshalJSON(distrState)
	state[dukat.ModuleName] = a.codec.MustMarshalJSON(&rules)
	if founded {
		// The Founder of the Assembly runs the first validator.
		who, land := validators[0].Operator, realm.DefaultGenesis()
		if with.Assembly != nil {
			who = with.Assembly.Founder
		}
		first, err := Operator(who)
		if err != nil {
			return nil, err
		}
		land.Begin(first, before.First)
		state[realm.ModuleName] = a.codec.MustMarshalJSON(&land)
	}
	if with.Assembly != nil {
		if err := a.addAssembly(state, with.Assembly); err != nil {
			return nil, err
		}
	}
	if err := a.basics.ValidateGenesis(a.codec, a.txConfig, state); err != nil {
		return nil, err
	}
	data, err := json.Marshal(state)
	if err != nil {
		return nil, err
	}

	params := cmttypes.DefaultConsensusParams()
	params.Block.MaxBytes = maxBlockBytes
	params.Block.MaxGas = maxBlockGas
	// Old lies can still be punished for as long as a leaving validator's stake is held.
	params.Evidence.MaxAgeDuration = stakingParams.UnbondingTime
	params.Evidence.MaxAgeNumBlocks = int64(stakingParams.UnbondingTime / BlockEvery)
	genesis := &genutiltypes.AppGenesis{
		AppName: Name, ChainID: chainID, GenesisTime: at.UTC(), InitialHeight: 1, AppState: data,
		Consensus: &genutiltypes.ConsensusGenesis{Params: params},
	}
	return genesis, genesis.ValidateAndComplete()
}
