import { KIND, groupName } from '../budget.js';
import { formatDay, formatWeekday } from '../dates.js';
import { h } from '../dom.js';
import { formatNumber, formatRM } from '../money.js';
import { block, row } from './parts.js';

const unpaidFirst = (a, b) => Number(a.paid) - Number(b.paid) || b.amount - a.amount;
const newestFirst = (a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? 0) - (a.createdAt ?? 0);
const total = (entries) => entries.reduce((sum, entry) => sum + entry.amount, 0);

function fixedDetail(entry) {
  const status = entry.paid ? `Paid ${formatDay(entry.date)}` : 'Not paid';
  return entry.billId ? status : `${status}, this month only`;
}

export function renderFixed({ entries, summary, openEntry, togglePaid }) {
  const fixed = entries.filter((entry) => entry.kind === KIND.FIXED).sort(unpaidFirst);
  const tick = (entry) => h('label', { class: 'tick' }, h('input', {
    type: 'checkbox',
    checked: entry.paid,
    'data-key': `paid-${entry.id}`,
    'aria-label': `${entry.name} is paid`,
    onchange: ({ target }) => togglePaid(entry, target.checked),
  }));
  return [
    block('Fixed every month', `${formatRM(summary.unpaid)} to pay`,
      fixed.length === 0 && h('p', { class: 'empty' }, 'Add rent, insurance, phone and subscriptions here. They come back by themselves each month.'),
      h('ul', {}, ...fixed.map((entry) => row({
        key: entry.id,
        before: tick(entry),
        title: entry.name,
        detail: fixedDetail(entry),
        amount: formatNumber(entry.amount),
        onOpen: () => openEntry({ entryId: entry.id }),
      }))),
      h('p', { class: 'empty' }, h('button', { type: 'button', 'data-key': 'add-fixed', onclick: () => openEntry({ kind: KIND.FIXED }) }, 'Add fixed expense'))),
  ];
}

function groupByDate(entries) {
  const days = new Map();
  for (const entry of entries) days.set(entry.date, [...(days.get(entry.date) ?? []), entry]);
  return days;
}

function matches(entry, tagName, query) {
  return [entry.name, tagName, groupName(entry.group)].some((text) => text.toLowerCase().includes(query));
}

export function renderAdded({ month, entries, query, openEntry }) {
  const tagNames = new Map(month.tags.map((tag) => [tag.id, tag.name]));
  const tagName = (entry) => tagNames.get(entry.tagId) ?? 'No category';
  const needle = query.trim().toLowerCase();
  const added = entries
    .filter((entry) => entry.kind === KIND.ADDED && matches(entry, tagName(entry), needle))
    .sort(newestFirst);

  const days = groupByDate(added);
  const day = ([date, items]) => [
    h('p', { class: 'day' }, h('span', {}, formatWeekday(date)), h('span', {}, formatNumber(total(items)))),
    h('ul', {}, ...items.map((entry) => row({
      key: entry.id,
      title: entry.name,
      detail: `${tagName(entry)}, ${groupName(entry.group)}`,
      amount: formatNumber(entry.amount),
      onOpen: () => openEntry({ entryId: entry.id }),
    }))),
  ];
  const emptyText = needle ? 'No added items match that search.' : 'Tap + to add what you spend.';
  return [
    block('Added this month', `${added.length} ${added.length === 1 ? 'item' : 'items'}, ${formatRM(total(added))}`,
      added.length === 0 && h('p', { class: 'empty' }, emptyText),
      ...[...days].flatMap(day)),
  ];
}
