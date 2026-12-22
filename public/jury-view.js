// The wallet, profile and sharing controls have no role in the exercise.
import { el } from './elements.js';
import { plain, t } from './speak.js';
import { handbookText } from './handbook.js';
import { RULES, juryThreshold } from './governance.js';
import { checkLinks } from './jury.js';
import { juryArt } from './jury-art.js';
import { picturePanel } from './jury-card.js';
import { APPEAL_WORDS as words } from './jury-appeal.js';

/** @typedef {import('./jury.js').Verdict} Verdict */
/** @typedef {ReturnType<import('./jury.js').juryGame>} Match */
/** @typedef {ReturnType<Match['read']>} Scene */
/** @typedef {import('./jury-appeal.js').AppealOutcome} Outcome */
/** @typedef {ReturnType<NonNullable<ReturnType<import('./jury-appeal.js').appealGame>>['read']>} Appeal */

const stories = () => [t('Pip sees a little house.'), t('Pip sees a beating heart.'), t('Pip sees a rocket flying home.')];
/** @param {Verdict} v */
const word = v => ({ true: t('True'), contested: t('Contested'), false: t('False') })[v];
const rule = () => t('At least {need} of {total} jurors must agree. Otherwise the verdict is contested.',
  { need: juryThreshold(), total: RULES.jurySize });
/** @param {Scene} scene */
const points = scene => t('Correct predictions: {n} of {total}.', { n: scene.score, total: scene.total });
/** @param {number} n @param {number} total */
const revision = (n, total) => t('Revision {n} of {total}', { n, total });
/** @param {string} label @param {string | number | HTMLElement} value @param {string} [cls] */
const metric = (label, value, cls = '') => el('div', { class: cls }, [
  el('dt', { text: label }), el('dd', {}, value instanceof HTMLElement ? value : String(value))]);

/** The grouped symbols repeat the three spoken counts, with no reliance on colour.
 * @param {Scene['count']} count */
function tally(count) {
  return voteMarks([
    { id: 'yes', n: count.true, mark: '✓', label: t('Yes') },
    { id: 'no', n: count.false, mark: '×', label: t('No') },
    { id: 'unsure', n: count.between, mark: '?', label: t('Not sure') },
  ]);
}

/** @param {{id: string, n: number, mark: string, label: string}[]} groups */
function voteMarks(groups) {
  return el('div', { class: 'jury-tally' }, [
    el('div', { class: 'jury-seats', 'aria-hidden': 'true' }, groups.flatMap(({ id, n, mark }) =>
      Array.from({ length: n }, () => el('span', { class: id, text: mark })))),
    el('dl', { id: 'jury-counts' }, groups.map(({ id, n, mark, label }) => el('div', { class: id }, [
      el('dt', {}, [el('span', { text: mark, 'aria-hidden': 'true' }), el('div', { text: label })]), el('dd', { text: n }),
    ]))),
  ]);
}

/** @param {Scene} scene @param {(choice: Verdict) => void} select */
function question(scene, select) {
  /** @type {Verdict[]} */
  const options = ['true', 'contested', 'false'];
  const choices = el('div', { class: 'jury-choices' }, options.map(choice =>
    el('label', {}, [el('input', { type: 'radio', name: 'world-verdict', value: choice,
      checked: scene.choice === choice, 'data-focus': 'jury-' + choice, 'data-tip': rule(),
      onchange: () => select(choice) }), el('span', { text: word(choice) })])));
  return el('fieldset', { class: 'jury-question', 'aria-describedby': 'jury-counts jury-rule' }, [
    el('legend', { text: t('What did the jury decide?') }), tally(scene.count),
    el('p', { class: 'jury-rule', id: 'jury-rule', text: rule() }), choices,
  ]);
}

/** @param {Scene} scene */
function feedback(scene) {
  const { choice, verdict } = scene.results[scene.round];
  return el('div', { class: 'jury-feedback' }, [
    el('dl', { class: 'jury-answer' }, [
      metric(t('Your answer'), choice ? word(choice) : ''),
      metric(t('Verdict'), word(verdict) + ' (+' + RULES.rank[verdict] + ')', 'jury-decision'),
    ]),
    el('p', { class: 'jury-score' }, [el('span', { text: choice === verdict ? '✓ ' : '↻ ', 'aria-hidden': 'true' }), points(scene)]),
    tally(scene.count), el('p', { class: 'jury-rule', text: rule() }),
  ]);
}

/** Each prediction lights one star at most. Only the score can light it.
 * @param {Scene} scene */
function progress(scene) {
  const star = '<svg viewBox="0 0 32 32"><path d="M16 3 20 12 30 13 22.5 20 24 30 16 25 8 30 9.5 20 2 13 12 12Z" stroke-linejoin="round" stroke-width="2"/></svg>';
  return el('span', { class: 'jury-stars', role: 'img', 'aria-label': points(scene) },
    Array.from({ length: scene.total }, (_, i) => {
      const answer = scene.results[i];
      return el('span', { class: answer ? answer.choice === answer.verdict ? 'lit' : 'miss' : '',
        'aria-hidden': 'true', html: star });
    }));
}

