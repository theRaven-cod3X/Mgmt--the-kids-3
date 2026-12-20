// Editable community articles. Only the two public repositories listed here are sources.
// No git checkout, access token, account, network or build step is needed on the server.
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ARTICLES } from '../public/project-articles.js';
import { readmeText } from './readme-wikitext.mjs';

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
// The-forum/main d8bfa9bdc50b2134e2ae3f445dea0912870f9b7f, README.md
const forumSha = '0efd9557950a60564c7b3d8a1fcb41088791a5b1a48a024aae2c38328285901a';
export const PROJECT_TITLE = 'Project';

/** @param {typeof ARTICLES[number]} article */
function sourceFor(article) {
  const forum = article.repo === 'The-forum';
  if (!(forum ? article.path === 'README.md' && article.key === 'community'
    : article.repo === 'Mgmt--the-kids-3' && /^(?:[a-z-]+\/)*README(?:-AI)?\.md$/.test(article.path))) {
    throw new Error('Review the public README list.');
  }
  const file = path.join(root, forum ? 'scripts/wiki-sources/forum.txt' : article.path);
  if (!file.startsWith(root + path.sep) || realpathSync(file) !== file) throw new Error('Expected a local README.');
  const markdown = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  if (forum && createHash('sha256').update(markdown).digest('hex') !== forumSha) {
    throw new Error('Review the public forum README snapshot before seeding.');
  }
  return readmeText(markdown, article.source);
}

/** @returns {import('./charter-to-wiki.mjs').WikiPage[]} */
export function projectPages() {
  const note = "''Signed-in adults can improve this article. Use fictional examples and leave out anything personal. Edits and public aliases stay in the page history.''";
  const index = [note, '', 'Explore the project by topic. Each article starts from a reviewed public README. Wiki edits stay here. To change the original, follow its GitHub link and propose a change there. A wiki edit cannot amend the [[Charter]].',
    '', '[[Main Page]] · [[Players]] · [[Forum rooms]] · [[Charter]]'];
  for (const group of new Set(ARTICLES.map(a => a.group))) {
    index.push('', `== ${group} ==`);
    for (const a of ARTICLES.filter(a => a.group === group)) {
      index.push(`* [[Project/${a.title}|${a.title}]] — ${a.intro}`);
    }
  }
  return [{ title: PROJECT_TITLE, text: index.join('\n') }, ...ARTICLES.map(a => ({
    title: 'Project/' + a.title,
    text: [
      '[[Project|All project articles]] · [[Players]] · [[Forum rooms]] · [[Charter]]', '',
      note, '', a.intro, '',
      `[${a.source} View current README] · [${a.source.replace('/blob/', '/edit/')} Propose an edit on GitHub]`,
      '', "''This is a community copy. Changes here leave the GitHub file unchanged.''", '',
      sourceFor(a), '', '[[Category:Project articles]]',
    ].join('\n'),
  }))];
}
