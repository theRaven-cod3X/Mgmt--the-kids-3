import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageMotion, pageTurns } from '../public/page-turn.js';

test('questions and the book follow the reader, and controls on a board stay put', () => {
  for (const to of ['manual','new','matters']) {
    const next = pageMotion('home', to, 'forward', false);
    assert.ok(next.x > 0 && next.duration < 250);
    assert.equal(pageMotion('home', to, 'back', false).x, -next.x);
    assert.equal(pageMotion('home', to, 'forward', true).x, -next.x);
    assert.equal(pageMotion('home', to, 'back', true).x, next.x);
    assert.equal(pageMotion('home', to, 'jump', false).x, 0);
  }
  for (const route of ['play','practice','home']) {
    const motion = pageMotion('games', route, 'forward', false);
    assert.equal(motion.x || motion.y, 0);
  }
  assert.ok(pageMotion('credits', 'friends', 'forward', false).y > 0);
  assert.ok(pageMotion('friends', 'credits', 'back', false).y < 0);
  for (const route of ['who','pip','pin']) assert.equal(pageMotion('new', route, 'forward', false), null);
  assert.equal(pageMotion('pip','home','forward',false), null);
});

test('on a phone the next page comes in over the whole width, and a result keeps its board', () => {
  for (const to of ['manual', 'new', 'home', 'play', 'credits']) {
    const next = pageMotion('games', to, 'forward', false, 390);
    assert.deepEqual([next.x, next.y], [390, 0]);
    assert.ok(next.duration < 250);
    assert.equal(pageMotion('games', to, 'back', false, 390).x, -390);
    assert.equal(pageMotion('games', to, 'forward', true, 390).x, -390);
    assert.equal(pageMotion('games', to, 'jump', false, 390).x, 0);
  }
  assert.equal(pageMotion('manual', 'manual', 'forward', false, 390).x, 390);
  assert.equal(pageMotion('new', 'new', 'back', false, 390).x, -390);
  assert.equal(pageMotion('gallery', 'gallery', 'forward', false, 390).x, 0);
  assert.equal(pageMotion('play', 'practice', 'forward', false, 390).x, 0);
  for (const route of ['who', 'pip', 'pin']) assert.equal(pageMotion('new', route, 'forward', false, 390), null);
});

test('drawing is synchronous and only the incoming page can animate, even on a quick handoff', () => {
  let route = 'home', allowed = true, drawn = 0, cancelled = 0;
  const animations = [];
  const page = {
    querySelector: () => null,
    animate(frames, opts) {
      animations.push({ route, frames, opts });
      return { cancel() { cancelled++; } };
    },
  };
  const view = { firstElementChild: null, ownerDocument: { dir: 'ltr' }, scrollTop: 0, closest: () => null };
  const presenter = pageTurns(view, () => route, () => allowed);
  const open = to => presenter.turn(() => {
    route = to; drawn++;
    view.firstElementChild = page;
  });
  presenter.head('back');
  open('manual');
  assert.equal(drawn, 1);
  assert.match(animations[0].frames[0].transform, /translate\(-/);
  assert.equal(animations[0].route, 'manual');
  open('who');
  assert.equal(cancelled, 1);
  assert.equal(animations.length, 1);
  allowed = false;
  open('games');
  assert.equal(drawn, 3);
  assert.equal(animations.length, 1);
  allowed = true;
  view.scrollTop = 33;
  presenter.turn(() => open('gallery'));
  assert.equal(animations.length, 2);
  assert.equal(animations[1].frames[0].transform, undefined);
  assert.equal(view.scrollTop, 33);
  presenter.stop();
  assert.equal(cancelled, 2);
  assert.throws(() => presenter.turn(() => { throw Error('draw'); }), /draw/);
  presenter.turn(() => { view.firstElementChild = {}; });
  assert.equal(animations.length, 2);
});
