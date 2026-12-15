// Pip's community page on malign.me, malign.tech and malign.shop: Pip, the season, the guardian's gate (community.js)
// and his help card.
import { PIP } from './life-toy.js';
import { mountHelp } from './pip-help.js';
import { seasonLine } from './season.js';
import './community.js';

/** @type {HTMLElement} */ (document.getElementById('pip')).innerHTML = PIP;
/** @type {HTMLElement} */ (document.getElementById('season')).textContent = seasonLine();
mountHelp({ audience: 'kids' });
