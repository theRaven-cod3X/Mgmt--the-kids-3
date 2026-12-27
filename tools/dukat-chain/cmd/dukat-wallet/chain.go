package main

import (
	"context"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/url"
	"strings"
	"time"

	"cosmossdk.io/math"

	abci "github.com/cometbft/cometbft/abci/types"

	wasmtypes "github.com/CosmWasm/wasmd/x/wasm/types"

	"github.com/cosmos/cosmos-sdk/client"
	"github.com/cosmos/cosmos-sdk/codec"
	"github.com/cosmos/cosmos-sdk/codec/address"
	"github.com/cosmos/cosmos-sdk/codec/types"
	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	"github.com/cosmos/cosmos-sdk/std"
	sdk "github.com/cosmos/cosmos-sdk/types"
	addresses "github.com/cosmos/cosmos-sdk/types/address"
	"github.com/cosmos/cosmos-sdk/types/bech32"
	txtypes "github.com/cosmos/cosmos-sdk/types/tx"
	"github.com/cosmos/cosmos-sdk/types/tx/signing"
	authsigning "github.com/cosmos/cosmos-sdk/x/auth/signing"
	authtx "github.com/cosmos/cosmos-sdk/x/auth/tx"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	"github.com/cosmos/cosmos-sdk/x/authz"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"
	distrtypes "github.com/cosmos/cosmos-sdk/x/distribution/types"
	"github.com/cosmos/cosmos-sdk/x/feegrant"
	slashingtypes "github.com/cosmos/cosmos-sdk/x/slashing/types"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"
	txsigning "github.com/cosmos/cosmos-sdk/x/tx/signing"

	"github.com/cosmos/gogoproto/proto"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/ballot"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/envelope"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/puzzle"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

const (
	prefix = "dukat"
	// practice is how the ID of every chain with test coins begins. This program speaks to no other.
	practice = "dukat-workshop-"
	// millionth is the smallest part of a dukát.
	millionth = 1_000_000

	// The contracts' codes, in the order the first block makes them (../../app/contracts.go).
	membersCode  = 1
	assemblyCode = 2
	timelockCode = 3
)

func setPrefixes() {
	c := sdk.GetConfig()
	c.SetBech32PrefixForAccount(prefix, prefix+"pub")
	c.SetBech32PrefixForValidator(prefix+"valoper", prefix+"valoperpub")
	c.SetBech32PrefixForConsensusNode(prefix+"valcons", prefix+"valconspub")
}

// language is what this program can read and write: the messages it sends and the answers it asks for.
func language() (codec.Codec, client.TxConfig, types.InterfaceRegistry, error) {
	registry, err := types.NewInterfaceRegistryWithOptions(types.InterfaceRegistryOptions{
		ProtoFiles: proto.HybridResolver,
		SigningOptions: txsigning.Options{
			AddressCodec:          address.Bech32Codec{Bech32Prefix: prefix},
			ValidatorAddressCodec: address.Bech32Codec{Bech32Prefix: prefix + "valoper"},
		},
	})
	if err != nil {
		return nil, nil, nil, err
	}
	std.RegisterInterfaces(registry)
	authtypes.RegisterInterfaces(registry)
	banktypes.RegisterInterfaces(registry)
	authz.RegisterInterfaces(registry)
	feegrant.RegisterInterfaces(registry)
	stakingtypes.RegisterInterfaces(registry)
	distrtypes.RegisterInterfaces(registry)
	slashingtypes.RegisterInterfaces(registry)
	wasmtypes.RegisterInterfaces(registry)
	dukat.AppModule{}.RegisterInterfaces(registry)
	mining.AppModule{}.RegisterInterfaces(registry)
	envelope.AppModule{}.RegisterInterfaces(registry)
	realm.AppModule{}.RegisterInterfaces(registry)
	puzzle.AppModule{}.RegisterInterfaces(registry)
	ballot.AppModule{}.RegisterInterfaces(registry)
	c := codec.NewProtoCodec(registry)
	return c, authtx.NewTxConfig(c, []signing.SignMode{signing.SignMode_SIGN_MODE_DIRECT, signing.SignMode_SIGN_MODE_LEGACY_AMINO_JSON}), registry, nil
}

// chain is a running node with test coins, reached over its RPC.
type chain struct {
	client.Context
	contracts map[uint64]string // the address of each contract asked for so far
	tables    *tables           // the lantern games played from here, if this program keeps any (lanterns.go)
}

// dial meets the node anew each time, so a restarted one, or another chain, is never mistaken for the last.
func dial(ctx context.Context, node string) (*chain, error) {
	at, err := url.Parse(node)
	if err != nil || at.Host == "" {
		return nil, fmt.Errorf("%q is not a node's address, such as http://127.0.0.1:26657", node)
	}
	// Nothing protects this connection, so it stays on the computer. A node elsewhere needs a tunnel of its own.
	if ip := net.ParseIP(at.Hostname()); at.Hostname() != "localhost" && (ip == nil || !ip.IsLoopback()) {
		return nil, errors.New("the node has to be on this computer (127.0.0.1). For one elsewhere, open an SSH tunnel first")
	}
	rpc, err := client.NewClientFromNode(node)
	if err != nil {
		return nil, err
	}
	c, txs, registry, err := language()
	if err != nil {
		return nil, err
	}
	status, err := rpc.Status(ctx)
	if err != nil {
		return nil, fmt.Errorf("no node answers at %s. Start the practice chain first", node)
	}
	id := status.NodeInfo.Network
	if !strings.HasPrefix(id, practice) {
		return nil, fmt.Errorf("the node runs %q. This program only works with practice chains, whose names begin with %s", id, practice)
	}
	return &chain{contracts: map[uint64]string{}, Context: client.Context{}.WithCodec(c).WithInterfaceRegistry(registry).WithTxConfig(txs).
		WithAccountRetriever(authtypes.AccountRetriever{}).WithClient(rpc).WithNodeURI(node).WithChainID(id).WithBroadcastMode("sync")}, nil
}

// account reads a public address with the cosmos or the dukat prefix. Keplr shows the same key either way.
func account(text string) (sdk.AccAddress, error) {
	hrp, data, err := bech32.DecodeAndConvert(strings.TrimSpace(text))
	if err != nil || len(data) == 0 || (hrp != prefix && hrp != "cosmos") {
		return nil, fmt.Errorf("%q is not an address that starts with dukat1 or cosmos1", text)
	}
	return data, nil
}

// amount reads dukáty, such as 12.5, and gives millionths.
func amount(text string) (sdk.Coin, error) {
	n, err := math.LegacyNewDecFromStr(strings.TrimSpace(text))
	if err != nil {
		return sdk.Coin{}, fmt.Errorf("%q is not an amount, such as 12.5", text)
	}
	n = n.MulInt64(millionth)
	if !n.IsInteger() {
		return sdk.Coin{}, errors.New("a dukát has at most six decimals")
	}
	if !n.IsPositive() || !n.TruncateInt().IsInt64() {
		return sdk.Coin{}, errors.New("the amount is more than nothing, and not more than there is")
	}
	return sdk.NewCoin(dukat.Denom, n.TruncateInt()), nil
}

// inDukaty writes millionths as DUKT, without zeros at the end.
func inDukaty(n math.Int) string {
	text := math.LegacyNewDecFromIntWithPrec(n, 6).String()
	return strings.TrimSuffix(strings.TrimRight(text, "0"), ".") + " DUKT"
}

var errNoContract = errors.New("this chain does not have that contract")

// contract finds one of the first contracts. Its address follows from the number of its first code, and it stays when an
// upgrade gives the contract a newer one.
func (c *chain) contract(ctx context.Context, code uint64) (string, error) {
	if at := c.contracts[code]; at != "" {
		return at, nil
	}
	at := firstContract(code)
	if _, err := wasmtypes.NewQueryClient(c).ContractInfo(ctx, &wasmtypes.QueryContractInfoRequest{Address: at}); err != nil {
		if strings.Contains(err.Error(), "no such contract") {
			return "", errNoContract
		}
		return "", plain(err)
	}
	c.contracts[code] = at
	return at, nil
}

// firstContract is the address that the first block gives the contract of this code (../../app/contracts.go).
func firstContract(code uint64) string {
	number := binary.BigEndian.AppendUint64(nil, code)
	return sdk.AccAddress(addresses.Module(wasmtypes.ModuleName, append(number, number...))[:wasmtypes.ContractAddrLen]).String()
}

func (c *chain) ask(ctx context.Context, code uint64, question, answer any) error {
	at, err := c.contract(ctx, code)
	if err != nil {
		return err
	}
	data, err := json.Marshal(question)
	if err != nil {
		return err
	}
	res, err := wasmtypes.NewQueryClient(c).SmartContractState(ctx, &wasmtypes.QuerySmartContractStateRequest{Address: at, QueryData: data})
	if err != nil {
		return plain(err)
	}
	return json.Unmarshal(res.Data, answer)
}

// gasPrice is what a million gas costs in the next block.
func (c *chain) gasPrice(ctx context.Context) (math.Int, error) {
	res, err := dukat.NewQueryClient(c).Fee(ctx, &dukat.QueryFeeRequest{})
	if err != nil {
		return math.Int{}, err
	}
	price, ok := math.NewIntFromString(res.GasPrice)
	if !ok {
		return math.Int{}, errors.New("the node gave no gas price")
	}
	return price, nil
}

// draft is a transaction that only waits for its signature.
type draft struct {
	ChainID       string `json:"chainId"`
	AccountNumber uint64 `json:"accountNumber,string"` // as text: it has up to twenty digits, more than JavaScript counts
	Body          []byte `json:"body"`
	AuthInfo      []byte `json:"authInfo"`
	Fee           string `json:"fee"`
	// Free tells that the treasury pays this fee, because the transaction is a member's part in deciding.
	Free bool `json:"free,omitempty"`
	// Warning is what the owner of the wallet has to know before signing, if there is anything.
	Warning string `json:"warning,omitempty"`
	// Readable is the whole transaction as text, for messages a wallet such as Keplr has never heard of. The wallet
	// shows and signs this text, so nobody has to approve bytes they cannot read.
	Readable string `json:"readable,omitempty"`
}

// prepare measures what the messages cost and writes the transaction for this public key.
func (c *chain) prepare(ctx context.Context, key []byte, msgs ...sdk.Msg) (*draft, error) {
	if len(key) != secp256k1.PubKeySize {
		return nil, errors.New("this wallet's public key is not one the chain knows")
	}
	pub := &secp256k1.PubKey{Key: key}
	from := sdk.AccAddress(pub.Address())
	_, reports := dukat.DaysWork(msgs[0])
	_, proves := realm.ProofWork(msgs[0])
	if (reports || proves) && len(msgs) == 1 { // free for a validator's computer, member or not
		if d, err := c.write(ctx, pub, true, msgs); err == nil || !strings.Contains(err.Error(), "the treasury pays") {
			return d, err
		}
	}
	free, err := c.decides(ctx, msgs)
	if err != nil {
		return nil, err
	}
	if free {
		var me struct{ Weight *uint64 }
		if err := c.ask(ctx, membersCode, object{"member": object{"addr": from.String()}}, &me); err != nil {
			return nil, err
		}
		if me.Weight != nil {
			d, err := c.write(ctx, pub, true, msgs)
			if err == nil || !strings.Contains(err.Error(), "the treasury pays") {
				return d, err
			}
			// Over the limit of one day the member pays, as for anything else.
		}
	}
	return c.write(ctx, pub, false, msgs)
}

func (c *chain) write(ctx context.Context, pub *secp256k1.PubKey, free bool, msgs []sdk.Msg) (*draft, error) {
	if !free {
		return c.writeFor(ctx, pub, nil, msgs)
	}
	at, err := c.contract(ctx, timelockCode)
	if err != nil {
		return nil, err
	}
	treasury, err := account(at)
	if err != nil {
		return nil, err
	}
	d, err := c.writeFor(ctx, pub, treasury, msgs)
	if err == nil {
		d.Free = true
	}
	return d, err
}

// writeFor writes a transaction whose fee somebody else may pay.
func (c *chain) writeFor(ctx context.Context, pub *secp256k1.PubKey, pays sdk.AccAddress, msgs []sdk.Msg) (*draft, error) {
	from := sdk.AccAddress(pub.Address())
	number, sequence, err := c.AccountRetriever.GetAccountNumberSequence(c.WithCmdContext(ctx), from)
	if err != nil {
		if strings.Contains(err.Error(), "not found") {
			return nil, errors.New("this wallet has no test coins yet, so it cannot pay a fee. Members vote for free once their wallet has received its first coin")
		}
		return nil, plain(err)
	}
	warning, err := c.bondKept(ctx, from, msgs)
	if err != nil {
		return nil, err
	}
	b, mode := c.TxConfig.NewTxBuilder(), signing.SignMode_SIGN_MODE_DIRECT
	if err := b.SetMsgs(msgs...); err != nil {
		return nil, err
	}
	if pays != nil {
		b.SetFeeGranter(pays)
	}
	words := gameWords(msgs)
	if words != "" {
		mode = signing.SignMode_SIGN_MODE_LEGACY_AMINO_JSON
		b.SetMemo(words)
	}
	if err := b.SetSignatures(signing.SignatureV2{PubKey: pub, Sequence: sequence, Data: &signing.SingleSignatureData{SignMode: mode}}); err != nil {
		return nil, err
	}
	trial, err := c.TxConfig.TxEncoder()(b.GetTx())
	if err != nil {
		return nil, err
	}
	used, result, err := c.simulate(ctx, trial)
	if err != nil {
		return nil, err
	}
	price, err := c.gasPrice(ctx)
	if err != nil {
		return nil, plain(err)
	}
	// The price can rise by an eighth in each block, so this offers room for a few. What is left over is a tip.
	gas := used.GasUsed*13/10 + 20_000
	fee := price.MulRaw(3).QuoRaw(2).Mul(math.NewIntFromUint64(gas)).QuoRaw(millionth).AddRaw(1)
	fee = fee.Add(envelope.FeesIn(result)) // for the worlds that carry its payments
	b.SetGasLimit(gas)
	b.SetFeeAmount(sdk.NewCoins(sdk.NewCoin(dukat.Denom, fee)))
	data, err := c.TxConfig.TxEncoder()(b.GetTx())
	if err != nil {
		return nil, err
	}
	var raw txtypes.TxRaw
	if err := raw.Unmarshal(data); err != nil {
		return nil, err
	}
	d := &draft{ChainID: c.ChainID, AccountNumber: number, Body: raw.BodyBytes, AuthInfo: raw.AuthInfoBytes, Fee: inDukaty(fee), Warning: warning}
	if words != "" {
		text, err := authsigning.GetSignBytesAdapter(ctx, c.TxConfig.SignModeHandler(), mode,
			authsigning.SignerData{Address: from.String(), ChainID: c.ChainID, AccountNumber: number, Sequence: sequence, PubKey: pub}, b.GetTx())
		if err != nil {
			return nil, err
		}
		d.Readable = string(text)
	}
	return d, nil
}

// simulate runs a transaction on the node without keeping it, and says how much gas it took. It uses the node's
// oldest door for this, which is open when gRPC and REST are not.
func (c *chain) simulate(ctx context.Context, tx []byte) (sdk.GasInfo, *sdk.Result, error) {
	res, err := c.Client.ABCIQuery(ctx, "/app/simulate", tx)
	// A node that has just started does not know the time before its next block, and the contracts need it.
	for end := time.Now().Add(20 * time.Second); err == nil && noTimeYet(res.Response.Log) && time.Now().Before(end); {
		select {
		case <-ctx.Done():
			return sdk.GasInfo{}, nil, ctx.Err()
		case <-time.After(time.Second):
		}
		res, err = c.Client.ABCIQuery(ctx, "/app/simulate", tx)
	}
	if err != nil {
		return sdk.GasInfo{}, nil, err
	}
	if noTimeYet(res.Response.Log) {
		return sdk.GasInfo{}, nil, errors.New("the chain has just started and has made no block yet. Try again in a moment")
	}
	if res.Response.Code != abci.CodeTypeOK {
		return sdk.GasInfo{}, nil, refusal{plain(errors.New(res.Response.Log))}
	}
	var out sdk.SimulationResponse
	if err := c.Codec.UnmarshalJSON(res.Response.Value, &out); err != nil {
		return sdk.GasInfo{}, nil, err
	}
	return out.GasInfo, out.Result, nil
}

// refusal is what the chain itself says against a transaction, not that nobody could be asked.
type refusal struct{ error }

func noTimeYet(log string) bool {
	return strings.Contains(log, "Block (unix) time must never be empty")
}

// signBytes are what a wallet signs.
func (d *draft) signBytes() ([]byte, error) {
	if d.Readable != "" {
		return []byte(d.Readable), nil
	}
	return (&txtypes.SignDoc{BodyBytes: d.Body, AuthInfoBytes: d.AuthInfo, ChainId: d.ChainID, AccountNumber: d.AccountNumber}).Marshal()
}

// send hands a signed transaction to the node and gives its hash.
func (c *chain) send(body, authInfo, signature []byte) (string, error) {
	data, err := (&txtypes.TxRaw{BodyBytes: body, AuthInfoBytes: authInfo, Signatures: [][]byte{signature}}).Marshal()
	if err != nil {
		return "", err
	}
	return c.broadcast(data)
}

func (c *chain) broadcast(tx []byte) (string, error) {
	res, err := c.BroadcastTx(tx)
	if err != nil {
		return "", err
	}
	if res.Code != 0 {
		return "", plain(errors.New(res.RawLog))
	}
	return res.TxHash, nil
}

// result looks for a transaction in the blocks. It gives nil while there is none.
func (c *chain) result(ctx context.Context, hash string) (*sdk.TxResponse, error) {
	res, err := authtx.QueryTx(c.WithCmdContext(ctx), hash)
	if err != nil {
		if strings.Contains(err.Error(), "not found") {
			return nil, nil
		}
		return nil, err
	}
	if res.Code != 0 {
		return res, plain(errors.New(res.RawLog))
	}
	return res, nil
}

func (c *chain) wait(ctx context.Context, hash string) (*sdk.TxResponse, error) {
	ctx, stop := context.WithTimeout(ctx, time.Minute)
	defer stop()
	for {
		if res, err := c.result(ctx, hash); res != nil || err != nil {
			return res, err
		}
		select {
		case <-ctx.Done():
			return nil, fmt.Errorf("no block with %s after a minute. Look at the balance before you send it again", hash)
		case <-time.After(500 * time.Millisecond):
		}
	}
}

// plain takes the machinery out of an error from the chain and leaves the sentence.
func plain(err error) error {
	text := err.Error()
	if i := strings.Index(text, "desc = "); i >= 0 {
		text = text[i+len("desc = "):]
	}
	for _, start := range []string{"failed to simulate tx: ", "failed to execute message; ", "message index: 0: "} {
		text = strings.TrimPrefix(text, start)
	}
	if strings.Contains(text, "insufficient funds") {
		return errors.New("this wallet has less than that to spend")
	}
	if _, after, ok := strings.Cut(text, "Generic error: "); ok {
		text = after
	}
	for _, end := range []string{": execute wasm contract failed", ": query wasm contract failed", ": failed to simulate tx", " [", ": unknown request"} {
		text, _, _ = strings.Cut(text, end)
	}
	return errors.New(strings.TrimSpace(text))
}
