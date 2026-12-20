import { COMMUNITY_OPEN } from './config.js';
import { ARTICLES } from './project-articles.js';
import { setupViews } from './views.js';

// Keep every article and its original source readable even if this module is unavailable.
/** @param {HTMLElement} page @param {boolean} [open] */
export function addArticleLinks(page, open = COMMUNITY_OPEN) {
  for (const { key, title, source, intro, wiki } of ARTICLES) {
    const links = page.querySelector('#' + key + ' .sources');
    if (!links) continue;
    const description = document.createElement('p');
    description.textContent = intro;
    links.before(description);

    /** @param {string} label @param {string} href */
    function link(label, href) {
      const anchor = document.createElement('a');
      anchor.textContent = label;
      anchor.href = href;
      anchor.rel = 'noreferrer';
      anchor.setAttribute('aria-label', label + ', ' + title);
      return anchor;
    }
    if (open) links.prepend(link('Read on the wiki', wiki));
    links.append(link('Edit on GitHub', source.replace('/blob/', '/edit/')));
  }
  const status = page.querySelector('#wiki-status');
  if (status) status.textContent = open
    ? 'Open a wiki article to edit it if you have permission.'
    : 'The wiki is closed. You can still suggest changes on GitHub.';
}

if (typeof document !== 'undefined') {
  addArticleLinks(document.body);
  setupViews();
}
