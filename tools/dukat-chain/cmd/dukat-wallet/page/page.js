// The wallet's page: coins, stake and the Assembly.
import { $, ask, begin, block, el, nice, number, page, press, replace, sends } from './keplr.js';
import { reviewButton, showJuries, urgentButton } from './jury.js';
import { NAMELESS, form, opened, openSealed, remembers, sealed } from './forms.js';

let seen = null; // the last answer to "look"
let ahead = 0; // how far the chain's clock is from this computer's, in seconds

// ---------- the forms ----------

let taking = false; // the stake form also takes stake back

function open(id) {
  const dialog = $(id);
  const form = dialog.querySelector('form');
  form.reset();
  form.querySelector('.wrong').hidden = true;
  if (id === 'propose') {
    for (const label of form.querySelectorAll('[data-senate]')) label.hidden = !seen.senate;
    form.elements.seat.replaceChildren(...(seen.senate?.seats || []).map((s) => el('option', { value: s.seat, textContent: s.seat + ': ' + s.name + (s.holder ? ', ' + s.holder.name : '') })));
    showFields(form);
  }
  dialog.showModal();
}

function openStake(back, validator) {
  taking = back;
  $('stake-title').textContent = back ? 'Take stake back' : 'Stake';
  $('stake-words').textContent = back ? 'It is free after 21 days, and earns nothing until then.'
    : 'A validator signs the blocks with your stake behind it, and you share its pay. You can take the stake back; it is free after 21 days. If the validator signs two different blocks, you lose 5%.';
  const from = seen.validators.filter((v) => (back ? v.mine : !v.jailed));
  const select = $('stake').querySelector('select');
  select.replaceChildren(...from.map((v) => el('option', { value: v.operator, textContent: v.name + (back ? ' · ' + v.mine : ' · keeps ' + v.commission + '% of the pay') })));
  open('stake');
  if (validator) select.value = validator;
}

for (const button of document.querySelectorAll('[data-open]')) button.onclick = () => (button.dataset.open === 'stake' ? openStake(false) : open(button.dataset.open));

const RECALLS = ['recall_senator', 'recall_validator', 'censure'];

function showFields(form) {
  const action = form.elements.action.value;
  for (const label of form.querySelectorAll('[data-for]')) {
    label.hidden = !label.dataset.for.split(' ').includes(action);
    label.querySelector('input, select, textarea').required = !label.hidden;
  }
  const recall = RECALLS.includes(action);
  form.querySelector('[data-says]').hidden = !recall;
  form.querySelector('[data-kind]').hidden = recall;
}
$('propose').querySelector('form').addEventListener('change', (e) => showFields(e.currentTarget));

const intents = {
  send: (f) => [{ do: 'send', to: f.to, amount: f.amount }, 'Sent'],
  stake: (f) => [{ do: taking ? 'unstake' : 'stake', validator: f.validator, amount: f.amount }, taking ? 'Taken back' : 'Staked'],
  propose: (f) => [{ do: 'propose', proposal: { kind: RECALLS.includes(f.action) ? 'recall' : f.kind, title: f.title, summary: f.summary, action: f.action, who: f.who, amount: f.amount, ...{
    recall_senator: { seat: Number(f.seat) },
    programme: { seat: Number(f.seat), grants: [{ to: f.who, amount: f.amount, purpose: f.purpose }] },
    give_honour: { text: f.translation },
    ratify_pause: { days: Number(f.days) },
    exactly: { text: f.exact },
  }[f.action] } }, 'Proposed'],
};
for (const id of Object.keys(intents)) sends($(id).querySelector('form'), intents[id]);

// ---------- what the chain shows ----------

const now = () => Date.now() / 1000 + ahead;

function until(then) {
  const s = Math.max(0, Math.round(then - now()));
  if (s < 90) return s + ' seconds';
  if (s < 5400) return Math.round(s / 60) + ' minutes';
  if (s < 172800) return Math.round(s / 3600) + ' hours';
  return Math.round(s / 86400) + ' days';
}

/** From when any member may hand a passed proposal over in the Founder's place: 14 of the Charter's days after the count. */
const anyMemberFrom = (p) => p.rounds.at(-1).closes + 14 * seen.daySeconds;

