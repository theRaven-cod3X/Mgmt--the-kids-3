package main

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	cmtcfg "github.com/cometbft/cometbft/config"
	"github.com/cometbft/cometbft/libs/protoio"
	"github.com/cometbft/cometbft/lp2p"
	"github.com/cometbft/cometbft/p2p"
	"github.com/cometbft/cometbft/privval"
	privvalproto "github.com/cometbft/cometbft/proto/tendermint/privval"
	cmttypes "github.com/cometbft/cometbft/types"
	"github.com/libp2p/go-libp2p/core/peer"
	"github.com/libp2p/go-libp2p/p2p/security/noise"
	"github.com/spf13/cobra"

	"github.com/cosmos/cosmos-sdk/client"
	"github.com/cosmos/cosmos-sdk/server"
)

// The signing device keeps the key that signs blocks away from the server that faces the internet. It calls the
// node, never the other way round, so it needs no open port. Each side knows the other's link key and speaks to
// nobody else (libp2p Noise, which CometBFT has on the node's side).
//
// The device also keeps the record of what it signed last. That record is what stops it from signing two
// different blocks at one height, so it moves with the key, always.

func signerCommand() *cobra.Command {
	cmd := &cobra.Command{Use: "signer", Short: "Sign blocks on a device of its own, away from the node", RunE: client.ValidateCmd}
	cmd.AddCommand(signerInitCommand(), signerRunCommand())
	return cmd
}

// device is the public half of a signing device.
type device struct {
	Signer string `json:"signer"` // the public half of the block-signing key, base64
	Link   string `json:"link"`   // who the node lets in
}

func linkID(cfg *cmtcfg.Config) (peer.ID, error) {
	key, err := p2p.LoadOrGenNodeKey(cfg.NodeKeyFile())
	if err != nil {
		return "", err
	}
	return lp2p.IDFromPrivateKey(key.PrivKey)
}

func signerInitCommand() *cobra.Command {
	return &cobra.Command{
		Use:   "init",
		Short: "Make the block-signing key on this device and print its public half",
		Args:  cobra.NoArgs,
		RunE: func(cmd *cobra.Command, _ []string) error {
			cfg := server.GetServerContextFromCmd(cmd).Config
			key, state := cfg.PrivValidatorKeyFile(), cfg.PrivValidatorStateFile()
			if exists(key) || exists(state) {
				return errors.New("this home already has a signing key; it stays as it is")
			}
			for _, file := range []string{key, state} {
				if err := os.MkdirAll(filepath.Dir(file), 0o700); err != nil {
					return err
				}
			}
			link, err := linkID(cfg)
			if err != nil {
				return err
			}
			pv := privval.GenFilePV(key, state)
			pv.Save()
			data, err := json.MarshalIndent(device{Signer: base64.StdEncoding.EncodeToString(pv.Key.PubKey.Bytes()), Link: link.String()}, "", "  ")
			if err != nil {
				return err
			}
			cmd.Println(string(data))
			return nil
		},
	}
}

