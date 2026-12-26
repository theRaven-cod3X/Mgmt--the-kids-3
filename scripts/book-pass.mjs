// Access codes (pass codes) for the book NFTs, made on the owner's own machine. A code lets a grown-up with MetaMask
// generate a book NFT (one per wallet, server/book-nfts.js). Give the codes out yourself; put only the hash lines on
// the server, in /etc/game/book_passes (BOOK_PASSES_FILE), and restart the game. The server stores only hashes.
//
//   node scripts/book-pass.mjs --book gaia --uses 0 --own     your own code for one book: it asks you to type it
//   node scripts/book-pass.mjs --book gaia --count 10         ten new random codes for that book, one wallet each
//   node scripts/book-pass.mjs --book maya --own              your own code for reading one of Maya's or Tayo's books
//   node scripts/book-pass.mjs --count 10 --uses 3            codes that open any legacy book, three wallets each
//
// --book: the book the code opens (a key from CURRENT_BOOKS in public/config.js); without it, any legacy book. --uses: how many
// wallets each code may serve (default 1; 0 for no limit, as for one code per book). --own: type your own code
// instead of making random ones; it is read from the keyboard, so it stays out of your shell's history.
// --out: where to write new random codes in plain; without it they are printed here.
// Keep plain codes off the repository, the server and any chat: they are passes, like a ticket. A short code (such as
// a few digits) can be guessed: the server allows 30 tries a minute from one address, and lets the own codes of Maya's
// and Tayo's books rest after 100 wrong tries an hour. Use at least 10 signs for a book that matters. Every book needs
// a code of its own: the same code twice makes the server refuse the list.
import { writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { newPass, passHash, plainPass } from '../server/book-nfts.js';
import { CURRENT_BOOKS } from '../public/config.js';
import { needsEdition } from '../server/book-shelf.js';

const legacy = CURRENT_BOOKS.filter(b => !needsEdition(b.key));

/** @type {Record<string, string>} */
const o = {};
for (let i = 2; i < process.argv.length; i++) { const a = process.argv[i]; if (a.startsWith('--')) o[a.slice(2)] = process.argv[i + 1]?.startsWith('--') || i + 1 >= process.argv.length ? 'yes' : process.argv[++i]; }
if (o.help) { console.log(`node scripts/book-pass.mjs [--book ${legacy.map((b) => b.key).join('|')}] [--uses 1] [--count 1 | --own] [--out codes.txt]`); process.exit(0); }
const count = Number(o.count || 1), uses = Number(o.uses ?? (o.own && needsEdition(o.book || '') ? 0 : 1)), book = o.book || '';
if (!Number.isInteger(count) || count < 1 || count > 10000 || !Number.isInteger(uses) || uses < 0 || uses > 999999) {
  console.error('--count is 1 to 10000 and --uses is 0 (no limit) to 999999.');
  process.exit(2);
}
const mine = needsEdition(book) && !!o.own; // a protected book's own code: for reading, never for an NFT
if (needsEdition(book) && !mine) { console.error('Use node scripts/book-invites.mjs --help for this title.'); process.exit(2); }
if (book && !mine && !legacy.some((b) => b.key === book)) { console.error(`No book has the key ${book}. The keys: ${legacy.map((b) => b.key).join(', ')}.`); process.exit(2); }
/** @type {string[]} */
let codes;
if (o.own) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const typed = await rl.question('Type the access code: ');
  rl.close();
  if (!plainPass(typed)) { console.error('An empty code opens nothing.'); process.exit(2); }
  if (plainPass(typed).length < 10) console.log('Warning: a code this short can be guessed in time. Ten signs or more is safer.');
  codes = [typed];
} else codes = Array.from({ length: count }, () => newPass());
const what = `${book ? `opens ${book}` : 'opens any legacy book'}, ${uses === 0 ? 'no limit of wallets' : `${uses} wallet${uses === 1 ? '' : 's'}`}`;
const lines = [`# ${codes.length} code${codes.length === 1 ? '' : 's'}, ${what}, made ${new Date().toISOString().slice(0, 10)}`, ...codes.map((c) => `${passHash(c)} ${uses}${book ? ` ${book}` : ''}${mine ? ' own' : ''}`)];
if (!o.own) {
  if (o.out) { writeFileSync(o.out, codes.join('\n') + '\n', { mode: 0o600 }); console.log(`The codes in plain are in ${o.out} (only you can read it).`); }
  else { console.log('The codes, to give out (keep them off the server and the repository):'); for (const c of codes) console.log(`  ${c}`); }
}
console.log('\nAdd these lines to /etc/game/book_passes on the server, then restart the game:');
console.log(lines.join('\n'));
