import { EVERYTHING, allTags, compareMonths } from '../compare.js';
import { formatDay, today } from '../dates.js';
import { h, icon } from '../dom.js';
import { formatNumber, formatRM } from '../money.js';
import { block, meter } from './parts.js';

const monthTitle = ({ start, end }) => (end ? `${formatDay(start)} to ${formatDay(end)}` : `${formatDay(start)} to today`);

/** Compares the amounts per day, because the newest month is usually not over yet. */
function describeChange([newest, before]) {
  if (!before) return 'Start a second month to compare.';
  const change = newest.perDay - before.perDay;
  if (change === 0) return 'The same per day as the month before.';
  return `${formatRM(Math.abs(change))} a day ${change < 0 ? 'less' : 'more'} than the month before.`;
}

export function renderCompare({ months, allEntries, compareTagId, chooseCompareTag, go }) {
  const tags = [{ id: EVERYTHING, name: 'Everything added' }, ...allTags(months)];
  const chosen = tags.find((tag) => tag.id === compareTagId) ?? tags[0];
  const rows = compareMonths(months, allEntries, chosen.id, today());
  const most = Math.max(0, ...rows.map((row) => row.spent));
  return [
    h('button', { type: 'button', class: 'back', onclick: () => go('home') }, icon('M15 5l-7 7 7 7'), 'Home'),
    h('div', { class: 'chips' }, ...tags.map((tag) => h('button', {
      type: 'button',
      'data-key': `compare-${tag.id}`,
      'aria-pressed': String(tag.id === chosen.id),
      onclick: () => chooseCompareTag(tag.id),
    }, tag.name))),
    block(chosen.name, null,
      h('p', { class: 'lead' }, describeChange(rows)),
      ...rows.map((row) => meter({
        title: monthTitle(row.month),
        value: formatNumber(row.spent),
        detail: `${row.days} ${row.days === 1 ? 'day' : 'days'}, ${formatRM(row.perDay)} a day`,
        spent: row.spent,
        budget: most,
      })),
      h('p', { class: 'hint' }, 'Money people paid you back is already taken off.')),
  ];
}
