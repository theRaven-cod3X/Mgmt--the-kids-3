// Pip's community page on malign.me, malign.tech and malign.shop: Pip, the season
// and his help card.
import { PIP } from './life-toy.js';
import { mountHelp } from './pip-help.js';
import { seasonLine } from './season.js';


/** @type {HTMLElement} */ (document.getElementById('pip')).innerHTML = PIP;
/** @type {HTMLElement} */ (document.getElementById('season')).textContent = seasonLine();
const teen = /(^|\.)malign\.tech$/.test(location.hostname);
const shop = document.querySelector('nav.map a[href="https://shop.malign.me"]');
if (shop instanceof HTMLAnchorElement) {
  if (teen) shop.hostname = 'shop.malign.tech';
  else if (!/(^|\.)malign\.me$/.test(location.hostname)) shop.href = '/';
}
mountHelp({ audience: teen ? 'teens' : 'kids' });
