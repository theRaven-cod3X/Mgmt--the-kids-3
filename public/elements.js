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
