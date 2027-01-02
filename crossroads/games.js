// Pip's games (malign.tech/games/): one page that names every game of his and leads to it. The links work without this
// script. With it the five small games open in the workshop for teenagers; the garden keeps the gentler rounds (shell.js
// does the same in the menu, and says on the body which age is chosen).
const links = /** @type {NodeListOf<HTMLAnchorElement>} */ (document.querySelectorAll('a[data-teens]'));
const usual = new Map([...links].map((link) => [link, link.href]));
function choose() {
  for (const [link, href] of usual) link.href = document.body.dataset.edition === 'teens' && link.dataset.teens || href;
}
addEventListener('hashchange', choose);
addEventListener('pageshow', choose);
choose();
