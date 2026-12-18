// The garden and workshop stay offline. No age endpoint, date of birth or
// parental contact record. Adult-origin checks are independent of this guard.
import { isAdult } from '../public/gate.js';

/** @typedef {Record<string, unknown>} Body */
const adultMethods = new Set(['password', 'google', 'firebase', 'metamask']);

// Always use the method from the verifier. Shared Firebase providers stay
// within Firebase. A login never merges an existing player's other accounts.
/** @param {string} method @param {string} [previous] */
export function accountMethodAllowed(method, previous) {
  return adultMethods.has(method) && (previous === undefined || method === previous);
}

/**
 * A negative declaration vetoes the request. No assertion here grants access.
 * Legacy clients run their age check locally and do not send a band unless
 * sharing an answer. Do not start collecting ages to accommodate the guard.
 * @param {Body} body
 */
export function refusedDeclaration(body) {
  const values = [body];
  if (Object.hasOwn(body, 'answers')) {
    if (!body.answers || typeof body.answers !== 'object' || Array.isArray(body.answers)) return 'invalid';
    values.push(/** @type {Body} */ (body.answers));
  }
  for (const v of values) {
    if (v.under16 === true || v.gate === 'kids' || v.ageGroup === 'under-13' || v.ageGroup === '13-15' ||
        (typeof v.age === 'number' && v.age >= 0 && v.age < 16)) return 'ask-parent';
  }
  for (const v of values) {
    if ((Object.hasOwn(v, 'adult') && v.adult !== true) || (Object.hasOwn(v, 'gate') && v.gate !== 'ok') ||
        (Object.hasOwn(v, 'ageGroup') && (typeof v.ageGroup !== 'string' || !isAdult({ gate: 'ok', ageGroup: v.ageGroup })))) return 'adult-only';
    // Consent flags, precise ages and contact details are never credentials.
    if (['age', 'under16', 'birthYear', 'dateOfBirth', 'parentEmail', 'parentalConsent', 'parentConsent', 'guardianConsent']
      .some(key => Object.hasOwn(v, key))) return 'invalid';
  }
  return null;
}
