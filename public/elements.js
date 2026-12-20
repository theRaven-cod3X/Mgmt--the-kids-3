/**
 * What el() takes. Attributes: `text` and `html` fill the element, `on…` are listeners, false and null are left out.
 * @typedef {Node | string | null | undefined | false} Child
 * @typedef {(event: Event) => unknown} Listener
 * @typedef {string | number | boolean | null | undefined | Listener} AttrValue
 */

/**
 * @param {string} tag
 * @param {Record<string, AttrValue>} [attrs]
 * @param {Child | Child[]} [children]
 * @returns {HTMLElement}
 */
export const el = (tag, attrs = {}, children = []) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') node.textContent = /** @type {string} */ (v);
    else if (k === 'html') node.innerHTML = /** @type {string} */ (v);
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), /** @type {Listener} */ (v));
    else if (v !== false && v != null) node.setAttribute(k, v === true ? '' : /** @type {string} */ (v)); // numbers are written as text
  }
  node.append(.../** @type {(Node | string)[]} */ (/** @type {Child[]} */ ([]).concat(children).filter(Boolean)));
  return node;
};

/**
 * Switch one labelled region in place. Buttons keep keyboard focus and
 * the caller's panels can keep receiving the same data while out of view.
 * @param {string} id
 * @param {string} label
 * @param {string[][]} choices
 * @param {Record<string, Child[]>} panels
 * @param {string} initial
 * @param {(key:string) => void} select
 */
export function panelPicker(id, label, choices, panels, initial, select) {
  const panel = el('section', { class: 'switch-panel', id });
  let current = '';
  /** @param {string} key */
  function show(key) {
    if (key === current) return;
    current = key;
    buttons.forEach((button, index) => {
      button.setAttribute('aria-pressed', String(choices[index][0] === current));
    });
    panel.setAttribute('aria-labelledby', id + '-' + key);
    panel.replaceChildren(el('div', { class: 'switch-body' }, panels[key]));
  }
  const buttons = choices.map(([key, text]) => el('button', {
    type: 'button', class: 'person', text, id: id + '-' + key, 'aria-controls': id,
    onclick: () => { select(key); show(key); },
  }));
  show(initial);
  return [el('div', { class: 'people tabs', role: 'group', 'aria-label': label }, buttons), panel];
}
