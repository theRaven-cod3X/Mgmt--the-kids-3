package main

import (
	"bytes"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"

	files "github.com/99designs/keyring"
	"github.com/cosmos/go-bip39"
	"golang.org/x/crypto/argon2"

	"github.com/cosmos/cosmos-sdk/crypto/keyring"
	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/cosmos/cosmos-sdk/types/tx/signing"
)

// One passphrase locks all wallets of a folder. lock.json says how a passphrase becomes the secret that encrypts the
// key files, and in which folder they lie. It holds nothing secret. A folder without lock.json has the older lock of the
// SDK, whose key files lie in keyring-file. It stays usable until the person renews it (renewLock).
//
// lock.json is replaced in one step and only after the new key files were opened and tried. Until then the old ones count.

const (
	lockFile = "lock.json"
	oldKeys  = "keyring-file"
	// leastPassphrase and mostPassphrase count characters and bytes.
	leastPassphrase = 12
	mostPassphrase  = 1000
	// leastDifferent is how much has to be left of a passphrase when everything easy counts as one character.
	leastDifferent = 9
)

var (
	errPassphrase = errors.New("this is not the passphrase")
	errEasy       = errors.New("this passphrase is easy to guess. Take four words that do not belong together")
	newKeys       = regexp.MustCompile(`^keys-(\d{1,9})$`)
)

// lock is what lock.json says.
type lock struct {
	Version int    `json:"version"`
	Keys    string `json:"keys"`
	Salt    []byte `json:"salt"`
	// Argon2id: passes over so many KiB of memory with so many threads.
	Passes  uint32 `json:"passes"`
	Memory  uint32 `json:"memory"`
	Threads uint8  `json:"threads"`
}

// newLock costs about a third of a second on a usual computer.
func newLock(number int) (*lock, error) {
	l := &lock{Version: 1, Keys: fmt.Sprintf("keys-%d", number), Salt: make([]byte, 16), Passes: 8, Memory: 128 << 10, Threads: 4}
	_, err := rand.Read(l.Salt)
	return l, err
}

// readLock gives nil for a folder with the older lock, and for one without any.
func readLock(dir string) (*lock, error) {
	data, err := os.ReadFile(filepath.Join(dir, lockFile))
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	l := &lock{}
	if json.Unmarshal(data, l) != nil || l.number() == 0 || len(l.Salt) < 16 || l.Passes < 1 || l.Passes > 100 || l.Memory < 8 || l.Memory > 2<<20 || l.Threads < 1 {
		return nil, fmt.Errorf("%s cannot be read", filepath.Join(dir, lockFile))
	}
	if l.Version != 1 {
		return nil, errors.New("these wallets were locked by a newer version of this program. Use that one")
	}
	return l, nil
}

func (l *lock) write(dir string) error {
	data, err := json.MarshalIndent(l, "", "  ")
	if err != nil {
		return err
	}
	at := filepath.Join(dir, lockFile)
	f, err := os.OpenFile(at+".new", os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600)
	if err != nil {
		return err
	}
	_, err = f.Write(append(data, '\n'))
	if err = errors.Join(err, f.Sync(), f.Close()); err != nil {
		return err
	}
	if err := os.Rename(at+".new", at); err != nil {
		return err
	}
	remember(dir)
	return nil
}

// remember puts the list of files of a folder on the disk. Not every system can do that, and none needs it to go on.
func remember(folder string) {
	if f, err := os.Open(folder); err == nil {
		_ = f.Sync()
		_ = f.Close()
	}
}

func (l *lock) number() int {
	if m := newKeys.FindStringSubmatch(l.Keys); m != nil {
		n, _ := strconv.Atoi(m[1])
		return n
	}
	return 0
}

// folder holds the key files. A nil lock is the older one.
func (l *lock) folder(dir string) string {
	if l == nil {
		return filepath.Join(dir, oldKeys)
	}
	return filepath.Join(dir, l.Keys)
}

func (l *lock) secret(passphrase string) string {
	if l == nil {
		return passphrase
	}
	return base64.RawStdEncoding.EncodeToString(argon2.IDKey([]byte(passphrase), l.Salt, l.Passes, l.Memory, l.Threads, 32))
}

func (l *lock) ring(dir, passphrase string) (keyring.Keyring, error) {
	c, _, _, err := language()
	if err != nil {
		return nil, err
	}
	secret := l.secret(passphrase)
	db, err := files.Open(files.Config{
		AllowedBackends:  []files.BackendType{files.FileBackend},
		ServiceName:      prefix,
		FileDir:          l.folder(dir),
		FilePasswordFunc: func(string) (string, error) { return secret, nil },
	})
	if err != nil {
		return nil, err
	}
	return keyring.NewInMemoryWithKeyring(db, c), nil // "in memory" names only the way it is handed over
}

