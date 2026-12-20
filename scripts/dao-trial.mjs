/** Creation order for the Neutron testnet plan. The token must be last. */
export const CONTRACTS = Object.freeze(/** @type {const} */ (['dao_timelock', 'dao_members', 'dao_assembly', 'dukat_vesting', 'dukat_token']));
export const TRIAL_CHAIN = 'pion-1';

/** A canonical signed 64-bit height after the recorded with-CCV genesis. @param {unknown} value */
export function isTrialHeight(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{0,18}$/.test(value)) return false;
  const height = BigInt(value);
  return height > 1_912_979n && height < (1n << 63n);
}

/** Gas price is decimal text. Round up once, using integer arithmetic only.
 * @param {string} gas @param {string} price */
export function feeFor(gas, price) {
  if (!/^[1-9]\d{0,15}$/.test(gas) || !Number.isSafeInteger(Number(gas)) ||
      !/^(?:0|[1-9]\d{0,15})(?:\.\d{1,18})?$/.test(price)) throw Error('Invalid gas or price.');
  const [whole, fraction = ''] = price.split('.');
  const unit = 10n ** BigInt(fraction.length);
  const cost = BigInt(gas) * BigInt(whole + fraction);
  if (!cost) throw Error('No fee specified.');
  return String((cost + unit - 1n) / unit);
}
