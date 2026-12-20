// Advisory pilot only. Never broadcast, sign on a player's behalf or award
// privileges. The eligible set can only shrink from the approved roster.
import { randomBytes } from 'node:crypto';
import { BALLOT_MS, ballotMessage } from '../public/ballot-words.js';
import { RULES, isAwake } from '../public/governance.js';
import { isAdult } from '../public/gate.js';
import { TAG } from '../public/handle.js';
import { isAccountAddress } from '../public/bech32.js';
import { validGameProof } from './dao.js';
import { exact, isChoice, iso, memberKey, receiptFor } from './ballot-audit.js';

/** @typedef {import('./types.js').Store} Store */
/** @typedef {import('./types.js').Account} Account */
/** @typedef {import('./ballot-journal.js').Journal} Journal */
/** @typedef {{session:string,member:string,address:string,choice:import('./ballot-audit.js').Choice,issuedAt:string,expiresAt:string}} Ticket */
/** @typedef {import('node:http').IncomingMessage} Request */

// The previous private progress display is capped and advisory. Read evidence
// as of opening independently. A missing, uncertain or incomplete set of seven
// days never qualifies. Only a verified game proves activity in this pilot.
/** @param {Store} store @param {Account} owner @param {string} address
 * @param {string} joinedAt @param {string} opening */
async function played(store, owner, address, joinedAt, opening) {
  if (!owner.userId || !TAG.test(owner.tag) || !iso(owner.createdAt) || owner.createdAt >= opening) return false;
  const days = new Set();
  let awake = false;
  /** @type {import('./types.js').GameCursor | undefined} */
  let cursor;
  for (let page = 0; page < 4; page++) {
    const rows = await store.gamesOf(owner.tag, 64, cursor);
    for (const g of rows) {
      if (g.tag !== owner.tag || g.userId !== owner.userId || g.wallet !== address || g.crypto !== true ||
          g.profileVersion !== 1 || g.createdAt < joinedAt || g.createdAt >= opening || g.createdAt < owner.createdAt ||
          (g.ageGroup !== null && !isAdult({ gate: 'ok', ageGroup: g.ageGroup })) || !validGameProof(g)) continue;
      days.add(g.createdAt.slice(0, 10));
      if (isAwake(Date.parse(g.createdAt), Date.parse(opening))) awake = true;
      if (awake && days.size >= RULES.maturityPlayDays) return true;
    }
    if (rows.length < 64) break;
    const { createdAt, id } = rows[rows.length - 1];
    if (createdAt < joinedAt) break;
    cursor = { createdAt, id };
  }
  return false;
}

/** @param {{store: Store, journal: Journal, now: () => Date, changing: Set<string>,
 * fromRequest: ReturnType<typeof import('./auth.js').createAccounts>['fromRequest']}} options */
