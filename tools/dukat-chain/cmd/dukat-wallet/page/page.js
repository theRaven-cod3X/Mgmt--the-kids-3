// The page asks dukat-wallet to write a transaction, Keplr shows and signs it, and dukat-wallet sends it.
// No key and no secret word ever comes here.

const $ = (id) => document.getElementById(id);
const KEEP = 'dukat-practice-connected';

let me = null; // { chainId, address, publicKey }
let seen = null; // the last answer to "look"
let ahead = 0; // how far the chain's clock is from this computer's, in seconds
let busy = false;

const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function ask(path, body) {
  let res;
  try {
    res = await fetch('/api/' + path, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('dukat-wallet no longer answers. Start "dukat-wallet page" again.');
  }
  const out = await res.json();
  if (!res.ok) throw new Error(sentence(out.error));
  return out;
}

const sentence = (text) => (text ? text[0].toUpperCase() + text.slice(1) + (/[.!?]$/.test(text) ? '' : '.') : 'Something went wrong.');

/** Makes an element. Text always goes in as text: names and proposals are written by other people. */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
}

// ---------- Keplr ----------

async function connect() {
  const keplr = window.keplr;
  if (!keplr) { $('missing').hidden = false; return; }
  const chain = await ask('chain');
  await keplr.experimentalSuggestChain(chain);
  await keplr.enable(chain.chainId);
  const key = await keplr.getKey(chain.chainId);
  me = { chainId: chain.chainId, address: key.bech32Address, publicKey: toBase64(key.pubKey), name: key.name };
  localStorage.setItem(KEEP, '1');
  await look();
}

function whyNot(error) {
  const text = String(error?.message || error);
  return /reject|denied|closed/i.test(text) ? 'You said no in Keplr. Nothing was sent.' : sentence(text);
}

/** Writes, signs, sends, and waits for the block. */
async function carry(intent, done) {
  if (busy) return;
  busy = true;
  try {
    const keplr = window.keplr;
    const key = await keplr.getKey(me.chainId);
    if (key.bech32Address !== me.address) {
      await connect();
      throw new Error('Keplr now shows another account. Look at the page again, then repeat this.');
    }
    const draft = await ask('prepare', { address: me.address, publicKey: me.publicKey, intent });
    const { signed, signature } = await keplr.signDirect(draft.chainId, me.address, {
      bodyBytes: fromBase64(draft.body), authInfoBytes: fromBase64(draft.authInfo), chainId: draft.chainId,
      // Keplr takes anything that can write itself as a number. A plain 0, the first account's, it would leave out.
      accountNumber: { toString: () => draft.accountNumber },
    }, { preferNoSetFee: true, preferNoSetMemo: true });
    for (const d of document.querySelectorAll('dialog[open]')) d.close();
    tell('On its way', 'The next block takes about five seconds.', true);
    const { hash } = await ask('send', { body: toBase64(signed.bodyBytes), authInfo: toBase64(signed.authInfoBytes), signature: signature.signature });
    for (let tries = 0; ; tries++) {
      const { height } = await ask('result?hash=' + hash);
      if (height) { await look(); tell(done, 'It is in block ' + height.toLocaleString('en') + '. The fee was at most ' + draft.fee + '.'); return; }
      if (tries > 60) throw new Error('No block has it after a minute. Look at your balance before you send it again.');
      await new Promise((r) => setTimeout(r, 1000));
    }
  } finally { busy = false; }
}

function tell(title, words, waiting = false) {
  $('told-title').textContent = title;
  $('told-words').textContent = words;
  $('told-box').classList.toggle('waiting', waiting);
  $('told-close').hidden = waiting;
  if (!$('told').open) $('told').showModal();
  $(waiting ? 'told-title' : 'told-close').focus();
}
$('told-close').onclick = () => $('told').close();
$('told').addEventListener('cancel', (e) => { if (busy) e.preventDefault(); });

/** For the buttons that have no form. */
const press = (intent, done) => async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try { await carry(intent, done); } catch (e) { tell('Not done', whyNot(e)); } finally { button.disabled = false; }
};

// ---------- the forms ----------

let taking = false; // the stake form also takes stake back

