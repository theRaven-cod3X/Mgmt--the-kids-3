// On the operator's offline machine, set only the public PIP_GRANT_FAUCET
// and PIP_GRANT_CONTRACT. For ONE already approved adult, on pion-1 only:
//   node scripts/pip-grant.mjs <wallet> <YYYY-MM-DD> > /private/path/unsigned.json
// Review the recipient, chain and test fee before signing independently.
// The dated memo lets Pip recognise today's grant. It cannot expire a bank transfer.
import { pipGrantPlan } from '../server/pip-grant.js';
import { unsignedTx } from './dao-deploy.mjs';

try {
  const [wallet, day, ...extra] = process.argv.slice(2);
  const grant = pipGrantPlan(process.env)(wallet, day);
  if (!grant || extra.length) throw new Error();
  const tx = unsignedTx([grant.message], { gas: 200000, fee: '5000', denom: 'untrn' });
  tx.body.memo = grant.memo;
  console.log(JSON.stringify(tx, null, 2));
} catch {
  console.error('Use public PIP_GRANT_FAUCET and PIP_GRANT_CONTRACT for pion-1, one approved wallet and today’s UTC date.');
  process.exitCode = 1;
}
