/** Money is held as whole sen (integers), so sums never pick up rounding errors. */
import { UserError } from './errors.js';

const MAX_SEN = 100_000_000; // RM1,000,000
const PLAIN_AMOUNT = /^(\d{1,7})(?:\.(\d{1,2}))?$/;
const THOUSANDS_COMMA = /,(?=\d{3}(?:\D|$))/g;

const formatter = new Intl.NumberFormat('en-MY', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function parseTerm(term) {
  const match = PLAIN_AMOUNT.exec(term);
  if (!match) throw new UserError('Enter an amount like 12.50, or a sum like 25 + 51.25.', 'amount');
  const [, ringgit, sen = ''] = match;
  return Number(ringgit) * 100 + Number(sen.padEnd(2, '0'));
}

/** Reads "12.50", "RM 1,200" or "25 + 51.25" and returns sen. */
export function parseAmount(text, { allowZero = false } = {}) {
  const cleaned = String(text).replace(/rm|\s/gi, '').replace(THOUSANDS_COMMA, '');
  const total = cleaned.split('+').map(parseTerm).reduce((sum, sen) => sum + sen, 0);
  if (total === 0 && !allowZero) throw new UserError('The amount must be more than zero.', 'amount');
  if (total > MAX_SEN) throw new UserError('That amount is over RM1,000,000.', 'amount');
  return total;
}

export const formatNumber = (sen) => formatter.format(sen / 100);

export const formatRM = (sen) => `${sen < 0 ? '-' : ''}RM${formatNumber(Math.abs(sen))}`;

/** Text for an amount field: no currency and no thousands comma. */
export const toInputText = (sen) => (sen / 100).toFixed(2);