function open(id) {
  const dialog = $(id);
  const form = dialog.querySelector('form');
  form.reset();
  form.querySelector('.wrong').hidden = true;
  if (id === 'propose') showFields(form);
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
for (const button of document.querySelectorAll('[data-close]')) button.onclick = () => button.closest('dialog').close();

function showFields(form) {
  const action = form.elements.action.value;
  for (const label of form.querySelectorAll('[data-for]')) {
    label.hidden = !label.dataset.for.split(' ').includes(action);
    label.querySelector('input').required = !label.hidden;
  }
}
$('propose').querySelector('form').addEventListener('change', (e) => showFields(e.currentTarget));

const intents = {
  send: (f) => [{ do: 'send', to: f.to, amount: f.amount }, 'Sent'],
  stake: (f) => [{ do: taking ? 'unstake' : 'stake', validator: f.validator, amount: f.amount }, taking ? 'Taken back' : 'Staked'],
  propose: (f) => [{ do: 'propose', proposal: { kind: f.kind, title: f.title, summary: f.summary, action: f.action, who: f.who, amount: f.amount } }, 'Proposed'],
};
for (const id of Object.keys(intents)) {
  const form = $(id).querySelector('form');
  form.onsubmit = async (event) => {
    event.preventDefault();
    const go = form.querySelector('.go');
    const wrong = form.querySelector('.wrong');
    wrong.hidden = true;
    go.disabled = true;
    try {
      await carry(...intents[id](Object.fromEntries(new FormData(form))));
    } catch (e) {
      if ($(id).open) { wrong.textContent = whyNot(e); wrong.hidden = false; } else tell('Not done', whyNot(e));
    } finally { go.disabled = false; }
  };
}

// ---------- what the chain shows ----------

const now = () => Date.now() / 1000 + ahead;
const number = (text) => text.replace(' DUKT', '');
const nice = (text) => { const [whole, rest] = number(text).split('.'); return Number(whole).toLocaleString('en') + (rest ? '.' + rest : ''); };

function until(then) {
  const s = Math.max(0, Math.round(then - now()));
  if (s < 90) return s + ' seconds';
  if (s < 5400) return Math.round(s / 60) + ' minutes';
  if (s < 172800) return Math.round(s / 3600) + ' hours';
  return Math.round(s / 86400) + ' days';
}

/** The road of a proposal: each stage, where it is now, and what the next thing is. */
function road(p) {
  const twice = p.rounds.length > 1;
  const acts = p.actions.length > 0;
  const stages = ['Talk', twice ? 'First vote' : 'Vote', ...(twice ? ['Pause', 'Second vote'] : []), ...(acts ? ['Wait', 'Done'] : ['Decided'])];
  const last = stages.length - 1;
  const round = p.rounds[(p.round || 1) - 1];
  switch (p.state) {
    case 'initiative': return { stages, at: -1, says: p.endorsements + ' of ' + p.endorsements_needed + ' members support it. Then the talk begins.' };
    case 'deliberation': return { stages, at: 0, says: 'The vote opens in ' + until(p.rounds[0].opens) + '.' };
    case 'voting': return { stages, at: p.round === 2 ? 3 : 1, says: 'The vote is open for ' + until(round.closes) + ' more.' };
    case 'gap': return { stages, at: 2, says: 'It passed once. The second vote opens in ' + until(p.rounds[1].opens) + '.' };
    case 'passed': return acts ? { stages, at: last - 1, says: seen.founding ? 'It passed. The Founder hands it to the timelock.' : 'It passed. Any wallet can hand it to the timelock.' }
      : { stages, at: last, over: true, says: 'It passed.' };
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
    el('p', { className: 'quiet small', textContent: 'Number ' + p.id + (p.kind === 'charter' ? ' · a change to the Charter' : p.kind === 'recall' ? ' · a recall' : '') }),
    el('h3', { textContent: p.title }), p.summary ? el('p', { className: 'quiet', textContent: p.summary }) : null,
    p.link ? el('p', { className: 'quiet', textContent: p.link }) : null,
    ...p.does.map((d) => el('p', { className: 'does', textContent: d })));
  if (!over) card.append(el('ol', { className: 'stages' }, ...stages.map((s, i) => {
    const li = el('li', { textContent: s, className: i < at ? 'done' : i === at ? 'now' : '' });
    if (i === at) li.setAttribute('aria-current', 'step');
    return li;
  })));
  card.append(el('p', { textContent: says }));
  const votes = p.rounds.findLast((r) => r.yes + r.no + r.abstain > 0);
  if (votes) {
    const all = votes.yes + votes.no + votes.abstain;
    card.append(el('div', { className: 'count' }, ...['yes', 'no', 'abstain'].flatMap((k) => {
      const bar = el('i', { className: k });
      bar.style.setProperty('--w', (100 * votes[k]) / all + '%');
      return [el('span', { textContent: k[0].toUpperCase() + k.slice(1) }), bar, el('b', { textContent: votes[k] })];
    })));
  }
  if (!me) return card;
  const acts = el('div', { className: 'acts' });
  const button = (text, intent, done, className = '') => acts.append(el('button', { textContent: text, className, onclick: press(intent, done) }));
  if (p.state === 'voting') {
    if (p.mine) card.append(el('p', { className: 'quiet', textContent: 'You voted ' + p.mine + '. A ballot is final.' }));
    else if (seen.votes) {
      button('Vote yes', { do: 'vote', id: p.id, choice: 'yes' }, 'You voted yes', 'go');
      button('Vote no', { do: 'vote', id: p.id, choice: 'no' }, 'You voted no', 'cancel');
      button('Abstain', { do: 'vote', id: p.id, choice: 'abstain' }, 'You abstained');
      card.append(el('p', { className: 'quiet small', textContent: 'A ballot is final, and everyone can see it.' }));
    }
  }
  if (p.state === 'initiative' && seen.votes) button('Support it', { do: 'endorse', id: p.id }, 'You support it', 'go');
  if (p.state === 'passed' && p.actions.length && (seen.founder || !seen.founding)) button('Hand it to the timelock', { do: 'queue', id: p.id }, 'It is in the timelock', 'go');
  if (p.state === 'queued' && p.wait && !p.wait.done && p.wait.ready_at <= now()) button('Carry it out', { do: 'carry_out', id: p.wait.id }, 'Carried out', 'go');
  if (acts.childElementCount) card.append(acts);
  return card;
}

function show() {
  $('beat').classList.add('on');
  $('block').textContent = 'Block ' + seen.height.toLocaleString('en');
  $('closed').hidden = Boolean(me);
  $('purse').hidden = !me;
  if (me) {
    $('who').textContent = [me.name, seen.chainId].filter(Boolean).join(' · ');
    $('balance').textContent = nice(seen.balance);
    $('staked').textContent = nice(seen.staked);
    $('vote-right').textContent = seen.founder ? 'Founder, with one vote' : seen.votes ? 'Member, with one vote' : seen.member ? 'New member. The vote does not count yet' : 'Not a member, so no vote';
    $('address').textContent = me.address;
    $('empty').hidden = number(seen.balance) !== '0';
    $('propose-words').textContent = seen.founder ? 'As the Founder you put it straight before the Assembly.' : 'Other members first have to support it. Then the talk and the vote begin.';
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
  replace($('validators'), seen.validators.map((v) => {
    const acts = el('div', { className: 'acts' });
    if (me && v.mine) {
      if (number(v.rewards) !== '0') acts.append(el('button', { textContent: 'Collect', onclick: press({ do: 'collect', validator: v.operator }, 'Collected') }));
      acts.append(el('button', { textContent: 'Take back', onclick: () => openStake(true, v.operator) }));
    }
    return el('li', { className: 'block row' }, el('div', {},
      el('h3', { textContent: v.name }),
      el('p', { className: 'quiet', textContent: nice(v.stake) + ' DUKT staked · keeps ' + v.commission + '% of the pay' + (v.jailed ? ' · stopped for a fault' : '') }),
      me && v.mine ? el('p', { textContent: 'Yours: ' + nice(v.mine) + ' DUKT, and ' + nice(v.rewards) + ' in rewards' }) : null), acts);
  }));
  replace($('leaving'), (seen.leaving || []).map((l) => el('li', { textContent: nice(l.amount) + ' DUKT are free on ' + new Date(l.until * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) + '.' })));
}

/** Changes a list only when it would look different, so a refresh takes nobody's focus. */
function replace(list, items) {
  const next = el('ul', {}, ...items);
  if (list.innerHTML !== next.innerHTML) {
    const at = [...list.querySelectorAll('button')].indexOf(document.activeElement);
    list.replaceChildren(...next.childNodes);
    if (at >= 0) list.querySelectorAll('button')[at]?.focus();
  }
}

async function look() {
  try {
    const who = me?.address;
    const next = await ask('look' + (who ? '?address=' + who : ''));
    if (who !== me?.address) return;
    if (me && next.chainId !== me.chainId) { me = null; seen = null; return look(); } // another chain began: connect again
    seen = next;
    ahead = seen.time - Date.now() / 1000;
    $('trouble').hidden = true;
    show();
  } catch (e) {
    $('beat').classList.remove('on');
    $('block').textContent = 'No chain';
    $('trouble').textContent = e.message;
    $('trouble').hidden = false;
  }
}

const quietly = (e) => { $('trouble').textContent = whyNot(e); $('trouble').hidden = false; };
$('connect').onclick = () => connect().catch(quietly);
$('copy').onclick = async () => {
  await navigator.clipboard.writeText(me.address);
  $('copy').textContent = 'Copied';
  setTimeout(() => { $('copy').textContent = 'Copy address'; }, 1500);
};
window.addEventListener('keplr_keystorechange', () => { if (me && !busy) connect().catch(quietly); });

await look();
setInterval(() => { if (!busy && !document.hidden) look(); }, 5000);
if (localStorage.getItem(KEEP) && window.keplr) connect().catch(() => {});
