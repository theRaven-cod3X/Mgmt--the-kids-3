package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"
)

const tailscaleAPI = "https://api.tailscale.com"

// api makes keys and reads the network's rules, with a client that may do these two things and no other.
type api struct{ at, client, secret string }

var web = &http.Client{Timeout: 20 * time.Second}

func (p *api) token(ctx context.Context) (string, error) {
	form := url.Values{"client_id": {p.client}, "client_secret": {p.secret}}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, p.at+"/api/v2/oauth/token", strings.NewReader(form.Encode()))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	var is struct {
		Token string `json:"access_token"`
	}
	switch code, err := do(req, &is); {
	case err != nil:
		return "", err
	case code != http.StatusOK || is.Token == "":
		return "", errors.New("Tailscale does not know this client. Copy its ID and its secret again")
	}
	return is.Token, nil
}

func do(req *http.Request, into any) (int, error) {
	res, err := web.Do(req)
	if err != nil {
		return 0, errors.New("Tailscale does not answer. Is this computer connected to the internet?")
	}
	defer res.Body.Close()
	body, err := io.ReadAll(io.LimitReader(res.Body, 4<<20))
	if err != nil {
		return 0, errors.New("Tailscale does not answer. Is this computer connected to the internet?")
	}
	if res.StatusCode == http.StatusOK && json.Unmarshal(body, into) != nil {
		return 0, errors.New("Tailscale answered something this app does not understand")
	}
	return res.StatusCode, nil
}

// key makes one that lets a single device in, once.
func (p *api) key(ctx context.Context, tag string, lasts time.Duration) (string, error) {
	token, err := p.token(ctx)
	if err != nil {
		return "", err
	}
	type create struct {
		Reusable      bool     `json:"reusable"`
		Ephemeral     bool     `json:"ephemeral"`
		Preauthorized bool     `json:"preauthorized"`
		Tags          []string `json:"tags"`
	}
	ask := map[string]any{
		"capabilities":  map[string]any{"devices": map[string]any{"create": create{Preauthorized: true, Tags: []string{tag}}}},
		"expirySeconds": int(lasts.Seconds()),
		"description":   "Dukat " + strings.TrimPrefix(tag, "tag:dukat-"),
	}
	body, err := json.Marshal(ask)
	if err != nil {
		return "", err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, p.at+"/api/v2/tailnet/-/keys", bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)
	var is struct {
		Key string `json:"key"`
	}
	switch code, err := do(req, &is); {
	case err != nil:
		return "", err
	case code != http.StatusOK || is.Key == "":
		return "", fmt.Errorf("the client may not make keys with %s. Give it \"Auth Keys: Write\" and both tags", tag)
	}
	return is.Key, nil
}

// rules is what this program reads of a network's policy.
type rules struct {
	ACLs *[]struct {
		Action string   `json:"action"`
		Src    []string `json:"src"`
		Users  []string `json:"users"` // the older words for the same
		Dst    []string `json:"dst"`
		Ports  []string `json:"ports"`
	} `json:"acls"`
	Grants *[]struct {
		Src []string `json:"src"`
		Dst []string `json:"dst"`
		IP  []string `json:"ip"`
	} `json:"grants"`
	SSH []struct {
		Src []string `json:"src"`
	} `json:"ssh"`
}

// checkRules lets nobody in before the network's rules keep a guest away from everything but the node.
func (p *api) checkRules(ctx context.Context) error {
	token, err := p.token(ctx)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, p.at+"/api/v2/tailnet/-/acl", nil)
	if err != nil {
		return err
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)
	var is rules
	switch code, err := do(req, &is); {
	case err != nil:
		return err
	case code != http.StatusOK:
		return errors.New("the client may not read the network's rules. Give it \"Policy File: Read\"")
	}
	return is.check()
}

func (r *rules) check() error {
	const change = "Change them as the guide shows, before you invite somebody"
	open := func(what string) error {
		return fmt.Errorf("the rules of your private network would let a guest reach more than your node (%s). %s", what, change)
	}
	// A network without any rule lets everybody reach everything.
	if r.ACLs == nil && r.Grants == nil {
		return open("there are no rules yet")
	}
	door := fmt.Sprintf("%s:%d", nodeTag, port)
	reaches := false
	if r.ACLs != nil {
		for _, x := range *r.ACLs {
			if !slices.ContainsFunc(append(x.Src, x.Users...), mayBeGuest) {
				continue
			}
			for _, to := range append(x.Dst, x.Ports...) {
				if to != door {
					return open(plain(to))
				}
				reaches = true
			}
		}
	}
	if r.Grants != nil {
		for _, x := range *r.Grants {
			if !slices.ContainsFunc(x.Src, mayBeGuest) {
				continue
			}
			for _, to := range x.Dst {
				if to != nodeTag {
					return open(plain(to))
				}
			}
			for _, on := range x.IP {
				if on != fmt.Sprintf("tcp:%d", port) && on != fmt.Sprint(port) {
					return open(plain(on))
				}
				reaches = true
			}
		}
	}
	for _, x := range r.SSH {
		if slices.ContainsFunc(x.Src, mayBeGuest) {
			return open("ssh")
		}
	}
	if !reaches {
		return fmt.Errorf("the rules of your private network do not let a guest reach your node yet. %s", change)
	}
	return nil
}

// mayBeGuest is true for every source that is not surely somebody else. A guest is a device with a tag, so it is
// neither a person nor in a group of persons.
func mayBeGuest(src string) bool {
	switch {
	case strings.HasPrefix(src, "tag:"):
		return src == guestTag
	case strings.HasPrefix(src, "group:"), strings.Contains(src, "@"):
		return false
	case slices.Contains([]string{"autogroup:member", "autogroup:members", "autogroup:admin", "autogroup:owner", "autogroup:it-admin", "autogroup:network-admin", "autogroup:billing-admin", "autogroup:auditor", "autogroup:shared"}, src):
		return false
	}
	return true // *, a range of addresses, a name for one, and whatever comes new
}