// keysIn names the wallets whose key files lie in a folder.
func keysIn(folder string) ([]string, error) {
	all, err := os.ReadDir(folder)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, err
	}
	var names []string
	for _, e := range all {
		if name, ok := strings.CutSuffix(e.Name(), ".info"); ok {
			names = append(names, name)
		}
	}
	return names, nil
}

// lockState says whether a passphrase locks some wallets here, and whether that is the older lock.
func lockState(dir string) (locked, old bool, err error) {
	l, err := readLock(dir)
	if err != nil {
		return false, false, err
	}
	names, err := keysIn(l.folder(dir))
	return len(names) > 0, len(names) > 0 && l == nil, err
}

// openRing opens the encrypted keys and tries the passphrase on one of them. The first passphrase ever given here
// becomes the one they are locked with.
func openRing(dir, passphrase string) (keyring.Keyring, error) {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	l, err := readLock(dir)
	if err != nil {
		return nil, err
	}
	names, err := keysIn(l.folder(dir))
	if err != nil {
		return nil, err
	}
	if len(names) == 0 {
		if list, err := readAddresses(dir); err != nil || len(list) > 0 {
			return nil, errors.Join(err, fmt.Errorf("the key files are not in %s. Nothing was changed", l.folder(dir)))
		}
		if err := goodPassphrase(passphrase); err != nil {
			return nil, err
		}
		if l, err = newLock(freeNumber(dir)); err != nil {
			return nil, err
		}
		if err := l.write(dir); err != nil {
			return nil, err
		}
		bar(dir)
		return l.ring(dir, passphrase)
	}
	ring, err := l.ring(dir, passphrase)
	if err != nil {
		return nil, err
	}
	if _, err := ring.Key(names[0]); err != nil {
		return nil, errPassphrase
	}
	return ring, nil
}

// freeNumber is one more than any folder of keys here has.
func freeNumber(dir string) int {
	most := 0
	all, _ := os.ReadDir(dir)
	for _, e := range all {
		most = max(most, (&lock{Keys: e.Name()}).number())
	}
	return most + 1
}

// renewLock locks all wallets anew, with the same passphrase or another one. The old key files are deleted only after
// every new one was read back from the disk, has the same address and gave a signature that holds.
func renewLock(dir, passphrase, next string) (keyring.Keyring, error) {
	if err := goodPassphrase(next); err != nil {
		return nil, err
	}
	locked, _, err := lockState(dir)
	if err != nil {
		return nil, err
	}
	if !locked {
		return nil, errNoWallet
	}
	was, err := readLock(dir)
	if err != nil {
		return nil, err
	}
	before, err := openRing(dir, passphrase)
	if err != nil {
		return nil, err
	}
	names, err := keysIn(was.folder(dir))
	if err != nil {
		return nil, err
	}
	l, err := newLock(freeNumber(dir))
	if err != nil {
		return nil, err
	}
	fresh := l.folder(dir)
	after, err := l.ring(dir, next)
	if err == nil {
		err = carryKeys(before, after, names)
	}
	if err == nil { // from the disk, and from the passphrase, as every later start does it
		if after, err = l.ring(dir, next); err == nil {
			err = sameKeys(before, after, names)
		}
	}
	if err == nil {
		err = settle(fresh)
	}
	if err == nil {
		err = l.write(dir)
	}
	if err != nil {
		return nil, errors.Join(fmt.Errorf("the lock stays as it was: %w", err), os.RemoveAll(fresh))
	}
	if err := os.RemoveAll(was.folder(dir)); err != nil {
		return after, fmt.Errorf("the new lock is on, but the old key files are still in %s: %w", was.folder(dir), err)
	}
	bar(dir)
	return after, nil
}

// bar puts a note where programs from before lock.json would begin a folder of keys. They fail there instead of making
// a wallet that this one does not find.
func bar(dir string) {
	if f, err := os.OpenFile(filepath.Join(dir, oldKeys), os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o600); err == nil {
		_, _ = f.WriteString("These wallets have a newer lock. Open them with the Dukát app 0.20.0 or its dukat-wallet, or later ones.\n")
		_ = f.Close()
	}
}

func carryKeys(from, to keyring.Keyring, names []string) error {
	for _, name := range names {
		once := rand.Text() // only for the way from one ring to the other, inside this program
		armor, err := from.ExportPrivKeyArmor(name, once)
		if err != nil {
			return err
		}
		if err := to.ImportPrivKey(name, armor, once); err != nil {
			return err
		}
	}
	return nil
}

func sameKeys(one, other keyring.Keyring, names []string) error {
	probe := make([]byte, 32)
	if _, err := rand.Read(probe); err != nil {
		return err
	}
	for _, name := range names {
		a, err := one.Key(name)
		if err != nil {
			return err
		}
		b, err := other.Key(name)
		if err != nil {
			return err
		}
		public, err := a.GetPubKey()
		if err != nil {
			return err
		}
		again, err := b.GetPubKey()
		if err != nil {
			return err
		}
		signature, _, err := other.Sign(name, probe, signing.SignMode_SIGN_MODE_DIRECT)
		if err != nil {
			return err
		}
		if !bytes.Equal(public.Bytes(), again.Bytes()) || !public.VerifySignature(probe, signature) {
			return fmt.Errorf("the wallet %q did not come along", name)
		}
		if _, err := other.KeyByAddress(sdk.AccAddress(public.Address())); err != nil {
			return err
		}
	}
	return nil
}

