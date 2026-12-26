// Command keys writes what the chain needs to check proofs. Run it after a change of the rule: go generate ./realm/hidden
package main

import (
	"bytes"
	"log"
	"os"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden/prove"
)

func main() {
	for _, rule := range []string{hidden.WalkRule, hidden.FindRule, hidden.TakeRule} {
		vk, err := prove.Key(rule)
		if err != nil {
			log.Fatal(err)
		}
		var out bytes.Buffer
		if _, err := vk.WriteTo(&out); err != nil {
			log.Fatal(err)
		}
		if err := os.WriteFile(rule+".vk", out.Bytes(), 0o644); err != nil {
			log.Fatal(err)
		}
	}
}
