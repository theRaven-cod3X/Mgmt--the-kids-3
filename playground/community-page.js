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
// Each site's own mailbox, for grown-ups. Plain text, never a link: a child's tap must not open a mail program.
const mail = teen ? 'info@malign.tech' : /(^|\.)malign\.shop$/.test(location.hostname) ? 'info@malign.shop' : 'info@malign.me';
const line = /** @type {HTMLElement} */ (document.getElementById('grown-mail'));
/** @type {HTMLElement} */ (line.querySelector('.mail')).textContent = mail;
line.hidden = false;
mountHelp({ audience: teen ? 'teens' : 'kids' });