/** The road of a proposal: each stage, where it is now, and what the next thing is. */
function road(p) {
  const twice = p.rounds.length > 1;
  const acts = p.actions.length > 0;
  const stages = p.secret ? ['Talk', 'Sealed vote', 'Ballots open', ...(acts ? ['Wait', 'Done'] : ['Decided'])] : ['Talk', twice ? 'First vote' : 'Vote', ...(twice ? ['Pause', 'Second vote'] : []), ...(acts ? ['Wait', 'Done'] : ['Decided'])];
  const last = stages.length - 1;
  const round = p.rounds[(p.round || 1) - 1];
  switch (p.state) {
    case 'initiative': return { stages, at: -1, says: p.endorsements + ' of ' + p.endorsements_needed + ' members support it. Then the talk begins.' };
    case 'deliberation': return { stages, at: 0, says: 'The vote opens in ' + until(p.rounds[0].opens) + '.' };
    case 'voting': return { stages, at: p.round === 2 ? 3 : 1, says: 'The vote is open for ' + until(round.closes) + ' more.' };
    case 'opening': return { stages, at: 2, says: 'The vote is closed. Everyone opens their own ballot within ' + until(p.secret.until) + '. One that stays closed does not count.' };
    case 'gap': return { stages, at: 2, says: 'It passed once. The second vote opens in ' + until(p.rounds[1].opens) + '.' };
    case 'passed': return acts ? { stages, at: last - 1, says: !seen.founding ? 'It passed. Any wallet can hand it to the timelock.' : anyMemberFrom(p) > now() ? 'It passed. The Founder hands it to the timelock. In ' + until(anyMemberFrom(p)) + ' any member may.' : 'It passed. The Founder or any member can hand it to the timelock.' }
      : { stages, at: last, over: true, says: 'It passed.' };
    case 'review': return { stages, at: -1, says: 'A jury looks at it. Everything about it waits for the verdict.' };
    case 'stopped': return { stages, at: -1, over: true, says: 'A jury found that it would break a promise of the Charter. It ends here.' };
    case 'rejected': return { stages: stages.slice(0, twice ? 4 : 2), at: 9, over: true, says: 'It did not pass.' };
    case 'queued':
      if (p.wait?.done) return { stages, at: last, over: true, says: 'It passed and was carried out.' };
      if (p.wait && p.wait.ready_at > now()) return { stages, at: last - 1, says: 'It passed. It can be carried out in ' + until(p.wait.ready_at) + '.' };
      return { stages, at: last - 1, says: 'It passed and the wait is over. Anyone can carry it out.' };
    default: return { stages, at: -1, says: 'The chain calls its state “' + p.state + '”.' };
  }
}

