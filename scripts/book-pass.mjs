// Pass codes for the book NFTs, made on the owner's own machine. Each code lets a grown-up with MetaMask generate a
// book NFT (one per wallet, server/book-nfts.js). Give the codes to people yourself; put only the hash lines on the
// server, in /etc/game/book_passes (BOOK_PASSES_FILE), and restart the game. The server never sees a code in plain.
//
//   node scripts/book-pass.mjs --count 10 --uses 1 [--out <file on your machine>]
//
// --count: how many codes (default 1). --uses: how many wallets each code may serve (default 1: one person; more for
// a family or an evening's readers). --out: where to write the codes in plain; without it they are printed here.
// Keep the plain codes off the repository, the server and any chat: they are passes, like a ticket.
import { writeFileSync } from 'node:fs';
import { newPass, passHash } from '../server/book-nfts.js';

/** @type {Record<string, string>} */
const o = {};
for (let i = 2; i < process.argv.length; i++) { const a = process.argv[i]; if (a.startsWith('--')) o[a.slice(2)] = process.argv[i + 1]?.startsWith('--') || i + 1 >= process.argv.length ? 'yes' : process.argv[++i]; }
if (o.help) { console.log('node scripts/book-pass.mjs --count 10 --uses 1 [--out codes.txt]'); process.exit(0); }
const count = Number(o.count || 1), uses = Number(o.uses || 1);
if (!Number.isInteger(count) || count < 1 || count > 10000 || !Number.isInteger(uses) || uses < 1 || uses > 999999) {
  console.error('--count is 1 to 10000 and --uses is 1 to 999999.');
  process.exit(2);
}
const codes = Array.from({ length: count }, () => newPass());
const lines = [`# ${count} pass code${count === 1 ? '' : 's'}, ${uses} wallet${uses === 1 ? '' : 's'} each, made ${new Date().toISOString().slice(0, 10)}`, ...codes.map((c) => `${passHash(c)} ${uses}`)];
if (o.out) { writeFileSync(o.out, codes.join('\n') + '\n', { mode: 0o600 }); console.log(`The codes in plain are in ${o.out} (only you can read it).`); }
else { console.log('The codes, to give out (keep them off the server and the repository):'); for (const c of codes) console.log(`  ${c}`); }
console.log('\nAdd these lines to /etc/game/book_passes on the server, then restart the game:');
console.log(lines.join('\n'));
