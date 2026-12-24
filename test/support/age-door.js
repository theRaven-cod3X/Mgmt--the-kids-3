// The birth-year question in front of the adults' pages (public/age-door.js). A page that is plain and script-free apart
// from it is checked without it: exactly this one script and this one section are taken out, and only once.
const HEAD = '<link rel="stylesheet" href="age-door.css">\n<noscript><link rel="stylesheet" href="age-door-open.css"></noscript>\n<script type="module" src="age-door.js"></script>\n';

// The screens of a long page (public/page-views.js) are an extra too: without them the page is read from top to bottom.
const VIEWS = '<link rel="stylesheet" href="page-views.css">\n<script type="module" src="page-views.js"></script>\n';

/** @param {string} html @returns {string} the page behind the question */
export const behindDoor = (html) => html.replace(HEAD, '').replace(VIEWS, '').replace(/<section class="age-door" id="age-door"[\s\S]*?<\/section>\n/, '');
