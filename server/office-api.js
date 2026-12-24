// The back office's API, under /api/office, and the few public pieces it feeds: the kids' postcards (/api/postcards)
// and the DAO's open numbers (/api/dao/meta, /api/dao/badges/…).
//
// Who gets in: a wallet signs a plain message (MetaMask: Sign-In with Ethereum; Keplr or Leap: ADR-036). Then:
//   owner   a wallet named in OFFICE_OWNER_WALLETS: everything.
//   funder  a wallet the owner gave the 'funder' tag, that belongs to a DAO member (its own profile, or the member's
//           Cosmos address the owner linked it to): the money and the usage, nothing about any person or child.
//   viewer  a wallet named in OFFICE_VIEWER_WALLETS: read-only analytics, including published DAO wallets and
//           the addresses of holders who chose to show badges. The private directory and export stay owner-only.
//   member  any other DAO member, or a wallet with tags: self-service only.
// Every role can read its own tags, change its own badge visibility and sign out.
// The role is worked out again on every request, so taking a tag away takes effect at once.
import { randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { checksumAddress, siweMessage, verifyEthSignature } from './eth.js';
import { verifyWalletSignature, whereAndWhen } from './dao.js';
import { MINT_KEEP_DAYS, TAGS, TAG_NAMES, WALLET } from './office.js';
import { POSTCARD } from './guardian.js';
import { REVIEW_ID } from './book-reviews.js';
import { buildAnalytics, shown } from './analytics.js';

/** @typedef {import('node:http').IncomingMessage} ServerRequest */
/** @typedef {import('node:http').ServerResponse} ServerReply */
/** @typedef {import('./office.js').Tag} Tag */
/** @typedef {'owner' | 'viewer' | 'funder' | 'member'} Role */
/** @typedef {{ address: string, kind: 'eth' | 'cosmos', message: string, expires: number }} OfficeChallenge */

const CHALLENGE_MS = 5 * 60_000;
/** @typedef {{ edition: string, date: string, file: string, sha256: string, pages: number, sources?: string[], changes?: string }} BookEdition */
const SESSION_MS = 8 * 60 * 60_000;
const POSTCARD_ID = /^P-[A-Z2-9]{10}$/;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newPostcardId = () => 'P-' + [...randomBytes(10)].map((b) => LETTERS[b % LETTERS.length]).join('');
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * The words a Cosmos wallet signs to open the back office: which site, and until when.
 * @param {string} address @param {string} nonce @param {{ uri?: string, issuedAt?: string, expiresAt?: string }} [at]
 */
export const officeMessage = (address, nonce, at = {}) => ['PIP the Bot LLM back office', 'I want to sign in to the back office with this wallet.', `Address: ${address}`, `Nonce: ${nonce}`,
  ...whereAndWhen(at), 'Signing this costs nothing and moves no funds.'].join('\n');

/**
 * @param {object} o
 * @param {import('./office.js').Office} o.office
 * @param {import('./types.js').Store} o.store
 * @param {import('./guardian.js').Guardian | null} o.guardian
 * @param {(res: ServerReply, status: number, body?: unknown) => void} o.send
 * @param {(req: ServerRequest, res: ServerReply) => Promise<Record<string, unknown> | null>} o.bodyOf
 * @param {(req: ServerRequest, units?: number) => boolean} o.tooMany
 * @param {(key: string) => boolean} o.postcardsFromVisitor a visitor's daily allowance of postcards
 * @param {(req: ServerRequest) => string} o.visitor
 * @param {string[]} o.owners wallet addresses, as kept here (lower-case 0x…, or cosmos1…)
 * @param {string[]} [o.viewers] wallets with read-only analytics access (OFFICE_VIEWER_WALLETS), kept the same way
 * @param {{ status(): Record<string, unknown> } | null} [o.chain] the chain worker, for its status in the analytics
 * @param {string} o.domain the site's host name, as MetaMask sees it
 * @param {number} o.minGroup a count is shown publicly only from this many
 * @param {() => Date} o.now
 * @param {(text: unknown) => string | null} o.cosmosAccount a Cosmos address in its cosmos1… form, or null
 * @param {string} o.postcardDir where kept postcards live
 * @param {boolean} o.postcardsOpen only for isolated guardian tests
 * @param {number} [o.postcardsDailyCap] postcards the whole server takes in a UTC day
 * @param {ReturnType<typeof import('./wallets.js').loadWallets>} [o.wallets] the DAO's public wallets (WALLETS_FILE), or null
 * @param {{ latest: string, editions: BookEdition[] } | null} [o.bookEditions] the DAO book's editions (public/dao/editions.json)
 * @param {string} [o.site] the game's address, https://…, for the NFT's links
 * @param {import('./book-chain.js').MintCheck | null} [o.mintCheck] checks a mint against the chain first, once the contract exists
 * @param {{ snapshot(): Promise<Record<string, unknown>> } | null} [o.contracts] the DAO's contracts on the chain, read-only (DAO_ADDRESSES_FILE)
 * @param {{ snapshot(): Promise<Record<string, unknown>> } | null} [o.practice] the practice chain on this computer, read-only (DUKAT_RPC_URL)
 * @param {ReturnType<typeof import('./report-desk.js').createReportDesk> | null} [o.reports] what visitors reported, and the owner's decisions
 */
export function createOfficeApi({ office, store, guardian, send, bodyOf, tooMany, postcardsFromVisitor, visitor, owners, viewers = [], chain = null, domain, minGroup, now, cosmosAccount,
  postcardDir, postcardsOpen, postcardsDailyCap = 300, wallets = null, bookEditions = null, site = '', mintCheck = null, contracts = null, practice = null, reports = null }) {
  /** @type {Map<string, OfficeChallenge>} */
  const challenges = new Map();
  /** A wallet address as kept here, or null. @param {unknown} text @returns {{ address: string, kind: 'eth' | 'cosmos' } | null} */
  const wallet = (text) => {
    const eth = checksumAddress(text);
    if (eth) return { address: eth.toLowerCase(), kind: 'eth' };
    const cosmos = cosmosAccount(text);
    return cosmos && WALLET.test(cosmos) ? { address: cosmos, kind: 'cosmos' } : null;
  };
  /** The DAO profile behind a wallet: its own, or the one the owner linked it to. @param {string} address */
  const memberOf = async (address) => {
    if (address.startsWith('cosmos1')) return store.getProfile(address);
    const linked = office.wallets.get(address).linked;
    return linked ? store.getProfile(linked) : null;
  };
  /** @param {string} address @returns {Promise<Tag[]>} */
  const tagsOf = async (address) => office.tagsOf(address, { owners, member: await memberOf(address) });
  /** Recheck after asynchronous lookups so a withdrawal while reading takes effect.
   * @param {string} address */
  const showsBadges = address => office.wallets.get(address).badgesPublic;
  /** @param {string} address @returns {Promise<Role | null>} */
  const roleOf = async (address) => {
    if (owners.includes(address)) return 'owner';
    if (viewers.includes(address)) return 'viewer';
    const member = await memberOf(address), tags = office.wallets.get(address).tags.map((t) => t.tag);
    if (member && tags.includes('funder')) return 'funder';
    return member || tags.length ? 'member' : null;
  };
  /** The signed-in wallet and its role now, or null (and a 401 sent). @param {ServerRequest} req @param {ServerReply} res */
  const signedIn = async (req, res) => {
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const session = token ? office.sessions.get(token) : null;
    const role = session ? await roleOf(session.address) : null;
    if (!session || !role) { send(res, 401, { error: 'Sign in with your wallet.' }); return null; }
    return { address: session.address, role, token, expiresAt: session.expiresAt };
  };
  /** @param {string} month */
  const money = (month) => ({ ...office.usage.summary(month), status: [office.purse.status('voice'), office.purse.status('guardian')] });

  // ---------- kids' postcards ----------
  const today = { day: '', count: 0 };
  /** Reads a raw body up to a limit; null (and 413 sent) when it is bigger. @param {ServerRequest} req @param {ServerReply} res @param {number} limit */
  const rawBody = (req, res, limit) => new Promise((resolve) => {
    /** @type {Buffer[]} */
    const chunks = [];
    let size = 0, over = false;
    req.on('data', (/** @type {Buffer} */ chunk) => {
      size += chunk.length;
      if (size > limit) { if (!over) { over = true; send(res, 413, { status: 'too-big' }); req.destroy(); } return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(over ? null : Buffer.concat(chunks)));
    req.on('error', () => resolve(null));
    req.on('close', () => resolve(null)); // after 'end' this changes nothing: a promise is settled once
  });
  /** @param {ServerReply} res */
  const postcard = async (/** @type {ServerRequest} */ req, res) => {
    if (!postcardsOpen || !guardian) return send(res, 503, { status: 'closed' });
    const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const film = type.startsWith('video/');
    if (!/^(image|video)\//.test(type)) return send(res, 415, { status: 'not-a-picture' });
    const day = now().toISOString().slice(0, 10);
    if (today.day !== day) { today.day = day; today.count = 0; }
    if (tooMany(req) || today.count >= postcardsDailyCap || !postcardsFromVisitor(visitor(req))) return send(res, 429, { status: 'tomorrow' });
    const bytes = /** @type {Buffer | null} */ (await rawBody(req, res, film ? POSTCARD.filmBytes : POSTCARD.pictureBytes));
    if (!bytes) return;
    today.count++;
    const answer = await guardian.check(type, bytes);
    const id = newPostcardId(), at = now().toISOString();
    if (!answer.ok) {
      if (answer.reason === 'resting') return send(res, 503, { status: 'resting', until: answer.until ?? null });
      // Only the count is kept: no file, no fingerprint. A 'serious' flag is for the owner's attention (see docs/PIP.md).
      office.postcards.add({ id, at, kind: film ? 'film' : 'picture', status: 'refused', reason: answer.serious ? 'serious' : answer.reason, file: null, bytes: null, seenAt: null, eraseAfter: null });
      return send(res, 200, { status: 'no', reason: answer.reason });
    }
    await mkdir(postcardDir, { recursive: true, mode: 0o700 });
    const file = `${id}.${answer.ext}`;
    await writeFile(path.join(postcardDir, file), answer.data, { mode: 0o600 });
    office.postcards.add({ id, at, kind: answer.kind, status: 'new', reason: null, file, bytes: answer.data.length, seenAt: null,
      eraseAfter: new Date(now().getTime() + POSTCARD.keepDays * 86_400_000).toISOString() });
    return send(res, 201, { status: 'thanks', ref: id });
  };

  /** @param {string} edition */
  const editionOf = (edition) => (bookEditions && Array.isArray(bookEditions.editions) ? bookEditions.editions.find((/** @type {BookEdition} */ e) => e.edition === edition) : null) || null;
  /** The NFT's metadata (ERC-721 and cw721 read the same shape): the edition, its PDF and the PDF's fingerprint. @param {BookEdition} e */
  const bookMetadata = (e) => ({
    name: `The book of the Game of Life DAO · edition ${e.edition}`,
    description: 'The Charter, the dukát and the chain in one book. This NFT is one copy of one edition; the PDF itself is free for everyone.',
    external_url: `${site}/books.html#dao`, image: `${site}/dao/cover.png`, animation_url: `${site}/dao/${e.file}`,
    attributes: [{ trait_type: 'Book', value: 'The book of the Game of Life DAO' }, { trait_type: 'Book key', value: 'dao' }, { trait_type: 'Edition', value: e.edition },
      { trait_type: 'Date', value: e.date }, { trait_type: 'Pages', value: e.pages, display_type: 'number' }, { trait_type: 'PDF SHA-256', value: e.sha256 }],
  });
  /** /api/dao/book…: the editions, an edition's NFT metadata, and asking for one NFT with a wallet's signature. @param {ServerRequest} req @param {ServerReply} res @param {string[]} parts */
  async function book(req, res, parts) {
    if (!bookEditions) return send(res, 404, { error: 'No edition of the DAO book is published yet.' });
    if (parts.length === 3 && req.method === 'GET') {
      return send(res, 200, { latest: bookEditions.latest, editions: bookEditions.editions.map((/** @type {BookEdition} */ e) => ({ ...e, nfts: office.mints.count(e.edition) })) });
    }
    if (parts[3] === 'nft' && parts.length === 5 && req.method === 'GET') {
      const e = editionOf(parts[4]);
      return e ? send(res, 200, bookMetadata(e)) : send(res, 404, { error: 'No such edition.' });
    }
    // Asking for the DAO book's NFT moved to /api/books (server/book-nfts.js): only with a pass code and MetaMask,
    // one generation per wallet. The old way is closed, so nobody gets around the pass code.
    if ((parts[3] === 'challenge' || parts[3] === 'mint') && parts.length === 4 && req.method === 'POST') {
      return send(res, 410, { error: 'Book NFTs are asked for on the books page now, with a pass code and MetaMask.', moved: '/api/books' });
    }
    return send(res, 404, { error: 'Not found.' });
  }

  /** @param {ServerRequest} req @param {ServerReply} res @param {URL} url @param {string[]} parts @returns {Promise<boolean>} */
  async function handle(req, res, url, parts) {
    // ---------- public ----------
    if (parts[1] === 'postcards' && parts.length === 2 && req.method === 'POST') { await postcard(req, res); return true; }
    // The DAO's open numbers: how many wallets carry each tag (only from minGroup up, so nobody is picked out), and
    // what Pip's voice and the guardian spent this month out of their money.
    if (parts[1] === 'dao' && parts[2] === 'meta' && parts.length === 3 && req.method === 'GET') {
      const counts = await tagCounts();
      const purses = ['voice', 'guardian'].map((p) => { const s = office.purse.status(/** @type {'voice' | 'guardian'} */ (p)); return { purse: p, month: s.month, cap: s.cap, spent: s.spent + s.held }; });
      send(res, 200, { format: 'violent-night-meta/v1', tags: Object.fromEntries(Object.entries(counts).filter(([, n]) => n >= minGroup)), purses, nano: 1_000_000_000 });
      return true;
    }
    // The DAO's public wallets: the community treasury, the Founder's locked pools and his fundraiser wallets, with
    // each proof of control, so anyone can check them. Made offline; only public addresses are here.
    if (parts[1] === 'dao' && parts[2] === 'wallets' && parts.length === 3 && req.method === 'GET') {
      if (!wallets) send(res, 404, { error: 'The DAO’s wallets are not published yet.' });
      else send(res, 200, { format: 'violent-night-wallets/v1', made: wallets.made, statement: wallets.statement, sha256: wallets.sha256, wallets: wallets.wallets });
      return true;
    }
    // A wallet's badges as NFT metadata, only when its holder chose to show them.
    if (parts[1] === 'dao' && parts[2] === 'badges' && parts.length === 4 && req.method === 'GET') {
      const w = wallet(parts[3]);
      const tags = w && showsBadges(w.address) ? await tagsOf(w.address) : null;
      if (!w || !tags || !showsBadges(w.address)) { send(res, 404, { error: 'No badges shown for this wallet.' }); return true; }
      send(res, 200, badgeMetadata(w.address, tags));
      return true;
    }
    // ---------- the DAO book: a free download for everyone, and an NFT for a connected wallet ----------
    if (parts[1] === 'dao' && parts[2] === 'book') { await book(req, res, parts); return true; }
    if (parts[1] !== 'office') return false;
    // Signing in counts with the writes (30 a minute from one address); everything else with the reads.
    if ((parts[2] === 'challenge' || parts[2] === 'session') && req.method === 'POST' && tooMany(req)) { send(res, 429, { error: 'Too many requests. Try again in a minute.' }); return true; }

    // ---------- signing in ----------
    if (parts[2] === 'challenge' && parts.length === 3 && req.method === 'POST') {
      const body = await bodyOf(req, res);
      if (!body) return true;
      const w = wallet(body.address);
      if (!w) { send(res, 400, { error: 'Not a wallet address the back office knows: an Ethereum 0x… address or a cosmos1… address.' }); return true; }
      if (challenges.size >= 2000) challenges.delete(/** @type {string} */ (challenges.keys().next().value));
      const nonce = randomBytes(12).toString('hex'), at = now(), expires = at.getTime() + CHALLENGE_MS;
      const message = w.kind === 'eth'
        ? siweMessage({ domain, address: /** @type {string} */ (checksumAddress(w.address)), statement: 'Sign in to the PIP the Bot LLM back office. Signing costs nothing and moves no funds.',
          uri: `https://${domain}/office.html`, nonce, issuedAt: at.toISOString(), expiresAt: new Date(expires).toISOString() })
        : officeMessage(w.address, nonce, { uri: `https://${domain}/office.html`, issuedAt: at.toISOString(), expiresAt: new Date(expires).toISOString() });
      challenges.set(nonce, { address: w.address, kind: w.kind, message, expires });
      send(res, 200, { nonce, message, kind: w.kind, expiresAt: new Date(expires).toISOString() });
      return true;
    }
    if (parts[2] === 'session' && parts.length === 3 && req.method === 'POST') {
      const body = await bodyOf(req, res);
      if (!body) return true;
      const c = challenges.get(String(body.nonce || ''));
      challenges.delete(String(body.nonce || ''));
      const good = !!c && c.expires >= now().getTime() && (c.kind === 'eth'
        ? verifyEthSignature({ address: c.address, message: c.message, signature: body.signature })
        : typeof body.publicKey === 'string' && body.publicKey.length <= 200 && typeof body.signature === 'string' && body.signature.length <= 200
          && verifyWalletSignature({ address: c.address, message: c.message, publicKey: body.publicKey, signature: body.signature }));
      if (!c || !good) { send(res, 403, { error: 'The signature did not match. Ask for a new message and sign again.' }); return true; }
      const role = await roleOf(c.address);
      if (!role) { send(res, 403, { error: 'This wallet has no place in the back office yet. Join the DAO first, or ask the owner.' }); return true; }
      const session = office.sessions.start(c.address, role, SESSION_MS);
      send(res, 201, { token: session.token, expiresAt: session.expiresAt, address: c.address, role });
      return true;
    }
    const me = await signedIn(req, res);
    if (!me) return true;
    if (parts[2] === 'session' && parts.length === 3 && req.method === 'DELETE') { office.sessions.end(me.token); send(res, 204); return true; }
    // Who am I here: my wallet, my role, my tags, my choice about the chain.
    if (parts[2] === 'me' && parts.length === 3 && req.method === 'GET') {
      const w = office.wallets.get(me.address);
      send(res, 200, { address: me.address, role: me.role, expiresAt: me.expiresAt, tags: await tagsOf(me.address), badgesPublic: w.badgesPublic, tagInfo: TAGS });
      return true;
    }
    // Each holder chooses whether to share badges via the public endpoint, office analytics and owner export.
    // This setting changes the next response. It never writes to the chain.
    if (parts[2] === 'badges' && parts.length === 3 && req.method === 'PUT') {
      const body = await bodyOf(req, res);
      if (!body) return true;
      if (typeof body.show !== 'boolean') { send(res, 400, { error: 'show is true or false.' }); return true; }
      if (!office.sessions.get(me.token)) { send(res, 401, { error: 'Sign in with your wallet.' }); return true; }
      office.wallets.showBadges(me.address, body.show);
      send(res, 200, { badgesPublic: body.show });
      return true;
    }

    // The viewer desk needs just two totals. Keep this response independent of the full report,
    // which also includes published DAO wallets and opt-in badge addresses.
    const summary = parts.length === 4 && parts[3] === 'summary';
    if (parts[2] === 'analytics' && (parts.length === 3 || summary) && req.method === 'GET') {
      if (me.role !== 'owner' && me.role !== 'viewer') { send(res, 403, { error: 'Only the owner and the viewers he named see the analytics.' }); return true; }
      if (summary) {
        const { games, members } = await store.officeCounts();
        send(res, 200, { games, members: shown(members, minGroup) });
        return true;
      }
      const shownBadges = office.wallets.list().filter((w) => w.badgesPublic).map((w) => w.address);
      const report = await buildAnalytics({ store, office, chain, wallets, bookEditions, tagCounts, shownBadges, minGroup, now: now(), days: Number(url.searchParams.get('days')) || 30 });
      report.dao.badgesShown = report.dao.badgesShown.filter(showsBadges);
      send(res, 200, report);
      return true;
    }
    // The DAO's contracts as one block shows them. Public chain data, read-only: no key, nothing sent.
    if (parts[2] === 'contracts' && parts.length === 3 && req.method === 'GET') {
      if (me.role !== 'owner' && me.role !== 'viewer') { send(res, 403, { error: 'Only the owner and the viewers he named see the contracts.' }); return true; }
      if (!contracts) { send(res, 200, { configured: false }); return true; }
      try { send(res, 200, { configured: true, ...(await contracts.snapshot()) }); } catch { send(res, 502, { error: 'The chain could not be read. Try again in a minute.' }); }
      return true;
    }
    // The practice chain with test coins, as its node on this computer shows it. Read-only as well.
    if (parts[2] === 'practice' && parts.length === 3 && req.method === 'GET') {
      if (me.role !== 'owner' && me.role !== 'viewer') { send(res, 403, { error: 'Only the owner and the viewers he named see the practice chain.' }); return true; }
      if (!practice) { send(res, 200, { configured: false }); return true; }
      try { send(res, 200, { configured: true, answers: true, ...(await practice.snapshot()) }); } catch { send(res, 200, { configured: true, answers: false }); }
      return true;
    }
    if (me.role === 'viewer') { send(res, 403, { error: 'A viewer reads the analytics only.' }); return true; }

    // ---------- money and usage: owner and funders ----------
    if (me.role === 'member') { send(res, 403, { error: 'Only the owner and the DAO’s funders see this.' }); return true; }
    if (parts[2] === 'money' && parts.length === 3 && req.method === 'GET') {
      const month = url.searchParams.get('month') || now().toISOString().slice(0, 7);
      if (!MONTH.test(month)) { send(res, 400, { error: 'month is YYYY-MM.' }); return true; }
      send(res, 200, money(month));
      return true;
    }
    if (parts[2] === 'calls' && parts.length === 3 && req.method === 'GET') {
      const month = url.searchParams.get('month') || now().toISOString().slice(0, 7);
      if (!MONTH.test(month)) { send(res, 400, { error: 'month is YYYY-MM.' }); return true; }
      send(res, 200, { month, calls: office.usage.calls({ month, limit: Number(url.searchParams.get('limit')) || 200 }) });
      return true;
    }
    if (parts[2] === 'meta' && parts.length === 3 && req.method === 'GET') {
      send(res, 200, { tags: await tagCounts(), postcards: office.postcards.counts().map((c) => ({ status: c.status, reason: c.reason, count: Number(c.n) })) });
      return true;
    }

    // ---------- people and children: the owner only ----------
    if (me.role !== 'owner') { send(res, 403, { error: 'Only the owner sees this.' }); return true; }
    if (parts[2] === 'wallets' && parts.length === 3 && req.method === 'GET') {
      // Every wallet the office knows, and every DAO member, with all their tags.
      const known = new Map(office.wallets.list().map((w) => [w.address, w]));
      for (const p of await store.listProfiles()) if (!known.has(p.address)) known.set(p.address, office.wallets.get(p.address));
      for (const o of owners) if (!known.has(o)) known.set(o, office.wallets.get(o));
      const list = await Promise.all([...known.values()].map(async (w) => ({ ...w, allTags: await tagsOf(w.address) })));
      send(res, 200, { wallets: list, log: office.wallets.log(100) });
      return true;
    }
    if (parts[2] === 'wallets' && parts.length >= 5) {
      const w = wallet(parts[3]);
      if (!w) { send(res, 400, { error: 'Not a wallet address.' }); return true; }
      if (parts[4] === 'tags' && parts.length === 6 && (req.method === 'PUT' || req.method === 'DELETE')) {
        const tag = /** @type {Tag} */ (parts[5]);
        if (!TAG_NAMES.includes(tag) || TAGS[tag].given !== 'owner') { send(res, 400, { error: 'That tag is not given by hand.' }); return true; }
        const body = req.method === 'PUT' ? await bodyOf(req, res) : {};
        if (!body) return true;
        const note = typeof body.note === 'string' ? body.note.replace(/\p{C}/gu, ' ').trim().slice(0, 200) || null : null;
        if (req.method === 'PUT') office.wallets.grant(w.address, tag, me.address, note);
        else office.wallets.revoke(w.address, tag, me.address, note);
        send(res, 200, { ...office.wallets.get(w.address), allTags: await tagsOf(w.address) });
        return true;
      }
      if (parts[4] === 'link' && parts.length === 5 && req.method === 'PUT') {
        const body = await bodyOf(req, res);
        if (!body) return true;
        const linked = body.linked === null ? null : cosmosAccount(body.linked);
        if (w.kind !== 'eth' || (body.linked !== null && !linked)) { send(res, 400, { error: 'Link an 0x… wallet to a cosmos1… member, or to null.' }); return true; }
        office.wallets.link(w.address, linked);
        send(res, 200, { ...office.wallets.get(w.address), allTags: await tagsOf(w.address) });
        return true;
      }
    }
    if (parts[2] === 'postcards' && parts.length === 3 && req.method === 'GET') {
      send(res, 200, { open: postcardsOpen && !!guardian, postcards: office.postcards.list(), counts: office.postcards.counts().map((c) => ({ status: c.status, reason: c.reason, count: Number(c.n) })) });
      return true;
    }
    if (parts[2] === 'postcards' && parts.length >= 4 && POSTCARD_ID.test(parts[3])) {
      const p = office.postcards.get(parts[3]);
      if (!p || !p.file) { send(res, 404, { error: 'No such postcard, or it was erased.' }); return true; }
      if (parts.length === 5 && parts[4] === 'file' && req.method === 'GET') {
        res.writeHead(200, { 'content-type': p.kind === 'film' ? 'video/mp4' : 'image/jpeg', 'cache-control': 'no-store', 'content-length': String(p.bytes ?? '') });
        createReadStream(path.join(postcardDir, p.file)).on('error', () => res.destroy()).pipe(res);
        return true;
      }
      if (parts.length === 4 && req.method === 'POST') {
        const body = await bodyOf(req, res);
        if (!body) return true;
        if (body.action === 'seen') office.postcards.seen(p.id);
        else if (body.action === 'erase') {
          if (!await removeFile(p.file)) {
            send(res, 503, { error: 'The postcard could not be erased. Please retry.' });
            return true;
          }
          office.postcards.erased(p.id);
        }
        else { send(res, 400, { error: 'action is seen or erase.' }); return true; }
        send(res, 200, office.postcards.get(p.id));
        return true;
      }
    }
    // Reported worlds and nicknames: the owner sees each with its picture, and keeps or removes it (server/report-desk.js).
    if (reports && parts[2] === 'reports' && parts.length === 3 && req.method === 'GET') { send(res, 200, await reports.desk()); return true; }
    if (reports && parts[2] === 'reports' && parts.length === 3 && req.method === 'POST') {
      const body = await bodyOf(req, res);
      if (!body) return true;
      const decided = await reports.decide(body);
      if (decided) send(res, 200, decided);
      else send(res, 400, { error: 'A decision needs kind, target, decision (keep or remove) and at most 500 characters of reasons.' });
      return true;
    }
    // Reviews of the books: the owner reads the waiting ones, and shows, hides or erases each (server/book-reviews.js).
    if (parts[2] === 'reviews' && parts.length === 3 && req.method === 'GET') {
      send(res, 200, { counts: office.reviews.counts(), waiting: office.reviews.list('waiting'), shown: office.reviews.list('shown') });
      return true;
    }
    if (parts[2] === 'reviews' && parts.length === 4 && REVIEW_ID.test(parts[3]) && req.method === 'POST') {
      const r = office.reviews.get(parts[3]);
      if (!r) { send(res, 404, { error: 'No such review, or it was erased.' }); return true; }
      const body = await bodyOf(req, res);
      if (!body) return true;
      if (body.action === 'show') office.reviews.decide(r.id, 'shown');
      else if (body.action === 'hide') office.reviews.decide(r.id, 'waiting');
      else if (body.action === 'erase') office.reviews.erase(r.id);
      else { send(res, 400, { error: 'action is show, hide or erase.' }); return true; }
      send(res, 200, office.reviews.get(r.id) || { id: r.id, status: 'erased' });
      return true;
    }
    // The DAO book's NFTs waiting for the owner's chain, and marking one minted (the owner only).
    if (parts[2] === 'mints' && parts.length === 3) {
      if (me.role !== 'owner') { send(res, 403, { error: 'Only the owner sees the NFT list.' }); return true; }
      if (req.method === 'GET') { send(res, 200, { mints: office.mints.list(url.searchParams.get('status') || undefined) }); return true; }
      if (req.method === 'POST') {
        const body = await bodyOf(req, res);
        if (!body) return true;
        const tx = typeof body.tx === 'string' && /^[A-Za-z0-9]{8,128}$/.test(body.tx) ? body.tx : null;
        // By the NFT's token (every book NFT has one), or as before by the DAO book's edition and the address.
        if (typeof body.token === 'string') {
          const token = body.token.toLowerCase();
          if (!tx || !/^[0-9a-f]{32}$/.test(token) || !office.mints.byToken(token)) { send(res, 400, { error: 'the token and the mint transaction (tx) of a generated NFT.' }); return true; }
          // Once the contract exists, the chain must agree before the NFT's public page says "minted".
          const problem = mintCheck ? await mintCheck(token, tx) : null;
          if (problem) { send(res, 409, { error: problem }); return true; }
          office.mints.mintedToken(token, tx);
          send(res, 200, office.mints.byToken(token));
          return true;
        }
        const w = wallet(body.address);
        if (!w || !tx || !office.mints.minted(String(body.edition || ''), w.address, tx)) { send(res, 400, { error: 'edition, address and the mint transaction (tx) of an asked NFT.' }); return true; }
        send(res, 200, office.mints.get(String(body.edition), w.address));
        return true;
      }
    }
    // Everything the DAO may take over: the counts, and the badges of wallets whose holders chose to show them.
    if (parts[2] === 'export' && parts.length === 3 && req.method === 'GET') {
      const shown = office.wallets.list().filter((w) => w.badgesPublic);
      const tags = await tagCounts();
      const badges = await Promise.all(shown.map(async (w) => badgeMetadata(w.address, await tagsOf(w.address))));
      send(res, 200, { format: 'violent-night-meta/v1', exportedAt: now().toISOString(), tags, tagInfo: TAGS,
        badges: badges.filter(b => showsBadges(b.wallet)) });
      return true;
    }
    send(res, 404, { error: 'Not found.' });
    return true;
  }

  /** How many wallets carry each tag: every wallet the office knows, every DAO member and the owners. @returns {Promise<Record<string, number>>} */
  async function tagCounts() {
    const addresses = new Set([...office.wallets.list().map((w) => w.address), ...(await store.listProfiles()).map((p) => p.address), ...owners]);
    /** @type {Record<string, number>} */
    const counts = Object.fromEntries(TAG_NAMES.map((t) => [t, 0]));
    for (const a of addresses) for (const t of await tagsOf(a)) counts[t]++;
    return counts;
  }
  /** NFT metadata (the common name / description / attributes shape) for one wallet's badges. @param {string} address @param {Tag[]} tags */
  function badgeMetadata(address, tags) {
    return {
      name: `Badges of ${address.slice(0, 10)}…${address.slice(-4)}`,
      description: 'Badges of the Game of Life DAO. A badge is an honour, not money: it cannot be sold, pays nothing and adds nothing to a vote (the Charter, Parts I and XI).',
      external_url: 'https://gameoflife.digital/#dao',
      wallet: address,
      attributes: tags.map((t) => ({ trait_type: TAGS[t].label, value: TAGS[t].means })),
    };
  }

  /** Keep the file reference on failure so a later attempt can still remove it. @param {string} file */
  async function removeFile(file) {
    try { await unlink(path.join(postcardDir, file)); return true; }
    catch (error) { return error instanceof Error && 'code' in error && error.code === 'ENOENT'; }
  }

  // Once a minute, retry every due file independently.
  async function sweep() {
    for (const p of office.postcards.due()) {
      if (!p.file || await removeFile(p.file)) office.postcards.erased(p.id, 'expired');
    }
    for (const [k, c] of challenges) if (c.expires < now().getTime()) challenges.delete(k);
    office.mints.prune(new Date(now().getTime() - MINT_KEEP_DAYS * 86_400_000).toISOString());
  }
  return { handle, sweep, tagCounts };
}
