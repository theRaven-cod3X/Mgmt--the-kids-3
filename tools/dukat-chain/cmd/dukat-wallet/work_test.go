package main

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

func TestJobsAreOfferedAndReported(t *testing.T) {
	c, me := offline(), someone()
	write := func(in intent) (sdk.Msg, error) { return c.message(context.Background(), me, in) }

	msg, err := write(intent{Do: "offer_jobs", Jobs: []string{"answer", "train"}})
	require.NoError(t, err)
	require.Equal(t, &dukat.MsgOfferJobs{Sender: me.String(), Jobs: []string{"answer", "train"}}, msg)
	require.Equal(t, "Your computer offers to answer questions as Pip, to teach Pip's model when the Assembly posts a task. The chain gives it one job at midnight UTC", validatorNames{}.tell(msg, me.String()))
	msg, err = write(intent{Do: "offer_jobs"})
	require.NoError(t, err)
	require.Contains(t, validatorNames{}.tell(msg, me.String()), "takes no more jobs")
	for _, wrong := range [][]string{{"post"}, {"mint"}, {"answer", "answer"}, {""}} {
		_, err = write(intent{Do: "offer_jobs", Jobs: wrong})
		require.Error(t, err, wrong)
	}

	msg, err = write(intent{Do: "report_day", Waited: &waited{Answer: 12, Characters: 3}})
	require.NoError(t, err)
	require.Equal(t, &dukat.MsgReportWaiting{Sender: me.String(), Operator: sdk.ValAddress(me).String(), Answer: 12, Characters: 3}, msg)
	_, err = write(intent{Do: "report_day"})
	require.Error(t, err)
}

func TestOnlyAWorkingPipIsReported(t *testing.T) {
	day, says := time.Now().Unix()/86_400, ""
	pip := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { fmt.Fprint(w, says) }))
	defer pip.Close()

	says = fmt.Sprintf(`{"model":"ready","name":"x","waited":{"day":%d,"answer":7,"characters":2}}`, day)
	got, err := askPip(context.Background(), pip.URL)
	require.NoError(t, err)
	require.Equal(t, &waited{Day: day, Answer: 7, Characters: 2}, got)
	for _, bad := range []string{
		`{"model":"ready"}`, `no json`,
		fmt.Sprintf(`{"model":"battery","waited":{"day":%d}}`, day),
		fmt.Sprintf(`{"model":"ready","waited":{"day":%d}}`, day-1),
	} {
		says = bad
		_, err := askPip(context.Background(), pip.URL)
		require.Error(t, err, bad)
	}
	pip.Close()
	_, err = askPip(context.Background(), pip.URL)
	require.ErrorContains(t, err, "dukat-pip start")
}

func TestAWorkerGoesThroughItsDay(t *testing.T) {
	dir, me := t.TempDir(), sdk.ValAddress(someone()).String()
	who, err := makeHelper(dir, me)
	require.NoError(t, err)
	again, err := makeHelper(dir, me)
	require.NoError(t, err)
	require.Equal(t, who, again, "one key for one computer")

	const day = 20_000
	clock, down := time.Unix(day*dukat.Day+60, 0), false
	chain := &dukat.QueryJobsResponse{Day: day, Seed: "ab", Height: 100, Workers: []dukat.Worker{
		{Operator: me, Helper: who, Jobs: []string{"watch", "answer", "chronicle", "gate"}, Duty: "watch"},
		{Operator: "one", Duty: "answer"}, {Operator: "two", Duty: "chronicle"}, {Operator: "three", Duty: "gate"},
	}}
	var sent []sdk.Msg
	busy := true
	w := &worker{dir: dir, who: who, now: func() time.Time { return clock }, say: t.Logf,
		jobs: func(context.Context) (*dukat.QueryJobsResponse, error) { return chain, nil },
		answer: func(_ context.Context, job string, _ *dukat.QueryJobsResponse) (string, error) {
			if job == "answer" && busy {
				return "", fmt.Errorf("busy")
			}
			return job + "1", nil
		},
		count: func(context.Context) (*waited, error) { return &waited{Answer: 5}, nil },
		reached: func(_ context.Context, own string, all []dukat.Worker) []string {
			require.Equal(t, me, own)
			require.Len(t, all, 4)
			return []string{"three"}
		},
		send: func(_ context.Context, msg sdk.Msg) error {
			if down {
				return fmt.Errorf("down")
			}
			sent = append(sent, msg)
			return nil
		}}
	step := func() error { t.Helper(); return w.step(context.Background()) }

	// Pip is busy at first. The other answer goes out, and his follows when he is free.
	require.ErrorContains(t, step(), "busy")
	busy, down = false, true
	require.ErrorContains(t, step(), "down")
	down = false
	require.NoError(t, step())
	require.NoError(t, step())
	require.Len(t, sent, 2)
	require.Equal(t, "chronicle", sent[0].(*dukat.MsgSealAnswers).Seals[0].Job)
	require.Equal(t, "answer", sent[1].(*dukat.MsgSealAnswers).Seals[0].Job)

	clock = time.Unix(day*dukat.Day+dukat.Day/2, 0)
	require.NoError(t, step())
	require.Len(t, sent, 4)
	open := sent[2].(*dukat.MsgOpenAnswers)
	require.Len(t, open.Answers, 2)
	for _, a := range open.Answers {
		i := 0
		if a.Job == "answer" {
			i = 1
		}
		require.Equal(t, sent[i].(*dukat.MsgSealAnswers).Seals[0].Seal, dukat.AnswerSeal(a.Job, day, me, a.Answer, open.Salt))
	}
	require.Equal(t, &dukat.MsgReportWaiting{Sender: who, Operator: me, Answer: 5, Reached: []string{"three"}}, sent[3])
	require.NoError(t, step())
	require.Len(t, sent, 4, "nothing twice")
	clock = time.Unix((day+1)*dukat.Day-60, 0)
	require.NoError(t, step())
	require.NoError(t, step())
	require.Len(t, sent, 5, "the last report has the whole day")

	clock = time.Unix((day+1)*dukat.Day+60, 0)
	require.ErrorContains(t, step(), "not begun this day")
	chain.Workers[0].Helper = ""
	require.ErrorContains(t, step(), "does not know this computer's key")
}

func TestTheChroniclersBlockLiesInThePast(t *testing.T) {
	_, err := drawnHeight("ab", 1)
	require.Error(t, err)
	seen := map[int64]bool{}
	for i := range 200 {
		at, err := drawnHeight(fmt.Sprint(i), 5)
		require.NoError(t, err)
		seen[at] = true
	}
	require.Equal(t, map[int64]bool{1: true, 2: true, 3: true, 4: true}, seen)
}