/** @param {Scene} scene */
function illustration(scene) {
  const { world, levels, round, complete, revealed, frames } = scene;
  return el('figure', { class: 'jury-card' }, [
    el('div', { class: 'jury-picture', html: juryArt(round, levels) }),
    el('figcaption', {}, [
      el('strong', { text: complete ? t('World NFT preview') : stories()[round] }),
      el('span', { text: scene.example ? t('Pip’s example') + ' · ' + revision(round + 1, frames.length) : t('Your mosaic') }),
    ]),
    revealed ? el('dl', { class: 'jury-rank' }, [
      metric(t('Generations'), world.generations), metric(t('Story points'), world.stories), metric(t('World rank'), world.rank),
    ]) : null,
  ]);
}

/** Render the links made at the start of this game. Recompute them only
 * when asked. A missing digest implementation never prevents playing.
 * @param {Match} match @param {Scene} scene */
function history(match, scene) {
  const note = el('p', { role: 'status' });
  const list = el('ol', {});
  const check = el('button', { type: 'button', class: 'btn jury-check', text: t('Check the links'),
    disabled: true, 'data-tip': t(handbookText('world.verify')) });
  const panel = el('details', { class: 'jury-history' }, [
    el('summary', { text: t('Revision history'), 'data-tip': t(handbookText('world.verify')) }),
    scene.frames.length > 1 ? el('p', { text: t('A new revision keeps the previous fingerprint.') }) : null,
    list, el('p', { text: t('Check the fingerprints on this device. Nothing is sent.') }), check, note,
  ]);
  const failed = () => { if (panel.isConnected) note.textContent = t('The history could not be verified.'); };
  match.history().then(board => {
    if (!board) return failed();
    if (!panel.isConnected) return;
    board.revisions.forEach(({ generations, proof }, i) => {
      list.append(el('li', {}, [
        el('b', { text: revision(i + 1, board.revisions.length) }),
        el('span', { text: t('Generations') + ' · ' + generations }),
        el('code', { dir: 'ltr', text: proof }),
      ]));
    });
    let busy = false;
    check.removeAttribute('disabled');
    check.addEventListener('click', async () => {
      if (busy || !panel.isConnected) return;
      busy = true;
      note.textContent = '';
      try {
        const ok = await checkLinks(scene.frames, board);
        if (!ok) failed();
        else if (panel.isConnected) note.textContent = t('The fingerprints match.');
      } catch { failed(); } finally { busy = false; }
    });
  }).catch(failed);
  return panel;
}

/** @param {Match} match @param {Scene} scene @param {() => void} restart @param {() => void} [openAppeal] */
function finish(match, scene, restart, openAppeal) {
  return el('div', { class: 'jury-end' }, [
    el('h2', { text: points(scene) }),
    el('ol', { class: 'jury-results' }, scene.results.map(({ choice, verdict }, i) => el('li', {}, [
      el('strong', { text: stories()[i] }),
      el('span', { text: t('Your answer') + ' · ' + (choice ? word(choice) : '') }),
      el('b', { text: t('Verdict') + ' · ' + word(verdict) + '  (+' + RULES.rank[verdict] + ')' }),
    ]))),
    el('p', { class: 'jury-rule', text: t('Rank belongs to the world. It gives no money or extra votes.') }),
    history(match, scene),
    picturePanel(scene, stories()),
    openAppeal ? el('div', { class: 'appeal-invite' }, [
      el('button', { type: 'button', class: 'btn jury-appeal', text: plain(words.title), onclick: openAppeal,
        'data-tip': plain(handbookText('world.appeal')) }),
      el('p', { class: 'small', text: plain(handbookText('world.appeal')) }),
    ]) : null,
    el('button', { type: 'button', class: 'btn jury-replay', text: t('Replay'), onclick: restart,
      'data-tip': t(handbookText('world.jury')) }),
  ]);
}

/** @param {Match} match @param {Scene} scene @param {(choice: Verdict) => void} select @param {() => void} restart
 * @param {() => void} [openAppeal] */
export function juryView(match, scene, select, restart, openAppeal) {
  const { round, total, revealed, complete } = scene;
  const title = t('Pip’s world jury');
  const step = complete ? points(scene) : t('Step {n} of {m}', { n: round + 1, m: total });
  const result = revealed && !complete ? t('Verdict') + ' · ' + word(scene.results[round].verdict) : '';
  return el('section', { class: 'jury' + (revealed ? ' revealed' : ''), 'aria-labelledby': 'jury-title' }, [
    el('header', {}, [
      el('h1', { id: 'jury-title', tabindex: '-1', 'data-first': true,
        'aria-label': [title, step, result].filter(Boolean).join('. ') }, [
        el('span', { class: 'jury-name', text: title }),
        el('span', { class: 'jury-step', text: complete ? t('World NFT preview') : step }),
      ]),
      progress(scene),
    ]),
    el('p', { class: 'jury-private', text: t('Practice only. No vote is cast, nothing is minted and no funds move.') }),
    el('div', { class: 'jury-grid' }, [
      illustration(scene),
      complete ? finish(match, scene, restart, openAppeal) : revealed ? feedback(scene) : question(scene, select),
    ]),
  ]);
}

