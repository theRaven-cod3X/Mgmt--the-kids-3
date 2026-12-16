// The entrance uses ordinary links, including when scripts are off.
import { PIP } from './life-toy.js';
import { seasonLine } from './season.js';
import { mountHelp } from './pip-help.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
$('pip').innerHTML = PIP;
$('season').textContent = seasonLine();
mountHelp({ audience: 'kids' });
