// Two small helpers of all pages. This file knows no wallet and no chain, so the testing grounds can use it too.

export const $ = (id) => document.getElementById(id);

/** Makes an element. Text always goes in as text: names and proposals are written by other people. */
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
}
