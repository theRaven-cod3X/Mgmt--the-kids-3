package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keyring"
)

const (
	oldPass = "old pass"
	newPass = "plum ladder ocean violin"
)

// oldWallets makes a folder as this program made it before lock.json, with the SDK's own keyring.
func oldWallets(t *testing.T, names ...string) (dir string) {
	t.Helper()
	dir = t.TempDir()
	c, _, _, err := language()
	require.NoError(t, err)
	ring, err := keyring.New(prefix, keyring.BackendFile, dir, strings.NewReader(oldPass+"\n"+oldPass+"\n"), c)
	require.NoError(t, err)
	for _, name := range names {
		words, err := newWords()
		require.NoError(t, err)
		_, err = store(dir, ring, name, strings.Join(words, " "))
		require.NoError(t, err)
	}
	return dir
}

// requireBar makes a wallet the way older programs do, which has to fail.
func requireBar(t *testing.T, dir string) {
	t.Helper()
	c, _, _, err := language()
	require.NoError(t, err)
	older, err := keyring.New(prefix, keyring.BackendFile, dir, strings.NewReader(oldPass+"\n"+oldPass+"\n"), c)
	if err == nil {
		var words []string
		words, err = newWords()
		require.NoError(t, err)
		_, err = store(dir, older, "stray", strings.Join(words, " "))
	}
	require.Error(t, err)
	list, err := readAddresses(dir)
	require.NoError(t, err)
	require.NotContains(t, list, "stray")
}

func there(t *testing.T, dir string) (names []string) {
	t.Helper()
	all, err := os.ReadDir(dir)
	require.NoError(t, err)
	for _, e := range all {
		names = append(names, e.Name())
	}
	return names
}

func TestAnOldLockIsRenewedWithoutLoss(t *testing.T) {
	dir := oldWallets(t, "first", "second", "third")
	list, err := readAddresses(dir)
	require.NoError(t, err)

	// It stays usable as it is, with its short passphrase.
	locked, old, err := lockState(dir)
	require.NoError(t, err)
	require.True(t, locked && old)
	_, err = openRing(dir, newPass)
	require.ErrorIs(t, err, errPassphrase)
	_, err = openRing(dir, oldPass)
	require.NoError(t, err)

	// Nothing changes without the right passphrase and a good new one.
	before := there(t, dir)
	_, err = renewLock(dir, "not this one", newPass)
	require.ErrorIs(t, err, errPassphrase)
	_, err = renewLock(dir, oldPass, "password")
	require.ErrorContains(t, err, "at least 12")
	require.Equal(t, before, there(t, dir))

	_, err = renewLock(dir, oldPass, newPass)
	require.NoError(t, err)
	require.Equal(t, []string{"addresses.json", oldKeys, "keys-1", lockFile}, there(t, dir))
	requireBar(t, dir)
	_, old, err = lockState(dir)
	require.NoError(t, err)
	require.False(t, old)
	_, err = openRing(dir, oldPass)
	require.ErrorIs(t, err, errPassphrase)
	ring, err := openRing(dir, newPass)
	require.NoError(t, err)
	for name, address := range list {
		who, err := account(address)
		require.NoError(t, err)
		_, err = signerIn(ring, name, who)
		require.NoError(t, err, name)
	}

	// And once more, from a new lock to another one, with a wallet that came later.
	words, err := newWords()
	require.NoError(t, err)
	_, err = store(dir, ring, "fourth", strings.Join(words, " "))
	require.NoError(t, err)
	_, err = renewLock(dir, newPass, newPass+" again")
	require.NoError(t, err)
	require.Equal(t, []string{"addresses.json", oldKeys, "keys-2", lockFile}, there(t, dir))
	ring, err = openRing(dir, newPass+" again")
	require.NoError(t, err)
	_, err = ring.Key("fourth")
	require.NoError(t, err)
}

func TestTheOldLockStaysWhenOneKeyDoesNotComeAlong(t *testing.T) {
	dir := oldWallets(t, "first", "second")
	at := filepath.Join(dir, oldKeys, "second.info")
	whole, err := os.ReadFile(at)
	require.NoError(t, err)
	require.NoError(t, os.WriteFile(at, whole[:len(whole)/2], 0o600))
	before := there(t, dir)
	_, err = renewLock(dir, oldPass, newPass)
	require.ErrorContains(t, err, "stays as it was")
	require.Equal(t, before, there(t, dir))

	require.NoError(t, os.WriteFile(at, whole, 0o600))
	_, err = openRing(dir, oldPass)
	require.NoError(t, err)
}

