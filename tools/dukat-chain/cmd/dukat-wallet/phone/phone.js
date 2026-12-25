// Asks this computer every ten seconds and shows the answer. There is nothing here to press but the code.
const $ = (id) => document.getElementById(id);
const EVERY = 10_000, LATE = 60; // seconds without a block
let last = null, asking = false;

const put = (at, items) => at.replaceChildren(...items);
const el = (name, text) => { const e = document.createElement(name); e.textContent = text; return e; };
const clock = (when) => new Date(when).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const ago = (s) => (s < 60 ? `${Math.max(0, Math.round(s))} seconds ago` : s < 7200 ? `${Math.round(s / 60)} minutes ago` : `${Math.round(s / 3600)} hours ago`);
const signed = (v) => (v.window ? `${Math.max(0, Math.floor((1 - v.missed / v.window) * 1000) / 10)}% of the last ${v.window.toLocaleString()} blocks` : 'not known');
const STATES = { initiative: 'Looks for support', deliberation: 'Is discussed', voting: 'Open for votes', opening: 'Ballots are opened', gap: 'Between two votes', passed: 'Passed', queued: 'Passed, and waits', review: 'A jury looks at it' };

function say(words, why, bad) {
  $('mine').classList.toggle('bad', bad);
  if ($('state').textContent !== words) $('state').textContent = words; // a screen reader hears a change only
  $('why').textContent = why;
}

function show(now) {
  $('inside').hidden = $('proposals-card').hidden = false;
  const age = (Date.parse(now.now) - Date.parse(now.blockTime)) / 1000, mine = now.seats.find((s) => s.operator === now.mine);
  if (age > LATE) say('The chain stands still', `No new block for a while. The last one came ${ago(age)}.`, true);
  else if (now.behind) say('Catching up', 'Your computer still reads older blocks.', true);
  else if (!mine) say('The chain runs', 'This computer does not sign blocks for a validator.', false);
  else if (mine.jailed) say('Your validator signs nothing', `It is ${mine.jailed}.`, true);
  else if (!mine.power) say('Your validator waits', 'It has no part in the next block.', true);
  else say('Your validator works', mine.name, false);
  const facts = [['Chain', now.chainId], ['Newest block', now.height.toLocaleString()], ['It came', ago(age)], ['Other computers connected', String(now.peers)]];
  if (mine) facts.push(['Signed', signed(mine)], ['Its stake', `${mine.power.toLocaleString()} DUKT`], ['Licence until', new Date(mine.until * 1000).toLocaleDateString()]);
  put($('facts'), facts.map(([name, value]) => { const pair = document.createElement('div'); pair.append(el('dt', name), el('dd', value)); return pair; }));
  const others = now.seats.filter((s) => s !== mine && s.name && !s.revoked);
  $('others-card').hidden = !others.length;
  put($('others'), others.map((s) => { const li = el('li', s.name); li.append(el('span', s.jailed ? `Signs nothing: ${s.jailed}` : `Signed ${signed(s)}`)); return li; }));
  put($('proposals'), now.proposals.length ? now.proposals.map((p) => {
    const li = el('li', `${p.id}. ${p.title}`);
    li.append(el('span', (STATES[p.state] || p.state) + (p.ends ? ` until ${clock(p.ends * 1000)}` : '')));
    return li;
  }) : [el('li', 'None now.')]);
}

async function look() {
  if (asking || document.hidden) return;
  asking = true;
  try {
    const res = await fetch('/api/now', { signal: AbortSignal.timeout(8000) });
    if (res.status === 401) { $('inside').hidden = true; if ($('door').hidden) { $('door').hidden = false; $('code').focus(); } return; }
    $('door').hidden = true; // it knows this phone, also when the node behind it is away
    const now = await res.json();
    if (!res.ok) throw new Error(now.error);
    last = new Date(); show(now);
  } catch (error) {
    if ($('door').hidden) {
      $('inside').hidden = false;
      const words = error instanceof TypeError || error.name === 'TimeoutError' ? 'It may sleep, or this page is closed on it.' : error.message.replace(/^./, (c) => c.toUpperCase()) + '.';
      say('No answer from your computer', words + (last ? ` What you see below is from ${clock(last)}.` : ''), true);
    }
  } finally { asking = false; }
}

$('door').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('problem').textContent = '';
  try {
    const res = await fetch('/api/join', { method: 'POST', body: JSON.stringify({ code: $('code').value }) });
    if (!res.ok) throw new Error((await res.json()).error);
    $('code').value = '';
    await look();
  } catch (error) { $('problem').textContent = error instanceof TypeError ? 'Your computer does not answer.' : error.message.replace(/^./, (c) => c.toUpperCase()) + '.'; $('code').select(); }
});
document.addEventListener('visibilitychange', look);
setInterval(look, EVERY);
look();
