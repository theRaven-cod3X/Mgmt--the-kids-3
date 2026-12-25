// The juries on the wallet's page: cases, the lot, a juror's answer, and the three forms that begin something.
import { $, el, nice, page, press, replace, sends } from './keplr.js';
import { form, openSealed, remembers, sealed } from './forms.js';

/** What "true", "false" and "contested" mean for each kind of case. */
const WORDS = {
  fact: { true: 'It is true', false: 'It is false', contested: 'In between' },
  review: { true: 'It breaks one', false: 'It breaks none', contested: 'In between' },
  double: { true: 'One person', false: 'Several people', contested: 'In between' },
  panel: { true: 'We recommend it', false: 'We advise against it', contested: 'In between' },
  grant: { true: 'The work is done', false: 'It is not done', contested: 'In between' },
  honour: { true: 'It happened', false: 'It did not', contested: 'In between' },
  mosaic: { true: 'It keeps the rules', false: 'It breaks them', contested: 'In between' },
  urgent: { true: 'It cannot wait', false: 'It can wait', contested: 'In between' },
};
const words = (x) => WORDS[Object.keys(x.matter)[0]] || { true: 'Yes', false: 'No', contested: 'In between' };

let juries = null; // what "look" said about them

function open(id, fill) {
  const form = $(id).querySelector('form');
  form.reset();
  form.querySelector('.wrong').hidden = true;
  fill(form.elements);
  $(id).showModal();
}

/** Where a case stands: the stage it is in and what comes next. */
function road(x, now, until) {
  switch (x.state) {
    case 'lot': return x.round_at > now() ? { at: 0, says: 'The number that draws the jury comes in ' + until(x.round_at) + '. Nobody knows it before.' }
      : { at: 0, says: 'The number is out. Anyone can draw the jury with it.' };
    case 'open': return { at: 1, says: (x.redrawn ? 'Too few of the first jury answered, so a second one was drawn. ' : '') + (x.seal_until
      ? 'The jurors seal their answers for ' + until(x.seal_until) + ' more, so nobody knows what the others said. ' + (x.sealed || 0) + ' of ' + x.seats + ' are in, and ' + x.needed + ' must agree.'
      : 'The jury answers for ' + until(x.closes) + ' more. ' + x.needed + ' of ' + x.seats + ' must agree.') };
    case 'opening': return { at: 2, says: 'The jurors open their answers within ' + until(x.closes) + '. One that stays closed does not count. ' + x.needed + ' of ' + x.seats + ' must agree.' };
    case 'ready': return x.seats ? { at: 3, says: 'Every answer is open or the time is over. Anyone can close the case.' }
      : { at: 0, says: 'Nobody drew the jury in time. Anyone can close the case.' };
    case 'lapsed': return { over: true, says: 'It ended without a verdict, because no jury was drawn or two of them stayed silent.' };
    case 'decided': return { over: true, says: x.verdict === 'contested' ? 'The jury did not agree.' : 'The jury says: ' + words(x)[x.verdict].toLowerCase() + '.' };
    default: return { at: -1, says: 'The chain calls its state “' + x.state + '”.' };
  }
}

