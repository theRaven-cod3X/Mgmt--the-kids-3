// A local picture of a completed practice round. No player, account,
// credential, history, proof or token metadata belongs in this picture.
import { el } from './elements.js';
import { plain } from './speak.js';
import { N } from './life.js';
import { juryArt } from './jury-art.js';

export const CARD_WORDS = {
  save: 'Save a practice card',
  choose: 'Choose a picture for the final mosaic.',
  privacy: 'The card shows the mosaic and your score. Anyone with the picture can see both. Nothing is uploaded.',
  download: 'Download picture',
  error: 'Could not prepare the picture. Try again.',
  title: 'Practice card',
};

/** @typedef {ReturnType<ReturnType<import('./jury.js').juryGame>['read']>} Scene */
/** @typedef {NonNullable<ReturnType<typeof pictureFacts>>} Picture */
/** Project explicit fields. Selecting another illustration never substitutes
 * a different board or another revision's rank. @param {Scene} scene */
export function pictureFacts(scene) {
  const { complete, levels, total, score, world } = scene;
  if (!complete || total !== 3 || typeof levels !== 'string' || levels.length !== N * N ||
      /[^0-4]/.test(levels) || !Number.isInteger(score) || score < 0 || score > total) return null;
  const { generations, stories, rank } = world;
  if (![generations, stories, rank].every(n => Number.isSafeInteger(n) && n >= 0)) return null;
  return Object.freeze({ levels, total, score, generations, stories, rank });
}

/** Standalone vector art. Only numeric cell levels enter the drawing.
 * @param {number} index @param {Picture} picture */
function cover(index, picture) {
  const svg = juryArt(index, picture.levels).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="1152" height="618" ');
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

/** @param {CanvasRenderingContext2D} c @param {number} x @param {number} y
 * @param {number} r @param {boolean} lit */
function star(c, x, y, r, lit) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5 - Math.PI / 2;
    const size = i % 2 ? .5 * r : r;
    c.lineTo(x + Math.cos(a) * size, y + Math.sin(a) * size);
  }
  c.closePath();
  c.lineJoin = 'round';
  c.lineWidth = 4;
  c.strokeStyle = lit ? '#fff1be' : '#9aafd2';
  c.fillStyle = lit ? '#ffc459' : '#293966';
  c.fill();
  c.stroke();
}

/** The preview and download use the exact same PNG. Paint pixels, never
 * the page or its data. A 4:5 portrait stays legible on a phone.
 * @param {HTMLImageElement} art @param {Picture} picture */
async function paint(art, picture) {
  await art.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 1080; canvas.height = 1350;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('Canvas unavailable');
  const cream = '#fff2ce', gold = '#ffdb91', pale = '#d4e4ff';
  const sky = c.createLinearGradient(0, 0, 400, 1390);
  sky.addColorStop(0, '#293d75');
  sky.addColorStop(.5, '#141d43');
  sky.addColorStop(1, '#1d305d');
  c.fillStyle = sky;
  c.fillRect(0, 0, 1080, 1350);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.direction = document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr';
  /** @param {string|number} value @param {number} x @param {number} y
   * @param {number} width @param {number} size @param {string} colour */
  const label = (value, x, y, width, size, colour) => {
    const text = String(value);
    c.font = '800 ' + size + 'px Nunito, sans-serif';
    const natural = c.measureText(text).width;
    if (natural > width) c.font = '800 ' + Math.max(.74 * size, size * width / natural) + 'px Nunito, sans-serif';
    c.fillStyle = colour;
    c.fillText(text, x, y, width);
  };
  // Keep the longer safety notices and metric names readable in translation.
  // Break at the word boundary that best balances the two lines.
  /** @param {string} text @param {number} x @param {number} y
   * @param {number} width @param {number} size */
  const caption = (text, x, y, width, size) => {
    c.font = '800 ' + size + 'px Nunito, sans-serif';
    let best = c.measureText(text).width;
    if (best <= width) return label(text, x, y, width, size, pale);
    let cut = 0;
    for (const space of text.matchAll(/ /g)) {
      const i = space.index;
      const longest = Math.max(c.measureText(text.slice(0, i)).width, c.measureText(text.slice(i + 1)).width);
      if (longest < best) { cut = i; best = longest; }
    }
    if (!cut) return label(text, x, y, width, size, pale);
    label(text.slice(0, cut), x, y - size * .62, width, size, pale);
    label(text.slice(cut + 1), x, y + size * .62, width, size, pale);
  };
  /** @param {number} y @param {number} a @param {number} b */
  const rule = (y, a = 84, b = 996) => {
    c.fillStyle = '#637ca8';
    c.fillRect(a, y, b - a, 2);
  };
  for (const margin of [18, 30]) {
    c.beginPath();
    c.roundRect(margin, margin, canvas.width - 2 * margin, canvas.height - 2 * margin, 56 - margin);
    c.strokeStyle = margin === 18 ? gold : '#6682ac';
    c.lineWidth = margin === 18 ? 4 : 2;
    c.stroke();
  }
  rule(83, 87, 300); rule(83, 780, 993);
  label(plain(CARD_WORDS.title), 540, 84, 444, 37, gold);
  label(plain('Pip’s world jury'), 540, 157, 903, 74, '#ffffff');
  c.save();
  c.beginPath();
  c.roundRect(60, 222, 960, 515, 44);
  c.clip();
  c.drawImage(art, 60, 222, 960, 515);
  c.restore();
  for (let i = 0; i < picture.total; i++) star(c, 440 + 100 * i, 813, 38, i < picture.score);
  label(plain('Correct predictions: {n} of {total}.', { n: picture.score, total: picture.total }), 540, 905, 880, 45, cream);
  rule(962);
  const columns = [
    { label: plain('Generations'), value: picture.generations, colour: cream },
    { label: plain('Story points'), value: picture.stories, colour: '#ffffff' },
    { label: plain('World rank'), value: picture.rank, colour: '#8bf9df' },
  ];
  if (c.direction === 'rtl') columns.reverse();
  columns.forEach(({ label: name, value, colour }, i) => {
    const x = 226 + i * 314;
    label(value, x, 1045, 270, 84, colour);
    caption(name, x, 1125, 288, 34);
    if (i) {
      c.fillStyle = '#637ca8';
      c.fillRect(x - 158, 999, 2, 141);
    }
  });
  rule(1183);
  caption(plain('Practice only. No vote is cast, nothing is minted and no funds move.'), 540, 1247, 906, 34);
  const file = canvas.toDataURL('image/png');
  if (!file.startsWith('data:image/png;base64,')) throw new Error('Image unavailable');
  return file;
}