/** @param {Appeal} state @param {(v: Outcome) => void} select */
function appealBallot(state, select) {
  const { votes, quorum, eligible, choice, outcome, score, total } = state;
  const minimum = plain(words.minimum, { n: quorum, total: eligible });
  const marks = voteMarks([
    { id: 'yes', n: votes.yes, mark: '✓', label: plain(words.yes) },
    { id: 'no', n: votes.no, mark: '×', label: plain(words.no) },
    { id: 'unsure', n: votes.abstain, mark: '–', label: plain(words.abstain) },
  ]);
  if (outcome && choice) {
    const changed = outcome === 'passes';
    const verdict = plain(changed ? 'True' : 'Contested');
    const rank = changed ? state.before + ' → ' + state.after : String(state.after);
    return el('div', { class: 'jury-feedback' }, [
      el('dl', { class: 'jury-answer' }, [
        metric(plain('Your answer'), plain(words[choice])),
        metric(plain(words.question), plain(words[outcome]), 'jury-decision'),
      ]),
      el('p', { class: 'jury-score' }, [
        el('span', { 'aria-hidden': 'true', text: choice === outcome ? '✓ ' : '↻ ' }),
        plain('Correct predictions: {n} of {total}.', { n: score, total }),
      ]),
      el('div', { class: 'appeal-effect' }, [
        el('strong', { text: plain(words.day, { n: state.resultDay }) + ' · ' + verdict }),
        el('span', {}, [plain('World rank'), ' ', el('bdi', { dir: 'ltr', text: rank })]),
        el('p', { text: plain(words.history) }),
      ]),
      marks,
      el('p', { class: 'jury-rule', text: outcome === 'tie' ? plain(words.majority) : minimum }),
    ]);
  }
  /** @type {Outcome[]} */
  const options = ['passes', 'tie', 'turnout'];
  return el('fieldset', { class: 'jury-question', 'aria-describedby': 'jury-counts appeal-rule' }, [
    el('legend', { text: plain(words.question) }), marks,
    el('p', { id: 'appeal-rule', class: 'jury-rule', text: minimum + ' ' + plain(words.majority) }),
    el('div', { class: 'jury-choices' }, options.map(v =>
      el('label', {}, [el('input', { type: 'radio', name: 'appeal', value: v, checked: choice === v,
        'data-focus': 'appeal-' + v, 'data-tip': plain(handbookText('world.outcome')),
        onchange: () => select(v) }), el('span', { text: plain(words[v]) })]))),
  ]);
}

/** Three alternatives for the story the jury left contested. The original
 * card, score, artwork and recorded verdict remain available on return.
 * @param {Scene} scene @param {Appeal} state @param {(v: Outcome) => void} select */
export function appealView(scene, state, select) {
  const { round, total, story, outcome } = state;
  const title = plain(words.title), step = plain('Step {n} of {m}', { n: round + 1, m: total });
  const levels = scene.frames[Math.min(story, scene.frames.length - 1)].levels;
  /** @param {number} n */
  const day = n => plain(words.day, { n });
  return el('section', { class: 'jury appeal' + (outcome ? ' revealed' : ''), 'aria-labelledby': 'jury-title' }, [
    el('header', {}, [
      el('h1', { id: 'jury-title', tabindex: '-1', 'data-first': true,
        'aria-label': [title, step, outcome && plain(words[outcome])].filter(Boolean).join('. ') }, [
        el('span', { text: title }), el('span', { class: 'jury-step', text: step }),
      ]),
    ]),
    el('p', { class: 'jury-private', text: plain('Practice only. No vote is cast, nothing is minted and no funds move.') }),
    el('div', { class: 'jury-grid' }, [
      el('figure', { class: 'jury-card' }, [
        el('div', { class: 'jury-picture', html: juryArt(story, levels) }),
        el('figcaption', {}, [
          el('strong', { text: stories()[story] }),
          el('span', { text: plain(words.motion) }),
        ]),
        el('dl', { class: 'appeal-clock' }, [
          metric(plain(words.signatures), el('bdi', { dir: 'ltr', text: state.signatures + ' / ' + state.members })),
          metric(plain(words.opens), day(state.opens)),
          metric(plain(words.closes), day(state.closes)),
          !outcome || outcome === 'passes' ? metric(plain(words.effective), day(state.effective)) : null,
        ]),
      ]),
      appealBallot(state, select),
    ]),
  ]);
}
