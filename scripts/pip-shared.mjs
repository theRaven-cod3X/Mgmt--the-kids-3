// Operator command: read the questions grown-ups shared with Pip, and say yes or no to each.
//   node scripts/pip-shared.mjs               list what waits
//   node scripts/pip-shared.mjs --approve 12  approve it and print its line for scripts/pip-kids.json
//   node scripts/pip-shared.mjs --erase 12    erase its words for good
// An approved question reaches children only through a reviewed pull request: add the printed line at the end of
// "items", run node scripts/pip-kids.mjs and pip-kids-words.mjs, and after the release node scripts/pip-faq.mjs --apply (deploy/PIP.md).
// Erase it here once it is in, or if it never will be. Nothing here can reach Firebase or OpenAI.
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createSharedQuestions } from '../server/shared-questions.js';
import { KIDS } from './pip-kids.mjs';

/** The line for scripts/pip-kids.json. It leads on to the first question of its category, so no earlier record changes.
 * @param {import('../server/shared-questions.js').WaitingQuestion} q */
export function kidsLine({ question, answer, category, sub, tags }) {
  const slug = question.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').slice(0, 6).join('-') || 'shared';
  const next = category === 'safe' ? 'kids-safe-trust' : KIDS.items.find(item => item.category === category)?.id;
  return JSON.stringify({ id: `kids-${category}-shared-${slug}`, category, sub, tags, question, answer, also: [], next });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [action, number] = process.argv.slice(2);
  const dbPath = process.env.OFFICE_DB_PATH || path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'data', 'office.db');
  if ((action && (!['--approve', '--erase'].includes(action) || !/^[1-9]\d*$/.test(number || ''))) || process.argv.length > 4) {
    console.error('Use no arguments to list, --approve <number> or --erase <number>.');
    process.exitCode = 1;
  } else if (!existsSync(dbPath)) {
    console.error('No office database here. Set OFFICE_DB_PATH.');
    process.exitCode = 1;
  } else {
    const shared = createSharedQuestions({ dbPath });
    try {
      const id = Number(number), chosen = shared.list().find(q => q.id === id);
      if (!action) {
        for (const q of shared.list()) console.log(`${q.id}  ${q.status}  ${q.day}  ${q.language}  ${q.category}/${q.sub}  ${q.tags.join(' ')}\n    ${q.question}\n    ${q.answer}`);
        console.log(`${shared.list().length} shared questions.`);
      } else if (!chosen) {
        console.error('No such question.');
        process.exitCode = 1;
      } else if (action === '--erase') {
        shared.erase(id);
        console.log('Erased.');
      } else {
        shared.approve(id);
        if (chosen.language !== 'en') console.log('Translate the question and the answer into English first.');
        console.log(kidsLine(chosen));
      }
    } finally { shared.close(); }
  }
}
