// Four synthetic operators in one process. Disposable test keys never leave
// memory. Production software never imports this simulation.
import { generateKeyPairSync, sign } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { committee, pledge, review, submit } from '../server/compute/committee.js';
import { journal } from '../server/compute/ledger.js';
import { trainRouter, predictTopic, reviewedQueries } from '../server/compute/training.js';

export function workshop(count = 4) {
  const keys = Array.from({ length: count }, () => generateKeyPairSync('ed25519'));
  const roster = keys.map(({ publicKey }, i) => ({
    operator: 'node-' + String(i + 1).padStart(2, '0'), key: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
    adult: true, member: true, senator: false, joinedAt: Date.UTC(2026, 0), playDays: 7,
    selfBond: '1000000000', stake: '1000000000', grantedAt: Date.UTC(2027, 0), until: Date.UTC(2030, 0), revoked: false,
  }));
  /** @type {import('../server/compute/committee.js').Signer} */
  const signer = (operator, payload) => sign(null, payload, keys[Number(operator.slice(5)) - 1].privateKey);
  return { roster, signer };
}

export function demo() {
  let now = Date.UTC(2027, 4, 15);
  const { roster, signer } = workshop();
  const set = committee(roster, now);
  const db = new DatabaseSync(':memory:');
  try {
    const ledger = journal(db, set, () => now);
    const model = trainRouter();
    const answers = [];
    for (let item = 0; item <= reviewedQueries.length; item++) {
      const ticket = ledger.request(item, signer);
      const output = item ? predictTopic(model, reviewedQueries[item - 1].question) : model;
      if (!output) throw new Error('Uncertain topic.');
      const result = submit(set, ticket, output, now, signer);
      const approvals = ticket.order.reviewers.map(id => review(set, result, id, now, signer));
      const { response } = ledger.settle(result, approvals);
      if (response && 'answer' in response) answers.push(response.answer);
    }
    const aliases = ledger.exportAliases();
    now = Date.UTC(2027, 5, 1);
    const month = '2027-05';
    const report = ledger.balance(month);
    const offer = pledge(set, month, 'node-02', '1000', signer);
    const proposal = ledger.preview(month, [offer], {
      eligible: { 'node-02': { adult: true, wallet: true, senator: false, founderInFoundingTerm: false } },
      budget: 100_000_000n, treasury: 1_000_000_000_000n, spentThisYear: 0n, treasuryAtYearStart: 1_000_000_000_000n, fieldSpent: 0n,
    });
    return { simulation: true, validators: set.nodes.length, router: 'CPU', example: { question: aliases[0][0], answer: answers[0] },
      answersChecked: answers.length, report, hypotheticalGrantInMicroDukats: proposal, transferred: 0, aliases };
  } finally { db.close(); }
}
