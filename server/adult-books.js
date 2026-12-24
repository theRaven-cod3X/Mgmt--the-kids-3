// Pip's books for grown-ups: read only by a signed-in adult. Under /api/books/adult.
//
// The owner's rule of 24 Dec 2026: a Pip book for readers of 18 and over is read under strict consent. The reader
// registers, signs in and confirms being 18 or older. Children's and teenagers' books stay open as they are. The
// crypto books (the DAO book, the numbered books with their access codes) are not on this list.
//
// The list lives here: ADULT_BOOKS names the titles, and server/adult-books.json pins every file that may be sent,
// by name and SHA-256. Nothing else decides what is 18+. A book joins by a line in each.
//
// What the gate checks, and what that proves:
// - A session of an account that signed in with Google or through Firebase (READER_METHODS). That proves the
//   reader holds such a sign-in. It does not prove an age: neither Google nor Firebase tells the game one.
// - The reader's own statement, `adult: true`, in each request. The page asks for it; the server cannot check it.
//   A request that says the reader is a child is refused (server/adult-access.js), whatever else it says.
// - The adults' site only: the garden's and the teenagers' hosts get "Not found", as for a file that is not there.
// So the gate is consent on record with an account, not proof of age. Proof would need a document check by a
// service made for it, which this project does not have.
//
// The files are the owner's, in a folder on the server only: <BOOKS_DIR>/adult/<file>, named as in the list. A file
// whose bytes are not the pinned ones is not sent. Nothing is kept about who read what.
import { createHash } from 'node:crypto';
import { constants, readFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import path from 'node:path';

/** @typedef {import('node:http').IncomingMessage} ServerRequest */
/** @typedef {import('node:http').ServerResponse} ServerReply */

export const ADULT_BOOKS = Object.freeze([
  Object.freeze({ key: 'pip-grown-ups', title: 'Pip for Grown-ups', file: 'Pip-for-Grown-ups' }),
  Object.freeze({ key: 'pip-kids-at-heart', title: 'Pip for Kids at Heart', file: 'Pip-for-Kids-at-Heart' }),
  // The first book has a name of its own in each language. It speaks about death, so the owner put it here too (24 Dec 2026).
  Object.freeze({ key: 'pip-little', title: 'The Little Book of Pip', file: 'The-Little-Book-of-Pip', names: Object.freeze([
    'The-Little-Book-of-Pip-EN.pdf', 'Mala-knizka-o-Pipovi-SK.pdf', 'Mala-knizka-o-Pipovi-CS.pdf', 'Malenkaya-knizhka-pro-Pipa-RU.pdf',
    'Malenka-knyzhka-pro-Pipa-UK.pdf', 'Das-kleine-Buch-von-Pip-DE.pdf', 'El-librito-de-Pip-ES.pdf', 'Le-petit-livre-de-Pip-FR.pdf',
    'Il-piccolo-libro-di-Pip-IT.pdf', 'O-livrinho-do-Pip-PT.pdf', 'Mala-ksiazeczka-o-Pipie-PL.pdf', 'Het-kleine-boek-van-Pip-NL.pdf',
    'Lilla-boken-om-Pip-SV.pdf', 'Cartea-mica-a-lui-Pip-RO.pdf', 'Pip-kis-konyve-HU.pdf', 'To-mikro-vivlio-tou-Pip-EL.pdf',
    'Pipin-pieni-kirja-FI.pdf', 'Mazoji-Pipo-knygele-LT.pdf', 'Pipin-kucuk-kitabi-TR.pdf', 'Kitab-Pip-assaghir-AR.pdf',
    'Hasefer-hakatan-shel-Pip-HE.pdf', 'Ketab-e-kuchak-e-Pip-FA.pdf', 'Pip-ki-chhoti-kitab-HI.pdf', 'Piper-chhotto-boi-BN.pdf',
    'Pippin-chinna-puthagam-TA.pdf', 'Pipu-de-xiao-shu-ZH.pdf', 'Pippu-no-chiisana-hon-JA.pdf', 'Pip-ui-jageun-chaek-KO.pdf',
    'Cuon-sach-nho-cua-Pip-VI.pdf', 'Nangsue-lem-lek-khong-Pip-TH.pdf', 'Buku-kecil-tentang-Pip-ID.pdf', 'Kitabu-kidogo-cha-Pip-SW.pdf',
    'The-Little-Book-of-Pip-CAT.pdf', 'The-Little-Book-of-Pip-DOG.pdf',
  ]) }),
  Object.freeze({ key: 'pip-rooftop', title: 'Pip on the Rooftop', file: 'Pip-on-the-Rooftop' }),
]);
/** The sign-in methods that open these books: the original Google sign-in, and Firebase (Google or e-mail there). */
export const READER_METHODS = Object.freeze(['google', 'firebase']);
const LANGUAGE = /^(?:[a-z]{2}|cat|dog)$/;
const LIMIT = 32 * 1024 * 1024;

/** A book's files are <file>-<LANGUAGE>.pdf, or the names listed with it, which end in the language too.
 * @param {{ file: string, names?: readonly string[] }} book @param {string} name */
const isFileOf = (book, name) => (book.names ? book.names.includes(name) : new RegExp(`^${book.file}-(?:[A-Z]{2}|CAT|DOG)\\.pdf$`).test(name));
/** @param {string} name */
const languageOf = (name) => name.slice(name.lastIndexOf('-') + 1, -4).toLowerCase();

/** Is this file name one of an 18+ book, in any language? For lists that must not hold one. @param {string} name */
export const isAdultBookFile = (name) => ADULT_BOOKS.some((b) => isFileOf(b, name));

/** The pinned files: name → SHA-256. A line that names no listed book, or is no fingerprint, refuses the whole list. */
export function readAdultPins(file = new URL('./adult-books.json', import.meta.url)) {
  const pins = /** @type {Record<string, unknown>} */ (JSON.parse(readFileSync(file, 'utf8')));
  for (const [name, pin] of Object.entries(pins)) {
    if (!isAdultBookFile(name) || typeof pin !== 'string' || !/^[0-9a-f]{64}$/.test(pin)) throw new Error(`adult-books.json: ${name} is not a file of a listed book with its SHA-256.`);
  }
  return new Map(/** @type {[string, string][]} */ (Object.entries(pins)));
}

/**
 * @param {object} o
 * @param {string | null} o.dir the folder of the files (<BOOKS_DIR>/adult), or null: nothing can be read
 * @param {{ fromRequest: (req: ServerRequest) => Promise<{ account: { mfa: string } } | null> }} o.accounts
 * @param {(res: ServerReply, status: number, body?: unknown) => void} o.send
 * @param {(req: ServerRequest, res: ServerReply) => Promise<Record<string, unknown> | null>} o.bodyOf refuses a child's declaration itself
 * @param {(req: ServerRequest, units?: number) => boolean} o.tooMany
 * @param {(host: string | undefined) => boolean} o.adultSite is this host the adults' site? (server/adult-origin.js)
 * @param {Map<string, string>} [o.pins]
 */
export function createAdultBooks({ dir, accounts, send, bodyOf, tooMany, adultSite, pins = readAdultPins() }) {
  const root = dir && path.isAbsolute(dir) ? path.resolve(dir) : null;
  /** @typedef {{ file: string, names?: readonly string[] }} Files */
  /** The pinned file of a book in one language, or nothing. @param {Files} book @param {string} language */
  const nameOf = (book, language) => [...pins.keys()].find((name) => isFileOf(book, name) && languageOf(name) === language) || '';
  /** The languages a book is pinned in. @param {Files} book */
  const languagesOf = (book) => [...pins.keys()].filter((name) => isFileOf(book, name)).map(languageOf).sort();
  const catalogue = () => ADULT_BOOKS.map((b) => ({ key: b.key, title: b.title, adult: true, languages: languagesOf(b) }));

  /** The pinned bytes of one file, or null. @param {string} name */
  async function bytesOf(name) {
    const pin = pins.get(name);
    if (!root || !pin) return null;
    try {
      const handle = await open(path.join(root, name), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      try {
        const s = await handle.stat();
        if (!s.isFile() || s.size > LIMIT || s.size < 10) return null;
        const bytes = await handle.readFile();
        return bytes.subarray(0, 5).toString('latin1') === '%PDF-' && createHash('sha256').update(bytes).digest('hex') === pin ? bytes : null;
      } finally { await handle.close(); }
    } catch { return null; }
  }

  /**
   * May this request read an 18+ book? `reason` says what is missing, for the page to act on.
   * @param {ServerRequest} req @param {Record<string, unknown>} body
   * @returns {Promise<{ mayRead: true } | { mayRead: false, reason: 'sign-in' | 'method' | 'confirm-adult' }>}
   */
  async function mayRead(req, body) {
    const who = await accounts.fromRequest(req);
    if (!who) return { mayRead: false, reason: 'sign-in' };
    if (!READER_METHODS.includes(who.account.mfa)) return { mayRead: false, reason: 'method' };
    if (body.adult !== true) return { mayRead: false, reason: 'confirm-adult' };
    return { mayRead: true };
  }
  /** @type {Record<'sign-in' | 'method' | 'confirm-adult', [number, string]>} */
  const REFUSALS = {
    'sign-in': [401, 'Sign in to read this book. It is for readers of 18 and over.'],
    method: [403, 'Sign in with Google or with your e-mail to read this book.'],
    'confirm-adult': [403, 'Confirm that you are 18 or older to read this book.'],
  };

  /** /api/books/adult…  @param {ServerRequest} req @param {ServerReply} res @param {string[]} parts @returns {Promise<void>} */
  return async function adultBooks(req, res, parts) {
    // Only the adults' site. Any other host learns nothing, not even the list.
    if (!adultSite(req.headers.host)) return send(res, 404, { error: 'Not found.' });
    // The list: which books are 18+ and how to be let in. It says nothing about the visitor.
    if (parts.length === 3 && req.method === 'GET') {
      return send(res, 200, { books: catalogue(), signInWith: READER_METHODS, needs: ['sign-in', 'confirm-adult'] });
    }
    if (req.method !== 'POST' || parts.length > 4 || (parts.length === 4 && parts[3] !== 'read')) return send(res, 404, { error: 'Not found.' });
    if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
    const body = await bodyOf(req, res);
    if (!body) return;
    const book = ADULT_BOOKS.find((b) => b.key === body.book);
    const answer = await mayRead(req, body);
    // "May this visitor read book X?" The page asks before it shows a Read button.
    if (parts.length === 3) {
      if (body.book !== undefined && !book) return send(res, 404, { error: 'No such book.' });
      const available = book ? !!root && languagesOf(book).length > 0 : undefined;
      return send(res, 200, { ...(book ? { book: book.key, available } : {}), ...answer });
    }
    if (!answer.mayRead) { const [status, error] = REFUSALS[answer.reason]; return send(res, status, { error, reason: answer.reason }); }
    const language = body.language === undefined ? 'en' : body.language;
    if (!book || typeof language !== 'string' || !LANGUAGE.test(language)) return send(res, 404, { error: 'No such book.' });
    const name = nameOf(book, language);
    const bytes = await bytesOf(name);
    if (!bytes) return send(res, 404, { error: book.title + ' is not here to read yet.', reason: 'missing' });
    res.writeHead(200, { 'content-type': 'application/pdf', 'content-length': bytes.length, 'content-disposition': `attachment; filename="${name}"`,
      'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'", 'x-robots-tag': 'noindex' });
    res.end(bytes);
  };
}
