// The books as NFTs: every book of the catalogue (BOOKS in public/config.js), for grown-ups with a pass code and a
// MetaMask wallet. Under /api/books.
//
// Who can generate one: someone who has an access code from the owner AND signs one message with MetaMask (Sign-In with
// Ethereum), AND says they are 18 or older. The books page is on the adults' site only; the kids' and teenagers'
// pages cannot reach this API (their Content-Security-Policy allows no request at all) and never link here.
//
// One generation per wallet. A wallet gets exactly one book NFT, ever: an original, or a branch of an NFT that exists.
// Asking again gives the same NFT back and uses no pass code. A branch is how a book grows: it names its parent's
// token, so every NFT knows its line up to the original, and every NFT counts what grew from it (the lineage weight,
// below), which is what raises the value of the one first minted. A branch costs the new wallet its own one
// generation and a pass code use, so branching never mints a second NFT to anyone.
//
// The access codes (pass codes): each opens one book, as the owner decided on 16 Dec 2026, or an older catalogue title when its line
// names none. The owner chooses or makes them on his own machine (node scripts/book-pass.mjs) and gives them out. The
// server only has their SHA-256 in BOOK_PASSES_FILE (/etc/game/book_passes), one per line: the hash, how many wallets
// it may serve (0: no limit), and the book it opens. It counts the uses by that hash; which wallet used which code is
// never kept. A real code is never written in this repository, a test or a document.
//
// Reading a book: an access code also opens the book itself (the owner's choice, 19 Dec 2026). The books are the
// owner's own files, several of them private drafts, so they are never in this repository or under public/: he copies
// each one to a folder on the server only (BOOKS_DIR, /var/lib/game/books), as <key>.pdf. POST /api/books/read with
// the code hands that book over; nothing is kept about who read it, and reading uses none of the code's NFT uses. A
// file whose SHA-256 is not the book's fingerprint in BOOKS is not served, so a wrong or changed copy never goes out.
// Maya and Tayo use separate server-only approvals. Public metadata never includes their private digests.
// The public comparison opens Pip’s own books, whichever was chosen, or Pip and the Not-So-Scary AI. An adult can use it for
// an NFT request for that book only,
// with an explicit bounded entry in the operator’s list. The wallet signature and the age gate still apply.
//
// The QR code: every NFT carries one, on its bookplate (the NFT's picture). It holds the NFT's page,
// https://<site>/books.html#nft=<token>, which shows the record below and, once minted, the chain transaction. The
// token is the NFT's id on the chain (cw721 token_id, ERC-721 tokenId as the same 128-bit number), so the code finds the
// same NFT on the chain after minting. BOOK_NFT_CONTRACT names the deployed contract when configured.
//
// The back office keeps the requesting address (MANUAL section 5). The public record, metadata and QR omit it,
// but the mint transaction publishes it in full. A token or transaction ID links those views.
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PIP_EDITIONS } from './pip-editions.js';
import { cleanReview, reviewable } from './book-reviews.js';
import { createBookShelf, needsEdition, needsOwnCode, PIP_BOOKS, PIP_PUZZLE, PIP_QUIZ_BOOK, readerAnswer } from './book-shelf.js';
import { checksumAddress, siweMessage, verifyEthSignature } from './eth.js';
import { BRANCH_DEPTH } from './office.js';
import { BOOKS, CURRENT_BOOKS, bookFilename, editionContent } from '../public/config.js';
import { qrSvg } from '../public/qr.js';

/** @typedef {import('node:http').IncomingMessage} ServerRequest */
/** @typedef {import('node:http').ServerResponse} ServerReply */
/** @typedef {import('./office.js').BookMint} BookMint */
/** @typedef {{ edition: string, date: string, file: string, sha256: string, pages: number }} BookEdition */

