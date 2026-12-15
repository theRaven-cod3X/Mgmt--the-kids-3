// Pip's community page on malign.me, malign.tech and malign.shop: Pip, the guardian's gate (community.js) and his help card.
import { PIP } from './life-toy.js';
import { mountHelp } from './pip-help.js';
import './community.js';

/** @type {HTMLElement} */ (document.getElementById('pip')).innerHTML = PIP;
mountHelp({ audience: 'kids' });