// A computer that went off in the middle left new key files behind that no lock.json names.
func TestAHalfRenewedLockIsBegunAgain(t *testing.T) {
	dir := oldWallets(t, "first")
	require.NoError(t, os.MkdirAll(filepath.Join(dir, "keys-1"), 0o700))
	require.NoError(t, os.WriteFile(filepath.Join(dir, "keys-1", "first.info"), []byte("half"), 0o600))
	_, err := openRing(dir, oldPass)
	require.NoError(t, err)
	_, err = renewLock(dir, oldPass, newPass)
	require.NoError(t, err)
	_, err = openRing(dir, newPass)
	require.NoError(t, err)
}

func TestTheLockIsReadStrictly(t *testing.T) {
	dir := t.TempDir()
	l, err := newLock(3)
	require.NoError(t, err)
	require.GreaterOrEqual(t, uint64(l.Passes)*uint64(l.Memory), uint64(1<<20), "one try reads and writes a GiB of memory")
	require.NoError(t, l.write(dir))
	again, err := readLock(dir)
	require.NoError(t, err)
	require.Equal(t, l, again)
	for _, bad := range []string{"", "{}", `{"version":1,"keys":"../x","salt":"AAAAAAAAAAAAAAAAAAAAAA==","passes":8,"memory":131072,"threads":4}`, `{"version":1,"keys":"keys-1","salt":"AA==","passes":8,"memory":131072,"threads":4}`} {
		require.NoError(t, os.WriteFile(filepath.Join(dir, lockFile), []byte(bad), 0o600))
		_, err := readLock(dir)
		require.ErrorContains(t, err, "cannot be read", bad)
	}
	l.Version = 2
	require.NoError(t, l.write(dir))
	_, err = readLock(dir)
	require.ErrorContains(t, err, "newer version")
}

func TestMissingKeyFilesAreNotReplaced(t *testing.T) {
	dir := oldWallets(t, "first")
	require.NoError(t, os.Rename(filepath.Join(dir, oldKeys), filepath.Join(dir, "elsewhere")))
	_, err := openRing(dir, newPass)
	require.ErrorContains(t, err, "Nothing was changed")
	require.NoFileExists(t, filepath.Join(dir, lockFile))
}

func TestAPassphraseIsNotEasyToGuess(t *testing.T) {
	for _, bad := range []string{"password", "12345678", "short", strings.Repeat("x", mostPassphrase+1), " " + newPass} {
		require.Error(t, goodPassphrase(bad), bad)
	}
	for _, bad := range []string{"password1234", "passwordpassword", "P@ssw0rd2026!", "123456789012", "aaaaaaaaaaaaaaaa", "abcabcabcabcabc", "qwertzuiop123", "qwerty qwerty qwerty", "dukatwallet2026", "iloveyou12345", "Slovensko2026!", "heslo heslo heslo", "987654321098", "a long passphrase"} {
		require.ErrorIs(t, goodPassphrase(bad), errEasy, bad)
	}
	for _, good := range []string{newPass, "moja mačka spí na peci", "x7$Kq9!vLm2#", "Mein Hund frisst gern Äpfel", "我家的小狗喜欢在雪地里跑步"} {
		require.NoError(t, goodPassphrase(good), good)
	}
	seen := map[string]bool{}
	for range 200 {
		text, err := fourWords()
		require.NoError(t, err)
		require.Len(t, strings.Fields(text), 4)
		require.NoError(t, goodPassphrase(text), text)
		seen[text] = true
	}
	require.Len(t, seen, 200)
}

func TestNewWordsAreForgotten(t *testing.T) {
	a := &desk{dir: t.TempDir(), wait: 50 * time.Millisecond}
	keep := func() string {
		_, err := a.keep(ask{Answers: []string{"no", "no", "no"}, Passphrase: newPass})
		return err.Error()
	}
	_, err := a.words("first")
	require.NoError(t, err)
	made := a.making
	require.Contains(t, keep(), "is another one")
	a.lock()
	require.Contains(t, keep(), "make the words first")
	require.Empty(t, strings.Join(made.words, ""))

	_, err = a.words("first")
	require.NoError(t, err)
	require.Eventually(t, func() bool { return keep() == "make the words first" }, 5*time.Second, 10*time.Millisecond)
}

func TestTheAppRenewsAnOldLock(t *testing.T) {
	a := openApp(t, oldWallets(t, "first", "second"))
	seen := a.done("wallets", nil)
	require.Equal(t, true, seen["oldLock"])
	a.done("unlock", object{"passphrase": oldPass})
	next := a.done("four_words", nil)["passphrase"].(string)
	a.refused("not the passphrase", "renew_lock", object{"passphrase": "wrong", "next": next})
	after := a.done("renew_lock", object{"passphrase": oldPass, "next": next})
	require.Equal(t, seen["wallets"], after["wallets"])
	require.Equal(t, false, after["oldLock"])
	require.Equal(t, true, after["open"])
	a.done("lock", nil)
	a.refused("not the passphrase", "unlock", object{"passphrase": oldPass})
	a.done("unlock", object{"passphrase": next})
}
