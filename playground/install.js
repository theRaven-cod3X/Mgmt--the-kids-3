// Pip on the home screen: each of Pip's places can be installed like an app, with an icon of its own and the whole
// screen. The one offer is a line in the Menu, for whoever looks there: never a pop-up, and never asked twice.
// Browsers that can install (Chrome, Edge, Samsung Internet) get a button; an iPhone or iPad gets the line that tells
// how. Nothing is kept or sent. One file, copied as it is into crossroads/ and playground/ (test/install.test.js).
// shell.js adds it as a script of its own, so a server whose list of files is older shows the menu without the offer.
/// <reference path="../public/types.d.ts" />
import { isMakers } from './navigation.js';

/** Which app a page belongs to; '' where there is none (the shops, the talk corners, the little books).
 * @param {string} host @param {string} path @param {string | undefined} page the page's data-page @returns {'' | 'mars' | 'passport' | 'garden' | 'workshop'} */
export function appFor(host, path, page) {
  if (isMakers(host, path)) return 'passport';
  if (page === 'garden' || page === 'workshop') return page;
  return ['io', 'map', 'family', 'roadmap'].includes(page || '') ? 'mars' : '';
}

export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

/** Names this page's app to the browser and puts the offer at the end of the menu.
 * @param {HTMLElement} menu @param {{ host?: string, path?: string }} [at] */
export function offerInstall(menu, { host = location.hostname, path = location.pathname } = {}) {
  const app = appFor(host, path, document.body.dataset.page);
  if (!app) return;
  const heading = document.createElement('h3'), box = document.createElement('div'), button = document.createElement('button'), how = document.createElement('p');
  box.className = 'vn-stops vn-install';
  box.hidden = true;
  heading.textContent = 'On your home screen';
  button.type = 'button';
  button.textContent = 'Put Pip on the home screen';
  how.textContent = 'Tap Share, then Add to Home Screen.';
  /** @type {BeforeInstallPromptEvent | null} */
  let waiting = null;
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // the browser's own banner would be a pop-up nobody asked for
    waiting = event;
    box.replaceChildren(heading, button);
    box.hidden = false;
  });
  addEventListener('appinstalled', () => { waiting = null; box.hidden = true; });
  button.addEventListener('click', async () => {
    const event = waiting;
    if (!event) return;
    waiting = null; // a browser lets one event ask once; it sends another when it may be asked again
    box.hidden = true;
    /** @type {HTMLElement | null | undefined} */ (menu.querySelector('a'))?.focus();
    event.prompt();
    await event.userChoice;
  });
  if (!installed() && isIos()) {
    box.replaceChildren(heading, how);
    box.hidden = false;
  }
  menu.append(box);
  for (const [rel, href] of [['manifest', `${app}.webmanifest`], ['apple-touch-icon', `app-${app}-192.png`]]) {
    const link = document.createElement('link');
    link.rel = rel;
    link.href = href;
    document.head.append(link);
  }
}

if (typeof document !== 'undefined') {
  const menu = document.querySelector('.vn-places');
  if (menu instanceof HTMLElement) offerInstall(menu);
}
