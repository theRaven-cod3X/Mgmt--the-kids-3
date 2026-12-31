// Copies the files that the game and Pip's other sites share, because every site serves only its own folder.
// The originals are in public/. Run after changing one of them:
//   node scripts/shared-world.mjs
// test/shared-world.test.js fails when a copy is older than its original.
import { copyFileSync } from 'node:fs';

/** The wallet's page, which has the same game. */
const WALLET = 'tools/dukat-chain/cmd/dukat-wallet/page/rules';
/** Each shared file and the folders that carry a copy. @type {Record<string, string[]>} */
export const SHARED_FILES = {
  'qr.js': ['playground'],
  'flags.js': ['crossroads', 'playground'],
  'film-art.js': ['crossroads'],
  'film-art.css': ['crossroads'],
  'board-tools.js': ['playground', WALLET],
  'board-tools.css': ['playground', WALLET],
  'life.js': ['playground', WALLET],
  'duel.js': ['playground', WALLET],
  'world-rules.js': ['playground', WALLET],
  'world-seed.js': ['playground', WALLET],
  'planet-map.js': ['playground', 'apps/dukat/src/lib', WALLET],
  'planet-atlas.js': ['playground', WALLET],
  'planet-cube.js': ['playground', WALLET],
  'planet-room.js': ['playground', WALLET],
  'saved-planets.js': ['playground', WALLET],
  'nickname.js': ['playground', WALLET],
  'handle.js': ['playground', WALLET],
  'shared-world.js': ['playground', WALLET],
  'shared-world.css': ['playground', WALLET],
};

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const [file, folders] of Object.entries(SHARED_FILES)) {
    for (const folder of folders) copyFileSync(new URL(`../public/${file}`, import.meta.url), new URL(`../${folder}/${file}`, import.meta.url));
  }
  console.log(`Copied ${Object.keys(SHARED_FILES).length} shared files.`);
}