// settle waits until the files of a folder are on the disk.
func settle(folder string) error {
	all, err := os.ReadDir(folder)
	if err != nil {
		return err
	}
	for _, e := range all {
		f, err := os.OpenFile(filepath.Join(folder, e.Name()), os.O_RDWR, 0)
		if err != nil {
			return err
		}
		if err := errors.Join(f.Sync(), f.Close()); err != nil {
			return err
		}
	}
	remember(folder)
	return nil
}

// ---------- a good passphrase ----------

// easy are the words that people take first. Each counts as one character.
var easy = strings.Fields(`passphrase password passwort password heslo haslo motdepasse contrasena senha parola wachtwoord
	qwertzuiop qwertyuiop azertyuiop qwertz qwerty azerty asdfghjkl yxcvbnm zxcvbnm asdf letmein welcome iloveyou loveyou
	administrator admin default secret master superman batman starwars pokemon dragon monkey football baseball sunshine
	princess shadow trustno whatever freedom summer winter spring autumn hello love test testtest changeme access login
	guest bitcoin ethereum crypto wallet penazenka dukat dukaty coins money cosmos keplr validator blockchain pip conway
	slovensko slovakia bratislava praha berlin deutschland january february march april june july august september october
	november december monday tuesday wednesday thursday friday saturday sunday`)

// goodPassphrase refuses a new passphrase that somebody could guess. One that is in use is never asked about it.
func goodPassphrase(text string) error {
	if text != strings.TrimSpace(text) || strings.ContainsAny(text, "\r\n") {
		return errors.New("a passphrase has no space at its beginning or end")
	}
	if utf8.RuneCountInString(text) < leastPassphrase {
		return fmt.Errorf("a passphrase has at least %d characters", leastPassphrase)
	}
	if len(text) > mostPassphrase {
		return fmt.Errorf("a passphrase has at most %d characters", mostPassphrase)
	}
	if weight(text) < leastDifferent {
		return errEasy
	}
	return nil
}

var plainLetters = strings.NewReplacer("0", "o", "1", "i", "3", "e", "4", "a", "5", "s", "7", "t", "@", "a", "$", "s", "!", "i")

// weight counts the characters of a passphrase, and everything easy as one: a common word, a row such as 1234 or aaaa,
// and a part that was there before.
func weight(text string) int {
	low := strings.ToLower(text)
	n := 0
	seen := map[string]bool{}
	for len(low) > 0 {
		if size := easyStart(low); size > 0 {
			if part := low[:size]; !seen[part] {
				seen[part] = true
				n++
			}
			low = low[size:]
			continue
		}
		r, size := utf8.DecodeRuneInString(low)
		// Three characters that were there before are a repetition and not three new ones.
		if part := firstRunes(low, 3); part != "" && seen[part] {
			low = low[len(part):]
			continue
		} else if part != "" {
			seen[part] = true
		}
		if !unicode.IsSpace(r) {
			n++
		}
		low = low[size:]
	}
	return n
}

func firstRunes(text string, n int) string {
	for i := range text {
		if n == 0 {
			return text[:i]
		}
		n--
	}
	if n == 0 {
		return text
	}
	return ""
}

// easyStart says how many bytes at the beginning are one easy thing.
func easyStart(low string) int {
	best := 0
	plain := plainLetters.Replace(low) // it changes no length
	for _, w := range easy {
		if len(w) > best && (strings.HasPrefix(low, w) || strings.HasPrefix(plain, w)) {
			best = len(w)
		}
	}
	// A row goes up, down or nowhere in steps of one.
	for _, step := range []int{-1, 0, 1} {
		i := 1
		for i < len(low) && low[i] < utf8.RuneSelf && int(low[i])-int(low[i-1]) == step {
			i++
		}
		if i >= 3 && i > best {
			best = i
		}
	}
	// A year is one thing.
	if len(low) >= 4 && (low[:2] == "19" || low[:2] == "20") && low[2] >= '0' && low[2] <= '9' && low[3] >= '0' && low[3] <= '9' {
		best = max(best, 4)
	}
	return best
}

// fourWords makes a passphrase out of four words that chance picked.
func fourWords() (string, error) {
	var words []string
	for len(words) < 4 {
		n, err := rand.Int(rand.Reader, big.NewInt(int64(len(bip39.WordList))))
		if err != nil {
			return "", err
		}
		if w := bip39.WordList[n.Int64()]; !slices.Contains(words, w) {
			words = append(words, w)
		}
	}
	text := strings.Join(words, " ")
	if goodPassphrase(text) != nil {
		return fourWords()
	}
	return text, nil
}
