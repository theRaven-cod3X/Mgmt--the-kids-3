// Paints the pictures of the page version (page/fine.js) on one sheet for the world drawn with Godot.
// Run it again after a change to a picture: CHROMIUM_PATH=... node scripts/godot-pictures.cjs
// It writes parts/pictures.png and the list of names and the mark in parts/art.gd. apps/dukat/test/godot.test.js notices when that was forgotten.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..'), page = path.join(root, 'tools/dukat-chain/cmd/dukat-wallet/page/fine.js'), parts = path.join(root, 'apps/dukat/godot/world/parts/');
const CELL = 96, GAP = 8, ACROSS = 8;

/** What the pictures are made of, as a short mark. */
const mark = () => crypto.createHash('sha256').update(fs.readFileSync(page, 'utf8').split('// ---------- the ground, 9 by 9')[0]).digest('hex').slice(0, 16);
module.exports = { mark, CELL, GAP, ACROSS };

async function run() {
  const names = [...fs.readFileSync(path.join(path.dirname(page), 'art.js'), 'utf8').match(/ART = \{\n([\s\S]*?)\n\};/)[1].matchAll(/^ {2}(\w+): /gm)].map((m) => m[1]);
  const browser = await require('playwright').chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const tab = await browser.newPage();
    await tab.route('http://pictures.test/**', (route) => route.request().url().endsWith('.js') ? route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(page) }) : route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
    await tab.goto('http://pictures.test/');
    const sheet = await tab.evaluate(async ([names, CELL, GAP, ACROSS]) => {
      const { sharp } = await import('/fine.js'), c = document.createElement('canvas'), p = c.getContext('2d');
      c.width = ACROSS * (CELL + GAP); c.height = Math.ceil(names.length / ACROSS) * (CELL + GAP);
      names.forEach((n, i) => p.drawImage(sharp(n, CELL), i % ACROSS * (CELL + GAP) + GAP / 2, Math.floor(i / ACROSS) * (CELL + GAP) + GAP / 2));
      return c.toDataURL('image/png').split(',')[1];
    }, [names, CELL, GAP, ACROSS]);
    fs.writeFileSync(parts + 'pictures.png', Buffer.from(sheet, 'base64'));
  } finally { await browser.close(); }
  const rows = []; for (let i = 0; i < names.length; i += ACROSS) rows.push('\t' + names.slice(i, i + ACROSS).map((n) => `"${n}"`).join(', ') + ',');
  const art = fs.readFileSync(parts + 'art.gd', 'utf8');
  fs.writeFileSync(parts + 'art.gd', art.replace(/(const NAMES: Array\[String\] = \[\n)[\s\S]*?(\n\])/, (_, a, b) => a + rows.join('\n') + b).replace(/(const MADE_FROM := ")\w*/, '$1' + mark()));
  console.log(names.length + ' pictures, ' + fs.statSync(parts + 'pictures.png').size + ' bytes');
}
if (require.main === module) run().catch((error) => { console.error(error); process.exitCode = 1; });
