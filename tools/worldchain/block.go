// Package worldchain rehearses deterministic Conway world records for a Cosmos SDK module.
// A Block is a single application record. It is not a consensus block or a vote.
package worldchain

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
)

// Block is the version 1 wire record shared with public/world-block.js.
type Block struct {
	Version     int    `json:"version"`
	Parent      string `json:"parent"`
	Level       int    `json:"level"`
	Small       string `json:"small"`
	Big         string `json:"big"`
	Color       int    `json:"color"`
	Generations int    `json:"generations"`
	Ending      string `json:"ending"`
	End         string `json:"end"`
	ID          string `json:"id"`
}

// UnmarshalJSON permits exactly one occurrence of each v1 field. In particular,
// a missing parent or level cannot become a root through Go's zero values.
func (b *Block) UnmarshalJSON(data []byte) error {
	var next Block
	fields := map[string]any{
		"version": &next.Version, "parent": &next.Parent, "level": &next.Level,
		"small": &next.Small, "big": &next.Big, "color": &next.Color,
		"generations": &next.Generations, "ending": &next.Ending, "end": &next.End, "id": &next.ID,
	}
	d := json.NewDecoder(bytes.NewReader(data))
	if token, err := d.Token(); err != nil || token != json.Delim('{') {
		return errors.New("expected a world object")
	}
	for d.More() {
		token, err := d.Token()
		key, ok := token.(string)
		if err != nil || !ok || fields[key] == nil {
			return errors.New("unknown or repeated world field")
		}
		var raw json.RawMessage
		if err := d.Decode(&raw); err != nil || bytes.Equal(raw, []byte("null")) {
			return fmt.Errorf("invalid %s", key)
		}
		if err := json.Unmarshal(raw, fields[key]); err != nil {
			return fmt.Errorf("wrong type for %s", key)
		}
		delete(fields, key)
	}
	if token, err := d.Token(); err != nil || token != json.Delim('}') || len(fields) != 0 {
		return errors.New("incomplete world record")
	}
	*b = next
	return nil
}

func (b Block) digest() string {
	message := strings.Join([]string{"pip-world-v1", b.Parent, strconv.Itoa(b.Level), b.Small,
		b.Big, strconv.Itoa(b.Color), strconv.Itoa(b.Generations), b.Ending, b.End}, "\n")
	sum := sha256.Sum256([]byte(message))
	return hex.EncodeToString(sum[:])
}

func validID(s string) bool {
	return len(s) == 64 && strings.Trim(s, "0123456789abcdef") == ""
}

// ReplayWork charges the entire potential run, even for an empty starting board.
func ReplayWork(level int) (uint64, error) {
	if level < 0 || level > 2 {
		return 0, errors.New("unsupported world level")
	}
	n := uint64(32 << level)
	return n * n * (24 << level), nil
}

func (b Block) validate() error {
	if _, err := ReplayWork(b.Level); err != nil {
		return err
	}
	if b.Version != 1 || b.Color < 1 || b.Color > 3 || b.Generations < 0 || b.Generations > 24<<b.Level {
		return errors.New("invalid world parameters")
	}
	if (b.Level == 0) != (b.Parent == "") || (b.Parent != "" && !validID(b.Parent)) {
		return errors.New("invalid parent reference")
	}
	n := 32 << b.Level
	if len(b.Small) != n*n/16 || len(b.Big) != n*n/4 || len(b.End) != n*n ||
		strings.Trim(b.Small, "01") != "" || strings.Trim(b.Big, "01") != "" || strings.Trim(b.End, "0123") != "" {
		return errors.New("invalid world dimensions or cells")
	}
	switch b.Ending {
	case "empty", "still", "loop", "restless":
	default:
		return errors.New("invalid world ending")
	}
	if !validID(b.ID) || b.digest() != b.ID {
		return errors.New("world ID mismatch")
	}
	return nil
}