export function createBallots({ store, journal, now, changing, fromRequest }) {
  const { proposal } = journal;
  /** @type {Map<string,Ticket>} */
  const pending = new Map();
  const refused = { status: 403, body: { error: 'Advisory ballot unavailable.' } };
  const conflict = { status: 409, body: { error: 'Check the current round and receipt.' } };
  const invalid = { status: 400, body: { error: 'Invalid ballot request.' } };
  const missing = { status: 404, body: { error: 'Not found.' } };
  const login = { status: 401, body: { error: 'Not signed in.' } };
  /** @param {unknown} body */
  const ok = body => ({ status: 200, body });

  /** @param {Request} req @param {string} action @param {Record<string,unknown>} input */
  async function request(req, action, input) {
    const { address, choice, nonce, publicKey, signature } = input;
    const write = action === 'challenge' || action === 'cast';
    const fields = ['address', 'adult'];
    if (write) fields.push('id', 'round', 'choice', 'disclosed');
    if (action === 'cast') fields.push('nonce', 'publicKey', 'signature');
    if (input.adult !== true || (write && input.disclosed !== true)) return refused;
    if (!exact(input, fields) || typeof address !== 'string' || !isAccountAddress(address) ||
        (write && !isChoice(choice))) return invalid;
    if (write && (input.id !== proposal.id || input.round !== proposal.round)) return conflict;
    const signed = await fromRequest(req);
    if (!signed) return login;
    const owner = signed.account;
    if (owner.wallet !== address || changing.has(owner.subHash)) return refused;
    const member = memberKey(proposal, owner.id);
    const joined = journal.entry(member, address);
    const profile = await store.getProfile(address);
    if (!profile?.publicKey || profile.address !== address || (joined && profile.joinedAt !== joined)) return refused;
    const phase = journal.phase();
    const proof = journal.proof(member, address);
    if (write && (phase !== 'open' || proof)) return conflict;

    let ticket;
    if (action === 'cast') {
      if (typeof nonce !== 'string' || !/^[0-9a-f]{32}$/.test(nonce)) return invalid;
      ticket = pending.get(nonce);
      if (!ticket || ticket.session !== signed.sessionHash || ticket.member !== member || ticket.address !== address) return refused;
      pending.delete(nonce);
      if (ticket.choice !== choice || ticket.expiresAt <= now().toISOString()) return refused;
    }
    const eligible = action !== 'proof' && phase === 'open' && !proof && !!joined &&
      await played(store, owner, address, joined, proposal.opensAt);
    // Recheck after the asynchronous game query, including leave and rejoin.
    const [active, latest] = await Promise.all([fromRequest(req), store.getProfile(address)]);
    if (!active || active.sessionHash !== signed.sessionHash) return login;
    if (changing.has(owner.subHash) || active.account.id !== owner.id || active.account.tag !== owner.tag ||
        active.account.userId !== owner.userId || active.account.wallet !== address ||
        latest?.address !== address || latest.joinedAt !== profile.joinedAt || latest.publicKey !== profile.publicKey) return refused;
    if (req.destroyed && !req.complete) return refused;
    if (phase !== journal.phase()) return conflict;
    const currentProof = journal.proof(member, address);
    if (action === 'proof') return currentProof ? ok(currentProof) : missing;
    if (action === 'status') return ok({ enabled: true, proposal, phase,
      eligible: eligible && !currentProof, receipt: currentProof?.receipt ?? null, totals: journal.results()?.totals ?? null });
    if (!eligible || !isChoice(choice)) return refused;
    if (currentProof) return conflict;
    const at = now();
    if (action === 'challenge') {
      if (pending.size >= 4096) return { status: 429, body: { error: 'Please try later.' } };
      const nonce = randomBytes(16).toString('hex'), issuedAt = at.toISOString();
      const expiresAt = new Date(Math.min(at.getTime() + BALLOT_MS, Date.parse(proposal.closesAt))).toISOString();
      pending.set(nonce, { member, address, session: signed.sessionHash, choice, issuedAt, expiresAt });
      return ok({ nonce, issuedAt, expiresAt, message: ballotMessage({ proposal, address, choice, nonce, issuedAt, expiresAt }) });
    }
    if (!ticket || typeof nonce !== 'string' || typeof signature !== 'string' || signature.length !== 88 ||
        typeof publicKey !== 'string' || publicKey !== profile.publicKey) return refused;
    const { issuedAt, expiresAt } = ticket, castAt = at.toISOString();
    if (castAt < issuedAt || castAt >= expiresAt) return refused;
    const message = ballotMessage({ proposal, address, choice, nonce, issuedAt, expiresAt });
    const receipt = receiptFor({ message, publicKey, signature });
    // record validates the signature, receipt, time and uniqueness together.
    return journal.record({ member, address, choice, nonce, issuedAt, expiresAt, castAt, publicKey, signature, receipt })
      ? ok({ receipt }) : refused;
  }

  return {
    request,
    sweep() {
      const time = now().toISOString();
      for (const [nonce, pendingVote] of pending) if (pendingVote.expiresAt <= time) pending.delete(nonce);
      journal.sweep();
    },
  };
}
