// Make tags in a batch: one QR code picture for each, and one list of them all.
//
//   node scripts/tags.mjs --count 10 --book gaia --location "Bookshop" --level silver
//
// Options: --count (how many, default 1), --book (which book, a key from CURRENT_BOOKS in public/config.js), --location, --level (the print quality: bronze, silver, gold;
// it sets the price), --site (where the codes point, default https://gameoflife.digital), --out (default tags).
// Signed books are not made here: only the owner signs them, offline (scripts/sign-tags.mjs). No NFT is made here.
// Every tag gets its own identifier, made by chance on this computer. Nothing is sent anywhere and no database is
// written: the folder is the only record, so keep it. The folder is ignored by git on purpose.
import { parseArgs } from 'node:util';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { qrSvg } from '../public/qr.js';
import { newTag, tagLink, priceText, titleOf, PRINT_LEVELS } from '../public/tags.js';
import { CURRENT_BOOKS } from '../public/config.js';

const { values: o } = parseArgs({ options: {
  count: { type: 'string', default: '1' }, book: { type: 'string', default: '' }, location: { type: 'string', default: '' }, level: { type: 'string', default: PRINT_LEVELS[0].key },
  site: { type: 'string', default: 'https://gameoflife.digital' }, out: { type: 'string', default: 'tags' }, help: { type: 'boolean', default: false },
} });
if (o.help) { console.log(`node scripts/tags.mjs --count 10 --book ${CURRENT_BOOKS.map((b) => b.key).join('|')} --location "…" --level ${PRINT_LEVELS.map((l) => l.key).join('|')} [--site https://…] [--out tags]`); process.exit(0); }
const count = Number(o.count);
if (!Number.isInteger(count) || count < 1 || count > 10000) { console.error('--count is a whole number from 1 to 10000.'); process.exit(1); }

try {
  mkdirSync(o.out, { recursive: true });
  const list = [];
  for (let i = 0; i < count; i++) {
    const tag = newTag({ book: o.book, location: o.location, level: o.level });
    const link = tagLink(tag, o.site);
    writeFileSync(path.join(o.out, `code-${tag.id}.svg`), qrSvg(link, { level: 'M', label: `QR code for a copy of ${titleOf(tag)}, ${tag.id}` }));
    list.push({ ...tag, link });
  }
  writeFileSync(path.join(o.out, 'tags.json'), JSON.stringify(list, null, 2) + '\n');
  console.log(`${count} ${count === 1 ? 'tag' : 'tags'} in ${path.resolve(o.out)}: ${priceText(list[0])} each. The list is tags.json; the pictures are code-….svg.`);
} catch (error) { console.error(/** @type {Error} */ (error).message); process.exit(1); }