function caseCard(x, seen, now, until) {
  const { at, over, says } = road(x, now, until);
  const card = el('li', { className: 'block proposal' },
    el('p', { className: 'quiet small', textContent: 'Case ' + x.id }),
    el('h3', { textContent: x.question }),
    ...x.about.map((line) => el('p', { className: 'does', textContent: line })));
  if (!over) card.append(el('ol', { className: 'stages' }, ...(x.matter.panel ? ['Lot', 'Panel', 'Advice'] : ['Lot', 'Sealed answers', 'Answers open', 'Verdict']).map((name, i) => {
    const li = el('li', { textContent: name, className: i < at ? 'done' : i === at ? 'now' : '' });
    if (i === at) li.setAttribute('aria-current', 'step');
    return li;
  })));
  card.append(el('p', { textContent: says }));
  const answers = [['true', 'yes'], ['false', 'no'], ['between', 'abstain']];
  if (answers.some(([k]) => x[k])) card.append(el('div', { className: 'count' }, ...answers.flatMap(([k, look]) => {
    const bar = el('i', { className: look });
    bar.style.setProperty('--w', (100 * x[k]) / x.seats + '%');
    return [el('span', { textContent: words(x)[k === 'between' ? 'contested' : k] }), bar, el('b', { textContent: x[k] })];
  })));
  for (const note of x.advice || []) card.append(el('p', { className: 'does', textContent: note }));
  if (!page.me) return { card, over };
  const mine = { vote: 'case', id: x.id, stage: x.redrawn ? 2 : 1 };
  const acts = el('div', { className: 'acts' });
  const button = (text, intent, done, className = '') => acts.append(el('button', { textContent: text, className, onclick: press(intent, done) }));
  if (x.mine) card.append(el('p', { className: 'quiet', textContent: 'You answered “' + words(x)[x.mine === 'between' ? 'contested' : x.mine].toLowerCase() + '”. An answer is final.' }));
  if (x.state === 'lot' && x.round_at <= now()) button('Draw the jury', { do: 'draw', id: x.id }, 'The jury is drawn', 'go');
  if (x.state === 'open' && x.juror && !x.mine && x.matter.panel) {
    acts.append(el('button', { textContent: 'Give your advice', className: 'go', onclick: () => form({ title: 'Your advice', words: x.question,
      fields: [{ name: 'choice', label: 'What do you advise the Assembly?', kind: 'pick', options: [['true', 'For it'], ['false', 'Against it'], ['between', 'In between']] },
        { name: 'text', label: 'Why?', small: 'Everyone can read it before the second vote. You can leave it empty', kind: 'long', most: 500, free: true }],
      write: (f) => [{ do: 'answer', id: x.id, ...f }, 'Your advice is in'] }) }));
  } else if (x.state === 'open' && x.juror && !x.mine) {
    card.append(el('p', { textContent: 'The lot drew you for this jury.' }), el('p', { className: 'quiet small', textContent: x.handed ? 'Your sealed answer is in. Another one takes its place.'
      : 'Your answer goes in sealed. Come back with this browser and open it once the time to seal is over. Then everyone can see it.' }));
    for (const choice of ['true', 'false', 'between']) {
      acts.append(el('button', { textContent: words(x)[choice === 'between' ? 'contested' : choice], onclick: (e) => press(...sealed(mine, choice))(e) }));
    }
  }
  if (x.state === 'opening' && x.handed) {
    card.append(el('p', { className: 'quiet', textContent: remembers(mine) ? 'Your sealed answer is in. This browser knows what is in it.' : 'Your answer was sealed somewhere else, and only that browser or program can open it.' }));
    acts.append(el('button', { textContent: 'Open my answer', className: 'go', onclick: openSealed(mine) }));
  }
  if (x.state === 'ready') button('Close the case', { do: 'close_case', id: x.id }, 'The case is closed', 'go');
  if (x.state === 'decided' && x.matter.fact && (seen.votes || seen.founder)) {
    acts.append(el('button', { textContent: 'Appeal to the Assembly', onclick: () => open('appeal', (f) => {
      f.case.value = x.id;
      $('appeal-words').textContent = x.matter.fact.kind + ': ' + x.matter.fact.value + '. The jury’s verdict stays in the record, and the Assembly’s goes on top.';
    }) }));
  }
  if (acts.childElementCount) card.append(acts);
  return { card, over };
}

/** The button on new code before its vote: a jury may say that it cannot wait for two votes. */
export function urgentButton(p, seen) {
  const code = p.actions.length > 0 && p.actions.every((a) => CODE.some((k) => k in a));
  if (!seen.juries || !seen.votes || p.state !== 'deliberation' || p.kind !== 'charter' || !code || p.urgent || seen.juries.cases.some((x) => x.matter.urgent?.proposal === p.id)) return null;
  return el('button', { textContent: 'Ask a jury to hurry it', onclick: () => form({ title: 'Can this not wait?', words: 'If a jury agrees, one vote of seven days decides on “' + p.title + '”, still by two thirds.',
    fields: [{ name: 'reason', label: 'What would happen meanwhile?', small: 'Everyone can read this on the chain. Leave out what would help an attacker', kind: 'long', most: 500 }],
    write: (f) => [{ do: 'open_case', matter: { urgent: { proposal: p.id, reason: f.reason } } }, 'The case is open'] }) });
}
const CODE = ['approve_code', 'migrate', 'upgrade'];

