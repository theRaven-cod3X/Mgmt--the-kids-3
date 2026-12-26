package main

import (
	"context"
	"errors"
	"sync"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/weather"
)

// The weather over the lands of the first planet (../../weather). It is read from the newest planet that the validators
// had finished when the day began, the piece of the board over each land. It is for looking at and changes nothing.

// skyPlanet is the number of that planet, or 0 while there is none. A planet is finished in the block before the next one
// begins, so everybody who asks on the same day gets the same one.
func (c *chain) skyPlanet(ctx context.Context, height int64) (uint32, error) {
	q := mining.NewQueryClient(c)
	now, err := q.Planet(ctx, &mining.QueryPlanetRequest{})
	if olderChain(err) {
		return 0, nil
	} else if err != nil {
		return 0, plain(err)
	}
	for p := now.Planet; p.Number > 1; {
		if p.Began <= height {
			return p.Number - 1, nil
		}
		before, err := q.Planet(ctx, &mining.QueryPlanetRequest{Number: p.Number - 1})
		if err != nil {
			return 0, plain(err)
		}
		p = before.Planet
	}
	return 0, nil
}

func (c *chain) skyPiece(ctx context.Context, planet uint32, x, y int) ([]byte, error) {
	got, err := mining.NewQueryClient(c).PlanetPiece(ctx, &mining.QueryPlanetPieceRequest{Number: planet, X: uint32(x), Y: uint32(y)})
	if err != nil {
		return nil, plain(err)
	}
	return got.Board, nil
}

// weatherOfTheDay answers the question of the job "weather". It reads the whole board, 32 MB, in a few seconds.
func (p *program) weatherOfTheDay(ctx context.Context, today *dukat.QueryJobsResponse) (string, error) {
	c, err := dial(ctx, p.node)
	if err != nil {
		return "", err
	}
	planet, err := c.skyPlanet(ctx, today.Height)
	if err != nil {
		return "", err
	}
	if planet == 0 {
		return "none", nil // the validators have not finished one yet, and everybody sees that
	}
	const askers = 4
	var sky [weather.Lands * weather.Lands]uint8
	var wrong [askers]error
	var all sync.WaitGroup
	for a := range askers {
		all.Go(func() {
			for i := a; i < len(sky) && wrong[a] == nil; i += askers {
				var piece []byte
				if piece, wrong[a] = c.skyPiece(ctx, planet, i%weather.Lands, i/weather.Lands); wrong[a] == nil {
					sky[i] = weather.Of(piece, uint64(today.Day))
				}
			}
		})
	}
	all.Wait()
	if err := errors.Join(wrong[:]...); err != nil {
		return "", err
	}
	return weather.Answer(today.Seed, func(x, y int) uint8 { return sky[y*weather.Lands+x] }), nil
}

type weatherView struct {
	Season string   `json:"season,omitempty"`
	Days   []string `json:"days,omitempty"` // today and the next two. None before the first finished planet
}

// weather is that over one land. A planet that is finished today can still change what comes tomorrow.
func (c *chain) weather(ctx context.Context, land int) (*weatherView, error) {
	if land < 0 || land >= realm.Lands*realm.Lands {
		return nil, errors.New("there is no such land")
	}
	today, err := dukat.NewQueryClient(c).Jobs(ctx, &dukat.QueryJobsRequest{})
	if err != nil {
		return nil, plain(err)
	}
	planet, err := c.skyPlanet(ctx, today.Height)
	if err != nil || planet == 0 {
		return &weatherView{}, err
	}
	piece, err := c.skyPiece(ctx, planet, land%realm.Lands, land/realm.Lands)
	if err != nil {
		return nil, err
	}
	day := uint64(today.Day)
	v := &weatherView{Season: weather.Seasons[weather.Season(day)]}
	for i := range uint64(3) {
		v.Days = append(v.Days, weather.Names[weather.Of(piece, day+i)])
	}
	return v, nil
}
