// Keep private notes and private search terms out of published files.
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, sep } from 'node:path';

const publicGuides = new Set(['ai/README.md', 'ai/RULES.md', 'ai/SECURITY.md']);
const personalContext = /\b(?:wife|husband|dad|father|mother|spouse|birth(?:day|place| year)|CET|CEST|Central European|dictat\w*|facebook|instagram|twitter)\b|\bX\s+(?:handle|account)\b|(?:^|\s)@\w+|\b(?:Europe|America|Asia|Australia)\/[A-Za-z_]+/iu;
const cityNames = new Set(Intl.supportedValuesOf('timeZone').filter(t => t.startsWith('Europe/')).map(t => t.split('/').at(-1)?.toLowerCase()));

/** @param {string} file @param {string} text */
export function allowedGuide(file, text) {
  if (!file.toLowerCase().startsWith('ai/')) return true;
  if (!publicGuides.has(file) || personalContext.test(text)) return false;
  return !(text.match(/[\p{L}_]+/gu) || []).some(word => word.length >= 5 && cityNames.has(word.toLowerCase()));
}

/** Optional literal lines are kept off Git and never used as regular expressions.
 * @param {string | undefined} file @param {string} root */
export function privateTerms(file, root) {
  if (file === undefined) return [];
  const path = realpathSync(file);
  const info = statSync(path);
  if (!isAbsolute(file) || path.startsWith(realpathSync(root) + sep) || !info.isFile() ||
      (info.mode & 0o077) || info.size > 65536) throw new Error('Use a restricted external file.');
  const terms = readFileSync(path, 'utf8').split(/\r?\n/).map(x => x.trim().toLowerCase()).filter(Boolean);
  if (!terms.length) throw new Error('Empty private file.');
  return terms;
}
