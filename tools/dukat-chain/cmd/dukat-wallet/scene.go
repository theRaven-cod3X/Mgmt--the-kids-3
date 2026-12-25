package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

// A character of the game may have a will of its own: the model of the Pip that runs on this computer picks one of a few
// fair moves and finds the words. The page can speak to its own address only, so this passes the question on. Without a
// Pip, or while he rests, the answer is empty, and the page's fixed rule picks. Nothing of it reaches the chain.

const (
	pipAt      = "http://127.0.0.1:26680/scene"
	sceneWait  = 7 * time.Second // three questions to a small model take 2 to 5. After that the written line is said
	sceneWords = 400             // letters
)

type scene struct {
	Who       string      `json:"who"`
	Remembers []string    `json:"remembers"`
	Says      []string    `json:"says,omitempty"` // lines of its own, as a model of its voice
	Moves     []sceneMove `json:"moves"`
	Language  string      `json:"language"`
	Written   bool        `json:"written,omitempty"` // each move is a reviewed line, and the model only picks one
}

type sceneMove struct {
	ID   string `json:"id"`
	Does string `json:"does"`
}

type sceneSaid struct {
	Move  string `json:"move,omitempty"`
	Words string `json:"words,omitempty"`
}

// scenes passes a scene on to the Pip at an address.
func scenes(at string) func(*http.Request) (any, error) {
	// No proxy may see the question, and no answer may lead elsewhere.
	pip := &http.Client{Timeout: sceneWait, Transport: &http.Transport{MaxIdleConns: 1, IdleConnTimeout: time.Minute},
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	return func(r *http.Request) (any, error) {
		var ask scene
		if err := json.NewDecoder(r.Body).Decode(&ask); err != nil || len(ask.Moves) < 2 {
			return nil, errors.New("this scene cannot be read")
		}
		body, err := json.Marshal(ask)
		if err != nil {
			return nil, err
		}
		to, err := http.NewRequestWithContext(r.Context(), http.MethodPost, at, bytes.NewReader(body))
		if err != nil {
			return nil, err
		}
		to.Header.Set("Content-Type", "application/json")
		res, err := pip.Do(to)
		if err != nil {
			return sceneSaid{}, nil // no Pip here
		}
		defer res.Body.Close()
		var said sceneSaid
		if res.StatusCode != http.StatusOK || json.NewDecoder(io.LimitReader(res.Body, 16<<10)).Decode(&said) != nil ||
			!slices.ContainsFunc(ask.Moves, func(m sceneMove) bool { return m.ID == said.Move }) {
			return sceneSaid{}, nil
		}
		if ask.Written {
			said.Words = ""
		}
		said.Words = strings.Join(strings.FieldsFunc(said.Words, func(c rune) bool { return unicode.IsSpace(c) || unicode.IsControl(c) }), " ")
		if utf8.RuneCountInString(said.Words) > sceneWords {
			said.Words = ""
		}
		return said, nil
	}
}
