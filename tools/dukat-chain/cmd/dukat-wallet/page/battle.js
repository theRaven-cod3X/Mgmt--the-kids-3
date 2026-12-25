// How two companies meet. No luck and no clock: the same companies on the same ground always end the same way. All numbers
// are whole, so that a chain could work out the same battle later. march.js says who meets whom, and why.

export const WIDE = 10, DEEP = 12, ROWS = 4; // squares of the field, and how many rows each side draws up in
export const MOST = WIDE * ROWS;
/** `beats` is whom they hit half as hard again, `reach` how far they hit on even ground, `step` how far they go in a round. */
export const ARMS = {
  s: { name: 'Spears', one: 'spear', beats: 'r', reach: 1, step: 1, hits: 260 },
  b: { name: 'Bows', one: 'bow', beats: 's', reach: 4, step: 1, hits: 150 },
  r: { name: 'Riders', one: 'rider', beats: 'b', reach: 1, step: 2, hits: 270 },
};
const HEART = 1000, HOLDS = 125, LOOSE = 90, BEATS = 150, SLOPE = 15, HOME = 120, LAST = 40;
/** The kinds of ground, seen from the attackers, who come from below. A number is how high a square lies. */
export const FIELDS = {
  plain: { name: 'Flat meadow', about: 'Nobody stands higher, except on one small mound on your left.', at: (x, y) => (x >= 1 && x <= 3 && y >= 9 && y <= 10 ? 1 : 0) },
  hill: { name: 'Hill', about: 'They stand uphill. A shoulder on your right is as high as their feet.', at: (x, y) => (y < 3 ? 2 : y < 5 ? 1 : x >= 7 && y >= 8 && y <= 10 ? 1 : 0) },
  ridge: { name: 'Ridge', about: 'A ridge lies between you. Whoever stands on it hits harder.', at: (x, y) => (y === 5 || y === 6 ? 2 : y === 4 || y === 7 ? 1 : 0) },
  valley: { name: 'Valley', about: 'High banks on both sides, low ground in the middle.', at: (x) => [2, 2, 1, 0, 0, 0, 0, 1, 2, 2][x] },
  steps: { name: 'Old terraces', about: 'The ground rises to your left in three steps.', at: (x) => (x < 3 ? 3 : x < 5 ? 2 : x < 7 ? 1 : 0) },
};
/** A company as it stands: one letter for each square, `.` for an empty one, the front row first. */
export const EMPTY = '.'.repeat(MOST);
export const drawn = (form) => typeof form === 'string' && form.length === MOST && /^[.sbr]*$/.test(form);
export const count = (form) => { const n = { s: 0, b: 0, r: 0 }; for (const c of form) if (c !== '.') n[c]++; return n; };
export const total = (n) => n.s + n.b + n.r;

const near = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
/** If two or three friends touch somebody, corners too. It is the rule of the streets. */
export const firm = (friends) => friends === 2 || friends === 3;
/** How many friends touch each square of a company that is being drawn up. */
export const friends = (form, k) => { let n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = k % WIDE + a, y = Math.floor(k / WIDE) + b; if ((a || b) && x >= 0 && y >= 0 && x < WIDE && y < ROWS && form[y * WIDE + x] !== '.') n++; } return n; };

/** Plays a battle. `ours` come from below and `theirs` hold the ground, as companies. `field` is a kind of ground.
 * Returns `{ won, rounds, fell }`: whether the attackers win, what each round looked like, and who gave way on each side.
 * Nobody dies. Who has no heart left gives way and leaves the field. */
