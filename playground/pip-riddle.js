import { PIP } from './life-toy.js';

const pip = document.getElementById('book-pip');
if (pip) { pip.innerHTML = PIP; pip.hidden = false; }

const picker = document.getElementById('book-picker');
const language = picker?.querySelector('select');
const download = picker?.querySelector('a[download]');
const book = document.getElementById('riddle-book');
const reward = book?.querySelector('a[download]');
// The big cover above the picker shows the chosen language's own first page.
const cover = document.getElementById('book-cover');

if (picker && language && download instanceof HTMLAnchorElement) {
  // Both buttons point at the same ordinary shelf link. Choosing a language
  // never opens a file, and the original list needs neither JavaScript nor a puzzle.
  /** @type {Map<string, HTMLAnchorElement>} */
  const editions = new Map();
  const options = [];
  for (const link of document.querySelectorAll('.books .book:not(.pets, .edition)')) {
    const label = link.querySelector('span[lang]');
    if (!(link instanceof HTMLAnchorElement) || !(label instanceof HTMLElement)) continue;
    const option = new Option(label.textContent || label.lang, label.lang);
    option.lang = label.lang;
    option.dir = label.dir || 'ltr';
    options.push(option);
    editions.set(label.lang, link);
  }
  options.sort((a, b) => a.text.localeCompare(b.text, 'en'));
  for (const option of options) language.add(option);
  const chooseBook = () => {
    const link = editions.get(language.value);
    if (!link) return;
    const option = language.selectedOptions[0];
    language.dir = option.dir;
    language.lang = option.lang;
    for (const target of [download, reward]) {
      if (!(target instanceof HTMLAnchorElement)) continue;
      target.href = link.href;
      target.dataset.tip = link.dataset.tip || '';
      target.setAttribute('aria-label', 'Get PDF · ' + option.text);
    }
    if (reward) reward.textContent = 'Get PDF · ' + option.text;
    if (cover) cover.className = 'cover cover-' + option.value.toUpperCase();
  };
  language.value = editions.has(document.documentElement.lang) ? document.documentElement.lang : 'en';
  language.addEventListener('change', chooseBook);
  chooseBook();
  if (editions.has('en')) picker.hidden = false;
}

const puzzle = document.getElementById('pip-riddle');
const sign = document.getElementById('riddle-sign');
const hint = document.getElementById('riddle-hint');
if (puzzle && sign && hint && book && picker && !picker.hidden && reward) {
  const buttons = puzzle.querySelectorAll('button');
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const choice = button.textContent;
      const solved = choice === '<';
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
      puzzle.classList.toggle('solved', solved);
      sign.textContent = solved ? '<' : '?';
      hint.textContent = solved ? 'Yes! Six is less than seven. Here’s your book.' : choice === '='
        ? 'One page has an extra star. Try again!' : 'Open the wide end towards the bigger number.';
      if (solved) book.hidden = false;
    });
  }
  puzzle.hidden = false;
}