export const RECORD_FORMAT = 'violent-night-book-nft/v1';
export const METADATA_FORMAT = 'violent-night-book-nft-metadata/v2';
export const NUMBERS_FORMAT = 'violent-night-book-nft-numbers/v1';
/** @param {string} text */
export const sha256Hex = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
export const TOKEN = /^[0-9a-f]{32}$/;
const CHALLENGE_MS = 5 * 60_000;
const PASS_LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // the tags' 32 signs: no I, L, O or U
const HASH_LINE = /^([0-9a-f]{64})(?:\s+(\d{1,6})(?:\s+([a-z0-9-]{1,40})(?:\s+(own))?)?)?\s*$/;
/** So many wrong codes an hour, from everybody together, and the owner's own short codes rest until the next hour. */
const WRONG_AN_HOUR = 100;

/** A pass code as typed, made plain: capitals, no spaces or dashes, the look-alikes read as the signs they stand for. @param {unknown} text */
export const plainPass = (text) => String(text ?? '').toUpperCase().replace(/[\s-]+/g, '').replace(/[IL]/g, '1').replace(/O/g, '0').replace(/U/g, 'V');
/** What the server keeps of a pass code. @param {unknown} text */
export const passHash = (text) => createHash('sha256').update(`violent-night-book-pass:v1:${plainPass(text)}`).digest('hex');
// Quiz hashes are public labels. They can never be broad or unlimited invitations.
const quizKeys = new Map([[passHash(PIP_PUZZLE), PIP_QUIZ_BOOK],
  .../** @type {[string, string][]} */ (BOOKS.filter(b => needsEdition(b.key)).map(b => [passHash(readerAnswer(b.key)), b.key]))]);
/** @param {string} hash @param {string | null} key @param {number} uses */
const quizScope = (hash, key, uses) => quizKeys.get(hash) === key && Number.isInteger(uses) && uses > 0 && uses <= 1000;
/** A new pass code: 100 random bits as four groups of five signs. For scripts/book-pass.mjs, on the owner's machine. */
export function newPass(random = (/** @type {number} */ n) => randomBytes(n)) {
  const bytes = random(13);
  let bits = 0n;
  for (const b of bytes) bits = (bits << 8n) | BigInt(b);
  let out = '';
  for (let i = 0; i < 20; i++) { out += PASS_LETTERS[Number(bits & 31n)]; bits >>= 5n; }
  return out.match(/.{5}/g)?.join('-') ?? out;
}

/** `own`: a code the owner chose himself for reading one protected book. It never asks an NFT.
 * @typedef {{ uses: number, book: string | null, own?: true }} Pass */
/**
 * The access codes the server takes: SHA-256 → how many wallets each may serve (1 when the line says nothing, 0 for
 * no limit) and the book it opens (null: any book). Lines starting with # are notes. Anything that is not a hash, or
 * names a book not in the catalogue, makes the whole file refused, so a code typed in plain is never served.
 * null: no file, so no book NFT can be generated.
 * @param {string | undefined} file @returns {Map<string, Pass> | null}
 */
export function loadBookPasses(file) {
  if (!file) return null;
  let text;
  try { text = readFileSync(file, 'utf8'); } catch { return null; }
  /** @type {Map<string, Pass>} */
  const passes = new Map();
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = HASH_LINE.exec(line);
    if (!m) throw new Error(`${file}: every line is an access code's SHA-256, how many wallets it serves and its book (node scripts/book-pass.mjs).`);
    if (m[3] && !BOOKS.some((b) => b.key === m[3])) throw new Error(`${file}: no book has the key ${m[3]} (BOOKS in public/config.js).`);
    if (passes.has(m[1])) throw new Error('Duplicate book invitation. Check the operator list.');
    // The riddle opened The Little Book of Pip until it became a book for 18 and over. A list from before still loads.
    if (m[1] === passHash(PIP_PUZZLE) && m[3] === 'pip-little') continue;
    if (m[4] && (!needsEdition(m[3]) || quizKeys.has(m[1]))) throw new Error(`${file}: a code of the owner's own opens one protected book, and is never the answer to its riddle.`);
    if (quizKeys.has(m[1]) && !quizScope(m[1], m[3] || null, Number(m[2]))) {
      throw new Error('A public quiz can only open a limited run of its own book.');
    }
    passes.set(m[1], { uses: m[2] === undefined ? 1 : Number(m[2]), book: m[3] || null, ...(m[4] ? { own: true } : {}) });
  }
  return passes;
}

