import { startMonth } from '../actions.js';
import { KIND, summarize } from '../budget.js';
import { today } from '../dates.js';
import { byId, showToast } from '../dom.js';
import { formatRM, parseAmount, toInputText } from '../money.js';
import { latestMonth, state } from '../state.js';
import { createSheet } from './sheet.js';

let carryAmount = 0; // Below zero when the last month was overspent.

function describeBills() {
  const count = state.bills.length;
  if (count === 0) return 'You have no repeating bills yet. Add them after you start the month.';
  const total = state.bills.reduce((sum, bill) => sum + bill.amount, 0);
  return `${count} repeating ${count === 1 ? 'bill' : 'bills'} will be added: ${formatRM(total)}.`;
}

async function loadPreviousMonth() {
  const previous = latestMonth();
  if (!previous) return;
  const entries = await state.store.listEntries(previous.id);
  carryAmount = summarize(previous, entries).left;
  byId('month-carry-label').textContent = carryAmount < 0
    ? `Take off ${formatRM(-carryAmount)} overspent last month`
    : `Bring in ${formatRM(carryAmount)} left from last month`;
  byId('month-carry').checked = carryAmount < 0;
  byId('month-carry-row').hidden = carryAmount === 0;
  const salary = entries.find((entry) => entry.kind === KIND.INCOME && entry.id.endsWith('.salary'));
  if (salary && !byId('month-salary').value) byId('month-salary').value = toInputText(salary.amount);
}

function fill() {
  carryAmount = 0;
  byId('month-carry-row').hidden = true;
  byId('month-start').value = today();
  byId('month-bills').textContent = describeBills();
  loadPreviousMonth().catch(() => showToast('Could not read last month. You can still type your salary.'));
}

export const createMonthForm = (onStarted) => createSheet('month', {
  fill,
  async submit(form) {
    const { salary, start, carry } = form.elements;
    const monthId = await startMonth(state.store, {
      start: start.value,
      salary: parseAmount(salary.value),
      carryOver: carry.checked ? carryAmount : 0,
      previous: latestMonth(),
      bills: state.bills,
    });
    onStarted(monthId);
  },
});
