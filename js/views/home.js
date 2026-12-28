import { KIND, dailyAmount, groupName } from '../budget.js';
import { daysBetween, formatDay, formatWeekday, today } from '../dates.js';
import { h } from '../dom.js';
import { formatNumber, formatRM } from '../money.js';
import { prefersStill } from '../motion/motion.js';
import { paydayOf } from '../payday.js';
import { block, meter, row } from './parts.js';

const BACKUP_DUE_DAYS = 14;

const leftOrOver = (sen) => (sen < 0 ? `${formatRM(-sen)} over` : `${formatRM(sen)} left`);

/** Today counts as a full day, and payday itself belongs to the next month. */
function daily(month, summary) {
  const payday = paydayOf(month);
  const daysLeft = daysBetween(today(), payday);
  if (month.end || daysLeft <= 0) return null;
  const amount = dailyAmount(summary, daysLeft);
  const period = `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} until payday, ${formatWeekday(payday)}`;
  return h('div', { class: 'daily' },
    h('p', { class: 'daily-amount' }, amount > 0 ? `${formatRM(amount)} a day` : 'Nothing left to spend'),
    h('p', {}, amount > 0 ? `${period}. Simpanan is kept aside.` : `${period}. You may still have Simpanan.`));
}

const figure = (label, amount, onclick) => h('button', { type: 'button', onclick },
  h('span', {}, label), h('b', {}, amount));

/** The words under the picture on Home. The picture itself is drawn by js/scene/. */
export function renderHomeHeader({ month, summary, go }) {
  return [
    h('h1', { class: 'balance unseen' }, leftOrOver(summary.left)),
    daily(month, summary),
    h('div', { class: 'figures' },
      figure('Money in', formatNumber(summary.income), () => document.getElementById('money-in').scrollIntoView({ behavior: prefersStill() ? 'auto' : 'smooth' })),
      figure('Fixed', `\u2212${formatNumber(summary.fixed)}`, () => go('fixed')),
      figure('Added', `\u2212${formatNumber(summary.added)}`, () => go('added'))),
  ].filter(Boolean);
}

/** Every other screen: its name, with the moon in the corner. */
export const renderScreenHeader = (title, summary) => [
  h('h1', {}, title),
  h('p', { class: 'balance' }, leftOrOver(summary.left)),
];

const callout = (text, label, onclick) => h('div', { class: 'callout' },
  h('p', {}, text), h('button', { type: 'button', onclick }, label));

function newMonthPrompt(month, startMonth) {
  if (month.end) return callout('This month is over. Start a new one to add what you spend today.', 'Start a new month', startMonth);
  return today() >= paydayOf(month) && callout('Is your salary in? Start a new month.', 'Start a new month', startMonth);
}

function lockPrompt({ lockStatus, lockActions }) {
  return !lockStatus.isOn && callout('Lock the app with your fingerprint, so only you can open it.', 'Turn on app lock', lockActions.turnOn);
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
  const unpaid = summary.unpaid > 0 && `${formatRM(summary.unpaid)} of fixed bills is still to pay. It is already taken off.`;
  const prompt = (canInstall && callout('Put this on your Home screen and it opens like any other app.', 'Install app', install))
    || (isLatest && newMonthPrompt(month, startMonth))
    || lockPrompt(context)
    || backupPrompt(lastBackup, saveBackup);
  return [
    prompt,
    unpaid && h('p', { class: 'note' }, unpaid),
    block('Where added money went', null,
      ...(summary.tags.length ? summary.tags.map((tag) => tagMeter(tag, widestSpent)) : [h('p', { class: 'empty' }, 'Nothing yet. Tap + when you spend.')]),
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
