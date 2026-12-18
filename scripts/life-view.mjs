// node scripts/life-view.mjs 186 > replay.html
// Each fresh run has its own genesis and world seed. To reproduce a saved run, use
// node scripts/life-view.mjs --from demo.json > replay.html
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { load } from './validator-runtime.mjs';
import { lifeDemo, verifyDemo } from './life-demo.mjs';

/** @param {string} cells */
function pack(cells) {
  // A pair of bits per cell preserves all three colours and empty space.
  const bytes = Buffer.alloc(cells.length / 4);
  for (let i = 0; i < cells.length; i++) bytes[i >> 2] |= Number(cells[i]) << (2 * (i % 4));
  return bytes.toString('base64');
}

/** Include only presentation fields from locally replayed blocks.
 * @param {Awaited<ReturnType<typeof lifeDemo>>['frames'][number]} frame */
function snapshot(frame) {
  const { height, tip, parent, at, votes, participants, work, beeps, bonded, earned, action } = frame;
  const { cells, side, generation, limit, ending, digest } = frame.world;
  return { height, tip, parent, at, votes, participants, work, beeps, bonded, earned, action,
    world: { cells: pack(cells), side, generation, limit, ending, digest } };
}

const [count = '186', path] = process.argv.slice(2);
const fromFile = count === '--from';
if (fromFile ? !path || process.argv.length !== 4 :
  path !== undefined || !/^[1-9]\d{0,2}$/.test(count) || Number(count) > 256) {
  console.error('Usage: node scripts/life-view.mjs [1–256 | --from FILE] > replay.html');
  process.exitCode = 1;
} else try {
  const template = readFileSync(new URL('./life-view.html', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const script = /<script>([\s\S]*?)<\/script>/.exec(template)?.[1];
  if (!script || !template.includes('%%SCRIPT_HASH%%') || !template.includes('%%FRAMES%%')) {
    throw new Error('Missing replay template fields.');
  }
  const hash = createHash('sha256').update(script).digest('base64');
  const demo = fromFile ? verifyDemo(load(path, 16 * 1024 * 1024)) : await lifeDemo(Number(count));
  const data = JSON.stringify(demo.frames.map(snapshot)).replaceAll('<', '\\u003c');
  process.stdout.write(template.replace('%%SCRIPT_HASH%%', hash).replace('%%FRAMES%%', () => data));
} catch {
  // Parsing errors can contain fragments of a misdirected operator file.
  console.error('Could not generate the replay. Check the template and simulated blocks.');
  process.exitCode = 1;
}
