// Pip's community page, on every one of Pip's sites. The community itself (a forum and a wiki, where the Charter
// lives) is for adults, so on these pages its doors open only after a grown-up answers a question a small child
// cannot (a guardian's gate). Nothing is kept and nothing is sent: the answer is checked here and forgotten.
// One file, copied as it is into crossroads/ and playground/ (test/community-pages.test.js checks the copies).

export const COMMUNITY = Object.freeze({ forum: 'https://forum.gameoflife.digital', wiki: 'https://wiki.gameoflife.digital/wiki/Charter' });

// Questions in words, so reading and multiplying are both needed. The right answer is always one of three.
/** @type {readonly { ask: string, answers: readonly string[], right: number }[]} */
export const GATE = Object.freeze([
  { ask: 'What is seven times eight?', answers: ['forty-eight', 'fifty-six', 'sixty-four'], right: 1 },
  { ask: 'What is nine times six?', answers: ['fifty-four', 'forty-five', 'sixty-three'], right: 0 },
  { ask: 'What is twelve times four?', answers: ['thirty-six', 'fifty-two', 'forty-eight'], right: 2 },
]);

/** The doors, once a grown-up is there. @param {HTMLElement} box */
function doors(box) {
  const link = (/** @type {string} */ href, /** @type {string} */ title, /** @type {string} */ line) => {
    const a = Object.assign(document.createElement('a'), { href, className: 'btn community-door', rel: 'noreferrer' });
    a.append(Object.assign(document.createElement('b'), { textContent: title }), Object.assign(document.createElement('small'), { textContent: line }));
    return a;
  };
  box.replaceChildren(
    Object.assign(document.createElement('p'), { textContent: 'Thank you. These two places are for adults, 18 and over.' }),
    link(COMMUNITY.forum, 'The forum', 'Talk about the game, ask questions, bring ideas. Joining needs an e-mail and the promise that you are 18 or older.'),
    link(COMMUNITY.wiki, 'The guide: the wiki and the Charter', 'The DAO’s Charter and the guide to the game. Anyone may read it; it changes over time, by the Charter’s own rules.'),
  );
}

/** Ask the guardian's question in `box`; open the doors on the right answer. @param {HTMLElement} box @param {number} [pick] */
export function guardianGate(box, pick = Math.floor(Math.random() * GATE.length)) {
  const q = GATE[pick % GATE.length];
  const said = Object.assign(document.createElement('p'), { className: 'gate-said', role: 'status' });
  const row = document.createElement('div');
  row.className = 'controls';
  q.answers.forEach((answer, i) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent: answer });
    b.addEventListener('click', () => { if (i === q.right) doors(box); else said.textContent = 'Not quite. Ask a grown-up to help.'; });
    row.append(b);
  });
  box.replaceChildren(Object.assign(document.createElement('p'), { className: 'gate-ask', textContent: `For grown-ups: ${q.ask}` }), row, said);
}

const box = typeof document === 'undefined' ? null : document.getElementById('guardian');
if (box) guardianGate(box);