function proposalCard(p) {
  const { stages, at, over, says } = road(p);
  const card = el('li', { className: 'block proposal' },
    el('p', { className: 'quiet small', textContent: 'Number ' + p.id + (p.kind === 'charter' ? ' · a change to the Charter' : p.kind === 'recall' ? ' · a recall, voted in secret' : '') }),
    el('h3', { textContent: p.title }), p.summary ? el('p', { className: 'quiet', textContent: p.summary }) : null,
    p.link ? el('p', { className: 'quiet', textContent: p.link }) : null,
    ...p.does.map((d) => el('p', { className: 'does', textContent: d })));
  if (!over) card.append(el('ol', { className: 'stages' }, ...stages.map((s, i) => {
    const li = el('li', { textContent: s, className: i < at ? 'done' : i === at ? 'now' : '' });
    if (i === at) li.setAttribute('aria-current', 'step');
    return li;
  })));
  card.append(el('p', { textContent: says }));
  if (p.urgent) card.append(el('p', { className: 'quiet', textContent: 'A jury found that this cannot wait. One vote of seven days decides, by two thirds.' }));
  if (p.set_aside) card.append(el('p', { className: 'quiet', textContent: 'The jury did not agree about it. The vote before is set aside, and it is now voted twice, like a change to the Charter.' }));
  const votes = p.rounds.findLast((r) => r.yes + r.no + r.abstain > 0);
  if (votes) {
    const all = votes.yes + votes.no + votes.abstain;
    card.append(el('div', { className: 'count' }, ...['yes', 'no', 'abstain'].flatMap((k) => {
      const bar = el('i', { className: k });
      bar.style.setProperty('--w', (100 * votes[k]) / all + '%');
      return [el('span', { textContent: k[0].toUpperCase() + k.slice(1) }), bar, el('b', { textContent: votes[k] })];
    })));
  }
  lantern(p, card);
  if (!page.me) return card;
  const acts = el('div', { className: 'acts' });
  const button = (text, intent, done, className = '') => acts.append(el('button', { textContent: text, className, onclick: press(intent, done) }));
  if (p.secret) {
    const b = { vote: 'proposal', id: p.id, stage: 1 };
    if (p.state === 'voting' && seen.votes) for (const [choice, words, look] of [['yes', 'Seal a yes', 'go'], ['no', 'Seal a no', 'cancel'], ['abstain', 'Abstain, sealed', '']]) {
      acts.append(el('button', { textContent: words, className: look, onclick: (e) => press(...sealed(b, choice))(e) }));
    }
    if (p.state === 'opening' && p.handed && !p.mine && !opened(b)) acts.append(el('button', { textContent: 'Open my ballot', className: 'go', onclick: openSealed(b) }));
    if (p.state === 'voting' && seen.votes && seen.nameless) card.append(el('p', { className: 'quiet small', textContent: NAMELESS }));
    if (p.handed && opened(b)) card.append(el('p', { className: 'quiet', textContent: 'Your ballot is open and counts.' }));
    else if (p.handed && !p.mine) card.append(el('p', { className: 'quiet', textContent: 'Your sealed ballot is in.' + (remembers(b) ? ' This browser knows what is on it.' : ' It was sealed somewhere else, and only that browser or program can open it.') + (p.state === 'voting' ? ' Another one takes its place.' : '') }));
  } else if (p.state === 'voting') {
    if (p.mine) card.append(el('p', { className: 'quiet', textContent: 'You voted ' + p.mine + '. A ballot is final.' }));
    else if (seen.votes) {
      button('Vote yes', { do: 'vote', id: p.id, choice: 'yes' }, 'You voted yes', 'go');
      button('Vote no', { do: 'vote', id: p.id, choice: 'no' }, 'You voted no', 'cancel');
      button('Abstain', { do: 'vote', id: p.id, choice: 'abstain' }, 'You abstained');
      card.append(el('p', { className: 'quiet small', textContent: 'A ballot is final, and everyone can see it.' }));
    }
  }
  if (p.state === 'initiative' && seen.votes) button('Support it', { do: 'endorse', id: p.id }, 'You support it', 'go');
  if (p.state === 'passed' && p.actions.length && (seen.founder || !seen.founding || (seen.votes && anyMemberFrom(p) <= now()))) button('Hand it to the timelock', { do: 'queue', id: p.id }, 'It is in the timelock', 'go');
  if (p.state === 'queued' && p.wait && !p.wait.done && p.wait.ready_at <= now()) button('Carry it out', { do: 'carry_out', id: p.wait.id }, 'Carried out', 'go');
  advice(p, card, acts);
  if (p.lantern) lanternButtons(p, acts, button);
  acts.append(...[reviewButton(p, seen, now), urgentButton(p, seen)].filter(Boolean));
  if (acts.childElementCount) card.append(acts);
  return card;
}

const STANCES = { for: 'For it', against: 'Against it', amended: 'For it with other words', interest: 'Has an interest and stays out' };

/** The case against a proposal, by a member drawn by lot. It stops nothing. */
function lantern(p, card) {
  const l = p.lantern;
  if (!l) return;
  const who = page.me?.address === l.bearer ? 'you' : (l.bearer || '').slice(0, 12) + '…';
  if (l.text) card.append(el('p', { className: 'does', textContent: 'The case against, by a member drawn by lot (' + who + '): ' + l.text }));
  else if (l.bearer) card.append(el('p', { className: 'quiet', textContent: l.mine ? 'The lot gave you the lantern: you write the best case against this, whatever you think of it. The vote does not wait for you.' : 'The lot chose ' + who + ' to write the best case against this. Nothing is there yet.' }));
  else if (l.open && l.round_at > now()) card.append(el('p', { className: 'quiet', textContent: 'In ' + until(l.round_at) + ' a lot can choose the member who writes the best case against this.' }));
}

