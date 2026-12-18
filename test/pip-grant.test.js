import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { convertBits, encode, withPrefix } from '../public/bech32.js';
import { createPipGrant } from '../server/pip-grant.js';

// Fictional account bytes only. No signing, contact with a node or settings from the host.
const address = (byte, n = 20) => encode('neutron', convertBits(new Uint8Array(n).fill(byte), 8, 5, true));
const faucet = address(1), wallet = address(2), contract = address(3, 32);
const cosmos = withPrefix(wallet, 'cosmos');
const denom = `factory/${contract}/udukat`;
const rest = 'https://pion.example';
const settings = { PIP_GRANT_REST_URL: rest, PIP_GRANT_FAUCET: faucet, PIP_GRANT_CONTRACT: contract };
const day = '2031-02-13', hash = 'a4'.repeat(32);
const now = () => new Date(day + 'T12:00:00Z');
const unavailable = promise => assert.rejects(promise, error => {
  assert.equal(error.message, 'Grant verification unavailable.');
  assert.equal(error.cause, undefined);
  assert.deepEqual(Object.keys(error), []);
  return true;
});
const transfer = (recipient, amount) => ({ type: 'transfer', attributes: [
  { key: 'sender', value: faucet }, { key: 'recipient', value: recipient }, { key: 'amount', value: amount },
] });

function ledger() {
  const header = { chain_id: 'pion-1', height: '401', time: day + 'T11:59:58.123456789Z' };
  const message = { '@type': '/cosmos.bank.v1beta1.MsgSend', from_address: faucet, to_address: wallet,
    amount: [{ amount: '1000000', denom }] };
  const fee = { payer: '', granter: '', amount: [{ denom: 'untrn', amount: '5000' }] };
  const tx = { body: { memo: 'pip-grant/v1/' + day, messages: [message], extension_options: [], non_critical_extension_options: [] },
    auth_info: { fee, tip: null } };
  const receipt = { code: 0, height: '400', timestamp: day + 'T11:59:57Z', txhash: hash,
    tx: { '@type': '/cosmos.tx.v1beta1.Tx', ...tx },
    events: [transfer(address(4), '5000untrn'), { type: 'message' }, transfer(wallet, '1000000' + denom)] };
  const latest = { block: { header } }, history = { txs: [tx], tx_responses: [receipt] };
  const calls = [];
  const grant = createPipGrant(settings, { now, fetchImpl: async (url, opts) => {
    calls.push({ url: new URL(url), opts });
    return Response.json(calls.length === 1 ? latest : history);
  } });
  return { grant, calls, latest, history, header, receipt, tx, message, fee };
}

test('Pip grants are off by default, with no fallback to another configured chain', () => {
  assert.equal(createPipGrant({ CHAIN_REST_URL: rest }), null);
  for (const key of Object.keys(settings)) assert.throws(() => createPipGrant({ ...settings, [key]: '' }), /PIP_GRANT/);
  for (const url of [
    'http://pion.example', 'https://localhost', 'https://server.local', 'https://metadata.google.internal',
    'https://127.0.0.1', 'https://[::1]', 'https://0x7f000001', 'https://somebody@pion.example',
    rest + '/query', rest + ':9000', rest + '#hash', rest + '?debug', rest + '\n',
  ]) assert.throws(() => createPipGrant({ ...settings, PIP_GRANT_REST_URL: url }), /PIP_GRANT_REST_URL/);
  for (const bad of [cosmos, contract, wallet.toUpperCase(), address(0), wallet + 'x']) {
    assert.throws(() => createPipGrant({ ...settings, PIP_GRANT_FAUCET: bad }), /PIP_GRANT_FAUCET/);
  }
  for (const bad of [wallet, contract + 'x', address(0, 32), address(1, 31), contract.toUpperCase()]) {
    assert.throws(() => createPipGrant({ ...settings, PIP_GRANT_CONTRACT: bad }), /PIP_GRANT_CONTRACT/);
  }
});

test('invalid, self-directed or out-of-day requests send nothing', async () => {
  const { grant, calls } = ledger();
  for (const candidate of [faucet, withPrefix(faucet, 'cosmos'), address(0), withPrefix(wallet, 'osmo'),
    wallet.toUpperCase(), wallet + 'x', contract, hash, null]) assert.equal(await grant.check(candidate, day), null);
  for (const date of ['2031-02-12', '2031-02-14', day + 'T12:00:00Z', '', null]) assert.equal(await grant.check(wallet, date), null);
  assert.equal(calls.length, 0);
});