/**
 * The lineage weight: 1 for the NFT itself, plus 1 for each direct branch, ½ for each branch of a branch, ¼ for the
 * next generation, and so on. Everything that grows from a book adds to it, the nearest most, so the first minted NFT
 * of a line carries the most. Worked out again on every read and served at the NFT's numbers address, apart from its
 * fixed metadata: never stored, never money, and nothing on the chain depends on it.
 * @param {{ depth: number }[]} below
 */
export const lineageWeight = (below) => Math.round((1 + below.reduce((sum, b) => sum + 2 ** (1 - b.depth), 0)) * 1000) / 1000;

/** @param {string} site @param {string} token */
export const nftPage = (site, token) => `${site}/books.html#nft=${token}`;

/** @param {string} text */
const xml = (text) => text.replace(/[&<>"']/g, (c) => /** @type {Record<string, string>} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/**
 * The bookplate: the NFT's picture, with its title, edition, line and the QR code to its page. Built from the record
 * only, so it holds no address, and only from what never changes: the numbers that grow (branches, weight) are on
 * the NFT's page and at its numbers address, not in the picture.
 * @param {ReturnType<typeof recordOf>} r @param {string} site
 */
export function plateSvg(r, site) {
  const qr = qrSvg(nftPage(site, r.token), { level: 'M', quiet: 2 }).replace('<svg ', '<svg x="200" y="232" width="200" height="200" ');
  const line = r.generation === 0 ? 'An original' : `A branch, generation ${r.generation}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" role="img" aria-label="${xml(`Bookplate of ${r.title}, NFT ${r.token}`)}">`
    + '<rect width="600" height="600" fill="#FFF8EC"/><rect x="18" y="18" width="564" height="564" fill="none" stroke="#1F5FA8" stroke-width="6"/>'
    + `<text x="300" y="90" text-anchor="middle" font-family="Georgia, serif" font-size="${Math.min(34, Math.floor(850 / r.title.length))}" fill="#12305C">${xml(r.title)}</text>`
    + `<text x="300" y="134" text-anchor="middle" font-family="Georgia, serif" font-size="20" fill="#12305C">Edition ${xml(r.edition)} · ${xml(line)}</text>`
    + `<text x="300" y="212" text-anchor="middle" font-family="monospace" font-size="15" fill="#12305C">${xml(r.token)}</text>`
    + qr
    + '<text x="300" y="480" text-anchor="middle" font-family="Georgia, serif" font-size="16" fill="#12305C">Scan to see the book record and minting status</text>'
    + '<text x="300" y="540" text-anchor="middle" font-family="Georgia, serif" font-size="18" fill="#12305C">The Game of Life · R.P.T.P</text></svg>';
}

/**
 * The NFT's public record: what the QR code's page shows. No wallet address.
 * @param {BookMint} m @param {{ lineage: string[], below: { token: string, depth: number }[], contract: string | null, site: string }} o
 */
export function recordOf(m, { lineage, below, contract, site }) {
  const book = BOOKS.find((b) => b.key === m.book);
  return {
    format: RECORD_FORMAT,
    token: m.token,
    book: m.book,
    title: m.book === 'tayo' && m.edition === '1' ? 'Tayo’s book' : book ? book.title : m.book,
    edition: m.edition,
    content: editionContent(book, m.edition), // public fingerprint, matchable against any identical copy
    parent: m.parent,
    lineage, // the parent first, then its parent, up to the original
    original: lineage.length ? lineage[lineage.length - 1] : m.token,
    generation: lineage.length, // 0: an original
    branches: below.filter((b) => b.depth === 1).length,
    descendants: below.length,
    weight: lineageWeight(below),
    status: m.status, // waiting: generated, not yet minted on the chain; minted: on the chain, with its transaction
    askedAt: m.askedAt.slice(0, 10),
    chain: { contract, tokenId: m.token, tokenIdNumber: BigInt(`0x${m.token}`).toString(), tx: m.tx, mintedAt: m.mintedAt },
    page: nftPage(site, m.token),
    metadata: `${site}/api/books/nft/${m.token}/metadata`,
    image: `${site}/api/books/nft/${m.token}/plate.svg`,
    numbers: `${site}/api/books/nft/${m.token}/numbers`,
  };
}

/**
 * The NFT's metadata, in the shape ERC-721 and cw721 read. Everything in it is fixed when the NFT is generated and
 * kept word for word (office.mints.fix), so the text served never changes and its SHA-256 can be checked: the mint
 * puts that fingerprint in the token's address on the chain (scripts/book-mint.mjs), and the metadata names the
 * picture's. What changes (branches, descendants, lineage weight, minting status) has its own address, `numbers`.
 * No wallet address.
 * @param {ReturnType<typeof recordOf>} r @param {string} imageSha256
 */
export const metadataOf = (r, imageSha256) => ({
  format: METADATA_FORMAT,
  name: `${r.title} · NFT ${r.token.slice(0, 8)}`,
  description: `${r.title}, edition ${r.edition}, as an NFT of the Game of Life. ${r.generation === 0 ? 'An original.' : `A branch, ${r.generation} generation${r.generation === 1 ? '' : 's'} from its original.`} One NFT per wallet. Its QR code leads to this NFT's record.`,
  external_url: r.page, image: r.image, image_sha256: imageSha256, numbers: r.numbers,
  attributes: [
    { trait_type: 'Book', value: r.title }, { trait_type: 'Book key', value: r.book }, { trait_type: 'Edition', value: r.edition },
    { trait_type: 'Generation', value: r.generation, display_type: 'number' }, { trait_type: 'Parent', value: r.parent || 'none (an original)' },
    ...(r.content ? [{ trait_type: 'Content SHA-256', value: r.content.sha256 }, { trait_type: 'Pages', value: r.content.pages, display_type: 'number' }] : []),
    { trait_type: 'Original', value: r.original },
  ],
});

/** The numbers that change as a line grows, and the minting status. @param {ReturnType<typeof recordOf>} r */
export const numbersOf = (r) => ({
  format: NUMBERS_FORMAT, token: r.token, branches: r.branches, descendants: r.descendants, weight: r.weight,
  status: r.status, chain: r.chain, metadata: r.metadata,
});

/**
 * @param {object} o
 * @param {import('./office.js').Office} o.office
 * @param {(res: ServerReply, status: number, body?: unknown) => void} o.send
 * @param {(req: ServerRequest, res: ServerReply) => Promise<Record<string, unknown> | null>} o.bodyOf
 * @param {(req: ServerRequest, units?: number) => boolean} o.tooMany
 * @param {string} o.domain the site's host name, as MetaMask sees it
 * @param {string} o.site https://<domain>, for the QR code and the links
 * @param {() => Date} o.now
 * @param {Map<string, Pass> | null} o.passes the access codes' hashes (BOOK_PASSES_FILE)
 * @param {{ latest: string, editions: BookEdition[] } | null} o.daoEditions the DAO book's editions
 * @param {string | null} [o.contract] the NFT contract once it exists (BOOK_NFT_CONTRACT), e.g. cw721:<chain-id>:<address>
 * @param {number} [o.dailyCap] new NFTs the whole server takes in a UTC day
 * @param {string | null} [o.booksDir] the private folder of the books' files (BOOKS_DIR), or null: no book can be read
 * @param {number} [o.reviewsDailyCap] new reviews the whole server takes in a UTC day
 */
export function createBookNftApi({ office, send, bodyOf, tooMany, domain, site, now, passes, daoEditions, contract = null, dailyCap = 500, booksDir = null, reviewsDailyCap = 200 }) {
  /** @type {Map<string, { address: string, book: string, edition: string, parent: string | null, message: string, expires: number, invitation: string | null }>} */
  const challenges = new Map();
  const today = { day: '', count: 0 };
  const reviewsToday = { day: '', count: 0 };
  /** The edition a book's NFT is made of: the DAO book has its own list; the others name theirs in the catalogue, edition 1 until then. @param {string} book @param {unknown} asked */
  const editionFor = (book, asked) => {
    if (book === 'tayo') return '2'; // Keep historical bookplates distinct from the newly numbered reader edition.
    if (book !== 'dao') return BOOKS.find((b) => b.key === book)?.edition || '1';
    const list = daoEditions ? daoEditions.editions : [];
    const e = list.find((x) => x.edition === String(asked || (daoEditions ? daoEditions.latest : '')));
    return e ? e.edition : null;
  };
  /** @param {BookMint} m */
  const bare = (m) => recordOf(m, { lineage: office.mints.lineage(m.token), below: office.mints.below(m.token), contract, site });
  /**
   * The NFT's metadata and picture as they were fixed, fixing them now if nothing was kept yet. From then on the same
   * texts are served, whatever the catalogue, this file or the drawing of the plate say later.
   * @param {BookMint} m @param {ReturnType<typeof recordOf>} [r]
   */
  const fixedOf = (m, r = bare(m)) => {
    const kept = office.mints.fixed(m.token);
    if (kept) return kept;
    const image = plateSvg(r, site), imageSha256 = sha256Hex(image);
    const metadata = JSON.stringify(metadataOf(r, imageSha256));
    const data = { metadata, image, metadataSha256: sha256Hex(metadata), imageSha256 };
    // Without a site there are no addresses to fix, so nothing is kept (a server that is not set up for books).
    return (site && office.mints.fix(m.token, data)) || { ...data, fixedAt: null };
  };
  /** @param {BookMint} m */
  const record = (m) => {
    const r = bare(m), f = fixedOf(m, r);
    return { ...r, fixed: { metadataSha256: f.metadataSha256, imageSha256: f.imageSha256, at: f.fixedAt } };
  };
  // NFTs generated before the data was fixed get theirs now, so the back office's list names every fingerprint.
  if (site) for (const m of office.mints.list()) if (!m.metadataSha256) fixedOf(m);
  /** The kept text, byte for byte. @param {ServerReply} res @param {string} type @param {string} text @param {string} sha @param {string} [policy] */
  const sendFixed = (res, type, text, sha, policy = "default-src 'none'") => {
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache', etag: `"sha256-${sha}"`, 'x-content-type-options': 'nosniff', 'content-security-policy': policy });
    res.end(text);
  };
  const shelf = createBookShelf(booksDir);
  const wrong = { hour: '', count: 0 };
  /** Counts a wrong code, or only looks. After too many, a right short code is refused like a wrong one until the next
   * hour, so guessing tells nobody anything. @param {boolean} [miss] */
  const tooManyWrong = (miss = false) => {
    const hour = now().toISOString().slice(0, 13);
    if (wrong.hour !== hour) { wrong.hour = hour; wrong.count = 0; }
    if (miss) wrong.count++;
    return wrong.count >= WRONG_AN_HOUR;
  };
  /** Only strong, title-specific invitations or the owner's own code open protected editions. No user-controlled title or filename.
   * @param {unknown} code @param {boolean} forMint @param {unknown} [asked] the book chosen on the page */
  const passOf = (code, forMint, asked) => {
    if (typeof code !== 'string' || code.length > 64 || !plainPass(code)) return { error: 'unknown' };
    const puzzle = code.replace(/\s+/g, '') === PIP_PUZZLE;
    const hash = passHash(code);
    if (puzzle && !forMint) return { hash, uses: 0, book: PIP_BOOKS.find((key) => key === asked) || PIP_QUIZ_BOOK, quiz: true };
    if (!passes?.size) return { error: 'closed' };
    const known = passes.get(hash);
    const quiz = quizKeys.has(hash);
    // A public answer is still correct when only personal invitations have been installed.
    // Reveal nothing about private passes, the file, the operator list or its remaining uses.
    if (!known && !forMint && quiz && code.trim() === readerAnswer(quizKeys.get(hash) || '')) return { error: 'closed' };
    if (known?.own) {
      return forMint || tooManyWrong() ? { error: 'unknown' } : { hash, uses: known.uses, book: known.book, quiz: false, own: true };
    }
    if (!known && !forMint) tooManyWrong(true);
    if (!known || (quiz && (!quizScope(hash, known.book, known.uses) ||
        !(puzzle || code.trim() === readerAnswer(known.book || ''))))) return { error: 'unknown' };
    if (!quiz && known.book && needsEdition(known.book) && !/^[0-9A-HJKMNP-TV-Z]{20}$/.test(plainPass(code))) {
      return { error: 'unknown' };
    }
    if (forMint && known.uses > 0 && office.mints.passUsed(hash) >= known.uses) return { error: 'used' };
    return { hash, uses: known.uses, book: known.book, quiz };
  };
  /** @type {Record<'closed' | 'unknown' | 'used', [number, string]>} */
  const PASS_ERRORS = { closed: [503, 'Book NFTs open once the owner gives out access codes.'], unknown: [403, 'That access code is not one we know. Check it and try again.'], used: [403, 'That access code has been used as often as it may be.'] };

  /** @param {ServerReply} res @param {string} title @param {'missing'|'fingerprint'} problem */
  const unavailable = (res, title, problem) => problem === 'missing'
    ? send(res, 404, { error: title + ' is not here to read yet.', reason: problem })
    : send(res, 503, { error: title + ' is being updated. Try again later.', reason: problem });
  const otherBook = { error: 'That access code opens another book.', reason: 'other-book' };

  /** /api/books…  @param {ServerRequest} req @param {ServerReply} res @param {string[]} parts @returns {Promise<void>} */
  return async function books(req, res, parts) {
    // The catalogue, with how many NFTs each book has.
    if (parts.length === 2 && req.method === 'GET') {
      const per = office.mints.perBook();
      // Verify one at a time. Avoid holding a whole shelf of PDF buffers at once.
      /** @type {boolean[]} */
      const readable = [];
      for (const book of CURRENT_BOOKS) readable.push(await shelf.ready(book.key));
      return send(res, 200, { open: !!(passes && passes.size), contract, books: CURRENT_BOOKS.map((b, i) => ({ key: b.key, title: b.title, shelf: b.shelf, nfts: per[b.key] || 0, readable: readable[i] })) });
    }
    // Unlock returns just the choice. Neither this response nor a prior download authorizes a later operation.
    if ((parts[2] === 'read' || parts[2] === 'unlock') && parts.length === 3 && req.method === 'POST') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      const body = await bodyOf(req, res);
      if (!body) return;
      const known = passOf(body.pass, false, body.book);
      if ('error' in known) {
        const [status, error] = PASS_ERRORS[/** @type {'closed' | 'unknown'} */ (known.error)];
        return send(res, status, { error, reason: known.error });
      }
      const book = CURRENT_BOOKS.find((b) => b.key === (known.book || body.book));
      if (!book) return send(res, 400, { error: 'This code opens several books. Choose one from the list.', reason: 'choose' });
      if ((needsOwnCode(book.key) && known.book !== book.key) ||
          (known.quiz && body.book && body.book !== book.key)) return send(res, 403, otherBook);
      if (((known.quiz && !PIP_BOOKS.includes(book.key)) || known.own) && body.adult !== true) {
        return send(res, 403, { reason: 'adult-only', error: known.own ? 'This book is for adults.' : 'Reader quizzes are for adults.' });
      }
      if (parts[2] === 'unlock') {
        const choice = await shelf.unlock(book.key, known.quiz);
        if (!choice.readable && needsEdition(book.key)) return unavailable(res, book.title, 'missing');
        const mint = passOf(body.pass, true);
        return send(res, 200, { book: book.key, ...choice, mintable: !('error' in mint) && (!mint.quiz || mint.book === book.key) });
      }
      const language = body.language === undefined ? 'en' : body.language;
      if (typeof language !== 'string') return unavailable(res, book.title, 'missing');
      const result = await shelf.read(book.key, known.quiz, language);
      if ('problem' in result) return unavailable(res, book.title, result.problem);
      const { bytes } = result;
      // A published translation keeps the name it has on the children's shelf.
      const filename = language === 'en' ? bookFilename(book.key) : PIP_EDITIONS[book.key]?.[language]?.[0] || bookFilename(book.key).replace(/\.pdf$/, '-' + language + '.pdf');
      res.writeHead(200, { 'content-type': 'application/pdf', 'content-length': bytes.length, 'content-disposition': `attachment; filename="${filename}"`,
        ...(language === 'en' ? {} : { 'content-language': language }),
        'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'", 'x-book-title': encodeURIComponent(book.title) });
      res.end(bytes);
      return;
    }
    // Reviews (server/book-reviews.js). Everyone reads the ones the owner has shown: stars, words, language and day.
    if (parts[2] === 'reviews' && parts.length === 4 && req.method === 'GET') {
      const book = CURRENT_BOOKS.find((b) => b.key === parts[3]);
      if (!book) return send(res, 404, { error: 'No such book.' });
      const { count, average, reviews } = office.reviews.shown(book.key);
      return send(res, 200, { book: book.key, count, average, reviews: reviews.map((r) => ({ id: r.id, day: r.at.slice(0, 10), stars: r.stars, words: r.words, language: r.language })) });
    }
    // A grown-up who answered the book's riddle or quiz, or has its code, writes one. It waits for the owner, and
    // nothing about the writer is kept with it.
    if (parts[2] === 'reviews' && parts.length === 3 && req.method === 'POST') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      const body = await bodyOf(req, res);
      if (!body) return;
      if (body.adult !== true) return send(res, 403, { reason: 'adult-only', error: 'Reviews are written by grown-ups of 18 and over.' });
      const known = passOf(body.pass, false, body.book);
      if ('error' in known) {
        const [status, error] = PASS_ERRORS[/** @type {'closed' | 'unknown'} */ (known.error)];
        return send(res, status, { error, reason: known.error });
      }
      const book = CURRENT_BOOKS.find((b) => b.key === (known.book || body.book));
      if (!book) return send(res, 400, { error: 'This code opens several books. Choose one from the list.', reason: 'choose' });
      if ((needsOwnCode(book.key) && known.book !== book.key) ||
          (known.quiz && body.book && body.book !== book.key)) return send(res, 403, otherBook);
      if (!reviewable(book, needsEdition(book.key))) return send(res, 404, { error: book.title + ' is not here to read yet.', reason: 'missing' });
      const text = cleanReview(body);
      if ('error' in text) return send(res, 400, text);
      const day = now().toISOString().slice(0, 10);
      if (reviewsToday.day !== day) { reviewsToday.day = day; reviewsToday.count = 0; }
      if (reviewsToday.count >= reviewsDailyCap || !office.reviews.add({ book: book.key, ...text })) {
        return send(res, 429, { error: 'Many reviews are waiting to be read. Write yours another day.', reason: 'full' });
      }
      reviewsToday.count++;
      return send(res, 201, { book: book.key, status: 'waiting' });
    }
    // One NFT's record, metadata and bookplate: public, no address.
    if (parts[2] === 'nft' && TOKEN.test(parts[3] || '') && req.method === 'GET' && parts.length <= 5) {
      const m = office.mints.byToken(parts[3]);
      if (!m) return send(res, 404, { error: 'No NFT has that number.' });
      const r = record(m);
      if (parts.length === 4) return send(res, 200, r);
      if (parts[4] === 'numbers') return send(res, 200, numbersOf(r));
      const fixed = fixedOf(m);
      if (parts[4] === 'metadata') return sendFixed(res, 'application/json', fixed.metadata, fixed.metadataSha256);
      if (parts[4] === 'plate.svg') return sendFixed(res, 'image/svg+xml; charset=utf-8', fixed.image, fixed.imageSha256, "default-src 'none'; style-src 'unsafe-inline'");
      return send(res, 404, { error: 'Not found.' });
    }
    if ((parts[2] === 'challenge' || parts[2] === 'generate') && parts.length === 3 && req.method === 'POST') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      const body = await bodyOf(req, res);
      if (!body) return;
      // Grown-ups only: the page asks, and nobody who says no gets a message to sign.
      if (body.adult !== true) return send(res, 403, { error: 'Book NFTs are for grown-ups of 18 and over only.' });
      const pass = passOf(body.pass, true);
      if ('error' in pass) { const [status, error] = PASS_ERRORS[/** @type {'closed' | 'unknown' | 'used'} */ (pass.error)]; return send(res, status, { error, reason: pass.error }); }
      if (parts[2] === 'challenge') {
        const eth = checksumAddress(body.address);
        if (!eth) return send(res, 400, { error: 'Connect MetaMask first: an Ethereum 0x… address.' });
        const address = eth.toLowerCase();
        // A wallet that has its NFT gets it back after signing, not before: an address alone shows nothing.
        // An access code for one book opens that book, whichever was picked on the page.
        const book = CURRENT_BOOKS.find((b) => b.key === (pass.book || body.book));
        if (!book) return send(res, 400, { error: 'Choose a book from the list.' });
        if ((needsOwnCode(book.key) && pass.book !== book.key) || (pass.quiz && body.book && body.book !== book.key)) return send(res, 403, otherBook);
        if (needsEdition(book.key)) {
          if (!await shelf.ready(book.key, pass.quiz)) return unavailable(res, book.title, 'missing');
        }
        const edition = editionFor(book.key, body.edition);
        if (!edition) return send(res, 404, { error: 'No such edition.' });
        const parent = body.parent ? String(body.parent).toLowerCase() : null;
        if (parent && (!TOKEN.test(parent) || !office.mints.byToken(parent))) return send(res, 404, { error: 'No NFT has the number you branch from.' });
        if (parent && office.mints.lineage(parent).length + 1 >= BRANCH_DEPTH) return send(res, 400, { error: `A line grows ${BRANCH_DEPTH} generations at most. Branch from an NFT nearer its original.` });
        if (challenges.size >= 2000) challenges.delete(/** @type {string} */ (challenges.keys().next().value));
        const nonce = randomBytes(12).toString('hex'), at = now(), expires = at.getTime() + CHALLENGE_MS;
        const what = book.key === 'dao' ? `${book.title}, edition ${edition}` : book.title;
        const statement = `I want ${what} as my one book NFT of the Game of Life${parent ? `, branched from NFT ${parent}` : ''}, sent to this wallet. This wallet gets no other. The site stores my address. Minting permanently publishes my full wallet address and book choice on the blockchain. Claiming links my Cosmos address. Signing costs nothing and moves no funds.`;
        const message = siweMessage({ domain, address: eth, statement, uri: `https://${domain}/books.html`, nonce, issuedAt: at.toISOString(), expiresAt: new Date(expires).toISOString() });
        challenges.set(nonce, { address, book: book.key, edition, parent, message, expires,
          invitation: needsEdition(book.key) ? pass.hash : null });
        return send(res, 200, { nonce, message, expiresAt: new Date(expires).toISOString() });
      }
      const c = challenges.get(String(body.nonce || ''));
      challenges.delete(String(body.nonce || ''));
      if (!c || c.expires <= now().getTime() || !verifyEthSignature({ address: c.address, message: c.message, signature: body.signature })) {
        return send(res, 403, { error: 'The signature did not match. Ask for a new message and sign again.' });
      }
      if ((pass.book && pass.book !== c.book) || (c.invitation && c.invitation !== pass.hash)) return send(res, 403, otherBook);
      if (needsEdition(c.book)) {
        const result = await shelf.read(c.book, pass.quiz);
        if ('problem' in result) return unavailable(res, 'This book', result.problem);
        if (c.expires <= now().getTime()) return send(res, 403, { error: 'Ask for a new message and sign again.' });
      }
      const day = now().toISOString().slice(0, 10);
      if (today.day !== day) { today.day = day; today.count = 0; }
      const had = office.mints.ofWallet(c.address);
      if (had) return send(res, 200, { already: true, nft: record(had) });
      if (today.count >= dailyCap) return send(res, 429, { error: 'Many wallets asked for a book today. Ask again tomorrow.' });
      const out = office.mints.generate({ book: c.book, edition: c.edition, address: c.address, kind: 'eth', parent: c.parent, pass });
      if ('error' in out) {
        if (out.error === 'pass') return send(res, 403, { error: PASS_ERRORS.used[1], reason: 'used' });
        return send(res, out.error === 'parent' ? 404 : 400, { error: out.error === 'parent' ? 'No NFT has the number you branch from.' : `A line grows ${BRANCH_DEPTH} generations at most.` });
      }
      if (out.created) today.count++;
      return send(res, out.created ? 201 : 200, { already: !out.created, nft: record(out.mint) });
    }
    return send(res, 404, { error: 'Not found.' });
  };
}
