// Pip's community page on malign.io: the season, the guardian's gate (community.js) and Pip's help card.
import { mountHelp } from './pip-help.js';
import { seasonLine } from './season.js';
import './community.js';

/** @type {HTMLElement} */ (document.getElementById('season')).textContent = seasonLine();
mountHelp({ audience: 'everyone' });
