package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"os"
	"time"

	"github.com/spf13/cobra"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/daily"
)

// dayView is one world of the day, as it is now or was at the end of its day.
type dayView struct {
	Number      uint32   `json:"number"` // days since 1 January 1970, in UTC
	Date        string   `json:"date"`
	First       uint32   `json:"first"` // the first and the newest day this chain has a world for
	Newest      uint32   `json:"newest"`
	Side        int      `json:"side"`
	Generation  int      `json:"generation"`
	Generations int      `json:"generations"` // of a whole day
	Settled     int      `json:"settled"`     // since when it only repeats itself, 0 while it changes
	Alive       [3]int   `json:"alive"`       // red, green and blue squares
	Board       string   `json:"board"`       // row by row: 0 empty, 1 red, 2 green, 3 blue
	Film        []string `json:"film,omitempty"`
	Every       int      `json:"every,omitempty"` // generations between two pictures of the film
}

const (
	oneDay   = 24 * 60 * 60
	filmStep = 15
)

func digitsOf(board []byte) string {
	out := make([]byte, len(board))
	for i, c := range board {
		out[i] = '0' + c
	}
	return string(out)
}

// today works a day's board out from the seed on the chain. No number means the newest day.
func (c *chain) today(ctx context.Context, number uint32, film bool, now time.Time) (*dayView, error) {
	res, err := daily.NewQueryClient(c).Day(ctx, &daily.QueryDayRequest{Number: number})
	if err != nil {
		if s, ok := status.FromError(err); ok && s.Code() == codes.Unimplemented || bytes.Contains([]byte(err.Error()), []byte("unknown query path")) {
			return nil, errors.New("this chain has no world of the day yet. It comes with the version world-of-the-day, after a vote")
		}
		return nil, plain(err)
	}
	d := res.Day
	v := &dayView{Number: d.Number, Date: time.Unix(int64(d.Number)*oneDay, 0).UTC().Format(time.DateOnly), First: res.First, Newest: res.Newest,
		Side: daily.Side, Generations: daily.Generations, Generation: daily.Generations}
	if !d.Finished { // this computer's clock may be a little behind the chain's
		v.Generation = int(min(max(now.Unix()/60-int64(d.Number)*daily.Generations, 0), daily.Generations))
	}
	var each func(int, []byte)
	if film {
		v.Every = filmStep
		each = func(g int, board []byte) {
			if g%filmStep == 0 {
				v.Film = append(v.Film, digitsOf(board))
			}
		}
	}
	board, settled := daily.Play(d.Seed, v.Generation, each)
	if sum := sha256.Sum256(board); d.Finished && !bytes.Equal(sum[:], d.BoardHash) {
		return nil, errors.New("this day does not end as the chain says. Is this program older than the chain?")
	}
	v.Settled, v.Board = settled, digitsOf(board)
	for i := range v.Alive {
		v.Alive[i] = bytes.Count(board, []byte{byte(i + 1)})
	}
	return v, nil
}

// draw prints two rows of squares in each line of text.
func (v *dayView) draw(out io.Writer, colours bool) {
	paint := [4]int{0, 203, 78, 75}
	for y := 0; y < v.Side; y += 2 {
		for x := range v.Side {
			up, down := v.Board[y*v.Side+x]-'0', v.Board[(y+1)*v.Side+x]-'0'
			switch {
			case up == 0 && down == 0:
				fmt.Fprint(out, " ")
			case !colours:
				fmt.Fprint(out, map[bool]string{true: "█", false: map[bool]string{true: "▀", false: "▄"}[up > 0]}[up > 0 && down > 0])
			case up == 0:
				fmt.Fprintf(out, "\x1b[38;5;%dm▄\x1b[0m", paint[down])
			case down == 0:
				fmt.Fprintf(out, "\x1b[38;5;%dm▀\x1b[0m", paint[up])
			default:
				fmt.Fprintf(out, "\x1b[38;5;%d;48;5;%dm▀\x1b[0m", paint[up], paint[down])
			}
		}
		fmt.Fprintln(out)
	}
}

func (p *program) addToday(root *cobra.Command) {
	var date string
	c := &cobra.Command{Use: "today", Short: "Show the world of the day, which the chain grows for everybody", Args: cobra.NoArgs,
		RunE: func(cmd *cobra.Command, _ []string) error {
			number := uint32(0)
			if date != "" {
				at, err := time.Parse(time.DateOnly, date)
				if err != nil || at.Unix() < oneDay {
					return errors.New("a day is written like 2026-12-31")
				}
				number = uint32(at.Unix() / oneDay)
			}
			c, err := dial(cmd.Context(), p.node)
			if err != nil {
				return err
			}
			v, err := c.today(cmd.Context(), number, false, time.Now())
			if err != nil {
				return err
			}
			info, err := os.Stdout.Stat()
			v.draw(os.Stdout, err == nil && info.Mode()&os.ModeCharDevice != 0 && os.Getenv("NO_COLOR") == "")
			fmt.Printf("\nThe world of %s, generation %d of %d. Alive: %d red, %d green, %d blue.\n", v.Date, v.Generation, v.Generations, v.Alive[0], v.Alive[1], v.Alive[2])
			if v.Settled > 0 {
				fmt.Printf("Since generation %d it only repeats itself.\n", v.Settled)
			}
			return nil
		}}
	c.Flags().StringVar(&date, "day", "", "an earlier day, like 2026-12-31 (UTC)")
	root.AddCommand(c)
}
