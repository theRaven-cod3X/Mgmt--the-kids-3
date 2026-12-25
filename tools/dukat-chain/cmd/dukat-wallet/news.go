package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"sort"
	"strconv"
	"strings"
	"time"

	abci "github.com/cometbft/cometbft/abci/types"
	coretypes "github.com/cometbft/cometbft/rpc/core/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// The storyteller tells only what really happened. This counts it on the chain, by the same rule on every computer:
// all blocks of one day by UTC, and in them what succeeded. It knows numbers only, never who did something.

// happening is one kind of news. The order of the list is the order of the telling.
type happening struct {
	name string // the reviewed sentences go by this name
	what string // for a person who reads the plain count
	in   func(abci.Event, string) bool
}

func event(kind string) func(abci.Event, string) bool {
	return func(e abci.Event, _ string) bool { return e.Type == kind }
}

// message is a kind of order that went through, by its name on the chain.
func message(name string) func(abci.Event, string) bool {
	return func(e abci.Event, _ string) bool { return e.Type == "message" && says(e, "action", name) }
}

// assembly is something the Assembly's contract did, and no other contract.
func assembly(what string) func(abci.Event, string) bool {
	return func(e abci.Event, at string) bool {
		return at != "" && e.Type == "wasm" && says(e, "_contract_address", at) && says(e, "action", what)
	}
}

func says(e abci.Event, key, value string) bool {
	return slices.ContainsFunc(e.Attributes, func(a abci.EventAttribute) bool { return a.Key == key && a.Value == value })
}

var happenings = []happening{
	{"games", "games against Pip", event("match_settled")},
	{"grown", "worlds that grew", event("world_grew")},
	{"trips", "trips into the world", event("trip")},
	{"built", "building work", message("/pip.realm.v1.MsgBuild")},
	{"voyages", "voyages begun", event("voyage")},
	{"votes", "votes handed in", assembly("vote")},
	{"proposals", "new proposals", assembly("propose")},
}

// news is one day on the chain. Counts follows happenings.
type news struct {
	Day    int64
	Blocks int64
	Counts []int64
}

// past is what the count needs from a node.
type past interface {
	Header(context.Context, *int64) (*coretypes.ResultHeader, error)
	BlockResults(context.Context, *int64) (*coretypes.ResultBlockResults, error)
}

// dayOf counts a day that is over. newest is a block after that day, such as the first one of the next.
func dayOf(ctx context.Context, node past, assemblyAt string, day, newest int64) (*news, error) {
	begins := func(day int64) (int64, error) {
		var trouble error
		i := sort.Search(int(newest), func(i int) bool {
			if trouble != nil {
				return true
			}
			h := int64(i) + 1
			res, err := node.Header(ctx, &h)
			if err != nil || res.Header == nil {
				trouble = fmt.Errorf("this computer's node no longer has block %d, so it cannot tell the news", h)
				return true
			}
			return res.Header.Time.Unix() >= day*dukat.Day
		})
		return int64(i) + 1, trouble
	}
	from, err := begins(day)
	if err != nil {
		return nil, err
	}
	to, err := begins(day + 1)
	if err != nil {
		return nil, err
	}
	if to > newest {
		return nil, errors.New("this day is not over yet")
	}
	got := &news{Day: day, Blocks: to - from, Counts: make([]int64, len(happenings))}
	for h := from; h < to; h++ {
		res, err := node.BlockResults(ctx, &h)
		if err != nil {
			return nil, fmt.Errorf("this computer's node no longer knows what happened in block %d", h)
		}
		events := res.FinalizeBlockEvents
		for _, tx := range res.TxsResults {
			if tx.Code == 0 {
				events = append(events, tx.Events...)
			}
		}
		for _, e := range events {
			for i, one := range happenings {
				if one.in(e, assemblyAt) {
					got.Counts[i]++
				}
			}
		}
	}
	return got, nil
}

// The sentences are the ones the owner approved, and the only ones: for each kind of news and language, how the dog, the
// cat and Pip tell it.
var sentences = func() (all map[string]map[string][]string) {
	data, err := pageFiles.ReadFile("page/news.json")
	if err == nil {
		err = json.Unmarshal(data, &all)
	}
	if err != nil {
		panic(err)
	}
	return all
}()

const (
	voices    = "abc" // the dog, the cat, Pip
	mostPiece = 4     // and the blocks
)

var voiceNames = [...]string{"Pip as the dog", "Pip as the cat", "Pip"}

type piece struct {
	kind string
	n    int64
}

// facts is the checksum of a day.
func (n *news) facts() string {
	sum := sha256.Sum256(fmt.Appendf(nil, "dukat-news/1\n%d\n%d\n%v", n.Day, n.Blocks, n.Counts))
	return hex.EncodeToString(sum[:])
}

