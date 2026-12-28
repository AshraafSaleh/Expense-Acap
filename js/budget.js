/** Budget rules. Pure functions only: no page access and no storage. */

export const KIND = Object.freeze({ FIXED: 'fixed', ADDED: 'added', INCOME: 'income' });

export const GROUPS = Object.freeze([
  { id: 'need', name: 'Keperluan' },
  { id: 'want', name: 'Kehendak' },
  { id: 'save', name: 'Simpanan' },
]);

export const groupName = (id) => GROUPS.find((group) => group.id === id)?.name ?? '';

export const DEFAULT_SPLIT = Object.freeze({ need: 50, want: 30, save: 20 });

export const DEFAULT_TAGS = Object.freeze([
  { id: 'food', name: 'Makanan', group: 'need', limit: 50_000 },
  { id: 'fuel', name: 'Minyak', group: 'need', limit: 20_000 },
  { id: 'moto', name: 'Moto', group: 'need', limit: null },
  { id: 'self', name: 'Diri', group: 'need', limit: null },
  { id: 'shop', name: 'Shopping', group: 'want', limit: null },
  { id: 'game', name: 'Game', group: 'want', limit: null },
  { id: 'apps', name: 'Apps', group: 'want', limit: null },
  { id: 'wallet', name: 'E-wallet', group: 'want', limit: null },
  { id: 'other', name: 'Lain-lain', group: 'need', limit: null },
]);

const total = (entries) => entries.reduce((sum, entry) => sum + entry.amount, 0);

const ofKind = (entries, kind) => entries.filter((entry) => entry.kind === kind);

/** Divides the pool by percentage. The last group takes the rounding, so the parts equal the pool. */
function divide(pool, split) {
  const need = Math.round((pool * split.need) / 100);
  const want = Math.round((pool * split.want) / 100);
  return { need, want, save: pool - need - want };
}

/** "spent" is what the category really cost: money that was paid back is taken off. */
function summarizeTags(tags, added, incomeEntries) {
  return tags
    .map((tag) => {
      const isInTag = (entry) => entry.tagId === tag.id;
      const paidOut = total(added.filter(isInTag));
      const paidBack = total(incomeEntries.filter(isInTag));
      const spent = paidOut - paidBack;
      return { ...tag, paidOut, paidBack, spent, left: tag.limit === null ? null : tag.limit - spent };
    })
    .filter((tag) => tag.paidOut > 0 || tag.paidBack > 0 || tag.limit !== null)
    .sort((a, b) => b.spent - a.spent);
}

/**
 * Fixed bills come off the shared money in first, paid or not. What remains is the pool, which is split
 * between the three groups. Money in that names a group, such as a repayment, goes to that group alone,
 * and lowers what a category cost if it names one too.
 */
export function summarize(month, entries) {
  const fixedEntries = ofKind(entries, KIND.FIXED);
  const addedEntries = ofKind(entries, KIND.ADDED);
  const incomeEntries = ofKind(entries, KIND.INCOME);

  const income = total(incomeEntries);
  const sharedIncome = total(incomeEntries.filter((entry) => entry.group === null));
  const fixed = total(fixedEntries);
  const added = total(addedEntries);
  const shares = divide(sharedIncome - fixed, month.split);

  const groups = GROUPS.map((group) => {
    const spent = total(addedEntries.filter((entry) => entry.group === group.id));
    const ownIncome = total(incomeEntries.filter((entry) => entry.group === group.id));
    const budget = shares[group.id] + ownIncome;
    return { ...group, budget, spent, left: budget - spent };
  });

  return {
    income,
    fixed,
    added,
    left: income - fixed - added,
    unpaid: total(fixedEntries.filter((entry) => !entry.paid)),
    groups,
    tags: summarizeTags(month.tags, addedEntries, incomeEntries),
  };
}

/** What can be spent each day until payday. Simpanan is left out, because it is meant to be kept. */
export function dailyAmount({ groups }, daysLeft) {
  const spendable = groups.filter((group) => group.id !== 'save').reduce((sum, group) => sum + group.left, 0);
  return Math.max(0, Math.floor(spendable / Math.max(1, daysLeft)));
}

const asWords = (text) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;

/** The fixed bill that a typed name seems to be about, as "AIA Insurance" is about "AIA". */
export function findSameBill(name, entries) {
  return ofKind(entries, KIND.FIXED).find((bill) => asWords(name).includes(asWords(bill.name))) ?? null;
}

/** How much of a budget is left, from 0 to 1. Overspending counts as nothing left. */
export function leftShare({ budget, left }) {
  return budget > 0 ? Math.min(1, Math.max(0, left / budget)) : 0;
}

/** The part of the month's money, after fixed bills, that is still there. */
export const monthShare = ({ income, fixed, left }) => leftShare({ budget: income - fixed, left });
