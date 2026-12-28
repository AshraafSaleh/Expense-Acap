import { KIND, circleArcs, dailyAmount, groupName } from '../budget.js';
import { daysBetween, formatDay, formatWeekday, today } from '../dates.js';
import { h, svg } from '../dom.js';
import { formatNumber, formatRM } from '../money.js';
import { paydayOf } from '../payday.js';
import { block, meter, row } from './parts.js';

const BACKUP_DUE_DAYS = 14;

const RADIUS = 44;
const TURN = 2 * Math.PI * RADIUS;
const GAP = 0.014; // Of one turn, between two arcs.

const leftOrOver = (sen) => (sen < 0 ? `${formatRM(-sen)} over` : `${formatRM(sen)} left`);

function arc(className, start, length) {
  return svg('circle', {
    class: className,
    cx: 50, cy: 50, r: RADIUS,
    'stroke-dasharray': `${length * TURN} ${TURN}`,
    'stroke-dashoffset': -start * TURN,
  });
}

function circle(summary) {
  const arcs = circleArcs(summary.groups).flatMap(({ id, start, length, lit }) => {
    const visible = Math.max(0, length - GAP);
    if (visible === 0) return [];
    const litLength = length > 0 ? visible * (lit / length) : 0;
    return [arc('spent', start, visible), ...(litLength > 0 ? [arc(id, start, litLength)] : [])];
  });
  return h('div', { class: 'circle' },
    svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, ...arcs),
    h('h1', {}, formatNumber(Math.abs(summary.left)), h('small', {}, summary.left < 0 ? 'RM over' : 'RM left')));
}

const legendItem = (group) => h('li', { class: group.id },
  h('span', {}, group.name),
  h('b', {}, leftOrOver(group.left)),
  h('small', {}, `of ${formatNumber(group.budget)}`));

const figure = (label, amount, onclick) => h('button', { type: 'button', onclick },
  h('span', {}, label), h('b', {}, formatNumber(amount)));

/** The header. Home shows the circle, the other views only the balance. */
export function renderHeader(summary, view, go) {
  if (view !== 'home') {
    return [h('div', { class: 'balance' }, h('h1', {}, leftOrOver(summary.left)))];
  }
  return [
    h('div', { class: 'overview' }, circle(summary), h('ul', {}, ...summary.groups.map(legendItem))),
    h('div', { class: 'figures' },
      figure('Money in', summary.income, () => document.getElementById('money-in').scrollIntoView()),
      figure('Fixed', summary.fixed, () => go('fixed')),
      figure('Added', summary.added, () => go('added'))),
  ];
}

const callout = (text, label, onclick) => h('div', { class: 'callout' },
  h('p', {}, text), h('button', { type: 'button', class: 'primary', onclick }, label));

function newMonthPrompt(month, startMonth) {
  if (month.end) return callout('This month has ended. Start a new one to add today\u2019s spending.', 'Start a new month', startMonth);
  return today() >= paydayOf(month) && callout('Has your salary arrived? Start a new month.', 'Start a new month', startMonth);
}

/** Today counts as a full day, and payday itself belongs to the next month. */
function dailyCard(month, summary) {
  const payday = paydayOf(month);
  const daysLeft = daysBetween(today(), payday);
  if (month.end || daysLeft <= 0) return null;
  const amount = dailyAmount(summary, daysLeft);
  const period = `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} until payday on ${formatWeekday(payday)}`;
  return h('div', { class: 'daily' },
    h('h2', {}, amount > 0 ? `${formatRM(amount)} a day` : 'Nothing left to spend'),
    h('p', {}, amount > 0 ? `Safe to spend for ${period}. Simpanan is not counted.` : `${period}. Only Simpanan is left, if anything.`));
}

function lockPrompt({ lockStatus, lockActions }) {
  return !lockStatus.isOn && callout('Lock the app so only you can open it, with your fingerprint or a PIN.', 'Turn on app lock', lockActions.turnOn);
}

function backupPrompt(lastBackup, saveBackup) {
  const isDue = !lastBackup || daysBetween(lastBackup, today()) >= BACKUP_DUE_DAYS;
  return isDue && callout('Your data is only on this phone. Save a backup and keep it in your Drive.', 'Save a backup', saveBackup);
}

function tagDetail({ limit, left, paidBack }) {
  const parts = [
    limit !== null && `Limit ${formatNumber(limit)}, ${leftOrOver(left)}`,
    paidBack > 0 && `${formatRM(paidBack)} paid back`,
  ];
  return parts.filter(Boolean).join(', ');
}

/** Where money in went, for example "28 Dec, Keperluan only, lowers Makanan". */
function incomeDetail(entry, tags) {
  const tag = tags.find(({ id }) => id === entry.tagId);
  const parts = [formatDay(entry.date), entry.group && `${groupName(entry.group)} only`, tag && `lowers ${tag.name}`];
  return parts.filter(Boolean).join(', ');
}

const tagMeter = (tag, widestSpent) => meter({
  title: tag.name,
  value: formatNumber(tag.spent),
  detail: tagDetail(tag),
  spent: tag.spent,
  budget: tag.limit ?? widestSpent,
});

export function renderHome(context) {
  const { month, entries, summary, isLatest, openEntry, startMonth, saveBackup, lastBackup, install, canInstall, go } = context;
  const income = entries.filter((entry) => entry.kind === KIND.INCOME).sort((a, b) => a.date.localeCompare(b.date));
  const widestSpent = Math.max(0, ...summary.tags.map((tag) => tag.spent));
  const unpaid = summary.unpaid > 0 && `${formatRM(summary.unpaid)} of fixed bills is set aside but not paid yet.`;
  const prompt = (canInstall && callout('Put this on your Home screen so it opens like an app.', 'Install app', install))
    || (isLatest && newMonthPrompt(month, startMonth))
    || lockPrompt(context)
    || backupPrompt(lastBackup, saveBackup);
  return [
    dailyCard(month, summary),
    prompt,
    unpaid && h('p', { class: 'note' }, unpaid),
    block('Where added money went', null,
      ...(summary.tags.length ? summary.tags.map((tag) => tagMeter(tag, widestSpent)) : [h('p', { class: 'empty' }, 'Nothing added yet.')]),
      h('button', { type: 'button', 'data-key': 'compare', onclick: () => go('compare') }, 'Compare months')),
    h('div', { id: 'money-in' }, block('Money in', formatRM(summary.income),
      h('ul', {}, ...income.map((entry) => row({
        key: entry.id,
        title: entry.name,
        detail: incomeDetail(entry, month.tags),
        amount: formatNumber(entry.amount),
        onOpen: () => openEntry({ entryId: entry.id }),
      }))),
      h('p', { class: 'empty' }, h('button', { type: 'button', 'data-key': 'add-income', onclick: () => openEntry({ kind: KIND.INCOME }) }, 'Add money in')))),
  ].filter(Boolean);
}