// pieces are what is told of a day. If more happened than fits, the checksum draws which, so no kind is always left out.
func (n *news) pieces() (told []piece) {
	for i, count := range n.Counts {
		if count > 0 {
			told = append(told, piece{happenings[i].name, count})
		}
	}
	for draw, _ := hex.DecodeString(n.facts()); len(told) > mostPiece; draw = draw[1:] {
		i := int(draw[0]) % len(told)
		told = slices.Delete(told, i, i+1)
	}
	if len(told) == 0 {
		told = append(told, piece{kind: "quiet"})
	}
	return append(told, piece{"blocks", n.Blocks})
}

func (p piece) lines(language string) (lines []string) {
	for _, line := range sentences[p.kind][language] {
		lines = append(lines, strings.ReplaceAll(line, "{n}", strconv.FormatInt(p.n, 10)))
	}
	return lines
}

// story is a storyteller's answer of the day: the checksum of what happened, and a letter for who tells each piece.
func (c *chain) story(ctx context.Context, pipAt string, day, newest int64) (string, error) {
	n, err := c.dayOf(ctx, day, newest)
	if err != nil {
		return "", err
	}
	told := n.pieces()
	menus := make([][]string, len(told))
	for i, one := range told {
		menus[i] = one.lines("en")
	}
	letters, err := askSample(ctx, pipAt, object{"job": "story", "seed": n.facts(), "menus": menus})
	if err != nil {
		return "", err
	}
	if n.told(n.facts()+letters, "en") == nil {
		return "", errors.New("the Pip on this computer is older than this program and tells no news. Install him again")
	}
	return n.facts() + letters, nil
}

// told turns an answer the validators agreed on into sentences, or gives nothing if it does not belong to this day.
func (n *news) told(answer, language string) (lines []string) {
	letters, ok := strings.CutPrefix(answer, n.facts())
	pieces := n.pieces()
	if !ok || len(letters) != len(pieces) {
		return nil
	}
	for i, one := range pieces {
		voice := strings.IndexByte(voices, letters[i])
		if voice < 0 {
			return nil
		}
		lines = append(lines, voiceNames[voice]+": "+one.lines(language)[voice])
	}
	return lines
}

func (c *chain) dayOf(ctx context.Context, day, newest int64) (*news, error) {
	at, err := c.contract(ctx, assemblyCode)
	if err != nil && !errors.Is(err, errNoContract) {
		return nil, err
	}
	node, ok := c.Client.(past)
	if !ok {
		return nil, errors.New("this node cannot tell what happened")
	}
	return dayOf(ctx, node, at, day, newest)
}

func dateOf(day int64) string { return time.Unix(day*dukat.Day, 0).UTC().Format("2 January 2006") }

// news tells the newest news that the storytellers agreed on, if any, and counts the last day that is over.
func (p *program) news(ctx context.Context, language string) error {
	if len(sentences["quiet"][language]) == 0 {
		return errors.New("the news is told in en, sk or cs")
	}
	c, err := dial(ctx, p.node)
	if err != nil {
		return err
	}
	status, err := c.Client.Status(ctx)
	if err != nil {
		return plain(err)
	}
	newest := status.SyncInfo.LatestBlockHeight
	// A chain without the open jobs has no storyteller. The count works there too.
	if jobs, err := dukat.NewQueryClient(c).Jobs(ctx, &dukat.QueryJobsRequest{}); err == nil {
		if i := slices.IndexFunc(jobs.Agreed, func(a dukat.Agreed) bool { return a.Job == "story" }); i >= 0 {
			// The answer of one day tells of the day before it.
			n, err := c.dayOf(ctx, jobs.Agreed[i].Day-1, newest)
			if err != nil {
				return err
			}
			lines := n.told(jobs.Agreed[i].Answer, language)
			if lines == nil {
				return errors.New("this computer counts another day than the storytellers did, so it does not repeat their news")
			}
			fmt.Printf("News of Kocúrkovo, %s:\n", dateOf(n.Day))
			for _, line := range lines {
				fmt.Println("  " + line)
			}
			fmt.Println()
		}
	}
	got, err := c.dayOf(ctx, status.SyncInfo.LatestBlockTime.Unix()/dukat.Day-1, newest)
	if err != nil {
		return err
	}
	fmt.Printf("What happened on %s (UTC):\n", dateOf(got.Day))
	for i, one := range happenings {
		if got.Counts[i] > 0 {
			fmt.Printf("  %-22s %d\n", one.what, got.Counts[i])
		}
	}
	fmt.Printf("  %-22s %d\n", "blocks", got.Blocks)
	return nil
}