func signerRunCommand() *cobra.Command {
	var node, chainID string
	cmd := &cobra.Command{
		Use:   "run",
		Short: "Call the node and sign its blocks until stopped",
		Args:  cobra.NoArgs,
		RunE: func(cmd *cobra.Command, _ []string) error {
			cfg := server.GetServerContextFromCmd(cmd).Config
			if !exists(cfg.PrivValidatorKeyFile()) || !exists(cfg.PrivValidatorStateFile()) {
				return errors.New("the key or the record of what it signed last is missing; never make a new record for an old key")
			}
			them, address, err := privval.ParseNoiseAddr("noise://" + node)
			if err != nil {
				return errors.New("--validator looks like 12D3Koo...@10.0.0.2:26659")
			}
			// Two copies in one home would each sign. The lock goes with the process, however it ends.
			lock, err := os.OpenFile(filepath.Join(cfg.RootDir, "signer.lock"), os.O_CREATE|os.O_RDWR, 0o600)
			if err != nil {
				return err
			}
			defer lock.Close()
			if err := syscall.Flock(int(lock.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); err != nil {
				return errors.New("a signer already runs in this home")
			}
			key, err := p2p.LoadNodeKey(cfg.NodeKeyFile())
			if err != nil {
				return err
			}
			link, err := lp2p.PrivateKeyFromCosmosKey(key.PrivKey)
			if err != nil {
				return err
			}
			transport, err := noise.New(noise.ID, link, nil)
			if err != nil {
				return err
			}
			ctx, stop := signal.NotifyContext(cmd.Context(), os.Interrupt, syscall.SIGTERM)
			defer stop()
			s := signer{privval.LoadFilePV(cfg.PrivValidatorKeyFile(), cfg.PrivValidatorStateFile()), chainID, transport, them, address}
			var said string
			for ctx.Err() == nil {
				err := s.serve(ctx, func() { said = ""; cmd.PrintErrln("connected to the node") })
				if ctx.Err() == nil && err.Error() != said { // once, not every second
					said = err.Error()
					cmd.PrintErrln("no node:", said)
				}
				select {
				case <-ctx.Done():
				case <-time.After(time.Second):
				}
			}
			return nil
		},
	}
	cmd.Flags().StringVar(&node, "validator", "", "the node's link and address, as \"workshop identity\" printed them")
	cmd.Flags().StringVar(&chainID, "chain-id", "", "the only chain this device signs for")
	_ = cmd.MarkFlagRequired("validator")
	_ = cmd.MarkFlagRequired("chain-id")
	return cmd
}

type signer struct {
	key       cmttypes.PrivValidator
	chainID   string
	transport *noise.Transport
	node      peer.ID
	address   string
}

const (
	// The node asks for something at least every four seconds. Silence for longer means the line is dead.
	signerSilence = 10 * time.Second
	maxRequest    = 1 << 20
)

// serve answers one connection until it breaks. CometBFT's own SignerServer does not drop a connection that the
// node closed, so it would never call a restarted node again.
func (s signer) serve(ctx context.Context, connected func()) error {
	dial, cancel := context.WithTimeout(ctx, signerSilence)
	defer cancel()
	raw, err := (&net.Dialer{}).DialContext(dial, "tcp", s.address)
	if err != nil {
		return err
	}
	conn, err := s.transport.SecureOutbound(dial, raw, s.node)
	if err != nil {
		_ = raw.Close()
		return fmt.Errorf("whoever answered is not this validator's node: %w", err)
	}
	defer conn.Close()
	defer context.AfterFunc(ctx, func() { _ = conn.Close() })()
	connected()
	in, out := protoio.NewDelimitedReader(conn, maxRequest), protoio.NewDelimitedWriter(conn)
	for {
		if err := conn.SetDeadline(time.Now().Add(signerSilence)); err != nil {
			return err
		}
		var ask privvalproto.Message
		if _, err := in.ReadMsg(&ask); err != nil {
			return err
		}
		// A refusal travels back inside the answer: another chain, or a second block at the same height.
		answer, err := privval.DefaultValidationRequestHandler(s.key, ask, s.chainID)
		if err != nil {
			fmt.Fprintln(os.Stderr, "refused:", err)
		}
		if answer.Sum == nil {
			return errors.New("the node asked for something this device does not do")
		}
		if _, err := out.WriteMsg(&answer); err != nil {
			return err
		}
	}
}

// readDevice checks what a signing device printed.
func readDevice(path string) (device, error) {
	var d device
	data, err := os.ReadFile(path)
	if err != nil {
		return d, err
	}
	if err := json.Unmarshal(data, &d); err != nil {
		return d, fmt.Errorf("%s is not what \"signer init\" printed", path)
	}
	key, err := base64.StdEncoding.DecodeString(d.Signer)
	if err != nil || len(key) != 32 {
		return d, errors.New("the device's signer is not a public key")
	}
	if _, err := peer.Decode(d.Link); err != nil {
		return d, errors.New("the device's link is not valid")
	}
	return d, nil
}

// listenFor makes the node wait for one device, on one address of this machine.
func listenFor(cfg *cmtcfg.Config, d device, listen string) (string, error) {
	address := "noise://" + d.Link + "@" + listen
	if _, _, err := privval.ParseNoiseAddr(address); err != nil {
		return "", errors.New("--signer-listen is an IP address and a port of this machine")
	}
	if host, _, _ := strings.Cut(listen, ":"); host == "0.0.0.0" || strings.HasPrefix(listen, "[::]") {
		return "", errors.New("--signer-listen names one private address, never all of them")
	}
	cfg.PrivValidatorListenAddr = address
	link, err := linkID(cfg)
	if err != nil {
		return "", err
	}
	return link.String() + "@" + listen, nil
}
