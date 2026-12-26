package main

import (
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"sync/atomic"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// The owner of a planet may give it a name for adults. The chain keeps a ready name beside it (../../realm/first.go), and
// that is what this program says, until its user switches 18+ names on. The switch holds for all pages on this computer.

var adultNames atomic.Bool

func adultFile(dir string) string { return filepath.Join(dir, "adult-names") }

// adultSwitch reads the switch, or sets it. A setting that cannot be kept lasts until the program ends.
func adultSwitch(dir string) func(*http.Request) (any, error) {
	if dir != "" {
		_, err := os.Stat(adultFile(dir))
		adultNames.Store(err == nil)
	}
	return func(r *http.Request) (any, error) {
		if r.Method == http.MethodPost {
			var ask struct{ Adult *bool }
			if json.NewDecoder(r.Body).Decode(&ask) != nil || ask.Adult == nil {
				return nil, errors.New("this request cannot be read")
			}
			adultNames.Store(*ask.Adult)
			if dir != "" && *ask.Adult {
				_ = os.WriteFile(adultFile(dir), nil, 0o600)
			} else if dir != "" {
				_ = os.Remove(adultFile(dir))
			}
		}
		return object{"adult": adultNames.Load()}, nil
	}
}

// ownName is a name that its owner chose, as everybody may see it here.
func ownName(name, world string, adult bool) string {
	if adult && !adultNames.Load() {
		return realm.ReadyName(world)
	}
	return name
}

func whoSees(adult bool) string {
	if adult {
		return "The name is for adults: only who switched on 18+ names sees it, and everybody else a ready one. It stays for good"
	}
	return "Everybody can see the name, and it stays for good"
}
