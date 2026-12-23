// The birth-year question in front of the adults' pages (public/age-door.js). A page that is plain and script-free apart
// from it is checked without it: exactly this one script and this one section are taken out, and only once.
const HEAD = '<link rel="stylesheet" href="age-door.css">\n<noscript><link rel="stylesheet" href="age-door-open.css"></noscript>\n<script type="module" src="age-door.js"></script>\n';

/** @param {string} html @returns {string} the page behind the question */
export const behindDoor = (html) => html.replace(HEAD, '').replace(/<section class="age-door" id="age-door"[\s\S]*?<\/section>\n/, '');