test('the verified account in either prefix yields the indexed testnet receipt with read-only requests', async () => {
  for (const proof of [wallet, cosmos]) {
    const { grant, calls, latest, history, receipt, fee } = ledger();
    if (proof === cosmos) {
      latest.sdk_block = latest.block;
      delete latest.block;
      fee.payer = faucet;
      history.tx_responses.unshift({ ...receipt, txhash: 'b'.repeat(64), code: 5 });
      history.txs.unshift(history.txs[0]);
    }
    assert.equal(grant.chainId, 'pion-1');
    assert.equal(await grant.check(proof, day), hash.toUpperCase());
    assert.equal(calls.length, 2);
    for (const { url, opts } of calls) {
      assert.equal(url.origin, rest);
      assert.equal(opts.method, 'GET');
      assert.equal(opts.redirect, 'error');
      assert.equal(opts.credentials, 'omit');
      assert.equal(opts.cache, 'no-store');
      assert.ok(opts.signal instanceof AbortSignal);
      assert.equal(opts.body, undefined);
    }
    assert.equal(calls[0].url.href, rest + '/cosmos/base/tendermint/v1beta1/blocks/latest');
    assert.equal(calls[1].url.pathname, '/cosmos/tx/v1beta1/txs');
    const query = calls[1].url.searchParams;
    assert.equal(query.get('query'), `transfer.sender='${faucet}' AND transfer.recipient='${wallet}' AND tx.height<401`);
    assert.equal(query.get('order_by'), 'ORDER_BY_DESC');
    assert.equal(query.get('limit'), '10');
  }
});

test('a stale, malformed or wrong-chain head stops before any wallet lookup', async () => {
  for (const change of [{ chain_id: 'neutron-1' }, { height: '0' }, { height: 401 }, { height: '1.1' },
    { height: '9223372036854775808' }, { height: '1' },
    { time: day + 'T12:00:40Z' }, { time: day + 'T11:54:59Z' }, { time: 'invalid' }]) {
    const { grant, calls, header } = ledger();
    Object.assign(header, change);
    await unavailable(grant.check(wallet, day));
    assert.equal(calls.length, 1);
  }
  const { grant, calls, latest, header } = ledger();
  latest.sdk_block = { header: { ...header, height: '399' } };
  await unavailable(grant.check(wallet, day));
  assert.equal(calls.length, 1);
});

test('malformed or inconsistent LCD rows make the whole lookup unavailable', async () => {
  for (const change of [{ code: undefined }, { code: '0' }, { code: -3 }, { height: '0' }, { height: '-1' }, { height: '0400' },
    { events: null }, { events: [{ type: 'transfer', attributes: {} }] }, { tx: null },
    { timestamp: day + 'T03:04:05-08:00' }, { txhash: hash.slice(1) }, { txhash: 'z'.repeat(64) }, { txhash: null }]) {
    const { grant, receipt } = ledger();
    Object.assign(receipt, change);
    await unavailable(grant.check(wallet, day));
  }
  for (const mutate of [
    x => x.receipt.tx.body = { ...x.tx.body, messages: [] },
    x => x.receipt.tx.auth_info = {}, x => x.receipt.tx['@type'] = '/other.Tx',
    x => x.tx.body.messages = null, x => x.fee.amount = null,
    x => x.history.txs.pop(), x => { x.history.txs = Array(11).fill(x.tx); x.history.tx_responses = Array(11).fill(x.receipt); },
    x => { x.history.txs.push(x.tx); x.history.tx_responses.push({}); },
  ]) {
    const x = ledger();
    mutate(x);
    await unavailable(x.grant.check(wallet, day));
  }
});

test('valid empty results and failed, unconfirmed or older transactions return no match', async () => {
  const empty = ledger();
  empty.history.txs = [];
  empty.history.tx_responses = [];
  assert.equal(await empty.grant.check(wallet, day), null);
  for (const change of [{ code: 12 }, { height: '401' }, { height: '402' }, { timestamp: day + 'T11:59:59Z' },
    { timestamp: '2031-02-12T23:59:59Z' }]) {
    const { grant, receipt } = ledger();
    Object.assign(receipt, change);
    assert.equal(await grant.check(wallet, day), null);
  }
  const { latest, history } = ledger();
  let tomorrow = false;
  const midnight = createPipGrant(settings, {
    now: () => tomorrow ? new Date('2031-02-14T00:00:00Z') : now(),
    fetchImpl: async url => { tomorrow = !url.endsWith('latest'); return Response.json(tomorrow ? history : latest); },
  });
  assert.equal(await midnight.check(wallet, day), null);
});

