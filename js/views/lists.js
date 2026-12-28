import { KIND, groupName } from '../budget.js';
import { formatDay, formatWeekday } from '../dates.js';
import { h } from '../dom.js';
import { formatNumber, formatRM } from '../money.js';
import { block, meter, row } from './parts.js';

const largestFirst = (a, b) => b.amount - a.amount;
const newestFirst = (a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? 0) - (a.createdAt ?? 0);
const total = (entries) => entries.reduce((sum, entry) => sum + entry.amount, 0);

function fixedDetail(entry) {
  const parts = [entry.paid && `Paid ${formatDay(entry.date)}`, !entry.billId && 'This month only'];
  return parts.filter(Boolean).join(', ');
}

const tick = (entry, togglePaid) => h('label', { class: 'tick' }, h('input', {
  type: 'checkbox',
  checked: entry.paid,
  'data-key': `paid-${entry.id}`,
  'aria-label': `${entry.name} is paid`,
  onchange: ({ target }) => togglePaid(entry, target.checked),
}));

export function renderFixed({ entries, openEntry, togglePaid }) {
  const fixed = entries.filter((entry) => entry.kind === KIND.FIXED).sort(largestFirst);
  const unpaid = fixed.filter((entry) => !entry.paid);
  const paid = fixed.filter((entry) => entry.paid);
  const bill = (entry) => row({
    key: entry.id,
    before: tick(entry, togglePaid),
    title: entry.name,
    detail: fixedDetail(entry),
    amount: formatNumber(entry.amount),
    onOpen: () => openEntry({ entryId: entry.id }),
    swipe: !entry.paid && { label: 'Paid', direction: 1, onSwipe: () => togglePaid(entry, true) },
  });
  return [
    fixed.length > 0 && meter({
      title: unpaid.length === 0 ? 'All paid' : `${paid.length} of ${fixed.length} paid`,
      value: `${formatNumber(total(paid))} of ${formatNumber(total(fixed))}`,
      spent: total(paid),
      budget: total(fixed),
    }),
    fixed.length === 0 && h('p', { class: 'empty' }, 'Add rent, insurance, phone and subscriptions here. They come back each month.'),
    unpaid.length > 0 && block('To pay', formatRM(total(unpaid)),
      h('p', { class: 'hint' }, 'Swipe a bill to the right once you have paid it.'),
      h('ul', {}, ...unpaid.map(bill))),
    paid.length > 0 && block('Paid', formatRM(total(paid)), h('ul', { class: 'is-paid' }, ...paid.map(bill))),
    h('button', { type: 'button', 'data-key': 'add-fixed', onclick: () => openEntry({ kind: KIND.FIXED }) }, 'Add fixed expense'),
  ].filter(Boolean);
}

function groupByDate(entries) {
  const days = new Map();
  for (const entry of entries) days.set(entry.date, [...(days.get(entry.date) ?? []), entry]);
  return days;
}

function matches(entry, tagName, query) {
  return [entry.name, tagName, groupName(entry.group)].some((text) => text.toLowerCase().includes(query));
}

export function renderAdded({ month, entries, query, openEntry, deleteAdded }) {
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
      swipe: { label: 'Delete', direction: -1, leaves: true, onSwipe: () => deleteAdded(entry) },
    }))),
  ];
  const emptyText = needle ? 'Nothing matches that search.' : 'Nothing yet. Tap + when you spend.';
  return [
    block('This month', `${added.length} ${added.length === 1 ? 'item' : 'items'}, ${formatRM(total(added))}`,
      added.length === 0 && h('p', { class: 'empty' }, emptyText),
      ...[...days].flatMap(day)),
  ];
}
