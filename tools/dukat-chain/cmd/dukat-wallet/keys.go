package main

import (
	"bufio"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/big"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"

	"github.com/cosmos/go-bip39"
	"golang.org/x/term"

	"github.com/cosmos/cosmos-sdk/crypto/hd"
	"github.com/cosmos/cosmos-sdk/crypto/keyring"
	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/cosmos/cosmos-sdk/types/tx/signing"
)

// The wallets live in one folder of the person's own computer. The keys are in encrypted files behind one passphrase
// (lock.go). addresses.json beside it holds only names and public addresses, so looking needs none.
//
// Secret words are shown and typed on a real terminal, or in the window of the desktop app (desktop.go), never in a
// file, a command's arguments or the page for Keplr. Nothing here can export a key.

const (
	// path is the first account Keplr shows for the same words.
	path      = "m/44'/118'/0'/0/0"
	wordCount = 24
)

var plainName = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,31}$`)

type wallets struct {
	dir string
	tty *os.File
}

func notOnServer() error {
	if _, err := os.Stat("/etc/game"); err == nil {
		return errors.New("this is the project's server. A wallet never belongs here: use your own computer")
	}
	return nil
}

// onTerminal readies the wallets for something that needs a key or secret words.
func onTerminal(dir string) (*wallets, error) {
	if err := notOnServer(); err != nil {
		return nil, err
	}
	tty, err := os.OpenFile("/dev/tty", os.O_RDWR, 0)
	if err != nil || !term.IsTerminal(int(os.Stdin.Fd())) {
		return nil, errors.New("this needs a person at a terminal. It does not run as a service or in a pipe")
	}
	return &wallets{dir, tty}, nil
}

// open asks for the passphrase, or for a first one.
func (w *wallets) open() (keyring.Keyring, error) {
	ring, _, err := w.enter()
	if _, old, _ := lockState(w.dir); err == nil && old {
		w.say("These wallets have an older lock. \"dukat-wallet passphrase\" gives them the new one.")
	}
	return ring, err
}

// enter gives the passphrase too, for renewing the lock.
func (w *wallets) enter() (keyring.Keyring, string, error) {
	locked, _, err := lockState(w.dir)
	if err != nil {
		return nil, "", err
	}
	if !locked {
		passphrase, err := w.choose()
		if err != nil {
			return nil, "", err
		}
		ring, err := openRing(w.dir, passphrase)
		return ring, passphrase, err
	}
	for range 3 {
		passphrase, err := w.readHidden("Passphrase: ")
		if err != nil {
			return nil, "", err
		}
		ring, err := openRing(w.dir, passphrase)
		if errors.Is(err, errPassphrase) {
			w.say("That is not the passphrase.")
			continue
		}
		return ring, passphrase, err
	}
	return nil, "", errPassphrase
}

// choose asks for a new passphrase until there is a good one, twice the same.
func (w *wallets) choose() (string, error) {
	w.say("\nOne passphrase, of at least %d characters, locks the wallets on this computer. You need it whenever you sign.", leastPassphrase)
	w.say("Press Enter alone, and you get one of four words that chance picks.")
	for {
		passphrase, err := w.readHidden("New passphrase: ")
		if err != nil {
			return "", err
		}
		if passphrase == "" {
			if passphrase, err = fourWords(); err != nil {
				return "", err
			}
			w.say("\n    %s\n\nWrite it down. These four words are your passphrase, and not the %d words of a wallet.", passphrase, wordCount)
		} else if err := goodPassphrase(passphrase); err != nil {
			w.say("%s.", err)
			continue
		}
		again, err := w.readHidden("The same again: ")
		if err != nil {
			return "", err
		}
		if again == passphrase {
			return passphrase, nil
		}
		w.say("The two are not the same.")
	}
}

// renew gives all wallets here a new lock, with a new passphrase.
func (w *wallets) renew() error {
	locked, _, err := lockState(w.dir)
	if err != nil {
		return err
	}
	if !locked {
		return errNoWallet
	}
	w.say("This gives the wallets on this computer a new lock. Their addresses and their %d words stay the same.", wordCount)
	w.say("The old key files are deleted once the new ones open. An older dukat-wallet cannot open the new ones.")
	_, passphrase, err := w.enter()
	if err != nil {
		return err
	}
	next, err := w.choose()
	if err != nil {
		return err
	}
	if _, err := renewLock(w.dir, passphrase, next); err != nil {
		return err
	}
	w.say("Done. The new lock is on, and every wallet opened with it.")
	return nil
}

func (w *wallets) say(format string, a ...any) { fmt.Fprintf(w.tty, format+"\n", a...) }

func (w *wallets) read(prompt string) (string, error) {
	fmt.Fprint(w.tty, prompt)
	line, err := bufio.NewReader(w.tty).ReadString('\n')
	if err != nil && (err != io.EOF || line == "") {
		return "", errors.New("stopped")
	}
	return strings.TrimSpace(line), nil
}

func (w *wallets) readHidden(prompt string) (string, error) {
	fmt.Fprint(w.tty, prompt)
	data, err := term.ReadPassword(int(w.tty.Fd()))
	fmt.Fprintln(w.tty)
	return string(data), err
}

// clear empties the window and what can be scrolled back to.
func (w *wallets) clear() { fmt.Fprint(w.tty, "\x1b[H\x1b[2J\x1b[3J") }

// ---------- names and public addresses ----------

func readAddresses(dir string) (map[string]string, error) {
	list := map[string]string{}
	data, err := os.ReadFile(filepath.Join(dir, "addresses.json"))
	if errors.Is(err, os.ErrNotExist) {
		return list, nil
	}
	if err != nil {
		return nil, err
	}
	return list, json.Unmarshal(data, &list)
}

func writeAddresses(dir string, list map[string]string) error {
	data, err := json.MarshalIndent(list, "", "  ")
	if err != nil {
		return err
	}
	at := filepath.Join(dir, "addresses.json")
	if err := os.WriteFile(at+".new", append(data, '\n'), 0o600); err != nil {
		return err
	}
	return os.Rename(at+".new", at)
}

// find reads the name of one of these wallets, or an address.
func find(dir, text string) (sdk.AccAddress, error) {
	list, err := readAddresses(dir)
	if err != nil {
		return nil, err
	}
	if at, ok := list[text]; ok {
		return account(at)
	}
	who, err := account(text)
	if err != nil {
		return nil, fmt.Errorf("there is no wallet called %q here, and it is not an address", text)
	}
	return who, nil
}

// ---------- making and bringing back ----------

func (w *wallets) free(name string) error { return freeName(w.dir, name) }

func freeName(dir, name string) error {
	if !plainName.MatchString(name) {
		return errors.New("a name has up to 32 small letters, digits or dashes")
	}
	list, err := readAddresses(dir)
	if err != nil {
		return err
	}
	if _, taken := list[name]; taken {
		return fmt.Errorf("there is already a wallet called %q; it stays as it is", name)
	}
	return nil
}

func (w *wallets) create(name string) (sdk.AccAddress, error) {
	if err := w.free(name); err != nil {
		return nil, err
	}
	words, err := newWords()
	if err != nil {
		return nil, err
	}
	w.say("This makes a wallet for test coins. In a moment you see its %d secret words, once.\n", wordCount)
	w.say("  Write them on paper, in order. Whoever has them has the wallet.")
	w.say("  No photo, no file, no chat. Nobody from this project ever asks for them.")
	w.say("  Without the words and without this computer, the wallet is lost.\n")
	if _, err := w.read("Is nobody else looking at your screen? Press Enter to see the words. "); err != nil {
		return nil, err
	}
	for right := false; !right; {
		w.clear()
		w.show(words)
		_, err := w.read("\nPress Enter when they are on paper. The words then leave the screen. ")
		w.clear()
		if err != nil {
			return nil, err
		}
		if right, err = w.quiz(words); err != nil {
			return nil, err
		}
		if !right {
			if _, err := w.read("That was not the word. Press Enter to see them again. "); err != nil {
				return nil, err
			}
		}
	}
	return w.keep(name, strings.Join(words, " "))
}

func newWords() ([]string, error) {
	entropy, err := bip39.NewEntropy(256)
	if err != nil {
		return nil, err
	}
	phrase, err := bip39.NewMnemonic(entropy)
	return strings.Fields(phrase), err
}

// someOf picks three different places in the list of words.
func someOf(words []string) ([]int, error) {
	var ask []int
	for len(ask) < 3 {
		n, err := rand.Int(rand.Reader, big.NewInt(int64(len(words))))
		if err != nil {
			return nil, err
		}
		if i := int(n.Int64()); !slices.Contains(ask, i) {
			ask = append(ask, i)
		}
	}
	slices.Sort(ask)
	return ask, nil
}

// written reads secret words that a person typed.
func written(text string) (string, error) {
	phrase := strings.Join(strings.Fields(strings.ToLower(text)), " ")
	if _, err := bip39.MnemonicToByteArray(phrase); err != nil { // this one looks at the checksum too
		return "", errors.New("these are not the words of a wallet: one is missing, misspelt or in another place")
	}
	return phrase, nil
}

func (w *wallets) show(words []string) {
	const columns = 4
	rows := len(words) / columns
	for r := range rows {
		var line strings.Builder
		for c := range columns {
			i := c*rows + r
			fmt.Fprintf(&line, "%4d. %-10s", i+1, words[i])
		}
		w.say("%s", line.String())
	}
}

// quiz asks for three of the words, so a mistake on the paper shows now and not in a year.
func (w *wallets) quiz(words []string) (bool, error) {
	ask, err := someOf(words)
	if err != nil {
		return false, err
	}
	w.say("Now from the paper:")
	for _, i := range ask {
		answer, err := w.readHidden(fmt.Sprintf("  Word number %d (it stays hidden while you type): ", i+1))
		if err != nil {
			return false, err
		}
		if strings.ToLower(strings.TrimSpace(answer)) != words[i] {
			return false, nil
		}
	}
	return true, nil
}

func (w *wallets) restore(name string) (sdk.AccAddress, error) {
	if err := w.free(name); err != nil {
		return nil, err
	}
	w.say("Type the secret words of a wallet with test coins, in order, with spaces between them.")
	w.say("They stay hidden. Never type the words of a wallet that holds real money here.")
	text, err := w.readHidden("Words: ")
	if err != nil {
		return nil, err
	}
	phrase, err := written(text)
	if err != nil {
		return nil, err
	}
	return w.keep(name, phrase)
}

func (w *wallets) keep(name, phrase string) (sdk.AccAddress, error) {
	ring, err := w.open()
	if err != nil {
		return nil, err
	}
	return store(w.dir, ring, name, phrase)
}

// store writes a wallet's key into the encrypted keys, and its name and public address beside them.
func store(dir string, ring keyring.Keyring, name, phrase string) (sdk.AccAddress, error) {
	record, err := ring.NewAccount(name, phrase, "", path, hd.Secp256k1)
	if errors.Is(err, keyring.ErrDuplicatedAddress) {
		return nil, errors.New("this wallet is already here, under another name")
	}
	if err != nil {
		return nil, err
	}
	who, err := record.GetAddress()
	if err != nil {
		return nil, err
	}
	list, err := readAddresses(dir)
	if err != nil {
		return nil, err
	}
	list[name] = who.String()
	return who, writeAddresses(dir, list)
}

// forget takes a wallet off this computer. Its words bring it back.
func (w *wallets) forget(name string) error {
	list, err := readAddresses(w.dir)
	if err != nil {
		return err
	}
	if _, ok := list[name]; !ok {
		return fmt.Errorf("there is no wallet called %q here", name)
	}
	w.say("This takes %q off this computer. Only its secret words can bring it back.", name)
	if answer, err := w.read("Type its name to go on: "); err != nil || answer != name {
		return errors.New("nothing was changed")
	}
	ring, err := w.open()
	if err != nil {
		return err
	}
	if err := ring.Delete(name); err != nil {
		return err
	}
	delete(list, name)
	return writeAddresses(w.dir, list)
}

// ---------- signing ----------

// signer is an unlocked wallet, for one transaction.
type signer struct {
	ring   keyring.Keyring
	name   string
	public []byte
}

func (w *wallets) unlock(name string, who sdk.AccAddress) (*signer, error) {
	ring, err := w.open()
	if err != nil {
		return nil, err
	}
	return signerIn(ring, name, who)
}

func signerIn(ring keyring.Keyring, name string, who sdk.AccAddress) (*signer, error) {
	record, err := ring.Key(name)
	if err != nil {
		return nil, err
	}
	key, err := record.GetPubKey()
	if err != nil {
		return nil, err
	}
	if !who.Equals(sdk.AccAddress(key.Address())) {
		return nil, errors.New("addresses.json does not fit the key. Nothing was signed")
	}
	return &signer{ring, name, key.Bytes()}, nil
}

func (s *signer) sign(d *draft) ([]byte, error) {
	data, err := d.signBytes()
	if err != nil {
		return nil, err
	}
	signature, _, err := s.ring.Sign(s.name, data, signing.SignMode_SIGN_MODE_DIRECT)
	return signature, err
}