/** Nothing is prepared until the player opens the panel. Discard old
 * renders after a switch, closing, language change, replay or player lock.
 * @param {Scene} scene @param {string[]} captions */
export function picturePanel(scene, captions) {
  const picture = pictureFacts(scene);
  if (!picture) return null;
  const privacy = plain(CARD_WORDS.privacy);
  const summary = el('summary', { text: plain(CARD_WORDS.save), 'data-tip': privacy });
  const area = el('div', { class: 'jury-print' });
  const panel = /** @type {HTMLDetailsElement} */ (el('details', { class: 'jury-souvenir' }, [summary, area]));
  let revision = 0;
  panel.addEventListener('toggle', () => {
    revision++;
    area.replaceChildren();
    if (!panel.open || !panel.isConnected) return;
    const output = el('div', { class: 'jury-output' });
    const status = el('p', { role: 'status', 'aria-atomic': 'true' });
    /** @param {number} i */
    const image = i => /** @type {HTMLImageElement} */ (el('img', { alt: '', src: cover(i, picture) }));
    const images = captions.map((_, i) => image(i));
    /** @param {number} index */
    const select = async index => {
      const turn = ++revision;
      const current = () => turn === revision && panel.open && output.isConnected;
      output.replaceChildren();
      status.className = 'sr-only';
      status.textContent = '…';
      try {
        const file = await paint(images[index], picture);
        if (!current()) return;
        const alt = [plain(CARD_WORDS.title), plain('Pip’s world jury'), captions[index],
          plain('Correct predictions: {n} of {total}.', { n: picture.score, total: picture.total }),
          plain('Generations') + ' ' + picture.generations, plain('Story points') + ' ' + picture.stories,
          plain('World rank') + ' ' + picture.rank,
          plain('Practice only. No vote is cast, nothing is minted and no funds move.')].join(' · ');
        output.append(el('img', { class: 'jury-print-preview', src: file, alt, width: 1080, height: 1350 }),
          el('a', { class: 'btn primary', download: 'pip-practice-' + (index + 1) + '.png', href: file,
            'data-tip': privacy, text: plain(CARD_WORDS.download) }));
        status.textContent = plain(CARD_WORDS.download) + ' · ' + captions[index];
      } catch {
        if (!current()) return;
        status.className = '';
        status.textContent = plain(CARD_WORDS.error);
        output.append(el('button', { type: 'button', class: 'btn', text: plain('Try again'), 'data-tip': privacy,
          onclick: () => {
            if (!current()) return;
            const replacement = image(index);
            images[index].replaceWith(replacement);
            images[index] = replacement;
            area.querySelectorAll('input')[index]?.focus();
            select(index);
          } }));
      }
    };
    const choices = el('fieldset', {}, [
      el('legend', { text: plain(CARD_WORDS.choose) }),
      el('div', { class: 'jury-covers' }, captions.map((caption, i) => el('label', {}, [
        el('input', { type: 'radio', name: 'practice-cover', value: i, checked: i === 2, 'aria-label': caption,
          'data-tip': caption, onchange: () => select(i) }), images[i],
      ]))),
    ]);
    area.append(el('p', { class: 'soft', text: privacy }), choices, status, output);
    select(2);
  });
  return panel;
}