test('a transfer event, a prefix match or a transaction hash alone never grants access', async () => {
  for (const mutate of [
    x => x.message.from_address = address(6), x => x.message.to_address = cosmos,
    x => x.message['@type'] = '/cosmos.authz.v1beta1.MsgExec',
    x => x.message.amount[0].denom = 'udukat', x => x.message.amount[0].denom = 'factory/' + address(8, 32) + '/udukat',
    x => x.message.amount[0].amount = '999999', x => x.message.amount[0].amount = '1000001',
    x => x.message.amount[0].amount = 1000000, x => x.message.amount.push({ denom: 'untrn', amount: '1' }),
    x => x.tx.body.memo += ' extra', x => x.tx.body.messages.push(x.message), x => x.tx.body.extension_options.push({}),
    x => x.tx.body.non_critical_extension_options.push({}), x => x.tx.auth_info.tip = { tipper: wallet },
    x => x.fee.payer = wallet, x => x.fee.granter = wallet, x => x.fee.amount[0].denom = denom,
    x => x.receipt.events.pop(), x => x.receipt.events.push(transfer(wallet, '1000000' + denom)),
    x => x.receipt.events.push(transfer(address(4), '5000untrn')),
    x => x.receipt.events[0].attributes[0].value = wallet,
    x => x.receipt.events[2].attributes[0].value = wallet, x => x.receipt.events[2].attributes[2].value = '1' + denom,
    x => x.receipt.events[2].attributes.push({ key: 'sender', value: faucet }),
  ]) {
    const x = ledger();
    mutate(x);
    assert.equal(await x.grant.check(wallet, day), null, String(mutate));
  }
});

test('transport errors, timeouts, malformed JSON and excessive results produce one sanitised outage error', async () => {
  const { latest, history } = ledger();
  for (const fail of [() => { throw new Error(rest + '/query/' + wallet); }, () => new Response(null, { status: 302 }),
    () => { throw new DOMException('Timed out at ' + rest, 'TimeoutError'); },
    () => Response.json(history, { status: 503 }), () => new Response('{'), () => Response.json(null),
    () => Response.json({ ...history, code: 14 }), () => Response.json({ ...history, error: wallet }),
    () => Response.json({ txs: [] }), () => Response.json({ ...history, padding: 'x'.repeat(2 ** 21) })]) {
    for (const unavailableAtHead of [true, false]) {
      const grant = createPipGrant(settings, { now, fetchImpl: async url =>
        !unavailableAtHead && url.endsWith('latest') ? Response.json(latest) : fail() });
      await unavailable(grant.check(wallet, day));
    }
  }
});

test('the offline CLI plans one unsigned pion-1 grant for today from public addresses alone', () => {
  const path = fileURLToPath(new URL('../scripts/pip-grant.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [path, ...args], { encoding: 'utf8',
    env: { PATH: '', PIP_GRANT_CONTRACT: contract, PIP_GRANT_FAUCET: faucet } });
  const utcDay = () => new Date().toISOString().slice(0, 10);
  let today = utcDay(), result = run(cosmos, today);
  if (result.status && today !== utcDay()) { today = utcDay(); result = run(cosmos, today); }
  assert.equal(result.status, 0, result.stderr);
  const tx = JSON.parse(result.stdout);
  assert.deepEqual(tx.body.messages, [ledger().message]);
  assert.equal(tx.body.memo, 'pip-grant/v1/' + today);
  assert.deepEqual(tx.auth_info, { signer_infos: [], fee: { amount: [{ amount: '5000', denom: 'untrn' }],
    gas_limit: '200000', payer: '', granter: '' } });
  assert.deepEqual(tx.signatures, []);
  for (const args of [[wallet, '2000-01-01'], [faucet, today], [cosmos, today, wallet], [hash, today]]) {
    const invalid = run(...args);
    assert.equal(invalid.status, 1);
    assert.equal(invalid.stdout, '');
    assert.equal(invalid.stderr.includes(args[0]), false);
  }
});
