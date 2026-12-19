import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { canScanInvite, scanInvite, saveInviteQr } from '../public/invite-qr.js';

// Fixtures stop at the size fields. The bitmap and detector stand in for
// native browser services, so these checks work in the offline release too.
const file = (hex, type = 'image/png') => new File([Buffer.from(hex, 'hex')], 'local', {type});
const png = file('89504e470d0a1a0a0000000d494844520000004000000040');
const jpg = file('ffd8ffe00008000102030405ffc00011080040004003012200', 'image/jpeg');
const webp = file('524946460000000057454250565038580a000000000000003f00003f0000', 'image/webp');

function browser(t) {
  const calls = { bitmaps: 0, closed: 0, reads: [], failures: 0 };
  const page = globalThis.document = Object.assign(new EventTarget(), {hidden:false});
  const win = globalThis.window = new EventTarget();
  globalThis.createImageBitmap = async () => {
    calls.bitmaps++;
    return {width:64, height:64, close() { calls.closed++; }};
  };
  globalThis.BarcodeDetector = class {
    static async getSupportedFormats() { return ['qr_code']; }
    constructor(options) { assert.deepEqual(options.formats, ['qr_code']); }
    async detect() { return [{rawValue:'first'}, {rawValue:'second'}]; }
  };
  t.after(() => {
    delete globalThis.createImageBitmap;
    delete globalThis.BarcodeDetector;
    delete globalThis.document;
    delete globalThis.window;
  });
  const start = (image = png, controller = new AbortController()) => {
    scanInvite(image, controller.signal, text => calls.reads.push(text), () => calls.failures++);
    return controller;
  };
  return {calls, page, win, start};
}

test('reads one result per selected PNG, JPEG or WebP and releases every bitmap', async t => {
  const {start, calls} = browser(t);
  assert.equal(canScanInvite(), true);
  for (const image of [png, jpg, webp]) start(image);
  await tick();
  assert.deepEqual(calls, { bitmaps:3, closed:3, reads:['first','first','first'], failures:0 });
});

test('missing browser capabilities, unsupported QR format and oversized images fail before decoding', async t => {
  const {start, calls} = browser(t);
  start(file('89504e470d0a1a0a0000000d494844520000100100000040'));
  start(file('ffd8ffe00008000102030405ffc00011080040ffff03012200', 'image/jpeg'));
  start(file('524946460000000057454250565038580a000000000000003f00003f1000', 'image/webp'));
  start(file('89504e47'));
  start(file('424d0000', 'image/bmp'));
  start({type:'image/png',size:8 * 1024 * 1024 + 1});
  BarcodeDetector.getSupportedFormats = async () => ['other'];
  start();
  await tick();
  delete globalThis.createImageBitmap;
  assert.equal(canScanInvite(), false);
  start();
  delete globalThis.BarcodeDetector;
  assert.equal(canScanInvite(), false);
  start();
  await tick();
  assert.deepEqual(calls, {bitmaps:0, closed:0, reads:[], failures:9});
});

test('native read errors, missing QR and oversized decoded images close without returning text', async t => {
  const {start, calls} = browser(t);
  BarcodeDetector.prototype.detect = async () => { throw Error('unavailable'); };
  start();
  await tick();
  BarcodeDetector.prototype.detect = async () => [];
  start();
  await tick();
  const make = globalThis.createImageBitmap;
  globalThis.createImageBitmap = async () => ({ ...await make(), width:4097 });
  BarcodeDetector.prototype.detect = async () => [{rawValue:'unexpected'}];
  start();
  await tick();
  assert.deepEqual(calls, {bitmaps:3, closed:3, reads:[], failures:3});
});

test('abort before selection or during image creation releases late results silently', async t => {
  const {start, calls} = browser(t);
  const old = new AbortController();
  old.abort();
  start(png, old);
  const pending = Promise.withResolvers();
  const make = globalThis.createImageBitmap;
  globalThis.createImageBitmap = async () => { await pending.promise; return make(); };
  const current = start();
  await tick();
  current.abort();
  pending.resolve();
  await tick();
  assert.deepEqual(calls, {bitmaps:1, closed:1, reads:[], failures:0});
});

test('closing or hiding the page during native detection releases the image and ignores late results', async t => {
  const {start, calls, page, win} = browser(t);
  for (const event of ['abort','pagehide','visibilitychange']) {
    const pending = Promise.withResolvers();
    BarcodeDetector.prototype.detect = () => pending.promise;
    const controller = start();
    await tick();
    if (event === 'abort') controller.abort();
    if (event === 'pagehide') win.dispatchEvent(new Event('pagehide'));
    if (event === 'visibilitychange') { page.hidden = true; page.dispatchEvent(new Event('visibilitychange')); }
    assert.equal(calls.closed, calls.bitmaps);
    pending.resolve([{rawValue:'late'}]);
    await tick();
  }
  assert.deepEqual(calls, {bitmaps:3, closed:3, reads:[], failures:0});
});

test('save fails cleanly when drawing or PNG export is unavailable', async t => {
  const canvas = { getContext: () => null };
  globalThis.document = { createElement: () => canvas };
  t.after(() => { delete globalThis.document; });
  await assert.rejects(saveInviteQr('local'), /drawing unavailable/);
  canvas.getContext = () => ({fillRect() {}});
  canvas.toBlob = cb => cb(null);
  await assert.rejects(saveInviteQr('local'), /image unavailable/);
});

test('leaving a ticket while its PNG is encoding prevents a later download', async t => {
  const controller = new AbortController();
  const created = [];
  let finish;
  const canvas = {
    getContext: () => ({ fillRect() {} }),
    toBlob(done) { finish = done; }
  };
  globalThis.document = { createElement: name => { created.push(name); return canvas; } };
  t.after(() => { delete globalThis.document; });
  const saving = saveInviteQr('local', controller.signal);
  controller.abort();
  finish(new Blob());
  await saving;
  await saveInviteQr('closed', controller.signal);
  assert.deepEqual(created, ['canvas']);
});
