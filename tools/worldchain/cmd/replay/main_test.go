package main

import (
	"bytes"
	"os/exec"
	"strings"
	"testing"
)

func TestSyntheticReplay(t *testing.T) {
	data, err := exec.Command("node", "../../../../scripts/world-chain.mjs", "--fixtures").Output()
	if err != nil {
		t.Fatal(err)
	}
	var output bytes.Buffer
	if err := run(bytes.NewReader(data), &output); err != nil {
		t.Fatal(err)
	}
	const want = `{"height":1,"work":1794048,"count":3,"ids":["c1ab4b0634f0eef0b2bb3ca6877a40aff039a85d9a36d7117e2d0edfd447ad21","f7fdedf4b2eb92b386031b76a57358f90e43ddb796859041428304857caba160","9f4204dd1f92c805f7166cdf3ca7aafaf6cbb52be06822f0959cd6cdaabb4f1d"]}`
	if output.String() != want+"\n" {
		t.Fatal("unexpected output fields or values")
	}
	for _, bad := range []string{
		"[]", "{}", "null", string(data) + " {}",
		strings.Replace(string(data), `"color":1`, `"color":2`, 1),
		strings.Replace(string(data), `"version":1`, `"version":1,"unexpected":"never echo this"`, 1),
		string(data) + strings.Repeat(" ", maxBytes),
	} {
		output.Reset()
		err = run(strings.NewReader(bad), &output)
		if err == nil || output.Len() != 0 || strings.Contains(err.Error(), "never echo this") {
			t.Fatal("bad input was accepted or disclosed")
		}
	}
}
