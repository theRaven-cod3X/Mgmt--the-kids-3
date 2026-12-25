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
	for _, wrong := range [][]string{{"worlds"}, {"mint"}, {"answer", "answer"}, {""}} {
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