function lanternButtons(p, acts, button) {
  const l = p.lantern;
  if (l.open && !l.bearer && l.round_at <= now()) button('Light the lantern', { do: 'light_lantern', id: p.id }, 'A member is drawn to write the case against it');
  if (!l.mine || !(l.open || l.final_from > now())) return;
  acts.append(el('button', { textContent: l.text ? 'Change the case against' : 'Write the case against', className: l.text ? '' : 'go', onclick: () => form({ title: 'The case against', words: 'Against “' + p.title + '”. Write the best reasons there are, whatever you think yourself. It decides nothing.',
    fields: [{ name: 'text', label: 'Why should the members say no?', small: 'Everyone can read it. You can change it until the vote opens', kind: 'long', most: 2000, value: l.text }],
    write: (f) => [{ do: 'write_against', id: p.id, ...f }, 'The case against is there'] }) }));
}

/** What senators say about a proposal, and the buttons to say it. In the founding term the Founder speaks. */
function advice(p, card, acts) {
  const s = seen.senate;
  if (!s) return;
  const early = p.state === 'deliberation';
  const o = s.opinions[p.id];
  const who = (x) => (x.by === s.founder ? 'The Founder' : s.seats.find((y) => y.holder?.addr === x.by)?.holder.name ?? x.by.slice(0, 12) + '…') + (x.seat ? ', seat ' + x.seat : '');
  if (o) {
    if (o.opinion) card.append(el('p', { textContent: 'The Senate: ' + STANCES[o.opinion].toLowerCase() + '.' }));
    for (const x of o.positions) card.append(el('p', { className: 'does', textContent: who(x) + ': ' + STANCES[x.stance].toLowerCase() + '. ' + x.reasons }));
    for (const x of o.suggestions) {
      card.append(el('p', { className: 'does', textContent: who(x) + ' suggests other words' + (x.taken ? ', and they were taken' : '') + '. “' + x.title + '” ' + x.summary + ' ' + x.reasons }));
      if (early && !x.taken && page.me.address === p.proposer) acts.append(el('button', { textContent: 'Take the words of ' + who(x), onclick: press({ do: 'accept', id: p.id, to: x.by }, 'The new words stand') }));
    }
  }
  if (s.steers && early) {
    acts.append(el('button', { textContent: 'Give an opinion', onclick: () => form({ title: 'Your opinion', words: 'On “' + p.title + '”. It advises the members and decides nothing.',
      fields: [{ name: 'choice', label: 'Where do you stand?', kind: 'pick', options: Object.entries(STANCES) }, { name: 'text', label: 'Why?', kind: 'long', most: 2000 }],
      write: (f) => [{ do: 'position', id: p.id, ...f }, 'Your opinion is on the record'] }) }),
    el('button', { textContent: 'Suggest other words', onclick: () => form({ title: 'Suggest other words', words: 'Only the words change, never what the proposal does. Whoever proposed it decides whether to take them.',
      fields: [{ name: 'title', label: 'Title', most: 140, value: p.title }, { name: 'summary', label: 'What and why', kind: 'long', most: 2000, value: p.summary, free: true }, { name: 'text', label: 'Why are these words better?', kind: 'long', most: 2000 }],
      write: (f) => [{ do: 'suggest', id: p.id, text: f.text, proposal: { kind: '', title: f.title, summary: f.summary, link: p.link || '' } }, 'Your wording is there'] }) }));
  }
  if (p.state === 'gap' && seen.votes && !seen.juries?.cases.some((x) => x.matter.panel?.proposal === p.id)) {
    acts.append(el('button', { textContent: 'Call a citizens’ panel', onclick: press({ do: 'open_case', matter: { panel: { proposal: p.id } } }, 'The panel will be drawn') }));
  }
}

