package app

import (
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
)

type lantern struct {
	Round   uint64  `json:"round"`
	RoundAt int64   `json:"round_at"`
	Bearer  *string `json:"bearer"`
	Text    *string `json:"text"`
	Open    bool    `json:"open"`
}

func (d *dao) lantern(id int) (l lantern) {
	d.t.Helper()
	require.NoError(d.t, d.read(d.ctx(), juryCode, object{"lantern": object{"proposal": id}}, &l))
	return l
}

func TestOneMemberWritesTheCaseAgainst(t *testing.T) {
	d, members := juryDAO(t)
	d.ok(d.propose("ordinary"))
	l := d.lantern(1)
	require.True(t, l.Open)
	require.Greater(t, l.RoundAt, d.now.Unix(), "nobody knows the number when the proposal is made")
	d.block(time.Unix(l.RoundAt, 0).Sub(d.now), nil)
	require.Contains(t, d.call(d.outsider, juryCode, object{"light": object{"proposal": 1, "signature": signRound(l.Round + 1)}}).Log, "not round")
	d.ok(d.call(d.outsider, juryCode, object{"light": object{"proposal": 1, "signature": signRound(l.Round)}}))
	var bearer *secp256k1.PrivKey
	for _, key := range members {
		if account(key).String() == *d.lantern(1).Bearer {
			bearer = key
		}
	}
	require.NotNil(t, bearer)
	require.NotEqual(t, d.founder, bearer, "the Founder proposed it, and gives the opinion")
	d.ok(d.call(bearer, juryCode, object{"against": object{"proposal": 1, "text": "It can wait."}}))
	require.Equal(t, "It can wait.", *d.lantern(1).Text)
}
