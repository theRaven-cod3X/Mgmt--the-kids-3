// The guardian question is a pause on the public crossroads, never proof of age.
// Keep the two source copies identical. Youth sites render their own local talk cards.
// Even if this module is reused on another host, it cannot render adult shortcuts there.
// OPEN stays false until both community services pass review.
export const OPEN = false;

export const COMMUNITY = Object.freeze({ forum: 'https://malign.io/#adults-talk', wiki: 'https://malign.io/#adults-guide' });

// Questions in words, so reading and multiplying are both needed. The right answer is always one of three.
/** @type {readonly { ask: string, answers: readonly string[], right: number }[]} */
export const GATE = Object.freeze([
  { ask: 'What is seven times eight?', answers: ['forty-eight', 'fifty-six', 'sixty-four'], right: 1 },
  { ask: 'What is nine times six?', answers: ['fifty-four', 'forty-five', 'sixty-three'], right: 0 },
  { ask: 'What is twelve times four?', answers: ['thirty-six', 'fifty-two', 'forty-eight'], right: 2 },
]);

/** What the right answer opens: the two doors, or, until they run, a line saying they are coming. @param {HTMLElement} box */
function doors(box) {
  const host = box.ownerDocument?.location?.hostname;
  if (host !== 'malign.io' && host !== 'www.malign.io') {
    const local = Object.assign(document.createElement('p'), { className: 'gate-soon', tabIndex: -1, textContent: 'Pick a question to discuss with someone beside you.' });
    box.replaceChildren(local);
    local.focus();
    return;
  }
  if (!OPEN) {
    const soon = Object.assign(document.createElement('p'), { className: 'gate-soon', tabIndex: -1, textContent: 'Thank you. The forum and the guide are opening soon. They will be for adults, 18 and over.' });
    box.replaceChildren(soon);
    soon.focus(); // the buttons that had the focus are gone: the keyboard stays here, not at the top of the page
    return;
  }
  const link = (/** @type {string} */ href, /** @type {string} */ title, /** @type {string} */ line) => {
    const a = Object.assign(document.createElement('a'), { href, className: 'btn community-door', rel: 'noreferrer' });
    a.append(Object.assign(document.createElement('b'), { textContent: title }), Object.assign(document.createElement('small'), { textContent: line }));
    return a;
  };
  const message = Object.assign(document.createElement('p'), { tabIndex: -1, textContent: 'Thank you. These two places are for adults, 18 and over.' });
  box.replaceChildren(
    message,
    link(COMMUNITY.forum, 'Forum via Mars', 'Choose the adults’ path on Mars to talk about the game.'),
    link(COMMUNITY.wiki, 'Guide via Mars', 'Choose the adults’ path on Mars for the guide and the Charter.'),
  );
  message.focus();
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
