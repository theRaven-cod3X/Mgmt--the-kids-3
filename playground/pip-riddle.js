import { PIP } from './life-toy.js';

const pip = document.getElementById('book-pip');
if (pip) { pip.innerHTML = PIP; pip.hidden = false; }

const puzzle = document.getElementById('pip-riddle');
const sign = document.getElementById('riddle-sign');
const hint = document.getElementById('riddle-hint');
const book = document.getElementById('riddle-book');
const language = book?.querySelector('select');
const download = book?.querySelector('a');

if (puzzle && sign && hint && book && language && download) {
  // Use only the language editions already on the shelf. A choice never
  // opens a file. The child and a grown-up can do that together.
  /** @type {Map<string, HTMLAnchorElement>} */
  const editions = new Map();
  for (const link of document.querySelectorAll('.books .book:not(.pets)')) {
    const label = link.querySelector('span[lang]');
    if (!(link instanceof HTMLAnchorElement) || !(label instanceof HTMLElement)) continue;
    const option = new Option(label.textContent || label.lang, label.lang);
    option.lang = label.lang;
    option.dir = label.dir || 'ltr';
    language.add(option);
    editions.set(label.lang, link);
  }
  const chooseBook = () => {
    const link = editions.get(language.value);
    if (!link) return;
    const option = language.selectedOptions[0];
    language.dir = option.dir;
    download.href = link.href;
    download.dataset.tip = link.dataset.tip || '';
    download.setAttribute('aria-label', 'Download PDF · ' + option.text);
  };
  language.value = editions.has(document.documentElement.lang) ? document.documentElement.lang : 'en';
  language.addEventListener('change', chooseBook);

  const buttons = puzzle.querySelectorAll('button');
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const choice = button.textContent;
      const solved = choice === '<';
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
      puzzle.classList.toggle('solved', solved);
      sign.textContent = solved ? '<' : '?';
      hint.textContent = solved ? 'Yes! Six is less than seven. Pick your book below.' : choice === '='
        ? 'One page has an extra star. Try again!' : 'Open the wide end towards the bigger number.';
      if (solved) {
        chooseBook();
        book.hidden = false;
      }
    });
  }
  if (editions.has('en')) puzzle.hidden = false;
}
