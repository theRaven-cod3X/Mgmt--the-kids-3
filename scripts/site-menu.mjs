// Render public destinations at authoring time. No account, query or invitation
// is needed to show the same six stops in a new tab or with scripting disabled.
const paths = {
  games: 'M6 6h12l2 3 2 9-3 1-4-4H9l-4 4-3-1 2-9z M6 11h4m-2-2v4m7-3h.1m2 2h.1',
  dao: 'M3 9l9-6 9 6H3zm3 3v6m6-6v6m6-6v6M3 21h18',
  wallet: 'M4 7l13-4v4M5 7h15v13H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2m15 5h-5a2.5 2.5 0 0 0 0 5h5',
  forum: 'M4 4h16v13H9l-5 4zm4 5h8m-8 4h5',
  wiki: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  raven: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 8l-2.5 5.5L8 16l2.5-5.5z',
};

/** @param {'forum'|'wiki'|'raven'|'dao'|'guides'|'office'|'community'} page @param {boolean} [large] */
export function siteMenu(page, large = false) {
  const away = page === 'raven';
  const base = away ? 'https://gameoflife.digital/' : '';
  const query = large ? '?slow=1' : '';
  const reading = large ? '?slow=1#seniors' : '';
  const section = { forum: 'community', wiki: 'guide', guides: 'guide', office: 'wallets', dao: 'dao', community: 'community', raven: '' }[page];
  const raven = large ? 'https://crypto.gameoflife.digital/' : 'https://raven.gameoflife.digital/';
  /** @type {Array<[keyof typeof paths, string, string]>} */
  const links = [
    ['games', 'Games', base + 'index.html' + query + '#games'],
    ['dao', 'DAO', page === 'dao' ? '#overview' : base + 'dao.html' + query],
    ['wallet', 'Wallet', page === 'dao' ? '#wallet' : base + 'dao.html' + query + '#wallet'],
    ['forum', 'Forum', base + 'forum.html' + reading],
    ['wiki', 'Wiki', base + 'wiki.html' + reading],
    ['raven', 'Raven', away ? './' : raven + '#' + section],
  ];
  const entries = links.map(([key, text, href]) => {
    const current = page === key ? ' aria-current="' + (away ? 'location' : 'page') + '"' : '';
    const rel = href.startsWith('https://') ? ' rel="noreferrer"' : '';
    return `<a href="${href}"${current}${rel}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[key]}"/></svg><span>${text}</span></a>`;
  });
  return `<nav class="pip-sites tw:grid tw:grid-cols-3 tw:sm:grid-cols-6 tw:gap-1" aria-label="Pip’s places">${entries.join('')}</nav>`;
}
