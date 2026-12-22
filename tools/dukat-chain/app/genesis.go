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

	codectypes "github.com/cosmos/cosmos-sdk/codec/types"
	"github.com/cosmos/cosmos-sdk/crypto/keys/ed25519"
	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/cosmos/cosmos-sdk/types/bech32"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"
	distrtypes "github.com/cosmos/cosmos-sdk/x/distribution/types"
	genutiltypes "github.com/cosmos/cosmos-sdk/x/genutil/types"
	slashingtypes "github.com/cosmos/cosmos-sdk/x/slashing/types"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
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
	// pocket is what each operator holds for fees, outside its bond.
	pocket = 100 * udukat
	// licenceYears is the founding term, after which the Assembly confirms each licence again.
	licenceYears = 3

	// A block holds at most this much, so a small server always keeps up.
	maxBlockBytes = 1 << 20
	maxBlockGas   = 40_000_000
)

// Start is what a workshop may begin with, beside its validators.
type Start struct {
	// Assembly is nil for a chain without the four contracts, where nobody decides anything. Only tests do that.
	Assembly *Founding
	// Carried is what an earlier chain hands over.
	Carried *Carried
}

// Carried is what "workshop carry" writes. Two nodes of one chain write the same bytes at the same height.
type Carried struct {
	ChainID string `json:"chain_id"`
	Height  int64  `json:"height"`
	// AppHash is the chain's own fingerprint of its whole state at that height.
	AppHash  string          `json:"app_hash"`
	Licences []dukat.Licence `json:"licences"`
	Worlds   []string        `json:"worlds"`
	// The Assembly's. A chain without one has none of these.
	Founder string   `json:"founder,omitempty"`
	Members []Member `json:"members,omitempty"`
	Facts   []Fact   `json:"facts,omitempty"`
}

// Member is one on the member list, as the contracts write it. Who left is not on it and does not move.
type Member struct {
	Address string `json:"addr"`
	// JoinedAt is 0 for a founding member. The wait before a vote counts goes on from here.
	JoinedAt    int64 `json:"joined_at"`
	ByRegistrar bool  `json:"by_registrar"`
}

// Fact is what juries, or the Assembly, decided about a world. Its verdicts are never erased.
type Fact struct {
	World    string `json:"world"`
	Kind     string `json:"kind"`
	Value    string `json:"value"`
	Verdicts []struct {
		Verdict    string `json:"verdict"`
		At         int64  `json:"at"`
		ByAssembly bool   `json:"by_assembly"`
	} `json:"verdicts"`
}

// Carry reads the last finished block of a stopped node.
func (a *App) Carry(chainID string) (*Carried, error) {
	height := a.LastBlockHeight()
	if height < 1 {
		return nil, errors.New("this chain has no blocks yet")
	}
	// Contracts refuse a clock at zero. Nothing read here looks at it.
	ctx := a.NewUncachedContext(false, cmtproto.Header{ChainID: chainID, Height: height, Time: time.Unix(1, 0)})
	g, err := a.Dukat.Carry(ctx)
	if err != nil {
		return nil, err
	}
	c := &Carried{ChainID: chainID, Height: height, AppHash: hex.EncodeToString(a.LastCommitID().Hash), Licences: g.Licences, Worlds: g.Worlds}
	return c, a.carryAssembly(ctx, c)
}

// carryAssembly reads the Founder, the members and the decided facts. It asks only what the first version of the member
// list answers too, so a newer program can read a chain that began before there were juries.
func (a *App) carryAssembly(ctx sdk.Context, c *Carried) error {
	const page = 50
	if a.wasm.GetContractInfo(ctx, contractAddress(membersCode)) == nil {
		return nil
	}
	var config struct{ Founder string }
	if err := a.read(ctx, membersCode, map[string]any{"config": struct{}{}}, &config); err != nil {
		return err
	}
	c.Founder = config.Founder
	for after := ""; ; {
		var list struct{ Members []struct{ Addr string } }
		question := map[string]any{"limit": page}
		if after != "" {
			question["start_after"] = after
		}
		if err := a.read(ctx, membersCode, map[string]any{"list_members": question}, &list); err != nil {
			return err
		}
		for _, m := range list.Members {
			member := Member{Address: m.Addr}
			if err := a.read(ctx, membersCode, map[string]any{"member_info": map[string]any{"addr": m.Addr}}, &member); err != nil {
				return err
			}
			c.Members = append(c.Members, member)
			after = m.Addr
		}
		if len(list.Members) < page {
			break
		}
	}
	// On an older chain the Assembly may have started another contract at this address.
	if jury := a.wasm.GetContractInfo(ctx, contractAddress(juryCode)); jury == nil || jury.Label != contractNames[juryCode-1] {
		return nil
	}
	for after := uint64(0); ; {
		var list []struct {
			ID uint64
			Fact
		}
		if err := a.read(ctx, juryCode, map[string]any{"facts": map[string]any{"start_after": after, "limit": page}}, &list); err != nil {
			return err
		}
		for _, f := range list {
			if after = f.ID; len(f.Verdicts) > 0 { // a fact without a verdict can be proposed again
				c.Facts = append(c.Facts, f.Fact)
			}
		}
		if len(list) < page {
			return nil
		}
	}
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
		for _, m := range with.Carried.Members {
			if m.JoinedAt > at.Unix() {
				return nil, fmt.Errorf("%s joined the chain before after this start: choose a later one", m.Address)
			}
		}
		rules.Licences, rules.Worlds = slices.Clone(with.Carried.Licences), with.Carried.Worlds
		for _, l := range rules.Licences {
			carried[l.Operator] = l
		}
	}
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
	n := int64(len(validators))
	module := func(name string, amount int64) {
		balances = append(balances, banktypes.Balance{Address: authtypes.NewModuleAddress(name).String(), Coins: coins(amount)})
	}
	module(stakingtypes.BondedPoolName, n*bond.Int64())
	module(dukat.ReserveName, reserve)
	module(dukat.TreasuryName, supply-reserve-n*(bond.Int64()+pocket))

	stakingParams := stakingtypes.DefaultParams()
	stakingParams.BondDenom = dukat.Denom
	stakingParams.MaxValidators = dukat.MaxValidators
	stakingParams.KeyRotationFee.Denom = dukat.Denom
	slashingParams := slashingtypes.NewParams(10_000, math.LegacyNewDecWithPrec(5, 2), 10*time.Minute,
		math.LegacyNewDecWithPrec(5, 2), math.LegacyNewDecWithPrec(1, 4))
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
	if with.Assembly != nil {
		with.Assembly.Continue(with.Carried, at)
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
	params.Evidence.MaxAgeNumBlocks = int64(stakingParams.UnbondingTime / (5 * time.Second))
	genesis := &genutiltypes.AppGenesis{
		AppName: Name, ChainID: chainID, GenesisTime: at.UTC(), InitialHeight: 1, AppState: data,
		Consensus: &genutiltypes.ConsensusGenesis{Params: params},
	}
	return genesis, genesis.ValidateAndComplete()
}
