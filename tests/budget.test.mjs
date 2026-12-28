import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SPLIT, DEFAULT_TAGS, circleArcs, dailyAmount, findSameBill, summarize } from '../js/budget.js';
import { EVERYTHING, allTags, compareMonths } from '../js/compare.js';
import { addDays, addMonth, clampToMonth, isIsoDay, paydayOf } from '../js/dates.js';
import { toCsv } from '../js/export.js';
import { parseAmount } from '../js/money.js';

const month = { id: '2030-01-05', start: '2030-01-05', end: null, split: DEFAULT_SPLIT, tags: DEFAULT_TAGS };
const entry = (fields) => ({ monthId: month.id, date: '2030-01-06', name: 'Item', paid: true, group: null, tagId: null, billId: null, ...fields });
const entries = [
  entry({ kind: 'income', amount: 200_000 }),
  entry({ kind: 'fixed', amount: 50_000, paid: false }),
  entry({ kind: 'added', amount: 90_000, group: 'need', tagId: 'food' }),
  entry({ kind: 'added', amount: 10_001, group: 'want', tagId: 'game' }),
];

test('amounts are read as sen, sums included', () => {
  const cases = { '12.5': 1250, '25+51.25': 7625, 'RM 2,742.45': 274_245, '0.1+0.2': 30 };
  for (const [text, sen] of Object.entries(cases)) assert.equal(parseAmount(text), sen);
  for (const text of ['', '-5', '1.234', 'abc', '5+', '0', '9999999', '1e3']) {
    assert.throws(() => parseAmount(text), { name: 'UserError' }, text);
  }
});

test('fixed bills come off first, paid or not, and the parts add up to the balance', () => {
  const summary = summarize(month, entries);
  assert.deepEqual(summary.groups.map((group) => group.budget), [75_000, 45_000, 30_000]);
  assert.equal(summary.unpaid, 50_000);
  assert.equal(summary.left, 49_999);
  assert.equal(summary.groups.reduce((sum, group) => sum + group.left, 0), summary.left);
});

test('money in for one group changes only that group', () => {
  const before = summarize(month, entries);
  const repayment = entry({ kind: 'income', amount: 2_500, group: 'need' });
  const after = summarize(month, [...entries, repayment]);
  assert.deepEqual(after.groups.map((group, i) => group.left - before.groups[i].left), [2_500, 0, 0]);
  assert.equal(after.left - before.left, 2_500);
  assert.equal(after.income - before.income, 2_500);
});

test('money paid back lowers its category and gives the limit back', () => {
  const food = (list) => summarize(month, list).tags.find((tag) => tag.id === 'food');
  assert.equal(food(entries).left, -40_000);
  const repayment = entry({ kind: 'income', amount: 45_000, group: 'need', tagId: 'food' });
  const after = food([...entries, repayment]);
  assert.deepEqual([after.spent, after.paidBack, after.left], [45_000, 45_000, 5_000]);
});

test('the daily amount leaves Simpanan out and never goes below zero', () => {
  const groups = (need, want) => ({ groups: [{ id: 'need', left: need }, { id: 'want', left: want }, { id: 'save', left: 99_999 }] });
  assert.equal(dailyAmount(groups(10_000, 5_000), 7), 2_142);
  assert.equal(dailyAmount(groups(-20_000, 5_000), 7), 0);
});

test('a name that contains a fixed bill is recognised, by whole words only', () => {
  const bills = [entry({ kind: 'fixed', amount: 1, name: 'AIA' })];
  for (const name of ['AIA', 'aia insurance', 'Bayar AIA!']) assert.equal(findSameBill(name, bills), bills[0], name);
  for (const name of ['Malaiair', 'Lunch', '!!']) assert.equal(findSameBill(name, bills), null, name);
});

test('months are compared newest first, per day, less money paid back', () => {
  const older = { ...month, id: '2029-12-05', start: '2029-12-05', end: '2030-01-04', tags: [{ ...DEFAULT_TAGS[0], name: 'Old name' }] };
  const items = [
    ...entries,
    entry({ kind: 'income', amount: 30_000, group: 'need', tagId: 'food' }),
    entry({ kind: 'added', amount: 31_000, group: 'need', tagId: 'food', monthId: older.id }),
  ];
  const [now, before] = compareMonths([older, month], items, 'food', '2030-01-14');
  assert.deepEqual([now.days, now.spent, now.perDay], [10, 60_000, 6_000]);
  assert.deepEqual([before.days, before.spent, before.perDay], [31, 31_000, 1_000]);
  assert.equal(compareMonths([older, month], items, EVERYTHING, '2030-01-14')[0].spent, 70_001);
  assert.equal(allTags([older, month])[0].name, 'Makanan');
});

test('payday is a month later unless it was chosen', () => {
  assert.equal(addMonth('2030-01-31'), '2030-02-28');
  assert.equal(addMonth('2029-12-25'), '2030-01-25');
  assert.equal(paydayOf({ ...month, nextPayday: '2030-02-01' }), '2030-02-01');
});

test('the circle closes, and an overspent group has nothing lit', () => {
  const arcs = circleArcs(summarize(month, entries).groups);
  assert.ok(Math.abs(arcs.reduce((sum, arc) => sum + arc.length, 0) - 1) < 1e-9);
  assert.equal(arcs[0].lit, 0);
  assert.ok(circleArcs(summarize(month, []).groups).every((arc) => arc.length === 0 && arc.lit === 0));
});

test('dates are local calendar days', () => {
  assert.equal(addDays('2029-12-31', 1), '2030-01-01');
  assert.equal(isIsoDay('2030-02-30'), false);
  assert.equal(clampToMonth('2029-12-01', month), month.start);
});

test('a spreadsheet cannot run a typed name as a formula', () => {
  assert.match(toCsv([month], [entry({ kind: 'added', amount: 1, name: '=1+1' })]), /"'=1\+1"/);
});
