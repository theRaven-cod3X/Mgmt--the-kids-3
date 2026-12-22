// dukatd is the program a validator of the dukát chain runs. docs/FIRST-VALIDATOR.md is its guide.
package main

import (
	"fmt"
	"os"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/app"

	svrcmd "github.com/cosmos/cosmos-sdk/server/cmd"
	sdk "github.com/cosmos/cosmos-sdk/types"
)

func main() {
	app.SetPrefixes()
	sdk.GetConfig().Seal()
	root, clean := rootCommand()
	err := svrcmd.Execute(root, "DUKATD", app.DefaultHome())
	clean()
	if err != nil {
		fmt.Fprintln(os.Stderr, "dukatd:", err)
		os.Exit(1)
	}
}
