package main

import (
	"context"
	"encoding/base64"
	"errors"
	"strings"

	"google.golang.org/protobuf/encoding/protowire"
)

// The planet that all validators grow together comes with a later version of the chain. This program knows its answers
// already, so it reads them itself: the chain's own code of today has no names for them yet.

const (
	planetPath  = "/pip.mining.v1.Query/Planet"
	picturePath = "/pip.mining.v1.Query/PlanetPicture"
	plantedPath = "/pip.mining.v1.Query/Planted"
	pictureSide = 512
	// plantedMost is how many planted worlds are read. The chain gives a hundred at a time.
	plantedMost = 500
)

type planetNow struct {
	Number     uint64    `json:"number"` // 0: this chain has none yet, and the rest is empty
	Generation uint64    `json:"generation"`
	Side       uint64    `json:"side"`
	Left       uint64    `json:"left"` // generations until it is ready, one in each block
	ReadyAt    uint64    `json:"readyAt"`
	Race       *race     `json:"race,omitempty"`
	Grounds    []ground  `json:"grounds"`
	Planted    []planted `json:"planted"`
}
type race struct {
	Side   uint64 `json:"side"`   // how wide the planet will be
	Target uint64 `json:"target"` // how many generations a drawing has to go on developing
	Until  uint64 `json:"until"`  // the generation at which the planet doubles
	Won    bool   `json:"won"`
}
type ground struct {
	Side uint64 `json:"side"`
	Name string `json:"name,omitempty"` // none: nobody found one in time, and the chain drew it
	Paid string `json:"paid,omitempty"` // none: the pool was empty
}
type planted struct {
	World string `json:"world"`
	Owner string `json:"owner"`
	Side  uint64 `json:"side"`
}

// planet reads how far it is, who found its ground and whose worlds lie there.
func (c *chain) planet(ctx context.Context) (*planetNow, error) {
	now := &planetNow{Grounds: []ground{}, Planted: []planted{}}
	said, err := c.askNew(planetPath, nil)
	if err != nil || said == nil {
		return now, err
	}
	names, err := c.names(ctx)
	if err != nil {
		return nil, err
	}
	if now, err = readPlanet(said, names); err != nil || now.Number == 0 {
		return now, err
	}
	for after := ""; len(now.Planted) < plantedMost; after = now.Planted[len(now.Planted)-1].World {
		said, err := c.askNew(plantedPath, protowire.AppendString(protowire.AppendTag(nil, 1, protowire.BytesType), after))
		if err != nil {
			return nil, err
		}
		more, err := readPlanted(said)
		if err != nil {
			return nil, err
		}
		if len(more) == 0 {
			break
		}
		now.Planted = append(now.Planted, more...)
	}
	return now, nil
}

// planetPicture is the planet in 512 by 512 points, each from 0 to 255. It is empty without a planet.
func (c *chain) planetPicture(context.Context) (any, error) {
	said, err := c.askNew(picturePath, nil)
	if err != nil {
		return nil, err
	}
	f, err := fieldsOf(said)
	if err != nil {
		return nil, err
	}
	points := f.last(3).bytes
	if len(points) != 0 && len(points) != pictureSide*pictureSide {
		return nil, errPlanet
	}
	return object{"generation": f.last(1).n, "points": base64.StdEncoding.EncodeToString(points)}, nil
}

var errPlanet = errors.New("the chain's answer about the planet cannot be read")

// askNew asks something that an older chain does not know. That is no error: the answer is then nil.
func (c *chain) askNew(path string, request []byte) ([]byte, error) {
	said, _, err := c.QueryWithData(path, request)
	if err != nil {
		if strings.Contains(err.Error(), "unknown query path") {
			return nil, nil
		}
		return nil, plain(err)
	}
	return said, nil
}

func readPlanet(said []byte, names validatorNames) (*planetNow, error) {
	now := &planetNow{Grounds: []ground{}, Planted: []planted{}}
	all, err := fieldsOf(said)
	if err != nil {
		return nil, err
	}
	is, err := fieldsOf(all.last(1).bytes)
	if err != nil {
		return nil, err
	}
	now.Number, now.Generation, now.Side = is.last(1).n, is.last(3).n, is.last(4).n
	now.Left, now.ReadyAt = all.last(2).n, all.last(3).n
	for _, f := range is {
		if f.number != 8 {
			continue
		}
		g, err := fieldsOf(f.bytes)
		if err != nil {
			return nil, err
		}
		found := ground{Side: g.last(1).n}
		if operator := string(g.last(2).bytes); operator != "" {
			found.Name = names.of(operator)
			if paid := micro(string(g.last(6).bytes)); paid.IsPositive() {
				found.Paid = inDukaty(paid)
			}
		}
		now.Grounds = append(now.Grounds, found)
	}
	if open := all.last(5); open.number != 0 {
		r, err := fieldsOf(open.bytes)
		if err != nil {
			return nil, err
		}
		now.Race = &race{Side: r.last(1).n, Target: r.last(2).n, Until: r.last(3).n, Won: r.last(4).n != 0}
	}
	return now, nil
}

func readPlanted(said []byte) ([]planted, error) {
	all, err := fieldsOf(said)
	if err != nil {
		return nil, err
	}
	var worlds []planted
	for _, f := range all {
		if f.number != 1 {
			continue
		}
		w, err := fieldsOf(f.bytes)
		if err != nil {
			return nil, err
		}
		worlds = append(worlds, planted{World: string(w.last(1).bytes), Owner: string(w.last(2).bytes), Side: w.last(5).n})
	}
	return worlds, nil
}

// field is one field of a message: a number, or bytes.
type field struct {
	number protowire.Number
	n      uint64
	bytes  []byte
}
type fields []field

// last gives the last field with this number, which is the one that counts, or an empty one.
func (all fields) last(number protowire.Number) (found field) {
	for _, f := range all {
		if f.number == number {
			found = f
		}
	}
	return found
}

func fieldsOf(message []byte) (fields, error) {
	var all fields
	for len(message) > 0 {
		number, kind, n := protowire.ConsumeTag(message)
		if n < 0 {
			return nil, errPlanet
		}
		message = message[n:]
		f := field{number: number}
		switch kind {
		case protowire.VarintType:
			f.n, n = protowire.ConsumeVarint(message)
		case protowire.BytesType:
			f.bytes, n = protowire.ConsumeBytes(message)
		default:
			n = protowire.ConsumeFieldValue(number, kind, message)
		}
		if n < 0 {
			return nil, errPlanet
		}
		message = message[n:]
		all = append(all, f)
	}
	return all, nil
}
