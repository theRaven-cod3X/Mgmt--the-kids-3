# Pip world records · Cosmos SDK keeper rehearsal

This separate Go module checks exported Game of Life records against the same rules as [the browser](../../public/life.js). It has no signer, network listener, account lookup or path into the production game. No live chain receives these records.

## Check locally

Use Go 1.23 or newer and Node.js 22.13 or newer. From this directory run

```sh
go mod verify
go test -mod=readonly -count=1 -v ./...
go vet -mod=readonly ./...
```

The first dependency download uses the Go module cache. With the modules cached, set `GOPROXY=off` for offline checks. The JavaScript parity test always runs the fixed local command `node ../../scripts/world-chain.mjs --fixtures`. Keep that script and its public module imports in the checkout. The command produces three synthetic worlds in memory. It needs no game database, wallet or credentials.

## Replay an export

From this directory, try the synthetic example with the dependencies already cached.

```sh
node ../../scripts/world-chain.mjs --fixtures | GOPROXY=off go run -mod=readonly ./cmd/replay
```

For a real export, pipe only the intended `WorldBlock[]` array from a trusted local file.

```sh
GOPROXY=off go run -mod=readonly ./cmd/replay < worlds.json
```

The command accepts one nonempty JSON array of at most 8 MiB, including whitespace. Each run starts with empty memory at synthetic height 1. Include the root and every parent before its children. The same height work cap applies across the whole array. Invalid input returns a nonzero exit status and no partial report.

Success prints only `height`, `work`, `count` and `ids` in input order. The three synthetic fixtures use 2,466,816 cell-steps. The program opens no connection and saves neither boards nor results. Keep exports and reports private where appropriate. Anyone with an identical record can match its ID.

## One record and its parent

One Cosmos height can include many application records. The version 1 JSON object has exactly these fields.

| Field | Meaning |
| --- | --- |
| `version` | Integer 1 |
| `parent` | Empty string at level zero, otherwise the ID of an earlier accepted record |
| `level` | Integer 0, 1 or 2 |
| `small`, `big` | Row-major strings of 0 and 1 |
| `color` | 1 red, 2 green, 3 blue |
| `generations`, `ending` | Replayed generation count and one of `empty`, `still`, `loop`, `restless` |
| `end` | Complete final board with digits 0 through 3 in row-major order |
| `id` | Lowercase hexadecimal SHA-256 of the canonical lines below |

Hash the ASCII values of `pip-world-v1`, `parent`, `level`, `small`, `big`, `color`, `generations`, `ending` and `end` in this order, with decimal integers and one LF between values. Omit a trailing LF. A root has an empty second line.

Only the keeper reads the earlier board from the authenticated module store. A continuation adds one level. Siblings may share a parent. Every end board and terminal result must match the independent replay. Each accepted ID can appear once across all heights.

| Level | Drawing sides | Board side | Generation cap | Cell-steps charged |
| --- | --- | --- | --- | --- |
| 0 | 8 and 16 | 32 | 33 | 33,792 |
| 1 | 16 and 32 | 64 | 66 | 270,336 |
| 2 | 32 and 64 | 128 | 132 | 2,162,688 |

Each height permits 100,000,000 cell-steps across all accepted batches, including the full cost of boards that finish early. This corresponds to [the game’s work rule](../../public/consensus.js). Height and accumulated work occupy key `00` as two big-endian unsigned 64-bit numbers. Key prefix `01` followed by the ASCII ID contains an immutable JSON record.

## Integration boundary

Pass the runtime’s module-scoped `store.KVStoreService`, `header.Service` and a cache factory to `NewKeeper`. The app-side adapter can use the SDK context type already selected by the chain.

```go
func cache(ctx context.Context) (context.Context, func()) {
    child, write := sdk.UnwrapSDKContext(ctx).CacheContext()
    return child, write
}
```

Call `Apply` inside the SDK transaction context and propagate any error. The keeper writes the nested cache only after validating the whole batch and recording cumulative work. The outer transaction still controls final commitment. Heights come from consensus. Serialize access to this module state or ensure conflicting transactions retry in consensus order.

## Before any deployment

The tests use an in-memory SDK store adapter. A chain integration still needs module registration, transaction decoding and size limits, gas accounting for failed replays, authorization, duplicate and concurrent-delivery checks in the selected runtime, genesis import/export, migrations, independent validator tests and DAO approval. No vote, NFT, ownership claim or reward follows from a valid record.

Drawings, colours, complete boards and parent links would be public and persistent on a chain. Use synthetic fixtures for demonstrations and testing. Never supply player histories, youth material, account exports or credentials.