function show() {
  const me = page.me;
  block(seen.height);
  $('closed').hidden = Boolean(me);
  $('purse').hidden = !me;
  if (me) {
    $('who').textContent = [me.name, seen.chainId].filter(Boolean).join(' · ');
    $('balance').textContent = nice(seen.balance);
    $('staked').textContent = nice(seen.staked);
    $('vote-right').textContent = seen.founder ? 'Founder, with one vote' : seen.votes ? 'Member, with one vote' : seen.member ? 'New member. The vote does not count yet' : 'Not a member, so no vote';
    $('address').textContent = me.address;
    $('notice').hidden = !seen.endsFrom;
    if (seen.endsFrom) $('notice-words').textContent = 'The game’s server says that your membership ends' + (seen.endsFrom > now() ? ' in ' + until(seen.endsFrom) : ' now') + '. If you want to stay, say so.';
    $('empty').hidden = number(seen.balance) !== '0';
    $('propose-words').textContent = seen.senate?.steers && seen.civic?.games.some((g) => g.on) ? 'The Games of Life are on. Until they end, whoever speaks for the Senate opens no new proposal.' : seen.founder ? 'As the Founder you put it straight before the Assembly.' : 'Other members first have to support it. Then the talk and the vote begin.';
    document.querySelector('[data-open="propose"]').disabled = !seen.votes && !seen.founder;
  }
  const day = seen.daySeconds < 86400 ? ' On this chain one of the Charter’s days lasts ' + (seen.daySeconds === 60 ? 'a minute.' : seen.daySeconds + ' seconds.') : '';
  $('assembly').textContent = (seen.members === 1 ? 'One member, one vote.' : seen.members.toLocaleString('en') + ' members, one vote each.') + ' The treasury holds ' + nice(seen.treasury) + ' DUKT.' + day;
  const cards = seen.proposals.toReversed().map((p) => [road(p).over, proposalCard(p)]);
  const past = cards.filter(([over]) => over).map(([, c]) => c);
  const open = cards.filter(([over]) => !over).map(([, c]) => c);
  replace($('open'), open.length ? open : [el('li', { className: 'block quiet', textContent: 'There is nothing to decide now.' })]);
  replace($('past'), past);
  $('past-box').hidden = !past.length;
  showJuries(seen, now, until);
  replace($('validators'), seen.validators.map((v) => {
    const acts = el('div', { className: 'acts' });
    if (me && v.mine) {
      if (number(v.rewards) !== '0') acts.append(el('button', { textContent: 'Collect', onclick: press({ do: 'collect', validator: v.operator }, 'Collected') }));
      acts.append(el('button', { textContent: 'Take back', onclick: () => openStake(true, v.operator) }));
    }
    return el('li', { className: 'block row' }, el('div', {},
      el('h3', { textContent: v.name }),
      el('p', { className: 'quiet', textContent: nice(v.stake) + ' DUKT staked · keeps ' + v.commission + '% of the pay' + (v.standing ? ' · ' + v.standing : '') }),
      me && v.mine ? el('p', { textContent: 'Yours: ' + nice(v.mine) + ' DUKT, and ' + nice(v.rewards) + ' in rewards' }) : null), acts);
  }));
  replace($('leaving'), (seen.leaving || []).map((l) => el('li', { textContent: nice(l.amount) + ' DUKT are free on ' + new Date(l.until * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) + '.' })));
}

async function look() {
  const who = page.me?.address;
  const next = await ask('look' + (who ? '?address=' + who : ''));
  if (who !== page.me?.address) return;
  if (page.me && next.chainId !== page.me.chainId) { page.me = null; seen = null; return look(); } // another chain began: connect again
  seen = next;
  ahead = seen.time - Date.now() / 1000;
  show();
}

$('stay').onclick = press({ do: 'stay' }, 'You stay a member');
$('copy').onclick = async () => {
  await navigator.clipboard.writeText(page.me.address);
  $('copy').textContent = 'Copied';
  setTimeout(() => { $('copy').textContent = 'Copy address'; }, 1500);
};
await begin(look);
