# Private world measurements

[Game manual](../docs/MANUAL.md) · [Privacy review](../docs/IDENTITY.md) · [Project guide](../docs/README.md)

An adult can play without sharing. Only an explicit Share can create a world record.
The user's authenticated `GET /api/account/export` adds `measurements` to each eligible
game. The server computes these fields on demand from the stored mosaic and facts.
There is no second database write, external request or new environment variable.

- `intensityCells` counts the five levels in `levels`, in order from 0 to 4. Level 0
  was never active. Levels 1–3 are earlier activity bands. Level 4 is alive at the end.
- `touchedRows` and `touchedColumns` count rows and columns containing any nonzero level.
- `groups` counts the connected groups that remain at the end, including unclassified shapes.
- `netLiveCells` is the final population minus the initial population.
- `finalDensityBps` and `peakDensityBps` are the final and peak populations divided by
  the board area, multiplied by 10,000 and rounded to the nearest integer, halves up.

## Recompute an exported checksum

For an exported game `g`, put `f = g.worldFacts` and `m = g.measurements`.
Hash the UTF-8 bytes of the following JavaScript expression using SHA-256.
Compare lowercase hexadecimal with `m.sha256`. All values are integers, ASCII strings,
arrays of these values, or null. Pattern names are sorted in ascending ASCII order.

```js
JSON.stringify([
  'violet-night/world-measurements/v1', g.proof, g.size, g.levels, f.schema,
  f.generations, f.ending, f.period, f.startCells, f.endCells, f.peakCells, f.peakAt,
  f.territory, f.territoryShare, Object.keys(f.patterns).sort().map(k => [k, f.patterns[k]]),
  f.symmetry, f.badges, m.intensityCells, m.touchedRows, m.touchedColumns, m.groups,
  m.netLiveCells, m.finalDensityBps, m.peakDensityBps
])
```

This checksum detects changes when compared with a trusted copy. Anyone with the
data can recompute it. It conveys no ownership or signature and is never minted.
The server checks shape, ranges, proof and mosaic consistency without replaying a
whole account. Independent verification of gameplay still requires replay. Historical
game proofs, ledger roots and book hashes keep their original encodings.

A missing or inconsistent optional measurement leaves the game itself exportable.
Account deletion and Share erasure use the existing paths. Only the original ledger
commitment survives removal of a shared game, as documented in the manual.
