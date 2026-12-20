// One operator's read-only transport and block observations. Agreement between
// these endpoints cannot establish provider independence or authorize a trial.
import { pathToFileURL } from 'node:url';
import { TRIAL_CHAIN, isTrialHeight } from './dao-trial.mjs';
import { template } from './dao-network-review.mjs';
import { endpoint } from './dao-state.mjs';

const usage = 'Usage: node scripts/dao-network-observe.mjs --rpc HTTPS --rest HTTPS --first HEIGHT --second HEIGHT';
const unavailable = 'Observation incomplete. Check the two services, heights and UTC day.';
const maxBytes = 4 * 1024 * 1024;
/** @typedef {(url: string, init: RequestInit) => Promise<Response>} Fetch */

/** @param {string[]} args */
function inputs(args) {
  /** @type {Record<string, string>} */
  const flags = {};
  if (args.length !== 8) throw Error();
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i];
    if (!['--rpc', '--rest', '--first', '--second'].includes(key) || Object.hasOwn(flags, key)) throw Error();
    flags[key] = args[i + 1];
  }
  const first = flags['--first'], second = flags['--second'];
  if (!isTrialHeight(first) || !isTrialHeight(second) || BigInt(first) >= BigInt(second)) throw Error();
  return { rpc: endpoint(flags['--rpc']), rest: endpoint(flags['--rest']), first, second };
}

/** @param {unknown} value */
function row(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error();
  return /** @type {Record<string, unknown>} */ (value);
}

/** @param {Fetch} get @param {string} url @param {string} [height] */
async function read(get, url, height) {
  const signal = AbortSignal.timeout(15_000);
  const response = await get(url, {
    method: 'GET', redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
    headers: height ? { 'x-cosmos-block-height': height } : {}, signal,
  });
  const reported = response.headers.get('x-cosmos-block-height');
  if (response.status !== 200 || response.redirected || !response.body ||
      (height && reported !== null && reported !== height) || Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel();
    throw Error();
  }
  // Count decoded bytes even for compressed or chunked replies.
  const reader = response.body.getReader(), chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) { await reader.cancel(); throw Error(); }
    chunks.push(value);
  }
  signal.throwIfAborted();
  const data = row(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))));
  if ('error' in data || 'code' in data) throw Error();
  return data;
}

/** @param {unknown} blockId @param {boolean} rest */
function id(blockId, rest) {
  const { hash } = row(blockId);
  if (typeof hash !== 'string') throw Error();
  if (/^[A-Fa-f0-9]{64}$/.test(hash) && !/^0+$/.test(hash)) return hash.toLowerCase();
  if (!rest || hash.length !== 44) throw Error();
  const bytes = Buffer.from(hash, 'base64');
  if (bytes.length !== 32 || bytes.toString('base64') !== hash || !bytes.some(Boolean)) throw Error();
  return bytes.toString('hex');
}

// Keep nanoseconds until both services agree. The offline review records whole seconds.
/** @param {unknown} value */
function utc(value) {
  const match = typeof value === 'string' && /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/.exec(value);
  if (!match || new Date(match[1] + 'Z').toISOString() !== match[1] + '.000Z') throw Error();
  return match[1] + '.' + (match[2] || '').padEnd(9, '0') + 'Z';
}

/** @param {unknown} header @param {string} height */
function blockTime(header, height) {
  const h = row(header);
  if (h.chain_id !== TRIAL_CHAIN || h.height !== height) throw Error();
  return utc(h.time);
}

/** @param {ReturnType<typeof inputs>} source @param {string} height @param {Fetch} get */
async function observeBlock(source, height, get) {
  const rpc = await read(get, source.rpc + '/commit?height=' + height);
  const signed = row(row(rpc.result).signed_header), commit = row(signed.commit);
  const time = blockTime(signed.header, height), rpcId = id(commit.block_id, false);
  if (commit.height !== height) throw Error();
  const rest = await read(get, source.rest + '/cosmos/base/tendermint/v1beta1/blocks/' + height, height);
  const restId = id(rest.block_id, true);
  const blocks = [rest.sdk_block, rest.block].filter(b => b != null);
  if (!blocks.length || restId !== rpcId || blocks.some(b => blockTime(row(b).header, height) !== time)) throw Error();
  return { time, facts: { rpcHeight: height, rpcId, rpcTime: time.slice(0, 19) + 'Z', restHeight: height, restId } };
}

/** @param {string[]} args @param {Fetch} [get] @param {() => Date} [now] */
export async function observeNetwork(args, get = fetch, now = () => new Date()) {
  let source;
  try { source = inputs(args); } catch { throw Error(usage); }
  try {
    const first = await observeBlock(source, source.first, get);
    const second = await observeBlock(source, source.second, get);
    const at = utc(now().toISOString());
    if (first.facts.rpcId === second.facts.rpcId || first.facts.rpcTime >= second.facts.rpcTime ||
        first.time.slice(0, 10) !== at.slice(0, 10) || second.time > at) throw Error();
    return {
      ...template().A, observedAt: at.slice(0, 19) + 'Z',
      rpcHttps: 'confirmed', restHttps: 'confirmed', rpcChainId: TRIAL_CHAIN, restChainId: TRIAL_CHAIN,
      first: first.facts, second: second.facts,
    };
  } catch { throw Error(unavailable); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(await observeNetwork(process.argv.slice(2)), null, 2));
  } catch (error) {
    const invalid = error instanceof Error && error.message === usage;
    console.error(invalid ? usage : unavailable);
    process.exitCode = invalid ? 2 : 1;
  }
}
