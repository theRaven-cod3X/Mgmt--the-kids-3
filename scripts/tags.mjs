// Make tags in a batch: one QR code picture for each, and one list of them all.
//
//   node scripts/tags.mjs --count 10 --name "The Little Book of Pip" --location "Bookshop" --level silver
//
// Options: --count (how many, default 1), --name, --location, --level (the print quality: bronze, silver, gold;
// it sets the price), --site (where the codes point, default https://gameoflife.digital), --out (default tags).
// Signed books are not made here: only the maker's server signs them (scripts/sign-tags.mjs). No NFT is made here.
// Every tag gets its own identifier, made by chance on this computer. Nothing is sent anywhere and no database is
// written: the folder is the only record, so keep it. The folder is ignored by git on purpose.
import { parseArgs } from 'node:util';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { qrSvg } from '../public/qr.js';
import { newTag, tagLink, priceText, PRINT_LEVELS } from '../public/tags.js';

const { values: o } = parseArgs({ options: {
  count: { type: 'string', default: '1' }, name: { type: 'string', default: '' }, location: { type: 'string', default: '' }, level: { type: 'string', default: PRINT_LEVELS[0].key },
  site: { type: 'string', default: 'https://gameoflife.digital' }, out: { type: 'string', default: 'tags' }, help: { type: 'boolean', default: false },
} });
if (o.help) { console.log(`node scripts/tags.mjs --count 10 --name "…" --location "…" --level ${PRINT_LEVELS.map((l) => l.key).join('|')} [--site https://…] [--out tags]`); process.exit(0); }
const count = Number(o.count);
if (!Number.isInteger(count) || count < 1 || count > 10000) { console.error('--count is a whole number from 1 to 10000.'); process.exit(1); }

try {
  mkdirSync(o.out, { recursive: true });
  const list = [];
  for (let i = 0; i < count; i++) {
    const tag = newTag({ name: o.name, location: o.location, level: o.level });
    const link = tagLink(tag, o.site);
    writeFileSync(path.join(o.out, `code-${tag.id}.svg`), qrSvg(link, { level: 'M', label: `QR code for ${tag.name || 'tag'} ${tag.id}` }));
    list.push({ ...tag, link });
  }
  writeFileSync(path.join(o.out, 'tags.json'), JSON.stringify(list, null, 2) + '\n');
  console.log(`${count} ${count === 1 ? 'tag' : 'tags'} in ${path.resolve(o.out)}: ${priceText(list[0])} each. The list is tags.json; the pictures are code-….svg.`);
} catch (error) { console.error(/** @type {Error} */ (error).message); process.exit(1); }
