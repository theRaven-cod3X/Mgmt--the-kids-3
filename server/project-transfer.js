// Optional *public* transfer instructions. Only the operator's root-managed
// service environment can opt in. Never accept bank login data or a private
// recipient. A bank may reveal its verified legal name to the sender.

/** @param {string} value */
function validNumber(value) {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(value)) return false;
  let remainder = 0;
  for (const char of value.slice(4) + value.slice(0, 4)) {
    const n = parseInt(char, 36);
    remainder = (remainder * (n < 10 ? 10 : 100) + n) % 97;
  }
  return remainder === 1;
}

/** Never return config errors, raw environment objects or partial details.
 * @param {Record<string, string | undefined>} env */
export function projectTransfer(env) {
  if (env.PIP_OPENBANK_ENABLED !== '1' || env.PIP_OPENBANK_REVIEW !== 'verified-project-organisation') return null;
  const recipient = env.PIP_OPENBANK_RECIPIENT;
  const account = env.PIP_OPENBANK_IBAN?.replace(/ /g, '').toUpperCase();
  if (!recipient || recipient !== recipient.trim() || !/^[\p{L}\p{M}0-9 .&'’()+-]{2,70}$/u.test(recipient) ||
      !/\p{L}/u.test(recipient) || !account || !validNumber(account)) return null;
  return Object.freeze({ recipient, account });
}