/** What jury duty pays, what waits for this wallet, and whether the purse can pay it. Older juries know no pay. */
function showPay() {
  const dukt = (text) => nice(text) + ' DUKT';
  $('jury-pay').hidden = !juries.pay;
  if (!juries.pay) return;
  const none = juries.pay === '0 DUKT';
  $('jury-pay-words').textContent = none ? 'Jury duty is not paid until the members vote an amount.'
    : 'A juror who answers is paid ' + dukt(juries.pay) + ' for a case, whatever the answer. The juries’ purse holds ' + dukt(juries.purse) + '.'
      + (juries.short ? ' That is less than the jurors are owed. The members fill it by vote.' : '');
  const mine = $('jury-pay-mine');
  mine.hidden = !page.me || !juries.owed;
  if (mine.hidden) return;
  mine.querySelector('span').textContent = dukt(juries.owed) + ' wait for you as a juror.';
  const take = mine.querySelector('button');
  take.disabled = juries.purse === '0 DUKT';
  take.onclick = press({ do: 'claim_pay' }, 'Your pay is on its way');
}

/** Shows the cases. An older chain has no juries, and then none of this is there. */
export function showJuries(seen, now, until) {
  juries = seen.juries;
  $('juries').hidden = !juries;
  if (!juries) return;
  $('juries-words').textContent = 'Up to ' + juries.seats + ' members, drawn by lot, answer one question. The lot comes from a public number that nobody knows beforehand.';
  showPay();
  $('bring').hidden = !page.me;
  $('bring').querySelector('button').disabled = !seen.votes;
  $('bring-not').hidden = seen.votes;
  const cards = juries.cases.map((x) => caseCard(x, seen, now, until));
  const running = cards.filter((c) => !c.over).map((c) => c.card);
  const past = cards.filter((c) => c.over).map((c) => c.card);
  replace($('cases'), running.length ? running : [el('li', { className: 'block quiet', textContent: 'There is no open case.' })]);
  replace($('past-cases'), past);
  $('past-cases-box').hidden = !past.length;
}

/** The button on a proposal, while a jury may still stop it: before the vote, or in the wait after it. */
export function reviewButton(p, seen, now) {
  const waits = p.state === 'deliberation' || (p.state === 'queued' && p.wait && !p.wait.done && p.wait.ready_at > now()) || (p.state === 'passed' && p.actions.length > 0);
  if (!seen.juries || !seen.votes || !waits || p.kind === 'recall') return null;
  return el('button', { textContent: 'Ask a jury to stop it', onclick: () => open('review', (f) => {
    f.proposal.value = p.id;
    $('review-title').textContent = 'Stop proposal ' + p.id + '?';
  }) });
}

const bring = $('bring-case').querySelector('form');
function showFields() {
  const about = bring.elements.about.value;
  for (const label of bring.querySelectorAll('[data-for]')) {
    label.hidden = label.dataset.for !== about;
    label.querySelector('input, select, textarea').required = !label.hidden;
  }
}
bring.addEventListener('change', showFields);
$('bring').querySelector('button').onclick = () => open('bring-case', (f) => {
  f.kind.replaceChildren(...juries.kinds.map((k) => el('option', { value: k, textContent: k })));
  showFields();
});

sends(bring, (f) => [{ do: 'open_case', matter: f.about === 'fact' ? { fact: { world: f.world, kind: f.kind, value: f.value } }
  : { double: { keep: f.keep, extra: f.extra.split(/[\s,]+/).filter(Boolean) } } }, 'The case is open']);
sends($('review').querySelector('form'), (f) => [{ do: 'open_case', matter: { review: { proposal: Number(f.proposal), reason: f.reason } } }, 'The case is open']);
sends($('appeal').querySelector('form'), (f) => {
  const { fact } = juries.cases.find((x) => x.id === Number(f.case)).matter;
  return [{ do: 'propose', proposal: { kind: 'ordinary', title: f.title, summary: f.summary, action: 'set_verdict', fact, verdict: f.verdict } }, 'Proposed'];
});
