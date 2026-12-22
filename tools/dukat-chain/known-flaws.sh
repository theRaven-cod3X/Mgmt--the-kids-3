#!/usr/bin/env bash
# Looks for known security flaws in code the node program or the wallet can reach. Any flaw fails, but for one:
#
#   GO-2026-5932  golang.org/x/crypto/openpgp is no longer maintained, and has no fixed version.
#                 The Cosmos SDK uses its text format (openpgp/armor) to export wallet keys. dukatd holds
#                 no wallet key, and dukat-wallet has no command that exports one. Accepted for armor and its errors only.
#
# Remove the exception when the Cosmos SDK stops using the package.
set -euo pipefail
cd "$(dirname "$0")"
report=$(mktemp)
trap 'rm -f "$report"' EXIT
go run golang.org/x/vuln/cmd/govulncheck@v1.11.0 -format json ./cmd/... > "$report"
jq -es 'any(.[]; .config)' "$report" > /dev/null || { echo "The scan gave no report."; exit 1; }
reached='[.[].finding // empty | select(.trace[0].function) | {id: .osv, package: .trace[0].package, found: .trace[0].version, fixed: (.fixed_version // "none")}] | unique'
accepted='(.id == "GO-2026-5932" and (.package | IN("golang.org/x/crypto/openpgp/armor", "golang.org/x/crypto/openpgp/errors")))'
echo "Accepted, with the reason above:"
jq -rs "$reached | .[] | select($accepted) | \"  \(.id) \(.package)\"" "$report"
others=$(jq -rs "$reached | .[] | select($accepted | not) | \"  \(.id) \(.package) \(.found), fixed in \(.fixed)\"" "$report")
if [[ -n $others ]]; then echo "Flaws to fix:"; echo "$others"; exit 1; fi
echo "No other known flaw in code the programs can reach."
