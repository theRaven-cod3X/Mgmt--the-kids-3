import test from 'node:test';
import assert from 'node:assert/strict';
import { readmeText } from '../scripts/readme-wikitext.mjs';
import { ARTICLES } from '../public/project-articles.js';

const game = 'https://github.com/theRaven-cod3X/Mgmt--the-kids-3/blob/main/';
const source = game + 'tools/library/README.md';

test('README headings sit below the page title and the useful structure survives', () => {
  const page = readmeText([
    '# A library', '## Start here', '', '- **Choose** a book', '  and read it.', '- Find *Pip*',
    '', '1. Read', '2. Share a question', '', '> A thought', '',
    '| Work | Years |', '| :--- | ---: |', '| A \\| B | `1 | 2` |', '| One | Two |',
  ].join('\r\n'), source);
  assert.equal(page, [
    '== A library ==', '=== Start here ===', '', '* <strong>Choose</strong> a book and read it.',
    '* Find <em>Pip</em>', '', '# Read', '# Share a question', '', '<blockquote>A thought</blockquote>', '',
    '{| class="wikitable"', '! Work !! Years', '|-', '| A &#124; B || <code>1 &#124; 2</code>',
    '|-', '| One || Two', '|}',
  ].join('\n'));
});

test('README destinations resolve from the selected file and retain useful anchors', () => {
  const links = readmeText('[intro](#intro) [docs](../../docs/README.md#books) [local](files.md) [guide](https://example.org/read)', source);
  assert.equal(links, `[${source}#intro intro] [${game}docs/README.md#books docs] [${game}tools/library/files.md local] [https://example.org/read guide]`);
  const tree = game.replace('/blob/', '/tree/');
  assert.equal(readmeText('[folders](../../ai/#notes) [here](.) [file](LICENSE)', source),
    `[${tree}ai/#notes folders] [${tree}tools/library/ here] [${game}tools/library/LICENSE file]`);
  const forum = ARTICLES.find(article => article.key === 'community').source;
  assert.equal(readmeText('[vote](PROPOSALS.md)', forum), `[${forum.replace('README.md', 'PROPOSALS.md')} vote]`);
  for (const article of ARTICLES) assert.equal(readmeText('A chapter', article.source), 'A chapter');
  assert.throws(() => readmeText('Body', source + '?other'), /Unknown project README/);
});

test('README content is text, never a wiki instruction or an embedded file', () => {
  const page = readmeText([
    '#REDIRECT [[Elsewhere]]', '__NOTOC__ {{header}} ~~~~', '<strong>HTML</strong>', "''two quotes'' & words",
    '![A sketch](https://media.example.org/image.png)', '<img src="https://media.example.org/image.svg" alt="Pip">',
    '[one](../../../other) [two](//example.org/file) [three](http://example.org/file) [four](file:/tmp)',
    'https://media.example.org/plain.png', 'A `[guide](book.md)` example',
  ].join('\n'), source);
  assert.doesNotMatch(page, /#REDIRECT|\[\[|\{\{|__|~~~|<strong>|<img|https?:\/\/|file:\/|''/);
  assert.match(page, /A sketch\n<em>Pip<\/em>/);
  assert.match(page, /one two three four/);
  assert.match(page, /<code>&#91;guide&#93;\(book\.md\)<\/code>/);
});

test('fenced examples preserve whitespace and cannot end the generated pre block', () => {
  const page = readmeText('  ```text\n  a < b & c\n\n\n</pre> {{notice}}\n  ```\n\nBack to Pip.', source);
  assert.equal(page, '<pre>  a &lt; b &amp; c\n\n\n&lt;/pre&gt; &#123;&#123;notice&#125;&#125;</pre>\n\nBack to Pip.');
});

test('illustrated tables retain captions and line breaks without image loads or HTML attributes', () => {
  const page = readmeText('| Board | Rule |\n| - | - |\n| <img src="a.png" alt="Blinker"> | One<br>Two |\n\n~~~~', source);
  assert.equal(page, '{| class="wikitable"\n! Board !! Rule\n|-\n| <em>Blinker</em> || One<br />Two\n|}\n\n&#126;&#126;&#126;&#126;');
});

test('contacts are omitted and publication review errors carry no source data', () => {
  const contact = ['example', 'example.invalid'].join('@');
  const page = readmeText(`Send to ${contact}. [Email](mailto:${contact}) or \`${contact}\``, source);
  assert.match(page, /contact omitted/);
  assert.doesNotMatch(page, /example|@|mailto:/);
  for (const sample of ['PASSWORD=', 'Authorization: Bearer ', '?access_token=']) {
    assert.throws(() => readmeText(sample + 'withheld-example', source),
      { message: 'README needs a publication review.' });
  }
});
