/** Changes that touch more than one record. Each takes the store and plain data. */
import { DEFAULT_SPLIT, DEFAULT_TAGS, KIND } from './budget.js';
import { addDays, clampToMonth, isIsoDay, today } from './dates.js';
import { UserError } from './errors.js';
import { log } from './log.js';
import { drop, put } from './store.js';

const MAX_NAME_LENGTH = 60;

export function requireName(text, message = 'Enter a name.') {
  const name = text.trim().replace(/\s+/g, ' ');
  if (!name) throw new UserError(message, 'name');
  if (name.length > MAX_NAME_LENGTH) throw new UserError(`Keep the name under ${MAX_NAME_LENGTH} characters.`, 'name');
  return name;
}

export function requireDateIn(month, date) {
  if (!isIsoDay(date)) throw new UserError('Choose a date.', 'date');
  if (date !== clampToMonth(date, month)) throw new UserError('That date is outside this budget month.', 'date');
  return date;
}

/** Pass repeats as null to leave the repeating bill alone, as when editing an old month. */
export async function saveEntry(store, entry, repeats = null) {
  const changes = [];
  let { billId } = entry;
  if (entry.kind === KIND.FIXED && repeats === true) {
    billId ??= `bill-${entry.id}`;
    changes.push(put('bills', { id: billId, name: entry.name, amount: entry.amount }));
  }
  if (entry.kind === KIND.FIXED && repeats === false && billId) {
    changes.push(drop('bills', billId));
    billId = null;
  }
  await store.apply([...changes, put('entries', { ...entry, billId })]);
  log.info('entry_saved', { kind: entry.kind });
}

export async function deleteEntry(store, entry, { stopRepeating = false } = {}) {
  const changes = [drop('entries', entry.id)];
  if (stopRepeating && entry.billId) changes.push(drop('bills', entry.billId));
  await store.apply(changes);
  log.info('entry_deleted', { kind: entry.kind, stopRepeating });
}

export async function setPaid(store, month, entry, paid) {
  const date = paid ? clampToMonth(today(), month) : entry.date;
  await store.apply([put('entries', { ...entry, paid, date })]);
}

const newEntry = (id, monthId, date, fields) => ({
  id, monthId, date, group: null, tagId: null, billId: null, paid: true, createdAt: Date.now(), ...fields,
});

function requireStartAfter(previous, start) {
  if (!isIsoDay(start)) throw new UserError('Choose the start date.', 'date');
  const earliest = previous && addDays(previous.end ?? previous.start, 1);
  if (earliest && start < earliest) throw new UserError('The new month must start after the last one.', 'date');
}

/** What the last month passes on: money left is money in, and overspending comes off first like a bill. */
function carriedEntry(start, carryOver) {
  const fields = carryOver > 0
    ? { kind: KIND.INCOME, name: 'Baki bulan lepas' }
    : { kind: KIND.FIXED, name: 'Terlebih belanja bulan lepas' };
  return newEntry(`${start}.carry`, start, start, { ...fields, amount: Math.abs(carryOver) });
}

/** Opens a month with its salary and every repeating bill, and closes the month before it. */
export async function startMonth(store, { start, salary, carryOver, previous, bills }) {
  requireStartAfter(previous, start);
  const entries = [
    newEntry(`${start}.salary`, start, start, { kind: KIND.INCOME, name: 'Gaji', amount: salary }),
    ...bills.map((bill) => newEntry(`${start}.${bill.id}`, start, start, {
      kind: KIND.FIXED, name: bill.name, amount: bill.amount, billId: bill.id, paid: false,
    })),
  ];
  if (carryOver !== 0) entries.push(carriedEntry(start, carryOver));

  const month = {
    id: start,
    start,
    end: null,
    nextPayday: null,
    split: previous?.split ?? { ...DEFAULT_SPLIT },
    tags: previous?.tags ?? DEFAULT_TAGS.map((tag) => ({ ...tag })),
  };
  const changes = [put('months', month), ...entries.map((entry) => put('entries', entry))];
  if (previous && !previous.end) changes.push(put('months', { ...previous, end: addDays(start, -1) }));
  await store.apply(changes);
  log.info('month_started', { bills: bills.length });
  return start;
}

/** Deletes a month and its items, and reopens the month before it if this one had closed it. */
export async function deleteMonth(store, month, previous) {
  const entries = await store.listEntries(month.id);
  const changes = [drop('months', month.id), ...entries.map((entry) => drop('entries', entry.id))];
  if (previous && !month.end && previous.end === addDays(month.start, -1)) {
    changes.push(put('months', { ...previous, end: null }));
  }
  await store.apply(changes);
  log.info('month_deleted', { entries: entries.length });
}
