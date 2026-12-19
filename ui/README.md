# Invitations

Start the game from the repository root with `npm start` and open
[Invite](http://localhost:8080/#invite). The VPS, installed web game and Tauri
shell all consume the same checked-in files. This directory is developer tooling.
The Node service never imports Svelte, Vite or a package from npm.

## Edit and verify

Use Node 24 for UI development. The game server still supports Node 22.13.
The minimum UI tooling version is Node 22.17 because of SvelteKit 3.
From this directory run

```sh
npm ci --ignore-scripts
npm run generate
npm run verify
```

- `npm run check` syncs Kit types, checks Svelte and TypeScript with warnings
  treated as failures, and tests the invitation transitions. Svelte Check uses
  the official TypeScript 7 content mapper. Its TS 7 integration is experimental.
- `npm run dev` serves the [print route](http://127.0.0.1:5173/invite-cards)
  on loopback. Use the actual game for session, routing and offline testing.
- `npm run generate` checks the sources, builds both entry points and copies
  only the three reviewed assets to `../public/`. Commit them with their sources.
- `npm run verify` rebuilds and compares all three without updating the
  checked-in copies. Never deploy a Vite server, a Kit process or `node_modules`.

From the repository root, run `npm ci --ignore-scripts`, `npm run typecheck`,
`node scripts/untranslated.mjs --check` and `node --test`. The two optional
Chromium checks use an external Playwright installation and disposable data.

```sh
node scripts/check-invite-account.cjs
node scripts/check-invite-offline.cjs
```

## Boundaries

- `public/invite.js` loads the panel when the adult game opens Invite. The host
  owns session credentials, adult routing, locking and game launch. The typed
  callbacks in `public/invite-view.d.ts` are the complete component interface.
- `src/lib/mount.ts` uses Svelte 5 mount and unmount. Each visit owns its state.
  The panel uses typed `$props()`, immutable screen and board snapshots in
  `$state.raw()`, and `$derived()` for values calculated from that state.
  Screen changes destroy the old request or QR reader. Keep network actions in
  explicit user events. Keep invitation codes out of persistent storage.
- `vite.panel.ts` produces one ES module with the Svelte client code and license.
  Shared browser modules resolve beside that file. This keeps one translation
  catalogue and one implementation of the board code and game rules.
- `vite.config.ts` configures SvelteKit 3 and the static adapter. The
  `invite-cards` page uses fixed boards and no client scripts. It prints as an
  English A4 sheet. All six codes must keep matching the first printed edition.
- Update the cache version and its tests when changing shipped assets. Preserve
  the Android app identifier, App Link, native permissions and CSP. A printed
  code grants no account access. No invitation service runs on a youth site.

Review the UI and root npm locks separately. Keep Node types on the supported
server major. Review the native Cargo lock and CLI together when updating Tauri.
Use the Android workflow for device packaging and signing checks.
