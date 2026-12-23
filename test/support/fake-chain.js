// A pretend Cosmos chain for tests: the REST calls the game uses, with the checks a real chain makes.
// It decodes each transaction, checks the signature against SIGN_MODE_DIRECT's sign document (and that s is low),
// the account's sequence, the fee, and that only a cw4-group contract's admin may change its members, directly or
// through an authz grant (MsgExec) that allows update_members on that one contract.
import http from 'node:http';
import { createPublicKey, verify } from 'node:crypto';
import { decodeTx, signDoc, txHash } from '../../server/cosmos/tx.js';
import { addressFromPublicKey } from '../../server/dao.js';
import { isLowS } from '../../server/cosmos/keys.js';

const SPKI = Buffer.from('3036301006072a8648ce3d020106052b8104000a032200', 'hex');

export async function startFakeChain({ chainId = 'provider', prefix = 'cosmos', denom = 'uatom', minGasPrice = 0.005 } = {}) {
  const accounts = new Map(), txs = new Map(), contracts = new Map(), grants = new Map();
  let height = 100, nextNumber = 7;
  const chain = {
    accounts, txs, contracts, grants, broadcasts: 0,
    // What happens to the next accepted transactions: 'include' puts each in a block at once; 'hold' keeps them out of
    // sight until release(); 'lose' accepts them and forgets them, as a node that drops its waiting list does.
    mode: 'include', held: new Map(),
    /** Puts the held transactions into blocks; with a code, they fail there. */
    release(code = 0) { for (const [hash, tx] of chain.held) txs.set(hash, { ...tx, height: ++height, code }); chain.held.clear(); },
    // a ContractExecutionAuthorization: granter lets grantee call these message keys on this contract
    grant(granter, grantee, contract, keys = ['update_members']) { grants.set(`${granter}|${grantee}|${contract}`, new Set(keys)); },
    revoke(granter, grantee, contract) { grants.delete(`${granter}|${grantee}|${contract}`); },
    // a GenericAuthorization: grantee may send this message type for granter, on anything
    generic: new Map(),
    grantGeneric(granter, grantee, msgType = '/cosmwasm.wasm.v1.MsgExecuteContract') { chain.generic.set(`${granter}|${grantee}`, msgType); },
    fund(address) { accounts.set(address, { number: nextNumber++, sequence: 0 }); },
    contract(address, admin, members = []) { contracts.set(address, { admin, members: new Map(members.map((m) => [m, 1])) }); },
  };
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : null;
    const url = new URL(req.url, 'http://x');
    const json = (status, data) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
    let m;
    if ((m = url.pathname.match(/^\/cosmos\/auth\/v1beta1\/accounts\/(\w+)$/))) {
      const a = accounts.get(m[1]);
      return a ? json(200, { account: { '@type': '/cosmos.auth.v1beta1.BaseAccount', address: m[1], pub_key: null, account_number: String(a.number), sequence: String(a.sequence) } })
        : json(404, { code: 5, message: `account ${m[1]} not found` });
    }
    if (url.pathname === '/cosmos/tx/v1beta1/simulate') {
      const tx = decodeTx(Buffer.from(body.tx_bytes, 'base64'));
      return json(200, { gas_info: { gas_wanted: '0', gas_used: String(60_000 + 15_000 * tx.messages.length) } });
    }
    if (url.pathname === '/cosmos/tx/v1beta1/txs' && req.method === 'POST') {
      chain.broadcasts++;
      const bytes = Buffer.from(body.tx_bytes, 'base64'), tx = decodeTx(bytes), hash = txHash(bytes);
      const refuse = (code, log) => json(200, { tx_response: { txhash: hash, code, raw_log: log } });
      const signer = addressFromPublicKey(tx.signer.publicKey, prefix), account = accounts.get(signer);
      if (!account) return refuse(9, `${signer} does not exist on chain`);
      if (tx.signer.mode !== 1) return refuse(4, 'unsupported sign mode');
      if (BigInt(account.sequence) !== tx.signer.sequence) return refuse(32, 'account sequence mismatch');
      const doc = signDoc({ bodyBytes: tx.bodyBytes, authInfoBytes: tx.authInfoBytes, chainId, accountNumber: BigInt(account.number) });
      const key = createPublicKey({ key: Buffer.concat([SPKI, tx.signer.publicKey]), format: 'der', type: 'spki' });
      if (tx.signatures.length !== 1 || !isLowS(tx.signatures[0]) || !verify('sha256', doc, { key, dsaEncoding: 'ieee-p1363' }, tx.signatures[0])) return refuse(4, 'signature verification failed');
      const paid = tx.fee.amount.find((c) => c.denom === denom);
      if (!paid || Number(paid.amount) < Math.ceil(Number(tx.fee.gasLimit) * minGasPrice)) return refuse(13, 'insufficient fees');
      if (tx.memo.length > 256) return refuse(12, 'memo too long');
      const execute = (msg, sender) => {
        const contract = contracts.get(msg.contract);
        if (!contract) return 'no such contract';
        if (!msg.msg.update_members) return 'unknown variant';
        if (contract.admin !== sender) return 'Caller is not admin';
        for (const add of msg.msg.update_members.add) contract.members.set(add.addr, add.weight);
        for (const gone of msg.msg.update_members.remove) contract.members.delete(gone); // remove is applied after add, as in cw4-group
        return null;
      };
      for (const msg of tx.messages) {
        if (msg.typeUrl === '/cosmos.authz.v1beta1.MsgExec') {
          if (msg.grantee !== signer) return refuse(4, 'pubKey does not match signer address');
          for (const inner of msg.msgs) {
            if (inner.typeUrl !== '/cosmwasm.wasm.v1.MsgExecuteContract') return refuse(4, 'authorization not found');
            const allowed = grants.get(`${inner.sender}|${msg.grantee}|${inner.contract}`);
            if (!allowed || !Object.keys(inner.msg || {}).every((k) => allowed.has(k))) return refuse(4, 'authorization not found');
            const why = execute(inner, inner.sender);
            if (why) return refuse(5, why);
          }
        } else if (msg.typeUrl === '/cosmos.bank.v1beta1.MsgSend') {
          if (msg.from !== signer) return refuse(4, 'pubKey does not match signer address');
          if (!msg.amount.length || msg.amount.some((c) => !(Number(c.amount) > 0))) return refuse(10, 'invalid coins');
        } else if (msg.typeUrl === '/cosmwasm.wasm.v1.MsgExecuteContract') {
          if (msg.sender !== signer) return refuse(4, 'pubKey does not match signer address');
          const why = execute(msg, msg.sender);
          if (why) return refuse(5, why);
        } else return refuse(6, 'unknown message');
      }
      account.sequence++;
      if (chain.mode === 'hold') chain.held.set(hash, { memo: tx.memo, messages: tx.messages, fee: tx.fee });
      else if (chain.mode === 'include') txs.set(hash, { height: ++height, code: 0, memo: tx.memo, messages: tx.messages, fee: tx.fee });
      return json(200, { tx_response: { txhash: hash, code: 0, raw_log: '', height: '0' } });
    }
    if ((m = url.pathname.match(/^\/cosmos\/tx\/v1beta1\/txs\/(\w+)$/))) {
      const t = txs.get(m[1]);
      return t ? json(200, { tx_response: { txhash: m[1], height: String(t.height), code: t.code || 0, raw_log: t.code ? 'out of gas' : '' } }) : json(404, { code: 5, message: 'tx not found' });
    }
    if (url.pathname === '/cosmos/authz/v1beta1/grants') {
      const granter = url.searchParams.get('granter'), grantee = url.searchParams.get('grantee');
      const list = [...grants].filter(([k]) => k.startsWith(`${granter}|${grantee}|`)).map(([k, keys]) => ({ authorization: {
        '@type': '/cosmwasm.wasm.v1.ContractExecutionAuthorization',
        grants: [{ contract: k.split('|')[2], limit: { '@type': '/cosmwasm.wasm.v1.MaxCallsLimit', remaining: '1000' }, filter: { '@type': '/cosmwasm.wasm.v1.AcceptedMessageKeysFilter', keys: [...keys] } }] }, expiration: null }));
      const g = chain.generic.get(`${granter}|${grantee}`);
      if (g) list.push({ authorization: { '@type': '/cosmos.authz.v1beta1.GenericAuthorization', msg: g }, expiration: null });
      return json(200, { grants: list, pagination: { next_key: null, total: String(list.length) } });
    }
    if ((m = url.pathname.match(/^\/cosmwasm\/wasm\/v1\/contract\/(\w+)\/smart\/(.+)$/))) {
      const contract = contracts.get(m[1]);
      if (!contract) return json(404, { code: 5, message: 'contract not found' });
      const q = JSON.parse(Buffer.from(decodeURIComponent(m[2]), 'base64').toString());
      if (q.admin) return json(200, { data: { admin: contract.admin } });
      if (q.list_members) {
        const page = [...contract.members].sort(([a], [b]) => (a < b ? -1 : 1)).filter(([a]) => !q.list_members.start_after || a > q.list_members.start_after)
          .slice(0, Math.min(q.list_members.limit || 10, 30));
        return json(200, { data: { members: page.map(([addr, weight]) => ({ addr, weight })) } });
      }
      return json(400, { code: 3, message: 'unknown query' });
    }
    json(404, { code: 5, message: 'not found' });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, chain, close: () => new Promise((resolve) => server.close(resolve)) };
}
