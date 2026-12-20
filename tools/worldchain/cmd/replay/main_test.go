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
	const want = `{"height":1,"work":2466816,"count":3,"ids":["07ab6d46cadd6a1f3a0211154cf9352cc68ff7a94176a26c111ceaf5c57aab14","6c8fc55d025eff381ccfbacfba5814f18ded3bb07f3277ffc070e7b8f4821b30","cae13449a37b71a2478639fe3fe9a312616dbbcef748cfca3b9c453b1da85290"]}`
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
