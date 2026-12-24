// The unlocked adult game and the shareable 18+ page render the same support room.
import { CREDITS, FUNDING, REPO_URL, SITE_URL } from './config.js';
import { el } from './elements.js';
import { baseLanguage, dateLanguage, plain } from './speak.js';
import { pipTopic } from './pip-chat.js';
import { freeQuestions } from './ask-pip.js';
import { SUPPORT_WORDS as words } from './support-words.js';
import { COST_KEYS } from './support-costs.js';
import { poolStatus } from './support-data.js';
import { copyPublic, giftOptions } from './support-gifts.js';

/** @typedef {NonNullable<Awaited<ReturnType<typeof poolStatus>>>} Pool */

const art = () => el('img', { class: 'cup-pip', src: 'coffee.svg', width: 408, height: 298, alt: '' });

/** Never copy a session, previous page, fragment or private URL into a shared link. */
export const supportLink = () => SITE_URL + '/support.html';

/** @param {string} unit @param {number} amount */
const money = (unit, amount) => new Intl.NumberFormat(baseLanguage(), {
  style: 'currency', currency: unit, currencyDisplay: 'code', minimumFractionDigits: 0,
  maximumFractionDigits: unit === 'USD' ? 9 : 2,
}).format(amount);

/** @param {number | null} quarter */
function hearts(quarter) {
  return el('span', { class: 'pool-hearts', 'aria-hidden': 'true' },
    Array.from({ length: 4 }, (_, n) => el('span', { class: n < (quarter ?? 0) ? 'full' : '', text: '♥' })));
}

/** @param {Pool} data */
function capacity(data) {
  const { month, state, quarter } = data;
  const stamp = new Intl.DateTimeFormat(dateLanguage(), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(month + '-01'));
  const range = quarter ? `${25 * (quarter - 1)}–${25 * quarter}%` : '0%';
  const notice = state === 'day' ? words.day : state === 'month' ? words.month :
    state === 'offline' ? 'Live chat is unavailable. Try a prepared question.' : '';
  return [
    el('div', { class: 'pool-status', 'data-state': state }, [
      el('time', { datetime: month, text: stamp }),
      quarter !== null && hearts(quarter),
      quarter !== null && el('strong', { text: plain(words.left, { range: '⁨' + range + '⁩' }) }),
      notice && el('span', { text: plain(notice) }),
    ]),
    el('dl', { class: 'pool-limits' }, [[words.voice, data.voiceUsd], [words.total, data.maxTotalUsd]].map(([label, amount]) =>
      el('div', {}, [el('dt', { text: label === words.voice ? plain(words.voice) : plain(words.total) }),
        el('dd', {}, el('bdi', { text: money('USD', Number(amount)) }))]))),
    el('p', { class: 'cup-small', text: plain(words.terms) }),
    el('p', { class: 'cup-small', text: plain(words.rates) }),
  ];
}

/** @param {Pool | null} data */
function breakdown(data) {
  const date = data?.date && new Intl.DateTimeFormat(dateLanguage(), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(data.date));
  const pending = plain(words.pending);
  /** @type {Record<string, string>} */
  const labels = { hostingerKvm: 'Hostinger KVM · EU', forumMail: plain(words.mail), vpsBackups: plain(words.backup) };
  const given = data?.gifts;
  const counted = given?.month && given.eurCents !== null
    ? plain(words.counted, {
      month: new Intl.DateTimeFormat(dateLanguage(), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(given.month + '-01')),
      amount: '⁨' + money('EUR', given.eurCents / 100) + '⁩',
    }) : plain(words.uncounted);
  return [
    el('p', { class: 'cup-gifts-counted' }, el('strong', { text: counted })),
    ...(date ? [el('p', { class: 'cup-small', text: plain(words.checked, { date }) })] : []),
    el('dl', { class: 'cup-ledger' }, COST_KEYS.map(key => {
      const n = data?.monthly[key];
      return el('div', {}, [
        el('dt', {}, el('bdi', { text: labels[key] || key })),
        el('dd', {}, el('bdi', { text: n == null ? pending : money('EUR', n / 100) })),
      ]);
    })),
  ];
}