export function fight(ours, theirs, field) {
  const { at } = FIELDS[field], all = [];
  [...ours].forEach((kind, k) => { if (kind !== '.') all.push({ id: all.length, side: 0, kind, x: k % WIDE, y: DEEP - ROWS + Math.floor(k / WIDE), heart: HEART }); });
  [...theirs].forEach((kind, k) => { if (kind !== '.') all.push({ id: all.length, side: 1, kind, x: WIDE - 1 - k % WIDE, y: ROWS - 1 - Math.floor(k / WIDE), heart: HEART }); });
  const began = [0, 1].map((s) => all.filter((u) => u.side === s).length), stood = (s) => all.filter((u) => u.side === s && u.heart > 0).length;
  const rounds = [], show = (hits = []) => rounds.push({ hits, all: all.map((u) => ({ x: u.x, y: u.y, heart: Math.max(0, u.heart) })) });
  const broken = (s) => stood(s) * 10 <= began[s] * 3; // a side goes home when only three in ten are left
  show();
  while (rounds.length <= LAST && !broken(0) && !broken(1)) {
    const up = all.filter((u) => u.heart > 0), hits = [], hurt = new Map(), busy = new Set();
    for (const u of up) {
      const { reach, hits: base, beats } = ARMS[u.kind];
      let to = null, best = Infinity;
      for (const o of up) {
        if (o.side === u.side) continue;
        const far = near(u, o), lift = at(u.x, u.y) - at(o.x, o.y);
        if (far > (reach > 1 ? Math.max(2, reach + lift) : reach)) continue; // from a hill a bow reaches one square farther for each step
        const score = far * 10000 + (beats === o.kind ? 0 : 5000) + o.heart; // the closest, then whom they beat, then the weakest
        if (score < best) { best = score; to = o; }
      }
      if (!to) continue;
      busy.add(u.id);
      const mates = up.reduce((n, o) => n + (o !== u && o.side === u.side && near(u, o) === 1 ? 1 : 0), 0), lift = at(u.x, u.y) - at(to.x, to.y);
      const much = Math.floor(base * (firm(mates) ? HOLDS : LOOSE) * (beats === to.kind ? BEATS : 100) * (100 + SLOPE * lift) * (u.side ? HOME : 100) / 1e8);
      hits.push([u.id, to.id]); hurt.set(to.id, (hurt.get(to.id) || 0) + much);
    }
    for (const [id, much] of hurt) all[id].heart -= much;
    // Whoever hit nobody goes on. A side that holds the ground waits until somebody comes close or hits it.
    const now = all.filter((u) => u.heart > 0), taken = new Set(now.map((u) => u.y * WIDE + u.x));
    now.sort((a, b) => a.side - b.side || (a.side ? b.y - a.y : a.y - b.y) || a.x - b.x);
    for (const u of now) {
      if (busy.has(u.id)) continue;
      const foes = now.filter((o) => o.side !== u.side); if (!foes.length) break;
      let to = foes[0]; for (const o of foes) if (near(u, o) < near(u, to) || (near(u, o) === near(u, to) && ARMS[u.kind].beats === o.kind && ARMS[u.kind].beats !== to.kind)) to = o;
      const far = near(u, to); if (u.side && far > 3 && !hurt.size) continue;
      for (let k = 0; k < (far <= 5 ? ARMS[u.kind].step : 1) && near(u, to) > 1; k++) { // in step until the last few squares
        const dy = Math.sign(to.y - u.y), dx = near(u, to) > 3 ? 0 : Math.sign(to.x - u.x);
        const ways = [[dx, dy], [0, dy], [dx, 0], [1, dy], [-1, dy], [Math.sign(to.x - u.x), 0]].filter(([a, b]) => a || b);
        const go = ways.find(([a, b]) => { const x = u.x + a, y = u.y + b; return x >= 0 && y >= 0 && x < WIDE && y < DEEP && !taken.has(y * WIDE + x) && near({ x, y }, to) <= near(u, to); });
        if (!go) break;
        taken.delete(u.y * WIDE + u.x); u.x += go[0]; u.y += go[1]; taken.add(u.y * WIDE + u.x);
      }
    }
    show(hits);
  }
  const fell = [0, 1].map((s) => { const n = { s: 0, b: 0, r: 0 }; for (const u of all) if (u.side === s && u.heart <= 0) n[u.kind]++; return n; });
  return { won: broken(1) && !broken(0), rounds, fell, who: all.map(({ side, kind }) => ({ side, kind })) };
}

/** Draws up a company from the fighters there are, with the riders at the sides, spears in front and bows behind.
 * `open` leaves gaps, so that more of them have two or three friends beside them. */
export function drawUp(n, open = false) {
  const form = [...EMPTY], left = { ...n }, put = (kind, squares) => { for (const k of squares) if (left[kind] > 0 && form[k] === '.') { form[k] = kind; left[kind]--; } };
  const middle = [4, 5, 3, 6, 2, 7, 1, 8, 0, 9], row = (y, holes) => middle.filter((x) => !holes || x % 3 !== 2).map((x) => y * WIDE + x);
  put('r', [0, 9, 10, 19, 1, 8, 11, 18]);
  if (open) { put('s', [...row(0, true), ...row(1, true)]); put('b', [...row(3, true), ...row(2, true)]); }
  put('s', [...row(0), ...row(1), ...row(2), ...row(3)]); put('b', [...row(3), ...row(2), ...row(1), ...row(0)]); put('r', [...row(1), ...row(2), ...row(3), ...row(0)]);
  return form.join('');
}
