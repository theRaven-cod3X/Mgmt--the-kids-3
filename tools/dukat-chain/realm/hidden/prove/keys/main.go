// Command keys writes what the chain needs to check proofs. Run it after a change of the rule: go generate ./realm/hidden
package main

import (
	"bytes"
	"log"
	"os"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden/prove"
)

func main() {
	vk, err := prove.Key()
	if err != nil {
		log.Fatal(err)
	}
	var out bytes.Buffer
	if _, err := vk.WriteTo(&out); err != nil {
		log.Fatal(err)
	}
	if err := os.WriteFile(os.Args[1], out.Bytes(), 0o644); err != nil {
		log.Fatal(err)
	}
}
