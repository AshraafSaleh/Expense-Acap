/** Spending month by month. Months differ in length, so each also has its amount per day. */
import { KIND } from './budget.js';
import { daysBetween } from './dates.js';

export const EVERYTHING = 'everything';

/** What was really spent: added items less money paid back, for one category or for all of them. */
function spentOn(tagId, entries) {
  return entries
    .filter((entry) => (tagId === EVERYTHING ? entry.tagId !== null : entry.tagId === tagId))
    .reduce((sum, { kind, amount }) => sum + (kind === KIND.INCOME ? -amount : amount), 0);
}

/** The newest month first. An open month counts up to today. */
export function compareMonths(months, entries, tagId, today) {
  return [...months].reverse().map((month) => {
    const isOpen = month.end === null;
    const days = Math.max(1, daysBetween(month.start, month.end ?? today) + 1);
    const spent = spentOn(tagId, entries.filter((entry) => entry.monthId === month.id));
    return { month, isOpen, days, spent, perDay: Math.round(spent / days) };
  });
}

/** Every category that any month has. A renamed one shows its newest name. */
export function allTags(months) {
  const names = new Map(months.flatMap((month) => month.tags.map((tag) => [tag.id, tag.name])));
  return [...names].map(([id, name]) => ({ id, name }));
}
