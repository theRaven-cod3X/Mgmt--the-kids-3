package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/netip"
	"net/url"
	"strings"
	"time"
	"unicode"

	"tailscale.com/net/tsaddr"
)

const mark = "dukat-invite1:"

// invitation is what one person gives to another. Its key opens the network once and only for a guest, so it is a
// secret until then. It is written nowhere on either device.
type invitation struct {
	Name  string     `json:"n"` // of the node
	Chain string     `json:"c"`
	Host  netip.Addr `json:"h"`
	Until int64      `json:"u"`
	Key   string     `json:"k"`
	// The network's own server, if it is not Tailscale's.
	Control string `json:"s,omitempty"`
}

func (i *invitation) String() string {
	data, _ := json.Marshal(i)
	sum := sha256.Sum256(data)
	return mark + base64.RawURLEncoding.EncodeToString(append(sum[:4:4], data...))
}

// readInvitation takes the text as people paste it: with line breaks, or with words around it.
func readInvitation(text string) (*invitation, error) {
	_, text, ok := strings.Cut(text, mark)
	if !ok {
		return nil, errors.New("this is not an invitation. It begins with dukat-invite1")
	}
	broken := errors.New("a part of this invitation is missing. Copy all of it")
	// A mail program breaks a long line, and what follows an empty line is no part of it.
	text = strings.ReplaceAll(strings.TrimSpace(text), "\r", "")
	text, _, _ = strings.Cut(text, "\n\n")
	text = strings.Map(func(r rune) rune {
		if unicode.IsSpace(r) {
			return -1
		}
		return r
	}, text)
	data, err := base64.RawURLEncoding.DecodeString(text)
	if err != nil || len(data) < 5 {
		return nil, broken
	}
	if sum := sha256.Sum256(data[4:]); !bytes.Equal(sum[:4], data[:4]) {
		return nil, broken
	}
	i := &invitation{}
	if json.Unmarshal(data[4:], i) != nil || i.Key == "" || !tsaddr.IsTailscaleIP(i.Host) || !strings.HasPrefix(i.Chain, practice) {
		return nil, errors.New("this invitation is not one for a practice chain")
	}
	if i.Control != "" {
		at, err := url.Parse(i.Control)
		if err != nil || (at.Scheme != "https" && at.Hostname() != "127.0.0.1") {
			return nil, errors.New("this invitation is not one for a practice chain")
		}
	}
	if time.Now().Unix() > i.Until {
		return nil, errors.New("this invitation is too old. Ask for a new one")
	}
	i.Name = plain(i.Name)
	return i, nil
}

// practice is how the name of every chain begins that this project's wallets work with.
const practice = "dukat-workshop-"

// plain makes a name that somebody else wrote safe to show: one short line without marks that hide or turn text.
func plain(name string) string {
	name = strings.Map(func(r rune) rune {
		if unicode.IsPrint(r) {
			return r
		}
		return -1
	}, name)
	if r := []rune(name); len(r) > 32 {
		name = string(r[:32])
	}
	return strings.TrimSpace(name)
}
