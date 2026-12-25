// Keep private notes and private search terms out of published files.
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, sep } from 'node:path';

// These are published, reviewed guides. New notes require an explicit review.
const publicGuides = new Set([
  'ARCHITECTURE.md',
  'CONVERSATION.md',
  'FIRST-PROMPT.md',
  'FUTURE.md',
  'HANDOVER-2026-12-19-RENAME-AND-PRIVACY.md',
  'HANDOVER.md',
  'LOVABLE-CHANGES.md',
  'LOVABLE-INSTRUCTIONS.md',
  'NEXT-PROMPT.md',
  'OWNER.md',
  'README.md',
  'REVIEW.md',
  'RULES.md',
  'SECURITY.md',
  'UI-UX-BRIEF.md',
  'agents/README.md',
  'agents/claude-backend-review.md',
  'agents/claude-dao-audit.md',
  'agents/claude-full-review.md',
  'agents/claude-review.md',
  'agents/claude.md',
  'agents/codex-ui-review.md',
  'agents/codex.md',
]);
const personalContext = /\b(?:wife|husband|girlfriend|spouse|his dad|CET|CEST|Central European|dictat\w*|same name on X)\b|\bX\s+(?:handle|account)\b|(?:^|\s)@(?!import\b)\w+|\b(?:Europe|America|Asia|Australia)\/[A-Za-z_]+/iu;

/** @param {string} file */
export const privatePath = file => /^(?:private\/)|(?:^|\/)\.publication-denylist$|\.bundle(?:\.|$)|\.mirror\//i.test(file);

const cityNames = new Set(Intl.supportedValuesOf('timeZone').filter(t => t.startsWith('Europe/')).map(t => t.split('/').at(-1)?.toLowerCase()));

/** @param {string} file @param {string} text */
export function allowedGuide(file, text) {
  if (!file.toLowerCase().startsWith('ai/')) return true;
  if (!publicGuides.has(file.slice(3)) || personalContext.test(text)) return false;
  return !(text.match(/[\p{L}_]+/gu) || []).some(word => word.length >= 5 && cityNames.has(word.toLowerCase()));
}

/** Optional literal lines are kept off Git and never used as regular expressions.
 * @param {string | undefined} file @param {string} root */
export function privateTerms(file, root) {
  if (file === undefined) return [];
  const path = realpathSync(file);
  const info = statSync(path);
  if (!isAbsolute(file) || path.startsWith(realpathSync(root) + sep) ||
      (process.getuid && info.uid !== process.getuid()) || !info.isFile() ||
      (info.mode & 0o777) !== 0o600 || info.size > 65536) throw new Error('Use a restricted external file.');
  const terms = readFileSync(path, 'utf8').split(/\r?\n/).map(x => x.trim().toLowerCase()).filter(Boolean);
  if (!terms.length) throw new Error('Empty private file.');
  return terms;
}