/** @param {boolean} standalone */
function beans(standalone) {
  /** @param {string} icon @param {string} title @param {string} hint @param {string} href */
  const bean = (icon, title, hint, href) => el(href ? 'a' : 'button', { class: 'cup-bean', href: href || null,
    type: !href ? 'button' : null, rel: href ? 'noreferrer' : null, target: href.startsWith('https:') ? '_blank' : null }, [
    el('span', { class: 'bean-art', text: icon, 'aria-hidden': 'true' }),
    el('span', {}, [el('strong', { text: title }), el('small', { text: hint })]),
    el('span', { class: 'cup-arrow', 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path transform="rotate(${href.startsWith('https:') ? -45 : 0} 12 12)" d="M4 12h16m-7-7 7 7-7 7"/></svg>` }),
  ]);
  const love = bean('💌', plain('Love'), plain('Send the game to someone you love.'), standalone ? '' : '#invite');
  const feedback = el('span', { class: 'cup-copy-note', role: 'status' });
  if (standalone) {
    love.title = plain('Share the game');
    love.addEventListener('click', async e => {
      e.preventDefault();
      const url = SITE_URL + '/';
      try {
        if (navigator.share) await navigator.share({ title: 'PIP the Bot LLM', url });
        else { await navigator.clipboard.writeText(url); feedback.textContent = plain('Link copied.'); }
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) feedback.textContent = url;
      }
    });
    love.children[1].append(feedback);
  }
  return el('section', { class: 'cup-beans', 'aria-label': plain('A coffee bean') }, [
    bean('💡', plain('Ideas'), plain('Tell us one idea for the game.'), REPO_URL + '/issues/new'),
    bean('🎲', plain('Kindness'), plain('Play a game with someone today.'), standalone ? './#home' : '#games'),
    love,
  ]);
}

/** @param {AbortSignal} signal @param {boolean} [standalone] */
export function supportRoom(signal, standalone = false) {
  const gauge = el('div', { class: 'pool-figures', role: 'status', 'aria-atomic': 'true' });
  const action = el('span', { text: plain(words.refresh) });
  const reload = el('button', { type: 'button', class: 'pool-refresh' }, [
    el('span', { 'aria-hidden': 'true', text: '↻' }), action,
  ]);
  const costs = el('div', { class: 'cup-costs' }, breakdown(null));
  const refresh = async () => {
    if (signal.aborted || gauge.getAttribute('aria-busy') === 'true') return;
    gauge.setAttribute('aria-busy', 'true');
    reload.setAttribute('aria-disabled', 'true');
    action.textContent = plain('Checking…');
    const data = await poolStatus(signal).catch(() => null);
    if (signal.aborted) return;
    if (data) gauge.replaceChildren(...capacity(data));
    else gauge.replaceChildren(el('p', { text: plain('The check could not run right now. Try again later.') }));
    reload.removeAttribute('aria-disabled');
    action.textContent = data ? plain(words.refresh) : plain('Try again');
    gauge.setAttribute('aria-busy', 'false');
    costs.replaceChildren(...breakdown(data));
  };

  // Refresh only by choice. No polling, gift requests or re-opening the reader.
  reload.addEventListener('click', () => void refresh());
  const pool = el('section', { class: 'cup-pool' }, [
    el('div', { class: 'cup-pool-head' }, [el('h2', { text: plain(words.pool) }), reload]),
    el('p', { text: plain(pipTopic('pool')?.answer || '') }), gauge,
    standalone && el('p', { class: 'cup-small', text: plain('Sign in to ask Pip a new question. Prepared questions are always free.') }),
    freeQuestions().shelf,
  ]);
  const gifts = el('section', { class: 'cup-gifts' }, [
    el('h2', { text: plain(words.optional) }),
    el('p', { text: plain('Of everything given, {trees}% plants trees and {founder}% goes to the founder.', FUNDING) }),
    el('p', { text: plain(words.shared) }),
    el('p', { class: 'cup-terms', text: plain(words.choice) }),
    giftOptions(signal),
  ]);
  const ledger = el('details', { class: 'cup-cost-card', open: true }, [
    el('summary', {}, el('h2', { text: plain(words.costs) })), costs,
  ]);
  const link = 'support.html?lang=' + encodeURIComponent(baseLanguage()) +
    (document.documentElement.classList.contains('slow') ? '&slow=1' : '');
  const section = el('div', { class: 'cup-room' }, [
    el('header', { class: 'cup-cover' }, [
      el('div', { class: 'cup-heading' }, [
        el('span', { class: 'cup-eyebrow', text: 'PIP the Bot LLM · 18+' }),
        el('h1', { text: plain(words.coffee), tabindex: -1 }),
        el('p', { text: plain(words.beans) }),
      ]),
      art(),
    ]),
    beans(standalone),
    el('div', { class: 'cup-panels' }, [pool, gifts]),
    ledger,
    el('footer', { class: 'cup-foot' }, [
      el('bdi', { text: CREDITS.signature }),
      standalone ? el('a', { href: './', text: plain('The game') }) :
        el('a', { href: link, text: plain(words.online) }),
      copyPublic(plain('Copy link'), supportLink()),
    ]),
  ]);
  void refresh();
  return section;
}
