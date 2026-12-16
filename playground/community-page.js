// Pip's community page on malign.me, malign.tech and malign.shop: Pip, the season, the guardian's gate (community.js)
// and his help card.
import { PIP } from './life-toy.js';
import { mountHelp } from './pip-help.js';
import { seasonLine } from './season.js';
import './community.js';

/** @type {HTMLElement} */ (document.getElementById('pip')).innerHTML = PIP;
/** @type {HTMLElement} */ (document.getElementById('season')).textContent = seasonLine();
const teen = /(^|\.)malign\.tech$/.test(location.hostname);
if (teen) for (const link of document.links) if (link.hostname === 'shop.malign.me') link.hostname = 'shop.malign.tech';
mountHelp({ audience: teen ? 'teens' : 'kids' });
